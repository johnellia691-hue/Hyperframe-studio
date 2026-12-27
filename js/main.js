import * as THREE from 'three';
import { createArena } from './arena.js';
import { createWarrior } from './character.js';
import { createAnimator } from './animation.js';
import { createCamera } from './camera.js';

function start() {
  const canvas = document.getElementById('view');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;

  const scene = new THREE.Scene();
  const updateArena = createArena(scene);
  const warrior = createWarrior();
  scene.add(warrior.root);
  const animator = createAnimator(warrior);
  const view = createCamera(canvas, warrior.root);

  const resize = () => {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    renderer.setSize(w, h, false);
    view.camera.aspect = w / h;
    view.camera.updateProjectionMatrix();
  };
  new ResizeObserver(resize).observe(canvas);
  resize();

  const modes = document.querySelectorAll('[data-anim]');
  modes.forEach((button) => button.addEventListener('click', () => {
    animator.set(button.dataset.anim);
    modes.forEach((b) => b.setAttribute('aria-pressed', String(b === button)));
  }));
  document.getElementById('swing').addEventListener('click', () => animator.swing());
  document.getElementById('reset').addEventListener('click', () => view.reset());
  canvas.addEventListener('webglcontextlost', () => showError('The 3D view was interrupted.'));

  let last = 0, t = 0;
  renderer.setAnimationLoop((now) => { // runs on requestAnimationFrame
    const dt = last ? Math.min((now - last) / 1000, 0.05) : 0;
    last = now;
    t += dt;
    animator.update(dt, t);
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
