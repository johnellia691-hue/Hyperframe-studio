import * as THREE from 'three';
import { createArena } from './arena.js';
import { createWarrior } from './character.js';
import { createAnimator } from './animation.js';
import { createCamera } from './camera.js';

// Keep the aura from washing out outfit colours, and give Lucian a smooth radiance.
function tune(name, root) {
  root.traverse((o) => {
    if (o.isPointLight) o.position.set(0, 1.5, -1.2);
    if (name === 'lucian' && o.isInstancedMesh && o.geometry.type === 'BoxGeometry') o.visible = false;
  });
}

function start() {
  const canvas = document.getElementById('view');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.25;

  const scene = new THREE.Scene();
  const updateArena = createArena(scene);
  const key = new THREE.DirectionalLight(0xfff1e0, 1.1);
  key.position.set(3, 4, 8);
  scene.add(key);
  const anchor = new THREE.Group();
  scene.add(anchor);
  const cast = {};
  let warrior, drawn = false;
  const animator = createAnimator(anchor);
  const view = createCamera(canvas, anchor);
  const drawButton = document.getElementById('draw');

  const setDrawn = (value) => {
    drawn = value;
    warrior.setDrawn(value);
    drawButton.textContent = value ? 'Sheathe' : 'Draw';
  };
  const press = (buttons, active) => buttons.forEach((b) => b.setAttribute('aria-pressed', String(b === active)));
  const picks = document.querySelectorAll('[data-hero]');
  const choose = (name) => {
    if (warrior) warrior.root.visible = false;
    if (!cast[name]) {
      cast[name] = createWarrior(name);
      tune(name, cast[name].root);
      anchor.add(cast[name].root);
    }
    warrior = cast[name];
    warrior.root.visible = true;
    setDrawn(drawn);
  };
  picks.forEach((b) => b.addEventListener('click', () => { choose(b.dataset.hero); press(picks, b); }));
  choose('kael');

  const modes = document.querySelectorAll('[data-anim]');
  modes.forEach((b) => b.addEventListener('click', () => { animator.set(b.dataset.anim); press(modes, b); }));
  drawButton.addEventListener('click', () => setDrawn(!drawn));
  document.getElementById('swing').addEventListener('click', () => { setDrawn(true); animator.swing(); });
  document.getElementById('reset').addEventListener('click', () => view.reset());
  canvas.addEventListener('webglcontextlost', () => showError('The 3D view was interrupted.'));

  const resize = () => {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    renderer.setSize(w, h, false);
    view.camera.aspect = w / h;
    view.camera.updateProjectionMatrix();
  };
  new ResizeObserver(resize).observe(canvas);
  resize();

  let last = 0, t = 0;
  renderer.setAnimationLoop((now) => {
    const dt = last ? Math.min((now - last) / 1000, 0.05) : 0;
    last = now;
    t += dt;
    animator.update(dt, t, warrior);
    updateArena(t);
    view.update(dt);
    renderer.render(scene, view.camera);
    if (!window.appReady) {
      window.appReady = true;
      document.getElementById('status').hidden = true;
    }
  });
}

try {
  start();
} catch (error) {
  console.error(error);
  showError('3D graphics could not start on this device.');
}
