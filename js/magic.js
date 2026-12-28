// World dressing on top of districts.js: magical scenery for fantasy, street life elsewhere.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { makeWorld as districtsWorld, makeAsset, release } from './districts.js';
import { readPrompt, WORLDS } from './worlds.js';
export { makeAsset, release };

const rnd = (n) => Math.abs(Math.sin(n * 91.7) * 43758.5453) % 1;
const cache = {};
const mat = (color, glow = 0, opacity = 1) => (cache[color + glow + opacity] ||= new THREE.MeshStandardMaterial({
  color, emissive: color, emissiveIntensity: glow, roughness: glow ? 0.25 : 0.9, metalness: glow ? 0.2 : 0,
  flatShading: true, transparent: opacity < 1, opacity, side: opacity < 1 ? THREE.DoubleSide : THREE.FrontSide,
}));

function place(geo, x, y, z, sx = 1, sy = 1, sz = 1, rz = 0, ry = 0, rx = 0) {
  const g = geo.index ? geo.toNonIndexed() : geo;
  if (g !== geo) geo.dispose();
  g.deleteAttribute('uv');
  return g.scale(sx, sy, sz).applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz))).translate(x, y, z);
}
function merged(parent, list, material) {
  const mesh = new THREE.Mesh(mergeGeometries(list), material);
  list.forEach((g) => g.dispose());
  mesh.userData.owned = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}
// An irregular, faceted shard with a pointed top and bottom.
function shard(seed, radius, height) {
  const points = [new THREE.Vector2(0.001, -height * 0.35), new THREE.Vector2(radius, -height * 0.1), new THREE.Vector2(radius * 0.8, height * 0.3), new THREE.Vector2(0.001, height * 0.65)];
  const geo = new THREE.LatheGeometry(points, 5 + (seed % 3));
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const k = 1 + (rnd(seed + Math.round(p.getX(i) * 50) + Math.round(p.getZ(i) * 90)) - 0.5) * 0.45;
    p.setXYZ(i, p.getX(i) * k, p.getY(i), p.getZ(i) * k);
  }
  geo.computeVertexNormals();
  return geo;
}

function fantasy(group) {
  const colors = ['#9b5cff', '#3d7bff', '#2ee6e0', '#ffc94d'];
  const floating = [], sparks = [], sparkColors = [];
  // Near ones hang over the open staging area; far ones float above the rooftops.
  const sites = [[-13, -16, 6], [-4, -18, 8], [9, -17, 6], [16, -7, 6], [-17, 3, 7], [30, -18, 14], [-30, -12, 13], [-40, -48, 28], [28, -60, 30], [0, -86, 34], [-70, -30, 26], [62, -14, 24], [52, 34, 22], [-18, 34, 20]];
  sites.forEach(([x, z, y], i) => {
    const color = colors[i % 4], size = 1.2 + rnd(i) * 1.5, formation = new THREE.Group();
    const shards = [place(shard(i, size * 0.55, size * 3), 0, 0, 0)];
    for (let k = 0; k < 5; k++) {
      const a = k * 1.256 + i;
      shards.push(place(shard(i + k + 1, size * 0.25, size * (0.9 + rnd(k + i))), Math.cos(a) * size * 0.9, -size * 0.5 + rnd(k) * size, Math.sin(a) * size * 0.9, 1, 1, 1, Math.cos(a) * -0.4, 0, Math.sin(a) * 0.4));
    }
    merged(formation, shards, mat(color, 0.55));
    merged(formation, [place(new THREE.DodecahedronGeometry(size * 0.9), 0, -size * 2.1, 0, 1.2, 0.55, 1.1)], mat('#5d5670'));
    formation.position.set(x, y, z);
    group.add(formation);
    floating.push([formation, y, i, 0.12]);
    if (i % 2 === 0) for (let k = 0; k < 40; k++) {
      const a = rnd(k + i * 40) * 6.28, r = size * (1 + rnd(k + 3) * 1.6);
      sparks.push(x + Math.cos(a) * r, y + (rnd(k + 9) - 0.5) * size * 4, z + Math.sin(a) * r);
      sparkColors.push(...new THREE.Color(color).toArray());
    }
  });
  // Broken floating monuments with glowing runes.
  [[-15, -7, 0.6], [15, -13, 1.2], [6, -18, 2]].forEach(([x, z, y], i) => {
    const monument = new THREE.Group();
    merged(monument, [place(new THREE.CylinderGeometry(1.1, 1.4, 4, 4), 0, 2, 0), place(new THREE.CylinderGeometry(0.8, 1.05, 2.6, 4), 0.3, 5.9, 0, 1, 1, 1, 0.12), place(new THREE.ConeGeometry(0.85, 1.8, 4), 0.7, 8.9, 0, 1, 1, 1, 0.22), ...[0, 1, 2, 3, 4].map((k) => place(new THREE.DodecahedronGeometry(0.35), Math.cos(k * 2) * 1.8, 3.8 + k * 0.5, Math.sin(k * 2) * 1.8))], mat('#8d85a3'));
    merged(monument, [1, 2, 3].map((k) => place(new THREE.OctahedronGeometry(0.3), 0, k * 0.95, 1, 1, 1.6, 0.25)), mat(colors[(i + 2) % 4], 1));
    monument.position.set(x, y, z);
    group.add(monument);
    floating.push([monument, y, i + 7, 0]);
  });
  // Ruins, rune circles and lanterns around the staging area.
  const stone = [], runes = [], stems = [], blooms = [[], []];
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * 6.283, x = Math.sin(a) * 19.5, z = Math.cos(a) * 19.5;
    if (Math.abs(z - 8) < 4) continue;
    const h = 1.2 + rnd(i) * 3.4;
    stone.push(place(new THREE.CylinderGeometry(0.45, 0.55, h, 8), x, h / 2, z), place(new THREE.BoxGeometry(1.4, 0.35, 1.4), x, 0.18, z));
    if (h > 3) stone.push(place(new THREE.BoxGeometry(1.3, 0.4, 1.3), x, h + 0.2, z));
  }
  for (const [x, z, ry] of [[-21, -6, 1.3], [12, -22, 0], [21, 16, -1]]) {
    for (const s of [-2.2, 2.2]) stone.push(place(new THREE.BoxGeometry(0.9, 5, 0.9), x + Math.cos(ry) * s, 2.5, z - Math.sin(ry) * s));
    stone.push(place(new THREE.TorusGeometry(2.2, 0.4, 5, 12, Math.PI), x, 5, z, 1, 1, 1, 0, ry));
    runes.push(place(new THREE.OctahedronGeometry(0.45), x, 7.6, z, 1, 1.6, 1));
  }
  for (const r of [5, 8.5, 12]) runes.push(place(new THREE.RingGeometry(r, r + 0.09, 64), 0, 0.03, -3, 1, 1, 1, 0, 0, -Math.PI / 2));
  for (let i = 0; i < 24; i++) runes.push(place(new THREE.PlaneGeometry(0.25, 0.8), Math.sin(i * 0.2618) * 10.2, 0.035, Math.cos(i * 0.2618) * 10.2 - 3, 1, 1, 1, 0, i * 0.2618, -Math.PI / 2));
  for (let i = 0; i < 130; i++) {
    const a = i * 2.39996, r = 13 + rnd(i) * 17, x = Math.sin(a) * r, z = Math.cos(a) * r;
    if (Math.abs(z - 8) < 4 || Math.abs(Math.abs(x) - 30) < 4) continue;
    const h = 0.35 + rnd(i + 2) * 0.8;
    stems.push(place(new THREE.CylinderGeometry(0.04, 0.08, h, 5), x, h / 2, z));
    blooms[i % 2].push(place(new THREE.SphereGeometry(0.2, 7, 4, 0, 6.3, 0, 1.6), x, h, z, 1 + rnd(i), 0.8, 1 + rnd(i)));
  }
  merged(group, stone, mat('#a79fbc'));
  merged(group, runes, mat('#7ee7f0', 1));
  merged(group, stems, mat('#3f8a66'));
  merged(group, blooms[0], mat('#ff6fd8', 0.8));
  merged(group, blooms[1], mat('#5ff0c0', 0.8));
  // A floating island with a waterfall.
  const island = new THREE.Group();
  merged(island, [place(new THREE.ConeGeometry(9, 10, 9), 0, -5, 0, 1, 1, 1, Math.PI), place(new THREE.DodecahedronGeometry(3), 4, -5, 2)], mat('#6a5f7e'));
  merged(island, [place(new THREE.CylinderGeometry(9.2, 9, 1, 9), 0, 0.4, 0)], mat('#4f9a78'));
  merged(island, [place(new THREE.CylinderGeometry(0.7, 0.9, 6, 8), -3, 3.5, -2), place(new THREE.ConeGeometry(2, 4, 8), -3, 8, -2)], mat('#d9d0ee'));
  island.position.set(-30, 17, -62);
  group.add(island);
  const water = [], fall = place(new THREE.PlaneGeometry(2.6, 17), -30, 8.5, -52.8);
  merged(group, [fall, place(new THREE.CircleGeometry(5, 24), -30, 0.05, -51, 1, 1, 1, 0, 0, -Math.PI / 2)], mat('#5fdcff', 0.7, 0.7));
  for (let i = 0; i < 90; i++) water.push(-31.2 + rnd(i) * 2.4, rnd(i + 5) * 17, -52.6);
  const points = (positions, size, colors2) => {
    const geo = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    if (colors2) geo.setAttribute('color', new THREE.Float32BufferAttribute(colors2, 3));
    const p = new THREE.Points(geo, new THREE.PointsMaterial({ size, vertexColors: !!colors2, color: colors2 ? 0xffffff : 0xe8fbff, transparent: true, opacity: 0.9, depthWrite: false, blending: THREE.AdditiveBlending }));
    p.userData.owned = true;
    group.add(p);
    return p;
  };
  const magic = points(sparks, 0.24, sparkColors), spray = points(water, 0.3);
  return (t) => {
    for (const [o, y, i, spin] of floating) {
      o.position.y = y + Math.sin(t * 0.7 + i) * 0.45;
      o.rotation.y = t * spin + i;
    }
    magic.position.y = Math.sin(t * 0.9) * 0.4;
    spray.position.y = -((t * 6) % 3);
  };
}

// Vehicles and street furniture reused from the asset library, placed out in the districts.
function streetLife(group, id) {
  const along = (name, spots) => spots.forEach(([x, z, ry = 0, s = 1]) => {
    const item = makeAsset(name);
    item.position.set(x, 0, z);
    item.rotation.y = ry;
    item.scale.setScalar(s);
    item.children.forEach((m) => { m.castShadow = false; });
    group.add(item);
  });
  const E = Math.PI / 2;
  if (id === 'modern') {
    along('car', [[-31.2, -18], [28.8, 20], [-28.8, 28], [-24, -35.2, E], [22, -32.8, E], [46, 9.2, E]]);
    along('bench', [[-26, -12, E], [26, -4, -E], [-26, 22, E], [12, -29.5]]);
  } else if (id === 'medieval') {
    along('market stall', [[-25, -14, E], [-25, -8, E], [25, -12, -E], [25, -5, -E], [10, -29.5], [-9, -29.5]]);
    along('hay bale', [[25, 20], [26.5, 21], [-24, 24]]);
  } else if (id === 'village') {
    along('fence', [[-24, -18, E], [-24, -15, E], [-24, -12, E], [-24, -9, E], [24, 16, E], [24, 19, E]]);
    along('hay bale', [[25, -14], [26, -12], [25, -9]]);
  } else if (id === 'school') along('bench', [[-25, -10, E], [-25, -4, E], [25, -10, -E], [25, -4, -E], [-8, -29.5], [8, -29.5]]);
  else if (id === 'horror') {
    along('tombstone', Array.from({ length: 18 }, (_, i) => [21 + (i % 4) * 1.6, -24 + Math.floor(i / 4) * 2.4, rnd(i) * 0.4 - 0.2]));
    along('dead tree', [[-22, -20, 1], [-24, -4, 2, 1.3], [-22, 22, 3], [22, 24, 4, 1.4]]);
    along('fence', [[20, -27, 0], [23, -27, 0.1], [27, -27, -0.15]]);
  }
  if (id !== 'scifi') return null;
  // Holographic signs and flying vehicles.
  const signs = [], cars = [];
  for (let i = 0; i < 8; i++) signs.push(place(new THREE.PlaneGeometry(3.6, 2), (i % 2 ? 1 : -1) * 25, 5 + (i % 3) * 2, -28 + i * 8, 1, 1, 1, 0, i % 2 ? -E : E));
  merged(group, signs, mat('#28e0ff', 1, 0.35));
  for (let i = 0; i < 5; i++) {
    const car = makeAsset('hover car');
    group.add(car);
    cars.push(car);
  }
  return (t) => cars.forEach((car, i) => {
    const x = ((t * (7 + i) + i * 37) % 180) - 90;
    car.position.set(i % 2 ? x : -x, 11 + i * 1.3, [-34, 8, 44][i % 3]);
    car.rotation.y = i % 2 ? E : -E;
  });
}

export function makeWorld(type, prompt) {
  const id = type === 'custom' ? readPrompt(prompt).base : WORLDS[type] ? type : 'village';
  const world = districtsWorld(type, prompt);
  const extra = new THREE.Group();
  const animate = id === 'fantasy' ? fantasy(extra) : streetLife(extra, id);
  world.group.add(extra);
  const { update } = world;
  return {
    ...world,
    sky: id === 'fantasy' ? '#7d68b8' : world.sky,
    update(t) {
      update(t);
      animate?.(t);
    },
  };
}
