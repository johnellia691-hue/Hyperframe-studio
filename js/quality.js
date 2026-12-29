// v0.4.8: skyline, street props and traffic for every world. scene.html maps locations.js to this file.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { dress as baseDress, builtIn } from './scenery.js';
export * from './scenery.js';

const GEO = { box: new THREE.BoxGeometry(1, 1, 1), cyl: new THREE.CylinderGeometry(0.5, 0.5, 1, 8), cone: new THREE.ConeGeometry(0.5, 1, 6), ball: new THREE.IcosahedronGeometry(0.5, 0) };
const mats = {};
const mat = (c, glow) => (mats[c + glow] ||= new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: glow, roughness: 0.85, flatShading: true }));
const rnd = (n) => Math.abs(Math.sin(n * 91.7) * 43758.5453) % 1;

// Static parts are merged per colour, so each colour costs one draw call.
function baker() {
  const sets = new Map(), o = new THREE.Object3D();
  return {
    add(shape, color, x, y, z, w, h, d, ry = 0, glow = 0, rz = 0) {
      o.position.set(x, y, z); o.rotation.set(0, ry, rz); o.scale.set(w, h, d); o.updateMatrix();
      const g = GEO[shape].index ? GEO[shape].toNonIndexed() : GEO[shape].clone();
      g.deleteAttribute('uv'); g.clearGroups(); g.applyMatrix4(o.matrix);
      const m = mat(color, glow);
      if (!sets.has(m)) sets.set(m, []);
      sets.get(m).push(g);
    },
    into(group) {
      sets.forEach((list, m) => {
        const mesh = new THREE.Mesh(mergeGeometries(list), m);
        list.forEach((g) => g.dispose());
        mesh.userData.owned = true;
        group.add(mesh);
      });
    },
  };
}

// Distant ring beyond the hills: a different silhouette for each world.
function skyline(b, id) {
  for (let i = 0; i < 44; i++) {
    const a = (i / 44) * Math.PI * 2, r = 112 + rnd(i) * 10, x = Math.sin(a) * r, z = Math.cos(a) * r, h = 14 + rnd(i + 3) * 26;
    if (id === 'modern' || id === 'school') {
      const tall = id === 'school' ? h * 0.5 : h, c = ['#7d93ad', '#a9a4a0', '#8a6f78'][i % 3];
      b.add('box', c, x, tall / 2, z, 7 + rnd(i + 5) * 4, tall, 6, a);
      if (i % 3 === 0) b.add('box', c, x, tall + 3, z, 3.5, 6, 3.5, a);
    } else if (id === 'scifi') {
      b.add(i % 2 ? 'cyl' : 'cone', ['#3c4468', '#545f8c'][i % 2], x, h * 0.8, z, 6, h * 1.6, 6);
      b.add('cyl', i % 3 ? '#28e0ff' : '#ff3fd0', x, h, z, 8, 0.5, 8, 0, 1);
    } else if (id === 'medieval') {
      b.add('box', '#807c74', Math.sin(a) * 106, 9, Math.cos(a) * 106, 16, 7, 2, a);
      if (i % 4 === 0) { b.add('cyl', '#8d8a84', x, 11, z, 6, 22, 6); b.add('cone', '#7a2f2a', x, 25, z, 8, 7, 8); }
    } else if (id === 'fantasy') {
      const y = 18 + rnd(i + 8) * 16;
      if (i % 3) continue;
      b.add('cone', '#6a5f7e', x, y - 5, z, 12, 10, 12, 0, 0, Math.PI);
      b.add('cyl', '#4f9a78', x, y + 0.4, z, 12, 1, 12);
      b.add('cyl', '#d9d0ee', x, y + 4, z, 1.4, 7, 1.4);
      if (i % 2 === 0) b.add('box', '#7fe3ff', x * 0.95, y / 2, z * 0.95, 2, y, 0.4, a, 0.7);
    } else if (id === 'horror') {
      if (i % 3 === 0) { b.add('box', '#3a363f', x, h * 0.3, z, 8, h * 0.6, 6, a); b.add('cyl', '#4d3b36', x + 3, h * 0.6, z, 1.6, h * 1.2, 1.6); }
      else { b.add('cyl', '#3a2f2b', x, 8, z, 0.9, 16, 0.9); b.add('box', '#3a2f2b', x, 13, z, 6, 0.4, 0.4, a, 0, 0.4); }
    } else {
      b.add('cone', ['#4c7f45', '#5f9250'][i % 2], x, h * 0.4, z, 14, h * 0.8, 14);
      if (i % 9 === 0) { b.add('cyl', '#c9b48a', x * 0.95, 10, z * 0.95, 4, 20, 4); for (const t of [0.785, -0.785]) b.add('box', '#efe6d0', x * 0.92, 19, z * 0.92, 1.2, 15, 0.3, a, 0, t); }
    }
  }
}

// Props on the free side of both avenue sidewalks.
function street(b, id) {
  let n = 0;
  for (const ax of [-30, 30]) for (let z = -76; z <= 76; z += 19) {
    const x = ax + 3.7, k = n++ % 3;
    if (Math.abs(z + 34) < 7 || Math.abs(z - 8) < 7 || Math.abs(z - 44) < 7) continue;
    if (id === 'modern' || id === 'school') {
      if (k === 0) { // bus stop
        b.add('box', '#2f66b0', x + 0.3, 2.6, z, 1.6, 0.15, 3.4);
        for (const s of [-1.5, 1.5]) b.add('box', '#555a63', x + 0.9, 1.3, z + s, 0.12, 2.6, 0.12);
        b.add('box', '#9cc4e4', x + 0.95, 1.5, z, 0.08, 1.6, 3);
      } else if (k === 1) { // billboard
        b.add('box', '#555a63', x + 0.6, 2, z, 0.2, 4, 0.2);
        b.add('box', ['#e0b53e', '#c2383d', '#2f7d5a'][n % 3], x + 0.6, 4.8, z, 0.2, 2, 3.6, 0, 0.3);
      } else { b.add('cyl', '#3f6f4a', x, 0.55, z, 0.7, 1.1, 0.7); b.add('cyl', '#c2383d', x, 0.45, z + 2, 0.35, 0.9, 0.35); }
    } else if (id === 'scifi') {
      b.add('cyl', '#3a4058', x + 0.4, 1.6, z, 0.25, 3.2, 0.25);
      b.add('box', ['#28e0ff', '#ff3fd0', '#9dff5a'][k], x + 0.4, 4.2, z, 0.08, 1.8, 2.8, 0, 0.9);
      if (k === 0) { b.add('cyl', '#545f8c', x, 0.5, z + 4, 1.4, 1, 1.4); b.add('ball', '#28e0ff', x, 1.7, z + 4, 1.1, 1.1, 1.1, 0, 1); }
    } else if (id === 'medieval' || id === 'village') {
      if (k === 0) { // cart
        b.add('box', '#8a5a33', x, 0.9, z, 1.3, 0.6, 2.2);
        for (const s of [-0.75, 0.75]) b.add('cyl', '#4a3022', x + s, 0.55, z, 1, 0.18, 1, 0, 0, Math.PI / 2);
      } else for (let j = 0; j < 3; j++) b.add('cyl', '#8a5a33', x + (j % 2) * 0.6, 0.55, z + j * 0.7, 0.65, 1.1, 0.65);
    } else if (id === 'horror') {
      if (k === 0) { // wrecked car
        b.add('box', '#6a4638', x, 0.5, z, 1.5, 0.55, 3, 0.4, 0, 0.12);
        b.add('box', '#4a4c55', x, 1, z, 1.3, 0.5, 1.5, 0.4, 0, 0.12);
      } else for (let j = 0; j < 4; j++) b.add('box', '#5a4a3c', x + rnd(n + j), 0.5, z + j * 0.8, 0.15, 1.1, 0.12, j, 0, (rnd(j + n) - 0.5) * 1.4);
    } else {
      b.add('cone', '#4fd1e0', x, 0.9, z, 0.6, 1.8, 0.6, 0, 0.7);
      b.add('box', '#a79fbc', x + 0.5, 1.4, z + 2, 0.7, 2.8, 0.7, 0.5, 0, 0.08);
    }
  }
}

function animals(b, d) {
  for (let i = 0; i < 9; i++) {
    const x = d.x - 8 + (i % 3) * 7 + rnd(i) * 2, z = d.z + 3 + Math.floor(i / 3) * 2.6, cow = i % 2;
    const c = cow ? '#efe9dc' : '#c98d8a';
    b.add('box', c, x, 0.8, z, 1.5, 0.8, 0.8);
    b.add('box', cow ? '#3b332e' : c, x + 0.95, 1.15, z, 0.55, 0.55, 0.55);
    for (const lx of [-0.55, 0.55]) for (const lz of [-0.28, 0.28]) b.add('box', '#3b332e', x + lx, 0.2, z + lz, 0.18, 0.4, 0.18);
  }
}

// Six vehicles share two geometries. Position follows the clock, so nothing accumulates.
const HULL = new THREE.BoxGeometry(1.6, 0.6, 3.2), CAB = new THREE.BoxGeometry(1.4, 0.55, 1.6);
function traffic(group, flying) {
  for (let i = 0; i < 6; i++) {
    const car = new THREE.Group(), dir = i % 2 ? 1 : -1;
    const hull = new THREE.Mesh(HULL, mat(['#c9343a', '#2f66b0', '#e0b53e'][i % 3], flying ? 0.35 : 0));
    const cab = new THREE.Mesh(CAB, mat(flying ? '#28e0ff' : '#9ec9e8', flying ? 0.8 : 0));
    hull.position.y = 0.65; cab.position.y = 1.2;
    car.add(hull, cab);
    const x = (i < 3 ? -30 : 30) + dir * 1.2, y = flying ? 14 + i * 1.8 : 0;
    const move = () => {
      const t = performance.now() / 1000 * (flying ? 14 : 7);
      car.position.set(x, y, dir * (((t + i * 61) % 190) - 95));
    };
    move();
    hull.frustumCulled = false;
    hull.onBeforeRender = move;
    group.add(car);
  }
}

export function dress(group, type, prompt) {
  baseDress(group, type, prompt);
  const places = builtIn(type, prompt), id = places[0].id.split(':')[0];
  const extra = new THREE.Group(), b = baker();
  skyline(b, id);
  street(b, id);
  const farm = places.find((d) => d.kit === 'farm');
  if (farm) animals(b, farm);
  b.into(extra);
  if (id === 'modern' || id === 'school' || id === 'scifi') traffic(extra, id === 'scifi');
  group.add(extra);
}
