// Deterministic frame rendering for export (v0.9.0 Stage 1). No UI and no encoding.
// A session pauses the preview loop, renders exact timestamps, then puts everything back.
// Every frame is rebuilt from time 0, so it depends only on (T, fps, seed).
import { createVfx, cleanEvent } from './vfx.js';

export const frameTime = (frame, fps) => frame / fps;

// mulberry32: a small repeatable random number generator.
export const seeded = (seed) => () => {
  let t = (seed = (seed + 0x6d2b79f5) | 0);
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

// Scenery reads performance.now() while drawing. Give it export time for this one synchronous call.
export function atClock(seconds, run) {
  const own = Object.getOwnPropertyDescriptor(performance, 'now');
  Object.defineProperty(performance, 'now', { configurable: true, value: () => seconds * 1000 });
  try { return run(); } finally {
    if (own) Object.defineProperty(performance, 'now', own);
    else delete performance.now;
  }
}

export function createDeterministic({ renderer, scene, camera, controls, loop, timeline, world, items, events, hideSelection }) {
  let session = null;

  function begin({ fps = 30, seed = 1, width = 1280, height = 720 } = {}) {
    if (session) throw new Error('An export session is already open');
    const before = timeline.snapshot();
    if (before.playing) throw new Error('Pause the preview before exporting');
    renderer.setAnimationLoop(null);
    const view = { position: camera.position.clone(), quaternion: camera.quaternion.clone(), fov: camera.fov, aspect: camera.aspect, target: controls.target.clone() };
    const damping = controls.enableDamping, ratio = renderer.getPixelRatio();
    const nodes = items().map((i) => ({ i, position: i.node.position.clone(), rotation: i.node.rotation.clone(), scale: i.node.scale.clone() }));
    const own = Object.hasOwn(scene, 'onBeforeRender') ? scene.onBeforeRender : null;
    // Expire any running VFX preview and hide the preview's effects.
    atClock(1e9, () => { timeline.exportAt(-1); timeline.tick(0); scene.onBeforeRender(renderer, scene, camera); });
    const showSelection = hideSelection();
    const vfx = createVfx();
    let time = 0, restoreWorld = null, next = 0, dirty = true;

    const aim = () => {
      camera.position.copy(view.position);
      camera.quaternion.copy(view.quaternion);
      camera.fov = view.fov;
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      controls.target.copy(view.target);
    };
    // Apply any leftover drag momentum now, so it cannot move an exported frame.
    controls.enableDamping = false;
    controls.update();
    aim();
    // As in the preview, effects draw only when the scene's hook has been attached.
    if (own) {
      scene.add(vfx.layer);
      scene.onBeforeRender = () => {
        const list = (events() || []).map(cleanEvent).filter(Boolean);
        vfx.update(list, (e) => (time >= e.t && time < e.t + e.d ? time - e.t : null), items(), controls.target);
      };
    }

    function step(t) {
      time = t;
      for (const n of nodes) { n.i.node.position.copy(n.position); n.i.node.rotation.copy(n.rotation); n.i.node.scale.copy(n.scale); }
      aim();
      if (renderer.getPixelRatio() !== 1 || renderer.domElement.width !== width || renderer.domElement.height !== height) {
        renderer.setPixelRatio(1);
        renderer.setSize(width, height, false);
      }
      atClock(t, () => { timeline.exportAt(t); loop(t * 1000); });
    }
    // Start again from time 0 with fresh NPCs, traffic, weather and sword trails.
    function restart() {
      restoreWorld?.();
      restoreWorld = world().beginExport(seeded(seed));
      vfx.clear();
      step(0); // warm-up: shadows lag one draw behind moving scenery
      next = 0;
      dirty = false;
    }

    session = {
      fps,
      // Renders the canvas at exactly t seconds. Read or encode it before returning to the event loop.
      renderAt(t) {
        if (!Number.isFinite(t) || t < 0) throw new Error('Time must be zero or more');
        const k = t * fps, onGrid = Math.abs(k - Math.round(k)) < 1e-6;
        const last = onGrid ? Math.round(k) : Math.floor(k) + 1; // first grid frame not before t
        if (dirty || last < next) restart();
        while (next < last) step(frameTime(next++, fps));
        step(t);
        // An off-grid time is not part of the sequence, so the next call replays.
        if (onGrid) next = last + 1;
        else dirty = true;
      },
      renderFrame(frame) { this.renderAt(frameTime(frame, fps)); },
      end() {
        if (session !== this) return;
        session = null;
        restoreWorld?.();
        vfx.clear();
        vfx.layer.removeFromParent();
        if (own) scene.onBeforeRender = own;
        for (const n of nodes) { n.i.node.position.copy(n.position); n.i.node.rotation.copy(n.rotation); n.i.node.scale.copy(n.scale); }
        showSelection();
        timeline.restore(before);
        camera.position.copy(view.position);
        camera.quaternion.copy(view.quaternion);
        camera.fov = view.fov;
        controls.target.copy(view.target);
        controls.enableDamping = damping;
        renderer.setPixelRatio(ratio);
        const canvas = renderer.domElement;
        renderer.setSize(canvas.clientWidth, canvas.clientHeight, false);
        camera.aspect = canvas.clientWidth / canvas.clientHeight || view.aspect;
        camera.updateProjectionMatrix();
        renderer.setAnimationLoop(loop);
      },
    };
    return session;
  }
  return { begin, get active() { return !!session; } };
}
