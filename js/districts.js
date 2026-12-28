// v0.4.4: large districts around the staging area. scene.html maps details.js to this file.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { makeWorld as baseWorld, makeAsset, release } from './details.js?base';
import { readPrompt, WORLDS } from './worlds.js';
export { makeAsset, release };

const STREETS = [-34, 8, 44], AVENUES = [-30, 30], END = 96, RIVER = -54;
const cache = {};
const mat = (color, glow = 0) => (cache[color + glow] ||= new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: glow, roughness: glow ? 0.5 : 0.85, flatShading: true }));
const rnd = (n) => Math.abs(Math.sin(n * 127.1) * 43758.5453) % 1;

const gable = new THREE.ExtrudeGeometry(new THREE.Shape([new THREE.Vector2(-0.5, 0), new THREE.Vector2(0.5, 0), new THREE.Vector2(0, 1)]), { depth: 1, bevelEnabled: false }).translate(0, 0, -0.5);
const GEO = { box: new THREE.BoxGeometry(1, 1, 1), cyl: new THREE.CylinderGeometry(0.5, 0.5, 1, 10), cone: new THREE.ConeGeometry(0.5, 1, 8), ball: new THREE.IcosahedronGeometry(0.5, 1), gable };

// part: [shape, colour, x, y, z, w, h, d, glow, rotationY]
const B = (c, x, y, z, w, h, d, glow = 0, ry = 0) => ['box', c, x, y, z, w, h, d, glow, ry];
const S = (shape, c, x, y, z, w, h, d, glow = 0) => [shape, c, x, y, z, w, h, d, glow, 0];

function instances(group, parts, spots, shadow = false) {
  const sets = new Map();
  const o = new THREE.Object3D();
  for (const [shape, color, x, y, z, w, h, d, glow, ry] of parts) {
    o.position.set(x, y, z);
    o.rotation.set(0, ry, 0);
    o.scale.set(w, h, d);
    o.updateMatrix();
    const source = GEO[shape];
    const g = source.index ? source.toNonIndexed() : source.clone();
    g.deleteAttribute('uv');
    g.clearGroups();
    const material = mat(color, glow);
    if (!sets.has(material)) sets.set(material, []);
    sets.get(material).push(g.applyMatrix4(o.matrix));
  }
  sets.forEach((list, material) => {
    const mesh = new THREE.InstancedMesh(mergeGeometries(list), material, spots.length);
    list.forEach((g) => g.dispose());
    spots.forEach(([x, z, ry = 0, s = 1, y = 0], i) => {
      o.position.set(x, y, z);
      o.rotation.set(0, ry, 0);
      o.scale.setScalar(s);
      o.updateMatrix();
      mesh.setMatrixAt(i, o.matrix);
    });
    mesh.userData.owned = true;
    mesh.castShadow = shadow;
    mesh.receiveShadow = true;
    group.add(mesh);
  });
}

// Window with frame, sill and mullion on a wall facing +z (or -z when back).
function window_(parts, c, x, y, z, glow) {
  const f = Math.sign(z);
  parts.push(B(c.trim, x, y, z, 0.95, 1.15, 0.12), B(c.glass, x, y, z + f * 0.05, 0.75, 0.95, 0.08, glow), B(c.trim, x, y, z + f * 0.1, 0.06, 0.95, 0.04), B(c.trim, x, y - 0.63, z + f * 0.08, 1.1, 0.12, 0.24));
}

// Four silhouettes per world style.
function building(style, k, c) {
  const p = [], wall = c.walls[k % c.walls.length], roof = c.roofs[k % c.roofs.length];
  const w = [6, 5, 7, 4.4][k], d = 5;
  const front = d / 2 + 0.04;
  const windows = (floors, width, z, from = 0, step = 1.9) => {
    const cols = Math.max(2, Math.floor(width / 1.7));
    for (let f = from; f < floors; f++) for (let i = 0; i < cols; i++) window_(p, c, (i - (cols - 1) / 2) * (width / cols), 1.5 + f * step, z, c.lit);
  };
  const door = () => p.push(B(c.trim, 0, 1.05, front, 1.3, 2.1, 0.14), B(c.door, 0, 1, front + 0.08, 1, 1.9, 0.08), B('#c9a54a', 0.3, 1, front + 0.15, 0.1, 0.1, 0.06), B(c.base, 0, 0.1, front + 0.5, 1.8, 0.2, 0.9));
  if (style === 'scifi') {
    const h = [14, 20, 11, 26][k];
    p.push(B(wall, 0, h * 0.3, 0, w, h * 0.6, d), B(wall, 0, h * 0.75, 0, w * 0.72, h * 0.3, d * 0.72), S(k % 2 ? 'cyl' : 'cone', roof, 0, h * 0.95, 0, w * 0.6, h * 0.1, d * 0.6), S('cyl', c.trim, 0, h * 1.1, 0, 0.15, h * 0.2, 0.15));
    for (let y = 2; y < h * 0.6; y += 2) p.push(B(c.glass, 0, y, 0, w + 0.1, 0.35, d + 0.1, 0.9));
    p.push(B('#28e0ff', 0, h * 0.6, 0, w + 0.5, 0.18, d + 0.5, 1), B('#ff3fd0', w / 2 + 0.1, h * 0.35, front, 0.18, h * 0.5, 0.18, 1));
    door();
  } else if (style === 'fantasy') {
    const h = [8, 12, 6, 15][k], r = w * 0.75;
    p.push(S('cyl', c.base, 0, 0.4, 0, r + 0.8, 0.8, r + 0.8), S('cyl', wall, 0, h / 2, 0, r, h, r), S('cone', roof, 0, h + 2.2, 0, r + 1.6, 4.4, r + 1.6), S('ball', c.glass, 0, h + 4.6, 0, 0.6, 0.6, 0.6, 1), S('cyl', c.trim, 0, h * 0.68, 0, r + 0.9, 0.3, r + 0.9));
    for (let y = 2.4; y < h - 0.6; y += 2.4) for (const x of [-0.9, 0.9]) window_(p, c, x, y, r / 2, 0.8);
    for (const s of [-1, 1]) p.push(S('cyl', wall, s * r * 0.65, h * 0.35, 0, r * 0.4, h * 0.7, r * 0.4), S('cone', roof, s * r * 0.65, h * 0.7 + 1, 0, r * 0.65, 2, r * 0.65));
    p.push(B(c.door, 0, 1.1, r / 2, 1.1, 2.2, 0.2));
  } else if (style === 'medieval') {
    const floors = [2, 3, 2, 4][k], h = floors * 1.9 + 0.5;
    p.push(B(c.base, 0, 0.3, 0, w + 0.3, 0.6, d + 0.3), B(wall, 0, h / 2, 0, w, h, d));
    if (k === 3) {
      p.push(S('cone', roof, 0, h + 2.4, 0, w + 2.4, 4.8, d + 1.8));
      for (let x = -1.8; x <= 1.8; x += 0.9) p.push(B(c.base, x, h + 0.25, front, 0.5, 0.5, 0.4));
    } else {
      p.push(S('gable', roof, 0, h, 0, w + 0.9, 2.8, d + 0.7), S('gable', wall, 0, h, 0, w - 0.3, 2.3, d + 0.78), B('#8b6a58', w * 0.28, h + 1.9, -1, 0.6, 2, 0.6), B(c.base, w * 0.28, h + 3, -1, 0.8, 0.2, 0.8));
      for (let i = 0; i <= floors; i++) p.push(B(c.door, 0, i * 1.9 + 0.45, front, w + 0.1, 0.18, 0.14));
      for (let x = -w / 2; x <= w / 2 + 0.01; x += w / 3) p.push(B(c.door, x, h / 2, front, 0.18, h, 0.12));
      if (k === 1) p.push(B(wall, 0, h - 0.95, 0.35, w + 0.5, 1.9, d));
    }
    windows(floors, w, k === 1 ? front + 0.35 : front, 1);
    if (k === 2) for (let i = 0; i < 7; i++) p.push(B(i % 2 ? '#e8ddc0' : '#a93a34', -2.4 + i * 0.8, 2.5, front + 0.7, 0.8, 0.14, 1.5));
    door();
  } else {
    const floors = style === 'school' ? [3, 2, 3, 4][k] : [4, 7, 3, 9][k], h = floors * 1.9 + 0.7, wide = style === 'school' ? w * 1.5 : w;
    p.push(B(wall, 0, h / 2, 0, wide, h, d), B(c.base, 0, h + 0.2, 0, wide + 0.35, 0.4, d + 0.35), B(c.trim, 0, 2.55, 0, wide + 0.2, 0.22, d + 0.2));
    windows(floors, wide, front, 1);
    windows(floors, wide, -front, 1);
    door();
    if (k % 2) for (let f = 1; f < floors; f++) {
      p.push(B(c.base, 0, f * 1.9 + 0.55, front + 0.5, wide * 0.8, 0.14, 1), B(c.door, 0, f * 1.9 + 1.25, front + 0.98, wide * 0.8, 0.08, 0.08));
      for (let x = -wide * 0.4; x <= wide * 0.4; x += wide * 0.2) p.push(B(c.door, x, f * 1.9 + 0.92, front + 0.98, 0.07, 0.7, 0.07));
    }
    else {
      for (const x of [-wide * 0.31, wide * 0.31]) p.push(B(c.glass, x, 1.25, front, wide * 0.3, 1.9, 0.1, 0.25), B(c.trim, x, 1.25, front + 0.08, 0.08, 1.9, 0.04));
      p.push(B(roof, 0, 2.55, front + 0.6, wide * 0.95, 0.16, 1.2), B(c.door, 0, 3, front + 0.1, wide * 0.6, 0.5, 0.1));
    }
    p.push(B('#7d828a', -wide * 0.25, h + 0.75, -1, 1.5, 0.8, 1.2), S('cyl', '#8a6f58', wide * 0.25, h + 1.1, 0.5, 1.4, 1.5, 1.4), S('cone', roof, wide * 0.25, h + 2.1, 0.5, 1.6, 0.6, 1.6));
  }
  return p;
}

const P = (walls, roofs, trim, glass, base, door, extra = {}) => ({ walls, roofs, trim, glass, base, door, lit: 0, ...extra });
const LOOK = {
  modern: P(['#c7785a', '#d9d3c5', '#8fa3b5', '#e0b96e', '#9b6f82'], ['#c2383d', '#2f66b0', '#2f7d5a'], '#eef0f2', '#6fa8d0', '#8b8d91', '#33404f', { road: '#3b3d43', walk: '#c4c2bc', tree: '#3f8f45', hill: '#7d9a78' }),
  school: P(['#b9624a', '#c98560', '#e2d6bd'], ['#56545c', '#7a3b32'], '#f4efe2', '#8fc3e8', '#9a958c', '#2f4f86', { road: '#55575e', walk: '#c9c4b8', tree: '#3f8f45', hill: '#6f9a62' }),
  medieval: P(['#e2d3ac', '#d8c092', '#a9a39a', '#d9b8a0'], ['#8a3f2e', '#5d4a3c', '#46566b'], '#5a3d28', '#f2cf7a', '#77736b', '#4a3022', { lit: 0.3, road: '#6f675b', walk: '#8a7a5c', tree: '#4f7f38', hill: '#6d8657' }),
  village: P(['#eadbb5', '#d3a679', '#c9c1aa'], ['#9a4b33', '#b08a3e', '#6a4a36'], '#6a482e', '#bfe0f0', '#8a867c', '#54371f', { road: '#96774f', walk: '#a98b60', tree: '#4c9440', hill: '#6fa14f' }),
  horror: P(['#45424c', '#393c40', '#4d423f'], ['#17151c', '#2a2028'], '#211d22', '#b4e85a', '#33323a', '#1c1614', { lit: 0.5, road: '#302e35', walk: '#3a3833', tree: '#2e332a', hill: '#201f28' }),
  fantasy: P(['#e5dcf0', '#cfe3d6', '#f0dfc4'], ['#7a4fc4', '#2f8f9d', '#c4417a'], '#e8c766', '#7ee7f0', '#a9a0b8', '#4a3560', { road: '#a89cc0', walk: '#8fa882', tree: '#8b5cf6', hill: '#4f7f78' }),
  scifi: P(['#242a44', '#333a58', '#1a1e33'], ['#3c4468', '#545f8c'], '#8fa0c8', '#28c8ff', '#3a4058', '#10131f', { road: '#1d2136', walk: '#343b58', tree: '#2fae9a', hill: '#171b30' }),
};
LOOK.school.lit = 0;

function districts(id, read, custom) {
  const c = LOOK[id], g = new THREE.Group();
  const style = id === 'village' || id === 'horror' ? 'medieval' : id === 'school' || id === 'fantasy' || id === 'scifi' || id === 'medieval' ? id : 'modern';
  const river = id === 'village' || id === 'fantasy' || (custom && /river|canal/.test(read.text));
  const japan = custom && /japan|tokyo|kyoto|sakura/.test(read.text);
  const one = (parts) => instances(g, parts, [[0, 0]]);
  one([B(c.walk, 0, -0.16, 0, END * 2.6, 0.2, END * 2.6)].map((b) => (id === 'modern' || id === 'scifi' ? b : B(WORLDS[id].ground, 0, -0.16, 0, END * 2.6, 0.2, END * 2.6))));

  // Road grid with kerbs, sidewalks and markings.
  const roads = [], paved = id === 'modern' || id === 'school' || id === 'scifi';
  for (const [list, vertical] of [[STREETS, false], [AVENUES, true]]) for (const at of list) {
    const along = (color, offset, width, y, len = END * 2, pos = 0, glow = 0) => roads.push(vertical ? B(color, at + offset, y, pos, width, 0.04, len, glow) : B(color, pos, y, at + offset, len, 0.04, width, glow));
    along(c.road, 0, 5, vertical ? -0.015 : -0.01);
    for (const s of [-1, 1]) {
      along(c.walk, s * 3.3, 1.5, 0.02);
      if (paved) along('#e4e2da', s * 2.55, 0.2, 0.05);
      if (id === 'scifi') along('#28e0ff', s * 2.2, 0.14, 0.06, END * 2, 0, 1);
    }
    if (paved) for (let t = -END + 2; t < END; t += 4) along(id === 'scifi' ? '#ff3fd0' : '#f2d34f', 0, 0.14, 0.03, 1.8, t, id === 'scifi' ? 1 : 0);
    if (id === 'horror') for (let i = 0; i < 70; i++) roads.push(vertical ? B('#111014', at + (rnd(i) - 0.5) * 4, 0.03, -END + i * 2.7, 0.08, 0.02, 1.6, 0, rnd(i + 3) * 3) : B('#111014', -END + i * 2.7, 0.035, at + (rnd(i) - 0.5) * 4, 1.6, 0.02, 0.08, 0, rnd(i + 3) * 3));
  }
  if (paved) for (const x of AVENUES) for (const z of STREETS) for (let i = -2; i <= 2; i++) roads.push(B('#f4f4ee', x + i, 0.045, z - 3.8, 0.55, 0.03, 2), B('#f4f4ee', x + i, 0.045, z + 3.8, 0.55, 0.03, 2));
  one(roads);

  // Individual cobbles (medieval, village) or stepping stones (fantasy) near the staging area.
  if (id === 'medieval' || id === 'village' || id === 'fantasy') {
    const spots = [];
    const lay = (at, vertical) => {
      for (let t = -46; t < 46; t += 0.62) for (let row = 0; row < 8; row++) {
        const n = spots.length, u = at - 2.2 + row * 0.62 + (rnd(n) - 0.5) * 0.12, v = t + (row % 2) * 0.31;
        if (id === 'medieval' || rnd(n + 7) > 0.6) spots.push(vertical ? [u, v, rnd(n + 1) * 0.5, 0.85 + rnd(n + 2) * 0.3] : [v, u, rnd(n + 1) * 0.5, 0.85 + rnd(n + 2) * 0.3]);
      }
    };
    lay(8, false);
    for (const x of AVENUES) lay(x, true);
    [0, 1, 2].forEach((k) => instances(g, [S('cyl', ['#8f887c', '#a39c8f', '#777064'][k], 0, 0.04, 0, 0.56, 0.08, 0.5)], spots.filter((_, i) => (i * 7) % 3 === k)));
  }

  // Buildings line every road, outside the central staging area.
  const lots = [[], [], [], []];
  let n = 0;
  for (const [list, vertical] of [[STREETS, false], [AVENUES, true]]) for (const at of list) for (const s of [-1, 1]) for (let t = -84; t <= 84; t += japan ? 8 : 10) {
    const x = vertical ? at + s * 7.5 : t, z = vertical ? t : at + s * 7.5;
    const crossing = (vertical ? STREETS : AVENUES).some((o) => Math.abs((vertical ? z : x) - o) < 8);
    if (crossing || (Math.abs(x) < 20 && Math.abs(z) < 20) || (river && Math.abs(x - RIVER) < 9) || Math.hypot(x, z - -62) < 13) continue;
    n++;
    if ((id === 'village' || id === 'horror') && rnd(n) > 0.55) continue;
    if (vertical && lots.flat().some(([a, b]) => Math.hypot(a - x, b - z) < 7)) continue;
    lots[(n * 3 + Math.floor(rnd(n) * 4)) % 4].push([x, z, vertical ? (-s * Math.PI) / 2 : s > 0 ? Math.PI : 0, 0.82 + rnd(n + 9) * 0.3]);
  }
  lots.forEach((spots, k) => instances(g, building(style, k, c), spots));

  // Landmark closing the view.
  const tall = building(style === 'modern' || style === 'school' ? 'modern' : style, 3, c);
  const clock = [B(c.walls[0], 0, 11, 0, 6, 22, 6), B(c.trim, 0, 22.4, 0, 7, 0.8, 7), S('cone', c.roofs[0], 0, 27, 0, 9, 9, 9), S('cyl', '#f6f2e4', 0, 18.5, 3.05, 3.6, 0.1, 3.6), B(c.trim, 0, 18.5, 3.2, 3.6, 3.6, 0.04), B('#f6f2e4', 0, 18.5, 3.25, 3.2, 3.2, 0.04), B('#222222', 0, 19.2, 3.32, 0.2, 1.5, 0.04), B('#222222', 0.5, 18.5, 3.32, 1.1, 0.2, 0.04), B(c.door, 0, 2, 3.05, 2.6, 4, 0.2)];
  instances(g, style === 'scifi' || style === 'fantasy' ? tall : clock, [[0, -62, 0, style === 'scifi' || style === 'fantasy' ? 1.7 : 1]]);
  if (style === 'medieval') for (const x of [-9, 9]) instances(g, building('medieval', 3, c), [[x, -64, 0, 1.3]]);

  // Trees in parks and forests, and street lamps.
  const trees = [], lamps = [];
  for (let i = 0; i < (id === 'fantasy' || id === 'village' || id === 'horror' ? 340 : 160); i++) {
    const x = (rnd(i + 11) - 0.5) * END * 2.3, z = (rnd(i + 511) - 0.5) * END * 2.3;
    if ((Math.abs(x) < 20 && Math.abs(z) < 20) || [...AVENUES].some((a) => Math.abs(x - a) < 11) || STREETS.some((a) => Math.abs(z - a) < 11) || (river && Math.abs(x - RIVER) < 6)) continue;
    trees.push([x, z, rnd(i) * 6, 0.8 + rnd(i + 2) * 0.8]);
  }
  const leaf = japan ? '#f2a7c3' : c.tree;
  instances(g, id === 'scifi' ? [S('cyl', '#3a4058', 0, 1.5, 0, 0.3, 3, 0.3), S('ball', c.tree, 0, 3.4, 0, 1.6, 1.6, 1.6, 0.7)] : id === 'horror' ? [S('cyl', '#2a211e', 0, 1.8, 0, 0.5, 3.6, 0.5), B('#2a211e', 0.7, 3, 0, 1.6, 0.16, 0.16), B('#2a211e', -0.6, 2.4, 0, 1.3, 0.14, 0.14)] : [S('cyl', '#5b3d28', 0, 1, 0, 0.5, 2, 0.5), S('ball', leaf, 0, 2.9, 0, 2.8, 2.4, 2.8), S('ball', leaf, 0.8, 2.3, 0.3, 1.7, 1.5, 1.7), S('ball', leaf, -0.6, 3.6, -0.3, 1.8, 1.6, 1.8)], trees);
  for (let t = -80; t <= 80; t += 14) for (const a of AVENUES) lamps.push([a - 3.6, t]);
  instances(g, [S('cyl', '#2e3138', 0, 1.8, 0, 0.18, 3.6, 0.18), B('#2e3138', 0.35, 3.55, 0, 0.8, 0.1, 0.1), S('ball', id === 'scifi' ? '#28e0ff' : id === 'horror' ? '#b4e85a' : '#ffe2a0', 0.75, 3.35, 0, 0.45, 0.5, 0.45, 1)], lamps);

  // Surrounding hills.
  instances(g, [S('ball', c.hill, 0, -2, 0, 46, 24, 34)], Array.from({ length: 22 }, (_, i) => [Math.sin(i * 0.2856) * 128, Math.cos(i * 0.2856) * 128, i * 0.2856, 0.8 + rnd(i) * 0.6]));

  if (river) {
    const water = [B(id === 'fantasy' ? '#4fd1e0' : '#3f86b8', RIVER, 0.01, 0, 7, 0.04, END * 2.4, id === 'fantasy' ? 0.5 : 0.05)];
    for (const s of [-1, 1]) water.push(B('#8a7a55', RIVER + s * 3.9, 0.08, 0, 0.9, 0.2, END * 2.4));
    for (const z of STREETS) {
      water.push(B('#8b6a44', RIVER, 0.3, z, 10, 0.3, 5));
      for (const s of [-1, 1]) {
        water.push(B('#6b4a2e', RIVER, 1.15, z + s * 2.4, 10, 0.15, 0.2));
        for (let x = -4.5; x <= 4.5; x += 1.5) water.push(B('#6b4a2e', RIVER + x, 0.75, z + s * 2.4, 0.2, 0.9, 0.2));
      }
    }
    one(water);
  }
  if (id === 'village') {
    const fields = [];
    for (let i = 0; i < 24; i++) fields.push(B(i % 3 ? '#c9b04a' : '#7a9a3a', 50 + i * 1.5, 0.15, -10, 0.6, 0.35, 26), B('#6e5134', 50 + i * 1.5, -0.02, -10, 1.3, 0.05, 27));
    one(fields);
  }
  if (id === 'school') {
    const sport = [B('#b8503c', -46, 0.01, -8, 22, 0.04, 30), B('#4f9a4a', -46, 0.04, -8, 16, 0.04, 24), B('#f4f4ee', -46, 0.07, -8, 16, 0.02, 0.2), B('#3f6fa8', 47, 0.02, -10, 18, 0.04, 28)];
    for (const s of [-1, 1]) sport.push(B('#f4f4ee', -46, 1.2, -8 + s * 11, 5, 0.15, 0.15), B('#d8d8d8', 47, 1.8, -10 + s * 12, 0.2, 3.6, 0.2), B('#f4f4ee', 47, 3.5, -10 + s * 12, 2, 1.3, 0.1), B('#f4f4ee', 47 + s * 6, 0.05, -10, 0.15, 0.02, 24));
    one(sport);
  }
  if (id === 'scifi') {
    const deck = [B('#2b304a', 0, 9, -46, END * 2.2, 0.6, 6), B('#28e0ff', 0, 9.5, -43.2, END * 2.2, 0.2, 0.2, 1), B('#28e0ff', 0, 9.5, -48.8, END * 2.2, 0.2, 0.2, 1)];
    for (let x = -90; x <= 90; x += 18) deck.push(B('#3a4058', x, 4.5, -46, 1.2, 9, 1.2));
    one(deck);
  }
  if (id === 'fantasy') instances(g, [S('cone', '#4fd1e0', 0, 1.4, 0, 1.2, 2.8, 1.2, 0.8), S('cone', '#c77dff', 0.8, 0.8, 0.3, 0.7, 1.6, 0.7, 0.8), S('cyl', '#3f7a44', 0, 0.1, 0, 3, 0.2, 3)], Array.from({ length: 40 }, (_, i) => [(i % 2 ? 1 : -1) * (21 + rnd(i) * 3 + (i % 5) * 16), -70 + i * 3.6, i, 0.6 + rnd(i + 4)]));
  return g;
}

export function makeWorld(type, prompt) {
  const read = { ...readPrompt(prompt), text: String(prompt || '').toLowerCase() };
  const id = type === 'custom' ? read.base : LOOK[type] ? type : 'village';
  const world = baseWorld(type, prompt);
  // The small backdrop ring is replaced by the districts.
  for (const o of [...world.group.children]) if (o.isGroup && Math.hypot(o.position.x, o.position.z) > 18) {
    release(o);
    world.group.remove(o);
  }
  world.group.add(districts(id, read, type === 'custom'));
  const dim = id === 'horror' || (type === 'custom' && read.night);
  const { update } = world;
  return {
    ...world,
    update(t) {
      update(t);
      const fog = world.group.parent?.fog;
      if (fog) { fog.near = dim ? 40 : 65; fog.far = dim ? 130 : 185; }
    },
  };
}
