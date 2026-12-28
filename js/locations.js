// v0.4.6: districts. Named places in one connected world, with dressing, thumbnails and a manager.
import * as THREE from 'three';
import { makeAsset } from './details.js';
import { readPrompt } from './worlds.js';
import { uid } from './store.js';

// Open ground between the streets built by districts.js.
const SLOTS = [[0, 0], [-68, -13], [68, -13], [-68, 26], [68, 26], [0, 66], [-6, -82], [66, -68]];
const row = (...names) => names.map((n) => n.split(':'));
// name:kit, in slot order.
const PLACES = {
  medieval: row('Town square:square', 'Marketplace:market', 'Residential streets:homes', 'Harbour:harbour', 'Forest outskirts:forest', 'Castle courtyard:castle'),
  fantasy: row('Temple grounds:temple', 'Crystal valley:crystals', 'Ancient ruins:ruins', 'Magical lake:lake', 'Enchanted forest:magicwood', 'Floating island:island'),
  modern: row('Downtown:downtown', 'Residential neighbourhood:flats', 'Shopping district:shops', 'City park:park', 'School area:school', 'Industrial zone:industry'),
  scifi: row('Central city:plaza', 'Spaceport:spaceport', 'Technology district:tech', 'Industrial sector:industry', 'Research facility:lab'),
  village: row('Village centre:square', 'Farmland:farm', 'Riverside:harbour', 'Forest:forest', 'Residential area:homes'),
  school: row('School campus:school', 'Playground:play', 'Sports ground:sports', 'Parking area:parking', 'Nearby streets:flats'),
  horror: row('Ruined town centre:ruins', 'Abandoned neighbourhood:haunted', 'Cemetery:graves', 'Forest:deadwood', 'Abandoned factory:industry'),
};

export const baseType = (type, prompt) => (type === 'custom' ? readPrompt(prompt).base : PLACES[type] ? type : 'village');
export function builtIn(type, prompt) {
  const id = baseType(type, prompt);
  return PLACES[id].map(([name, kit], i) => ({ id: id + ':' + i, name, kit, x: SLOTS[i][0], z: SLOTS[i][1] }));
}

// [asset, dx, dz, turn, scale]
const ring = (name, n, r, s = 1) => Array.from({ length: n }, (_, i) => [name, Math.sin((i / n) * 6.283) * r, Math.cos((i / n) * 6.283) * r, (i / n) * 6.283 + Math.PI, s]);
const KITS = {
  square: { pad: '#8d857a', items: [['well', 0, -4], ...ring('bench', 6, 7)] },
  market: { pad: '#8a7a5c', items: [...ring('market stall', 8, 7), ...ring('hay bale', 3, 2.5)] },
  homes: { items: ring('cottage', 5, 9) },
  harbour: { water: true, items: [['market stall', -5, 4], ['hay bale', 4, 5], ['fence', -3, 7]] },
  forest: { items: [...ring('pine', 9, 8, 1.3), ...ring('tree', 5, 11), ...ring('rock', 4, 4)] },
  castle: { pad: '#77736b', items: [...ring('castle tower', 4, 11), ['stone wall', -4, -10], ['stone wall', 0, -10], ['stone wall', 4, -10]] },
  temple: { items: ring('magic tree', 4, 14) },
  crystals: { pad: '#5d5670', items: [...ring('crystal', 9, 9, 1.3), ...ring('crystal', 3, 4, 2)] },
  ruins: { pad: '#6d6678', items: [...ring('stone wall', 5, 8), ...ring('rock', 6, 4, 1.4)] },
  lake: { water: true, items: [...ring('crystal', 5, 10), ...ring('giant mushroom', 3, 12)] },
  magicwood: { items: [...ring('magic tree', 8, 8, 1.4), ...ring('giant mushroom', 6, 4)] },
  island: { items: [...ring('crystal', 6, 9, 2), ...ring('rock', 8, 6, 2)] },
  downtown: { pad: '#77797f', items: [...ring('office tower', 3, 11), ...ring('street lamp', 6, 6), ['car', 3, 2, 1]] },
  flats: { items: [...ring('apartment', 4, 10), ['car', 0, 3], ['tree', 4, -2]] },
  shops: { pad: '#c4c2bc', items: [...ring('shop', 5, 9), ...ring('bench', 4, 3)] },
  park: { pad: '#5f9a4a', items: [...ring('tree', 9, 10), ...ring('bench', 4, 5)] },
  school: { items: [['school building', 0, -10], ['classroom', -9, 2, 1.57], ['bench', 4, 3], ...ring('tree', 4, 13)] },
  play: { pad: '#d9b25a', items: ring('playground', 4, 6) },
  sports: { pad: '#4f9a4a', items: [['goal post', 0, -10], ['goal post', 0, 10, 3.14], ...ring('bench', 3, 13)] },
  parking: { pad: '#3b3d43', items: [-8, -4, 0, 4, 8].flatMap((x) => [['car', x, -4], ['car', x, 5, 3.14]]) },
  industry: { pad: '#55565c', items: [...ring('stone wall', 6, 11), ['office tower', 0, -5, 0, 0.6], ['terminal', 3, 3], ['terminal', -3, 3]], stacks: true },
  plaza: { items: [] },
  spaceport: { pad: '#3a4058', items: [...ring('hover car', 5, 7, 2.5), ...ring('terminal', 4, 11)], beacon: true },
  tech: { items: [...ring('neon tower', 4, 10), ...ring('terminal', 5, 4)] },
  lab: { pad: '#2b304a', items: [['neon tower', 0, -8], ...ring('terminal', 8, 6)], beacon: true },
  farm: { pad: '#96774f', items: [...ring('hay bale', 7, 6), ...ring('fence', 8, 10), ['cottage', 0, -5]] },
  haunted: { items: ring('haunted house', 4, 10) },
  graves: { pad: '#3a3a36', items: [...Array.from({ length: 24 }, (_, i) => ['tombstone', (i % 6) * 2.2 - 5.5, Math.floor(i / 6) * 2.6 - 4]), ...ring('fence', 8, 11)] },
  deadwood: { items: [...ring('dead tree', 10, 9, 1.4), ...ring('dead tree', 6, 4), ...ring('rock', 4, 6)] },
  custom: { pad: '#8a8a90', items: [] },
};

function shape(group, geo, color, x, y, z, glow = 0) {
  const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: glow, roughness: 0.85 }));
  mesh.position.set(x, y, z);
  mesh.receiveShadow = true;
  mesh.userData.owned = true;
  group.add(mesh);
}

// Shrink away the street buildings, trees and lamps that fall inside a district.
function clear(group, places) {
  const matrix = new THREE.Matrix4(), at = new THREE.Vector3(), gone = new THREE.Matrix4().makeScale(0, 0, 0);
  group.traverse((mesh) => {
    if (!mesh.isInstancedMesh) return;
    for (let i = 0; i < mesh.count; i++) {
      mesh.getMatrixAt(i, matrix);
      at.setFromMatrixPosition(matrix);
      if (places.some((d) => Math.hypot(at.x - d.x, at.z - d.z) < 18)) mesh.setMatrixAt(i, gone);
    }
    mesh.instanceMatrix.needsUpdate = true;
  });
}

// Dressing belongs to the world group, so it leaves when the world changes.
export function dress(group, type, prompt) {
  const places = builtIn(type, prompt).slice(1);
  clear(group, places);
  for (const d of places) {
    const kit = KITS[d.kit];
    if (kit.pad) shape(group, new THREE.CylinderGeometry(13, 13, 0.06, 40), kit.pad, d.x, 0.015, d.z);
    if (kit.water) {
      shape(group, new THREE.CylinderGeometry(9, 9, 0.08, 40), '#3f86b8', d.x, 0.04, d.z, 0.15);
      shape(group, new THREE.BoxGeometry(2.4, 0.3, 9), '#8b6a44', d.x, 0.2, d.z + 6);
    }
    if (kit.stacks) for (const x of [-5, 5]) shape(group, new THREE.CylinderGeometry(0.9, 1.2, 14, 12), '#7b5348', d.x + x, 7, d.z - 7);
    if (kit.beacon) shape(group, new THREE.CylinderGeometry(0.25, 0.25, 18, 8), '#28e0ff', d.x, 9, d.z - 12, 1);
    for (const [name, dx, dz, turn = 0, size = 1] of kit.items) {
      const item = makeAsset(name);
      if (!item) continue;
      item.position.set(d.x + dx, 0, d.z + dz);
      item.rotation.y = turn;
      item.scale.setScalar(size);
      item.children.forEach((m) => { m.castShadow = false; });
      group.add(item);
    }
  }
}

/* api: { world(): {key, type, prompt}, custom(): list, saveCustom(list), current(): id, choose(district),
   viewCentre(), bring(district), renderer, scene, message(text) } */
export function createManager(api) {
  const box = document.createElement('div');
  box.innerHTML = '<div class="row"><select id="district" aria-label="Scene district"></select></div><div id="places" style="display:flex;gap:6px;overflow-x:auto;padding:4px 8px"></div><div class="row"><button id="d-new">New district</button><button id="d-name">Rename</button><button id="d-del" class="danger">Delete</button><button id="d-bring">Move item here</button></div>';
  document.querySelector('#editor .row').after(box);
  const $ = (id) => box.querySelector('#' + id);
  let thumbs = {}, thumbKey = null;
  const list = () => [...builtIn(api.world().type, api.world().prompt), ...api.custom().map((d) => ({ ...d, kit: 'custom', mine: true }))];
  const current = () => list().find((d) => d.id === api.current()) || list()[0];

  // Small preview of each district, copied from the canvas right after rendering it.
  function thumbnail(d) {
    const camera = new THREE.PerspectiveCamera(50, api.renderer.domElement.width / api.renderer.domElement.height || 1, 0.5, 250);
    camera.position.set(d.x + 14, 17, d.z + 22);
    camera.lookAt(d.x, 0, d.z);
    api.renderer.render(api.scene, camera);
    const c = document.createElement('canvas');
    c.width = 112;
    c.height = 72;
    const source = api.renderer.domElement;
    const h = Math.min(source.height, source.width / 1.55);
    c.getContext('2d').drawImage(source, (source.width - h * 1.55) / 2, (source.height - h) / 2, h * 1.55, h, 0, 0, 112, 72);
    return c.toDataURL('image/jpeg', 0.7);
  }

  function show() {
    const all = list(), active = current();
    $('district').replaceChildren(...all.map((d) => new Option('District: ' + d.name, d.id, false, d.id === active.id)));
    $('places').replaceChildren(...all.map((d) => {
      const card = document.createElement('button');
      card.dataset.place = d.id;
      card.style.cssText = 'flex:0 0 124px;padding:5px;font-size:12px;border-color:' + (d.id === active.id ? '#ffd23f' : '#50566e');
      const image = document.createElement('img');
      image.alt = '';
      image.style.cssText = 'width:112px;height:72px;display:block;background:#2b2f40';
      if (thumbs[d.id]) image.src = thumbs[d.id];
      card.append(image, d.name);
      card.onclick = () => go(d.id);
      return card;
    }));
    $('d-name').disabled = $('d-del').disabled = !active.mine;
  }
  async function go(id) {
    const d = list().find((x) => x.id === id);
    await api.choose(d);
    show();
  }
  // Redraw previews after the world changes.
  function refresh() {
    show();
    const key = api.world().key;
    if (!key || key === thumbKey) return;
    thumbKey = key;
    thumbs = {};
    setTimeout(() => {
      for (const d of list()) thumbs[d.id] = thumbnail(d);
      show();
    }, 400);
  }

  $('district').onchange = (e) => go(e.target.value);
  $('d-new').onclick = async () => {
    if (!api.world().key) return api.message('Choose a world type first.');
    const name = prompt('Name the district at the centre of your view')?.trim();
    if (!name) return;
    const at = api.viewCentre(), d = { id: 'custom:' + uid(), name, x: at.x, z: at.z };
    await api.saveCustom([...api.custom(), d]);
    thumbs[d.id] = thumbnail(d);
    await go(d.id);
  };
  $('d-name').onclick = async () => {
    const d = current();
    const name = d.mine && prompt('District name', d.name)?.trim();
    if (!name) return;
    await api.saveCustom(api.custom().map((x) => (x.id === d.id ? { ...x, name } : x)));
    show();
  };
  $('d-del').onclick = async () => {
    const d = current();
    if (!d.mine || !confirm(`Delete the district "${d.name}"? Characters and objects there are kept.`)) return;
    await api.saveCustom(api.custom().filter((x) => x.id !== d.id));
    await go(list()[0].id);
  };
  $('d-bring').onclick = () => api.bring();
  return { refresh, find: (id) => list().find((d) => d.id === id) || list()[0] };
}
