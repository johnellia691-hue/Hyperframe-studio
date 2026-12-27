import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { store, uid } from './store.js';
import { FIELDS, cleanLook, createAvatar } from './avatar.js';
import { createAnimator } from './animation.js';

const $ = (id) => document.getElementById(id);
const STAGES = { courtyard: [0x8fa9c9, 0x8c877e], meadow: [0xa9d4f0, 0x5f8a45], night: [0x141a2e, 0x454a5c] };
const projectId = new URLSearchParams(location.search).get('id');

async function start() {
  const data = await store.load();
  const project = data.projects.find((p) => p.id === projectId);
  if (!project) throw new Error('This story was not found in this browser');
  if (project.builtIn) return location.replace('studio.html');
  $('title').textContent = project.title;
  document.title = project.title + ' | Hyperframe Studio';

  const characters = project.characters;
  if (!characters.length) characters.push({ id: uid(), name: 'Hero', notes: '' });
  characters.forEach((c) => { c.look = cleanLook(c.look); });
  let current = characters.find((c) => c.id === project.settings.character) || characters[0];
  let stage = STAGES[project.settings.stage] ? project.settings.stage : 'courtyard';
  const removed = new Set();

  // Re-read before writing, and only touch this story's characters and stage.
  async function save() {
    try {
      const fresh = await store.load();
      const target = fresh.projects.find((p) => p.id === projectId);
      if (!target) throw new Error('This story was deleted');
      const others = target.characters.filter((c) => !removed.has(c.id) && !characters.some((x) => x.id === c.id));
      target.characters = [...characters, ...others];
      Object.assign(target.settings, { stage, character: current.id });
      target.updatedAt = Date.now();
      await store.save(fresh);
      $('saved').textContent = 'Saved';
    } catch (e) {
      $('saved').textContent = 'Not saved: ' + e.message;
    }
  }

  const canvas = $('view');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 100);
  const controls = new OrbitControls(camera, canvas);
  Object.assign(controls, { enableDamping: true, enablePan: false, minDistance: 2.5, maxDistance: 16, maxPolarAngle: 1.52 });
  const anchor = new THREE.Group();
  scene.add(anchor);
  const home = new THREE.Vector3(2.4, 1.4, 6);
  const reset = () => {
    controls.target.set(anchor.position.x, 1.5, anchor.position.z);
    camera.position.copy(controls.target).add(home);
  };
  reset();

  const sun = new THREE.DirectionalLight(0xffe2b8, 2.4);
  sun.position.set(4, 8, 6);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow.camera, { left: -9, right: 9, top: 9, bottom: -9 });
  scene.add(sun, new THREE.HemisphereLight(0xcfdcff, 0x5a4a3a, 1.3));
  const ground = new THREE.Mesh(new THREE.CircleGeometry(14, 48), new THREE.MeshStandardMaterial({ roughness: 0.95 }));
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);
  const setStage = () => {
    scene.background = new THREE.Color(STAGES[stage][0]);
    scene.fog = new THREE.Fog(STAGES[stage][0], 14, 34);
    ground.material.color.set(STAGES[stage][1]);
    sun.intensity = stage === 'night' ? 1.2 : 2.4;
  };
  setStage();

  const animator = createAnimator(anchor);
  let avatar, drawn = true, dirty = true, tab = 'Body';
  const rebuild = () => {
    if (avatar) { anchor.remove(avatar.root); avatar.dispose(); }
    avatar = createAvatar(current.look);
    avatar.setDrawn(drawn);
    anchor.add(avatar.root);
    dirty = false;
  };

  function panel() {
    $('who').replaceChildren(...characters.map((c) => new Option(c.name || 'Unnamed', c.id, false, c === current)));
    $('name').value = current.name;
    $('stage').value = stage;
    document.querySelectorAll('[data-tab]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.tab === tab)));
    $('fields').replaceChildren(...FIELDS[tab].map(([key, label, def, opt]) => {
      const slider = typeof def === 'number';
      const input = document.createElement(opt && !slider ? 'select' : 'input');
      if (slider) Object.assign(input, { type: 'range', min: opt[0], max: opt[1], step: 0.05 });
      else if (opt) input.append(...opt.map((v) => new Option(v, v)));
      else input.type = 'color';
      input.value = current.look[key];
      input.addEventListener('input', () => {
        current.look[key] = slider ? Number(input.value) : input.value;
        dirty = true;
      });
      input.addEventListener('change', save);
      const row = document.createElement('label');
      row.append(label, input);
      return row;
    }));
  }
  const select = (c) => { current = c; dirty = true; panel(); save(); };

  document.querySelectorAll('[data-tab]').forEach((b) => { b.onclick = () => { tab = b.dataset.tab; panel(); }; });
  $('who').onchange = (e) => select(characters.find((c) => c.id === e.target.value));
  $('name').onchange = (e) => { current.name = e.target.value.trim() || current.name; panel(); save(); };
  $('stage').onchange = (e) => { stage = e.target.value; setStage(); save(); };
  $('add').onclick = () => {
    const c = { id: uid(), name: 'Character ' + (characters.length + 1), notes: '', look: cleanLook() };
    characters.push(c);
    select(c);
  };
  $('delete').onclick = () => {
    if (characters.length < 2) return void ($('saved').textContent = 'A story studio needs at least one character');
    if (!confirm(`Delete "${current.name}"?`)) return;
    removed.add(current.id);
    characters.splice(characters.indexOf(current), 1);
    select(characters[0]);
  };
  const modes = document.querySelectorAll('[data-anim]');
  modes.forEach((b) => { b.onclick = () => { animator.set(b.dataset.anim); modes.forEach((x) => x.setAttribute('aria-pressed', String(x === b))); }; });
  $('draw').onclick = () => { drawn = !drawn; avatar.setDrawn(drawn); $('draw').textContent = drawn ? 'Stow' : 'Draw'; };
  $('swing').onclick = () => { if (!drawn) $('draw').click(); animator.swing(); };
  $('reset').onclick = reset;

  const resize = () => {
    renderer.setSize(canvas.clientWidth, canvas.clientHeight, false);
    camera.aspect = canvas.clientWidth / canvas.clientHeight;
    camera.updateProjectionMatrix();
  };
  new ResizeObserver(resize).observe(canvas);
  panel();
  rebuild();
  save();

  const move = new THREE.Vector3();
  let last = 0, t = 0;
  renderer.setAnimationLoop((now) => {
    const dt = last ? Math.min((now - last) / 1000, 0.05) : 0;
    last = now;
    t += dt;
    if (dirty) rebuild();
    animator.update(dt, t, avatar);
    move.set(anchor.position.x, 1.5, anchor.position.z).sub(controls.target);
    controls.target.add(move);
    camera.position.add(move);
    controls.update();
    renderer.render(scene, camera);
    window.appReady = true;
  });
}

start().catch((e) => showError(e.message + '.'));
