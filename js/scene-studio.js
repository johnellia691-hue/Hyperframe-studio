import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { store, uid } from './store.js';
import { createAvatar, cleanLook } from './avatar.js';
import { WORLDS } from './worlds.js';
import { makeWorld, makeAsset, release } from './details.js';
import { createManager, dress } from './locations.js';
import { createTimeline } from './timeline.js';
import { createDeterministic } from './deterministic.js';

const $ = (id) => document.getElementById(id);
const projectId = new URLSearchParams(location.search).get('id');
const VIEWS = { wide: [9, 7, 15], medium: [2.5, 2.2, 7], close: [0.6, 0.5, 3] };
const LIMIT = 95; // half-width of the placeable world
const num = (v, d) => (Number.isFinite(v) ? v : d);
const inWorld = (v) => THREE.MathUtils.clamp(v, -LIMIT, LIMIT);

async function start() {
  let project;
  const find = (data) => {
    const p = data.projects.find((x) => x.id === projectId);
    if (!p || p.builtIn) throw new Error('This story has no scene builder here');
    p.settings.sceneData ||= {};
    p.settings.districts ||= {};
    return p;
  };
  // Every change is applied to freshly loaded data, so nothing stale is written back.
  async function commit(edit) {
    const data = await store.load();
    const p = find(data);
    edit(p);
    p.updatedAt = Date.now();
    await store.save(data);
    project = p;
    $('saved').textContent = 'Saved';
  }
  project = find(await store.load());
  $('title').textContent = project.title;
  $('back').href = 'index.html#' + encodeURIComponent(projectId);
  $('cast').href = 'story-studio.html?id=' + encodeURIComponent(projectId);

  const canvas = $('view');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75));
  renderer.shadowMap.enabled = true;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(48, 1, 0.1, 260);
  const ray = new THREE.Raycaster(), floor = new THREE.Plane(new THREE.Vector3(0, 1, 0)), hit = new THREE.Vector3();
  let sceneId, items = [], selected = null, timeline, world, down = null, controls, manager, sun;

  const aim = (e) => {
    const r = canvas.getBoundingClientRect();
    ray.setFromCamera({ x: ((e.clientX - r.left) / r.width) * 2 - 1, y: -((e.clientY - r.top) / r.height) * 2 + 1 }, camera);
  };
  const owner = (o) => { while (o && !items.some((i) => i.node === o)) o = o.parent; return items.find((i) => i.node === o); };
  const pick = () => owner(ray.intersectObjects(items.map((i) => i.node), true)[0]?.object);
  // Registered before OrbitControls so dragging the selected item does not also orbit.
  canvas.addEventListener('pointerdown', (e) => {
    if (!e.isPrimary) { down = null; controls.enabled = true; return; }
    aim(e);
    const target = pick();
    down = { x: e.clientX, y: e.clientY, drag: target && target === selected, moved: false };
    if (down.drag) controls.enabled = false;
  });
  controls = new OrbitControls(camera, canvas);
  Object.assign(controls, { enableDamping: true, enablePan: true, minDistance: 2, maxPolarAngle: 1.52 });
  canvas.addEventListener('pointermove', (e) => {
    if (!down || !e.isPrimary) return;
    if (Math.hypot(e.clientX - down.x, e.clientY - down.y) > 8) down.moved = true;
    if (!down.drag || !down.moved) return;
    aim(e);
    if (ray.ray.intersectPlane(floor, hit)) selected.node.position.set(inWorld(hit.x), 0, inWorld(hit.z));
  });
  const up = (e) => {
    if (!down || !e.isPrimary) return;
    if (down.drag && down.moved) { selected.auto = false; persist(); }
    else if (!down.moved) { aim(e); select(pick() || null); }
    else saveCamera();
    down = null;
    controls.enabled = true;
  };
  canvas.addEventListener('pointerup', up);
  canvas.addEventListener('pointercancel', up);

  const type = () => project.settings.worldType;
  const worldKey = () => (type() === 'custom' ? 'custom:' + (project.settings.worldPrompt || '').trim() : type());
  const sceneData = () => project.settings.sceneData[sceneId] || {};
  const plain = (i) => ({ id: i.id, kind: i.kind, ref: i.ref, pose: i.pose, face: i.face, auto: i.auto, x: i.node.position.x, z: i.node.position.z, r: i.node.rotation.y, s: i.node.scale.x, faceCam: i.faceCam || undefined });
  const report = (e) => { $('saved').textContent = 'Not saved: ' + e.message; };
  const persist = () => commit((p) => {
    (p.settings.sceneData[sceneId] ||= {}).items = items.map(plain);
  }).catch(report);
  // The last viewpoint is remembered per scene, apart from the deliberate "Save view".
  const cameraNow = () => [...camera.position.toArray(), ...controls.target.toArray()];
  let cameraTimer;
  const saveCamera = () => {
    clearTimeout(cameraTimer);
    const id = sceneId;
    cameraTimer = setTimeout(() => {
      if (id === sceneId) commit((p) => { (p.settings.sceneData[id] ||= {}).last = cameraNow(); }).catch(report);
    }, 700);
  };
  canvas.addEventListener('wheel', saveCamera, { passive: true });

  // Each scene keeps a separate object layout per world. Characters carry across.
  function arrange(data) {
    const key = worldKey();
    if (data.world === key) return;
    const all = Array.isArray(data.items) ? data.items : [];
    const chars = all.filter((i) => i.kind === 'char'), objects = all.filter((i) => i.kind === 'obj');
    const starter = world.starter.map(([ref, x, z]) => ({ id: uid(), kind: 'obj', ref, x, z, auto: true }));
    const fits = (i) => world.assets.includes(i.ref);
    data.layouts ||= {};
    let next;
    if (data.world) {
      data.layouts[data.world] = objects;
      next = data.layouts[key];
      if (!next) {
        const own = objects.filter((i) => !i.auto && fits(i));
        const bring = own.length && confirm(`Also bring ${own.length} object(s) you placed that fit this world?`);
        next = [...starter, ...(bring ? own : [])];
      }
    } else if (!objects.length) next = starter;
    else if (objects.every(fits)) next = objects;
    else {
      // A v0.4 scene with mixed worlds: set the old objects aside and keep only what fits.
      data.layouts.previous = objects;
      const kept = objects.filter(fits);
      next = [...kept, ...starter.filter((s) => !kept.some((k) => k.ref === s.ref))];
    }
    data.items = [...next, ...chars];
    data.world = key;
  }

  function spawn(d) {
    const character = d.kind === 'char' && project.characters.find((c) => c.id === d.ref);
    let avatar, model;
    if (character) {
      const face = { happy: { mouth: 'smile', brows: 'calm' }, angry: { mouth: 'frown', brows: 'fierce' }, sad: { mouth: 'frown', brows: 'worried' }, calm: { mouth: 'neutral', brows: 'calm' } }[d.face];
      avatar = createAvatar({ ...cleanLook(character.look), ...face });
      model = avatar.root;
    } else model = d.kind === 'obj' && makeAsset(d.ref);
    if (!model) return null;
    const node = new THREE.Group();
    node.add(model);
    node.position.set(num(d.x, 0), 0, num(d.z, 0));
    node.rotation.y = num(d.r, 0);
    node.scale.setScalar(num(d.s, 1));
    scene.add(node);
    const item = { id: d.id || uid(), kind: d.kind, ref: d.ref, pose: d.pose || 'idle', face: d.face || 'default', auto: d.auto === true, faceCam: d.faceCam === true, node, avatar };
    items.push(item);
    return item;
  }
  function despawn(i) {
    scene.remove(i.node);
    if (i.avatar) i.avatar.dispose();
    else release(i.node);
    items.splice(items.indexOf(i), 1);
  }
  const label = (i) => (i.kind === 'char' ? project.characters.find((c) => c.id === i.ref)?.name : i.ref);

  const faceRow = document.createElement('label');
  faceRow.className = 'row';
  faceRow.style.minHeight = '44px';
  faceRow.innerHTML = '<input id="facecam" type="checkbox" style="flex:0 0 24px;height:24px" disabled> Face Camera';
  $('pose').parentElement.after(faceRow);

  const marker = new THREE.Mesh(new THREE.RingGeometry(0.9, 1.05, 32), new THREE.MeshBasicMaterial({ color: 0xffd23f, depthTest: false }));
  marker.rotation.x = -Math.PI / 2;
  marker.renderOrder = 10;
  scene.add(marker);

  function select(item) {
    selected = item;
    $('item').replaceChildren(new Option('Nothing selected', ''), ...items.map((i, n) => new Option(`${n + 1}. ${label(i)}`, i.id, false, i === item)));
    $('pose').disabled = $('face').disabled = item?.kind !== 'char';
    $('pose').value = item?.pose || 'idle';
    $('face').value = item?.face || 'default';
    $('facecam').disabled = item?.kind !== 'char';
    $('facecam').checked = !!item?.faceCam;
    timeline.draw();
  }

  function setWorld() {
    if (world) { scene.remove(world.group); release(world.group); }
    world = makeWorld(type() || 'village', project.settings.worldPrompt);
    if (type()) dress(world.group, type(), project.settings.worldPrompt);
    sun = world.group.children.find((o) => o.isDirectionalLight);
    if (sun) world.group.add(sun.target);
    scene.add(world.group);
    scene.background = new THREE.Color(world.sky);
    scene.fog = new THREE.Fog(world.sky, 30, 75);
    $('world').value = type() || '';
    $('prompt').value = project.settings.worldPrompt || '';
    $('custom').hidden = type() !== 'custom';
    $('asset').replaceChildren(new Option('Add object\u2026', ''), ...world.assets.map((a) => new Option(a, 'obj:' + a)));
    $('person').replaceChildren(new Option('Add character\u2026', ''), ...project.characters.map((c) => new Option(c.name, 'char:' + c.id)));
  }

  const districtId = () => sceneData().districts?.[worldKey()];
  const district = () => manager.find(districtId());
  const lookAtPlace = (x, z, offset = VIEWS.wide, height = 1.4) => {
    controls.target.set(x, height, z);
    camera.position.set(...offset).add(controls.target);
  };
  const view = (name) => {
    const at = selected?.node.position || controls.target;
    lookAtPlace(at.x, at.z, VIEWS[name], name === 'close' ? 2.4 : 1.4);
    saveCamera();
  };
  const valid = (c) => c?.length === 6 && c.every(Number.isFinite);
  const restore = (cam) => {
    if (valid(cam)) {
      camera.position.set(...cam.slice(0, 3));
      controls.target.set(...cam.slice(3));
    } else lookAtPlace(district().x, district().z);
  };

  const sceneList = () => $('scene').replaceChildren(...project.scenes.map((s) => new Option(s.name, s.id, false, s.id === sceneId)));
  async function open(id) {
    timeline.open();
    [...items].forEach(despawn);
    sceneId = id;
    const data = structuredClone(project.settings.sceneData[id] || {});
    if (type()) {
      arrange(data);
      await commit((p) => { p.settings.sceneData[id] = data; });
    }
    (data.items || []).forEach((d) => d && spawn(d));
    sceneList();
    select(null);
    restore(data.last || data.cam);
    manager.refresh();
    timeline.open(data.timeline);
  }
  async function newScene(name, copy) {
    const id = uid();
    await commit((p) => {
      p.scenes.push({ id, name, notes: '' });
      if (copy) p.settings.sceneData[id] = structuredClone(copy);
      p.settings.lastScene = id;
    });
    await open(id);
  }
  // New items appear where the camera is looking.
  const add = (value) => {
    if (!type()) return void ($('saved').textContent = 'Choose a world type first.');
    const [kind, ref] = value.split(/:(.*)/);
    const near = items.filter((i) => i.node.position.distanceTo(controls.target) < 5).length;
    const x = inWorld(controls.target.x + (near ? ((near % 5) - 2) * 1.8 : 0)), z = inWorld(controls.target.z);
    select(spawn({ kind, ref, x, z }));
    persist();
  };
  for (const id of ['asset', 'person']) $(id).onchange = (e) => { if (e.target.value) add(e.target.value); e.target.value = ''; };
  $('item').onchange = (e) => {
    select(items.find((i) => i.id === e.target.value) || null);
    if (selected) { lookAtPlace(selected.node.position.x, selected.node.position.z); saveCamera(); }
  };
  const act = (id, fn) => { $(id).onclick = () => { if (selected) { fn(selected.node); selected.auto = false; persist(); } }; };
  act('left', (n) => { n.rotation.y += Math.PI / 12; });
  act('right', (n) => { n.rotation.y -= Math.PI / 12; });
  act('bigger', (n) => n.scale.setScalar(Math.min(3, n.scale.x * 1.1)));
  act('smaller', (n) => n.scale.setScalar(Math.max(0.3, n.scale.x / 1.1)));
  $('remove').onclick = () => { if (selected) { despawn(selected); select(null); persist(); } };
  $('pose').onchange = (e) => { selected.pose = e.target.value; persist(); };
  $('face').onchange = (e) => {
    const data = { ...plain(selected), face: e.target.value };
    despawn(selected);
    select(spawn(data));
    persist();
  };
  $('facecam').onchange = (e) => {
    if (!selected) return;
    // Ease from the direction shown now; exports skip the easing.
    selected.turn = { from: selected.faceCam ? selected.shown : selected.node.rotation.y, start: performance.now() };
    selected.faceCam = e.target.checked;
    persist();
  };
  for (const name of Object.keys(VIEWS)) $(name).onclick = () => view(name);
  $('reset').onclick = () => { restore(sceneData().cam); saveCamera(); };
  $('keep').onclick = () => commit((p) => { Object.assign((p.settings.sceneData[sceneId] ||= {}), { cam: cameraNow(), last: cameraNow() }); });
  $('scene').onchange = async (e) => { const id = e.target.value; await commit((p) => { p.settings.lastScene = id; }); await open(id); };
  $('new').onclick = () => newScene('Scene ' + (project.scenes.length + 1));
  $('copy').onclick = () => newScene(project.scenes.find((s) => s.id === sceneId).name + ' copy', project.settings.sceneData[sceneId]);
  $('rename').onclick = async () => {
    const name = prompt('Scene name', project.scenes.find((s) => s.id === sceneId).name)?.trim();
    if (!name) return;
    await commit((p) => { p.scenes.find((s) => s.id === sceneId).name = name; });
    sceneList();
  };
  $('delete').onclick = async () => {
    if (project.scenes.length < 2) return void ($('saved').textContent = 'A story needs at least one scene');
    if (!confirm('Delete this scene? Saved characters are kept.')) return;
    await commit((p) => { p.scenes = p.scenes.filter((s) => s.id !== sceneId); delete p.settings.sceneData[sceneId]; });
    await open(project.scenes[0].id);
  };
  const changeWorld = async () => {
    const value = $('world').value, text = $('prompt').value;
    if (!value) return;
    // A custom world waits for its description, so its objects can be placed.
    if (value === 'custom' && !text.trim()) {
      $('custom').hidden = false;
      $('saved').textContent = 'Describe your world, then tap Done on the keyboard.';
      return;
    }
    await commit((p) => {
      Object.assign(p.settings, { worldType: value, worldPrompt: text });
      // A saved viewpoint belongs to the old world's layout.
      const data = p.settings.sceneData[sceneId];
      if (data) delete data.last;
    });
    setWorld();
    await open(sceneId);
  };
  $('world').onchange = changeWorld;
  $('prompt').onchange = changeWorld;
  $('world').append(new Option('Choose a world\u2026', ''), ...Object.entries(WORLDS).map(([k, w]) => new Option(w.label, k)));

  new ResizeObserver(() => {
    renderer.setSize(canvas.clientWidth, canvas.clientHeight, false);
    camera.aspect = canvas.clientWidth / canvas.clientHeight;
    camera.updateProjectionMatrix();
  }).observe(canvas);

  timeline = createTimeline({
    host: $('editor'), view: canvas, camera, controls, items: () => items, label,
    save: (t) => commit((p) => { (p.settings.sceneData[sceneId] ||= {}).timeline = t; }).catch(report),
  });

  manager = createManager({
    renderer, scene,
    world: () => ({ key: type() ? worldKey() : null, type: type(), prompt: project.settings.worldPrompt }),
    custom: () => project.settings.districts[worldKey()] || [],
    saveCustom: (list) => commit((p) => { p.settings.districts[worldKey()] = list; }),
    current: districtId,
    choose: async (d) => {
      lookAtPlace(d.x, d.z);
      await commit((p) => {
        const data = (p.settings.sceneData[sceneId] ||= {});
        (data.districts ||= {})[worldKey()] = d.id;
        data.last = cameraNow();
      });
    },
    viewCentre: () => controls.target,
    bring: () => {
      if (!selected) return void ($('saved').textContent = 'Select a character or object first.');
      selected.node.position.set(inWorld(controls.target.x), 0, inWorld(controls.target.z));
      selected.auto = false;
      persist();
    },
    message: (text) => { $('saved').textContent = text; },
  });

  setWorld();
  if (!project.scenes.length) await newScene('Scene 1');
  else await open(project.scenes.some((s) => s.id === project.settings.lastScene) ? project.settings.lastScene : project.scenes[0].id);
  if (!type()) $('saved').textContent = 'Choose a world type to begin.';

  const loop = (now) => {
    const t = timeline.tick(now) ?? now / 1000;
    for (const i of items) {
      const a = i.avatar;
      if (!a) continue;
      const pose = i.tlPose || i.pose, run = pose === 'run';
      const step = pose === 'walk' ? Math.sin(t * 4) : run ? Math.sin(t * 9) * 1.5 : 0;
      const sit = pose === 'sit', cheer = pose === 'cheer';
      i.node.position.y = pose === 'jump' ? Math.abs(Math.sin(t * 4)) * 1.1 : 0;
      const swing = pose === 'attack' ? Math.sin(t * 5) : null;
      a.hips.position.y = sit ? 0.65 : 1.12;
      a.legR.hip.rotation.x = sit ? -1.55 : step * 0.6;
      a.legL.hip.rotation.x = sit ? -1.55 : -step * 0.6;
      a.legR.knee.rotation.x = a.legL.knee.rotation.x = sit ? 1.55 : Math.abs(step) * 0.3;
      a.right.shoulder.rotation.x = swing !== null ? -1.5 + swing * 1.1 : cheer ? -2.8 : -step * 0.5;
      a.left.shoulder.rotation.x = cheer ? -2.8 : step * 0.5;
      a.right.elbow.rotation.x = -0.25;
      a.effect(t);
    }
    world.update(t);
    marker.visible = !!selected;
    if (selected) marker.position.set(selected.node.position.x, 0.08, selected.node.position.z);
    controls.update();
    // Shadows follow the area being viewed.
    if (sun) {
      sun.target.position.set(controls.target.x, 0, controls.target.z);
      sun.position.set(controls.target.x + 8, 16, controls.target.z + 10);
    }
    // Face Camera turns a character only while drawing; its own rotation is put straight back,
    // so keyframes, saving and "disable" all see the original direction.
    const turned = [];
    for (const i of items) {
      if (!i.faceCam && !i.turn) continue;
      const own = i.node.rotation.y;
      let yaw = i.faceCam ? Math.atan2(camera.position.x - i.node.position.x, camera.position.z - i.node.position.z) : own;
      if (i.turn && !exporter.active) {
        const k = Math.min(1, (performance.now() - i.turn.start) / 350), from = i.turn.from ?? own;
        yaw = from + Math.atan2(Math.sin(yaw - from), Math.cos(yaw - from)) * k * k * (3 - 2 * k);
        if (k === 1) delete i.turn;
      }
      turned.push([i.node, own]);
      i.node.rotation.y = i.shown = yaw;
    }
    renderer.render(scene, camera);
    for (const [node, own] of turned) node.rotation.y = own;
    window.drawCalls = renderer.info.render.calls;
    window.geometries = renderer.info.memory.geometries;
    window.appReady = true;
  };
  renderer.setAnimationLoop(loop);
  // Frame-exact rendering for export; nothing in the page calls it yet.
  const exporter = window.hyperframe = createDeterministic({
    renderer, scene, camera, controls, loop, timeline,
    world: () => world,
    items: () => items,
    events: () => sceneData().timeline?.vfx,
    hideSelection: () => { const kept = selected; selected = null; return () => { selected = kept; }; },
  });
  window.stage = { items: () => items, camera }; // read by the browser tests
}

start().catch((e) => showError(e.message + '.'));
