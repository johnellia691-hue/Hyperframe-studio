// VFX library: every effect is a function of its local time, so scrubbing is exact.
// Weapon trails are the exception: they follow recorded blade motion.
import * as THREE from 'three';

const AURA = { purple_aura: '#9b4dff', blue_lightning_aura: '#3da5ff', golden_aura: '#ffd45e', red_flame_aura: '#ff4b2b', green_aura: '#45ff8a', custom_aura: '#ffffff' };
// name: [kind, default colour, attach]
export const EFFECTS = {
  ...Object.fromEntries(Object.entries(AURA).map(([k, c]) => [k, [k === 'blue_lightning_aura' ? 'bolts' : k === 'red_flame_aura' ? 'flames' : 'aura', c, 'body']])),
  glowing_sword: ['glow', '#bfe0ff', 'blade'], sword_lightning: ['arc', '#4db8ff', 'blade'], sword_flame: ['burn', '#ff6a1a', 'blade'],
  sword_trail: ['trail', '#dfefff', 'blade'], purple_trail: ['trail', '#a34dff', 'blade'], blue_trail: ['trail', '#3da5ff', 'blade'], golden_trail: ['trail', '#ffcc4d', 'blade'],
  clash_sparks: ['sparks', '#ffd27a', 'clash'], energy_slash: ['slash', '#b96bff', 'front'], ground_impact: ['impact', '#c9a878', 'feet'],
  shockwave: ['ring', '#bfe8ff', 'feet'], explosion: ['explode', '#ff8a2a', 'front'], dust_burst: ['dust', '#b59a77', 'feet'], lightning_strike: ['strike', '#bcd8ff', 'feet'],
  smoke: ['smoke', '#555560', 'feet'], fog: ['fog', '#aab4c8', 'feet'], particles: ['float', '#9fe8ff', 'feet'], magic_circle: ['circle', '#8a6bff', 'feet'],
  energy_burst: ['burst', '#6bffea', 'body'], fire: ['fire', '#ff6a1a', 'feet'], falling_sparks: ['fall', '#ffb347', 'feet'],
};

export function cleanEvent(e) {
  if (!e || !Object.hasOwn(EFFECTS, e.fx)) return null;
  const n = (v, d, min, max) => (Number.isFinite(v) ? Math.max(min, Math.min(max, v)) : d);
  return {
    id: String(e.id || 'v' + Math.random().toString(36).slice(2, 9)),
    fx: e.fx, target: String(e.target || ''), t: n(e.t, 0, 0, 299), d: n(e.d, 2, 0.1, 300),
    intensity: n(e.intensity, 1, 0.1, 3), color: /^#[0-9a-f]{6}$/i.test(e.color) ? e.color : EFFECTS[e.fx][1],
  };
}

const rnd = (n) => Math.abs(Math.sin(n * 12.9898) * 43758.5453) % 1;
const geo = {
  ball: new THREE.SphereGeometry(1, 10, 8),
  cone: new THREE.ConeGeometry(0.16, 0.55, 6),
  blade: new THREE.CylinderGeometry(0.11, 0.11, 1.4, 8).translate(0, 0.93, 0),
  ring: new THREE.RingGeometry(0.86, 1, 48).rotateX(-Math.PI / 2),
  inner: new THREE.RingGeometry(0.55, 0.6, 6).rotateX(-Math.PI / 2),
  arc: new THREE.RingGeometry(1, 1.55, 32, 1, -1.2, 2.4),
};
// Soft round sprite, so points are not squares.
const canvas = Object.assign(document.createElement('canvas'), { width: 32, height: 32 });
const g2 = canvas.getContext('2d'), fade = g2.createRadialGradient(16, 16, 0, 16, 16, 16);
fade.addColorStop(0, '#fff'); fade.addColorStop(1, '#fff0'); g2.fillStyle = fade; g2.fillRect(0, 0, 32, 32);
const dot = new THREE.CanvasTexture(canvas);

function build(e, kind) {
  const root = new THREE.Group(), color = new THREE.Color(e.color), own = [];
  const soft = kind === 'smoke' || kind === 'fog' || kind === 'dust';
  const base = { color, transparent: true, depthWrite: false, blending: soft ? THREE.NormalBlending : THREE.AdditiveBlending, side: THREE.DoubleSide };
  const add = (o) => { o.frustumCulled = false; root.add(o); return o; };
  const material = (m) => { own.push(m); return m; };
  const mesh = (g, opacity) => { const o = add(new THREE.Mesh(g, material(new THREE.MeshBasicMaterial({ ...base, opacity })))); o.userData.o = opacity; return o; };
  const buffer = (count) => { const b = new THREE.BufferGeometry(); b.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 3), 3)); own.push(b); return b; };
  const points = (count, size, opacity = 0.9) => {
    const o = add(new THREE.Points(buffer(count), material(new THREE.PointsMaterial({ ...base, size, opacity, map: dot }))));
    o.userData = { o: opacity, size };
    return o;
  };
  const lines = (count) => { const o = add(new THREE.LineSegments(buffer(count), material(new THREE.LineBasicMaterial(base)))); o.userData.o = 1; return o; };
  const dispose = () => { root.removeFromParent(); own.forEach((x) => x.dispose()); };
  return { root, mesh, points, lines, buffer, material, base, add, dispose, key: e.fx + e.color };
}

// Fill a point cloud from fn(i) -> [x, y, z].
const cloud = (p, fn) => {
  const a = p.geometry.attributes.position;
  for (let i = 0; i < a.count; i++) a.setXYZ(i, ...fn(i));
  a.needsUpdate = true;
};
// A jagged line between two points, written as segment pairs.
function jag(array, at, from, to, spread, seed, steps) {
  const point = (s) => ['x', 'y', 'z'].map((k, n) => from[k] + (to[k] - from[k]) * (s / steps) + (s % steps ? (rnd(seed + s * 7 + n) - 0.5) * spread : 0));
  for (let s = 0; s < steps; s++) array.set([...point(s), ...point(s + 1)], (at + s * 2) * 3);
}

// Each kind builds once and returns frame(u seconds, k intensity, context).
const KINDS = {
  aura(f) {
    const shells = [f.mesh(geo.ball, 0.13), f.mesh(geo.ball, 0.07)], p = f.points(40, 0.2), ring = f.mesh(geo.ring, 0.6);
    return (u, k) => {
      shells.forEach((s, i) => { const w = 1 + Math.sin(u * 5 + i * 2) * 0.07; s.scale.set((0.8 + i * 0.25) * w, (1.6 + i * 0.3) * w, (0.8 + i * 0.25) * w); s.position.y = 1.5; });
      ring.scale.setScalar(1.1 + Math.sin(u * 4) * 0.08); ring.position.y = 0.06;
      cloud(p, (i) => { const h = (u * 0.5 + rnd(i)) % 1, a = i * 2.4 + u; return [Math.cos(a) * (1 - h * 0.4), h * 3.2, Math.sin(a) * (1 - h * 0.4)]; });
    };
  },
  bolts(f) {
    const l = f.lines(6 * 6 * 2), shell = f.mesh(geo.ball, 0.09);
    return (u) => {
      const step = Math.floor(u * 14), a = l.geometry.attributes.position;
      shell.scale.set(0.9, 1.7, 0.9); shell.position.y = 1.5;
      for (let b = 0; b < 6; b++) {
        const w = b * 1.05 + rnd(step + b) * 6;
        jag(a.array, b * 12, new THREE.Vector3(Math.cos(w) * 0.8, rnd(step + b * 3) * 1.4, Math.sin(w) * 0.8), new THREE.Vector3(Math.cos(w + 1) * 0.7, 1.6 + rnd(step + b * 5) * 1.6, Math.sin(w + 1) * 0.7), 0.5, step * 31 + b * 101, 6);
      }
      a.needsUpdate = true;
    };
  },
  flames(f) {
    const tongues = Array.from({ length: 20 }, () => f.mesh(geo.cone, 0.55));
    return (u) => tongues.forEach((c, i) => {
      const h = (u * 0.8 + i * 0.137) % 1, a = i * 2.4 + u;
      c.position.set(Math.cos(a) * 0.75 * (1 - h * 0.4), h * 2.8, Math.sin(a) * 0.65);
      c.scale.setScalar(1.5 - h);
    });
  },
  // Sword effects work in blade space: the blade runs along +Y from 0.25 to 1.55.
  glow(f) {
    const a = f.mesh(geo.blade, 0.45), b = f.mesh(geo.blade, 0.18);
    return (u) => { const w = 1 + Math.sin(u * 8) * 0.12; a.scale.set(w, 1, w * 0.6); b.scale.set(w * 1.9, 1.03, w * 1.3); };
  },
  arc(f) {
    const l = f.lines(3 * 8 * 2), core = f.mesh(geo.blade, 0.2);
    return (u) => {
      const step = Math.floor(u * 18), a = l.geometry.attributes.position;
      core.scale.set(1, 1, 0.6);
      for (let b = 0; b < 3; b++) jag(a.array, b * 16, new THREE.Vector3(0, 0.25, 0), new THREE.Vector3(0, 1.6, 0), 0.36, step * 17 + b * 53, 8);
      a.needsUpdate = true;
    };
  },
  burn(f) {
    const p = f.points(45, 0.22), core = f.mesh(geo.blade, 0.25);
    return (u) => { core.scale.set(1.1, 1, 0.8); cloud(p, (i) => { const h = (u * 1.8 + rnd(i)) % 1; return [(rnd(i + 1) - 0.5) * 0.25 * (1 - h), 0.25 + rnd(i + 2) * 1.3 + h * 0.3, (rnd(i + 3) - 0.5) * 0.25]; }); };
  },
  sparks(f) {
    const p = f.points(50, 0.13), flash = f.mesh(geo.ball, 0.8);
    return (u, k) => {
      const s = u % 0.6;
      flash.scale.setScalar(0.05 + 0.35 * Math.max(0, 1 - s * 8));
      cloud(p, (i) => { const a = rnd(i) * 6.28, b = rnd(i + 9) * 3 - 1.5, v = 1.5 + rnd(i + 4) * 3; return [Math.cos(a) * v * s, b * s * 2 - 4 * s * s, Math.sin(a) * v * s]; });
    };
  },
  slash(f) {
    const blade = f.mesh(geo.arc, 0.7), trail = f.mesh(geo.arc, 0.4);
    return (u, k, c) => {
      [blade, trail].forEach((m, i) => {
        const s = Math.max(0, c.p - i * 0.09);
        // Crossed crescents, so it reads from the side and from the front.
        m.rotation.set(0, i ? 0 : -Math.PI / 2, 0.5);
        m.position.set(0, 0, s * 4);
        m.scale.setScalar(0.45 + s * 0.45);
      });
    };
  },
  ring(f) {
    const rings = [f.mesh(geo.ring, 0.9), f.mesh(geo.ring, 0.5)];
    return (u, k, c) => rings.forEach((r, i) => { r.scale.setScalar(0.2 + Math.max(0, c.p - i * 0.15) * 7); r.position.y = 0.08; });
  },
  impact(f) {
    const ring = KINDS.ring(f), p = f.points(40, 0.3);
    return (u, k, c) => {
      ring(u, k, c);
      cloud(p, (i) => { const a = i * 2.4, r = c.p * (1 + rnd(i) * 2.5); return [Math.cos(a) * r, Math.max(0, Math.sin(c.p * Math.PI) * rnd(i + 2) * 1.8), Math.sin(a) * r]; });
    };
  },
  explode(f) {
    const ball = f.mesh(geo.ball, 0.7), p = f.points(60, 0.35), ring = f.mesh(geo.ring, 0.6);
    return (u, k, c) => {
      const s = 1 - (1 - c.p) ** 3;
      ball.scale.setScalar(0.2 + s * 1.8); ball.material.opacity *= 1 - c.p;
      ring.scale.setScalar(s * 4);
      cloud(p, (i) => { const a = i * 2.4, y = rnd(i) * 2 - 1, r = Math.sqrt(1 - y * y) * s * 3.5; return [Math.cos(a) * r, y * s * 2.5, Math.sin(a) * r]; });
    };
  },
  burst(f) {
    const explode = KINDS.explode(f);
    return (u, k, c) => explode(u, k, { ...c, p: (u * 1.2) % 1 });
  },
  dust(f) {
    const p = f.points(45, 0.9, 0.55);
    return (u, k, c) => cloud(p, (i) => { const a = i * 2.4, r = Math.sqrt(c.p) * (0.6 + rnd(i) * 2.2); return [Math.cos(a) * r, 0.2 + rnd(i + 3) * c.p * 1.1, Math.sin(a) * r]; });
  },
  strike(f) {
    const l = f.lines(3 * 12 * 2), flash = f.mesh(geo.ball, 0.5), ring = f.mesh(geo.ring, 0.8);
    return (u) => {
      const s = u % 0.8, step = Math.floor(u * 20), a = l.geometry.attributes.position;
      for (let b = 0; b < 3; b++) jag(a.array, b * 24, new THREE.Vector3(b - 1, 11, 0), new THREE.Vector3(0, 0, 0), 1.3, step * 13 + b * 71, 12);
      a.needsUpdate = true;
      l.visible = s < 0.35;
      flash.scale.setScalar(Math.max(0.01, 1.2 - s * 4)); ring.scale.setScalar(0.2 + s * 4); ring.position.y = 0.08;
    };
  },
  smoke(f) {
    const p = f.points(35, 1.3, 0.45);
    return (u) => cloud(p, (i) => { const h = (u * 0.25 + rnd(i)) % 1; return [(rnd(i + 1) - 0.5) * (0.6 + h * 2), h * 4, (rnd(i + 2) - 0.5) * (0.6 + h * 2)]; });
  },
  fog(f) {
    const p = f.points(60, 3.2, 0.22);
    return (u) => cloud(p, (i) => [(rnd(i) - 0.5) * 14 + Math.sin(u * 0.4 + i) * 0.8, 0.3 + rnd(i + 1) * 0.9, (rnd(i + 2) - 0.5) * 14 + Math.cos(u * 0.3 + i) * 0.8]);
  },
  float(f) {
    const p = f.points(60, 0.16);
    return (u) => cloud(p, (i) => [(rnd(i) - 0.5) * 8 + Math.sin(u + i) * 0.3, 0.3 + rnd(i + 1) * 4 + Math.sin(u * 0.7 + i) * 0.4, (rnd(i + 2) - 0.5) * 8]);
  },
  circle(f) {
    const a = f.mesh(geo.ring, 0.9), b = f.mesh(geo.inner, 0.9), c = f.mesh(geo.inner, 0.7);
    return (u) => {
      [a, b, c].forEach((m, i) => { m.position.y = 0.06 + i * 0.005; m.scale.setScalar([1.8, 2.8, 2.2][i]); });
      b.rotation.y = u; c.rotation.y = -u * 1.4;
    };
  },
  fire(f) {
    const tongues = Array.from({ length: 14 }, () => f.mesh(geo.cone, 0.7)), p = f.points(20, 0.12);
    return (u) => {
      tongues.forEach((c, i) => { const h = (u * 1.1 + i * 0.211) % 1, a = i * 2.4; c.position.set(Math.cos(a) * 0.4 * (1 - h), 0.25 + h * 1.3, Math.sin(a) * 0.4 * (1 - h)); c.scale.setScalar(1.8 * (1 - h) + 0.2); });
      cloud(p, (i) => { const h = (u * 0.7 + rnd(i)) % 1; return [(rnd(i + 1) - 0.5) * h * 2, 0.5 + h * 3, (rnd(i + 2) - 0.5) * h * 2]; });
    };
  },
  fall(f) {
    const p = f.points(60, 0.13);
    return (u) => cloud(p, (i) => { const h = (u * 0.45 + rnd(i)) % 1; return [(rnd(i + 1) - 0.5) * 6 + Math.sin(u + i) * 0.2, 6 * (1 - h), (rnd(i + 2) - 0.5) * 6]; });
  },
  trail(f) {
    const N = 18, g = f.buffer(N * 2), index = [];
    for (let i = 0; i < N - 1; i++) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    g.setIndex(index);
    const mesh = f.add(new THREE.Mesh(g, f.material(new THREE.MeshBasicMaterial({ ...f.base, opacity: 0.6 }))));
    mesh.userData.o = 0.6;
    let history = [], last = -9;
    return (u, k, c) => {
      if (u < last || u - last > 0.25) history = [];
      if (u !== last) history.unshift([c.blade.localToWorld(new THREE.Vector3(0, 0.45, 0)), c.blade.localToWorld(new THREE.Vector3(0, 1.58, 0))]);
      history.length = Math.min(history.length, N);
      last = u;
      const a = g.attributes.position;
      for (let i = 0; i < N; i++) {
        const h = history[Math.min(i, history.length - 1)], tip = h[1], low = h[0].clone().lerp(tip, i / N);
        a.setXYZ(i * 2, low.x, low.y, low.z);
        a.setXYZ(i * 2 + 1, tip.x, tip.y, tip.z);
      }
      a.needsUpdate = true;
    };
  },
};

// Both hands' weapon groups, remembered while drawn so they are still found after stowing.
const blades = (item) => (item.avatar.vfxBlades ||= [item.avatar.right, item.avatar.left].map((arm) => arm.hand.children.find((o) => o.isGroup)).filter(Boolean));

export function createVfx() {
  const layer = new THREE.Group(), live = new Map();
  const a = new THREE.Vector3(), b = new THREE.Vector3(), scale = new THREE.Vector3();
  const drop = (key) => { live.get(key).dispose(); live.delete(key); };
  const clear = () => [...live.keys()].forEach(drop);

  // events: cleaned list. time: event -> local seconds, or null when inactive.
  function update(events, time, items, focus) {
    const used = new Set();
    const chars = items.filter((i) => i.kind === 'char' && i.avatar);
    for (const e of events) {
      const u = time(e);
      if (u === null || used.size >= 24) continue;
      const [kind, , attach] = EFFECTS[e.fx];
      const item = items.find((i) => i.id === e.target);
      if (e.target && !item) continue;
      const hands = attach === 'blade' ? (item?.avatar ? blades(item) : []) : [null];
      hands.forEach((blade, n) => {
        const key = e.id + ':' + n;
        let f = live.get(key);
        if (f && f.key !== e.fx + e.color) { drop(key); f = null; }
        if (!f) { f = build(e, kind); f.frame = KINDS[kind](f); live.set(key, f); layer.add(f.root); }
        used.add(key);
        const root = f.root;
        root.position.set(0, 0, 0); root.quaternion.identity(); root.scale.setScalar(1);
        if (kind === 'trail') { /* vertices are already in world space */ }
        else if (blade) blade.matrixWorld.decompose(root.position, root.quaternion, root.scale);
        else if (item) {
          item.node.getWorldPosition(root.position);
          item.node.getWorldScale(scale);
          root.rotation.y = item.node.rotation.y;
          if (attach === 'body' || attach === 'front') root.scale.copy(scale);
          if (attach === 'front' || e.fx === 'ground_impact') root.translateZ(1.2);
          if (attach === 'front') root.position.y += 1.6 * scale.y;
          if (attach === 'clash') {
            const other = chars.filter((c) => c !== item).sort((p, q) => p.node.position.distanceTo(item.node.position) - q.node.position.distanceTo(item.node.position))[0];
            const tip = (c, out) => (blades(c)[0] ? blades(c)[0].localToWorld(out.set(0, 1.1, 0)) : out.copy(c.node.position).setY(1.6));
            tip(item, a);
            if (other && other.node.position.distanceTo(item.node.position) < 5) a.lerp(tip(other, b), 0.5);
            root.position.copy(a); root.scale.setScalar(1);
          }
        } else {
          // Scene-wide: centre of the cast, or where the camera looks.
          if (chars.length) chars.forEach((c) => root.position.addScaledVector(c.node.position, 1 / chars.length));
          else root.position.copy(focus);
          root.position.y = attach === 'front' || attach === 'clash' ? 1.6 : 0;
        }
        // Intensity scales opacity, point size and (gently) reach; fade in and out.
        const k = e.intensity, env = Math.min(1, u * 6, (e.d - u) * 4);
        root.children.forEach((o) => {
          o.material.opacity = Math.min(1, o.userData.o * k * Math.max(0, env));
          if (o.isPoints) o.material.size = o.userData.size * (0.6 + 0.4 * k);
        });
        if (!blade && attach !== 'body') root.scale.multiplyScalar(0.7 + 0.3 * k);
        f.frame(u, k, { p: Math.min(1, u / e.d), blade });
        root.updateMatrixWorld(true);
      });
    }
    for (const key of live.keys()) if (!used.has(key)) drop(key);
  }
  return { layer, update, clear, get count() { return live.size; } };
}
