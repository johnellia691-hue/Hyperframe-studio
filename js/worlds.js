// Procedural worlds built from a few shared shapes.
import * as THREE from 'three';

const GEO = { box: new THREE.BoxGeometry(1, 1, 1), cyl: new THREE.CylinderGeometry(0.5, 0.5, 1, 12), cone: new THREE.ConeGeometry(0.5, 1, 8), ball: new THREE.IcosahedronGeometry(0.5, 1) };
const mats = {};
const mat = (c, glow = 0) => (mats[c + '|' + glow] ||= new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: glow, roughness: 0.85, flatShading: true }));

// part: [shape, colour, x, y, z, width, height, depth, glow]
function build(parts) {
  const g = new THREE.Group();
  for (const [shape, color, x, y, z, w, h, d, glow] of parts) {
    const m = new THREE.Mesh(GEO[shape], mat(color, glow));
    m.position.set(x, y, z);
    m.scale.set(w, h, d);
    m.castShadow = m.receiveShadow = true;
    g.add(m);
  }
  return g;
}
const B = (c, x, y, z, w, h, d, glow) => ['box', c, x, y, z, w, h, d, glow];
const windows = (c, w, rows, cols, z, glow = 0) => Array.from({ length: rows * cols }, (_, i) =>
  B(c, ((i % cols) - (cols - 1) / 2) * (w / cols), 1.2 + Math.floor(i / cols) * 1.5, z, (w / cols) * 0.55, 0.8, 0.08, glow));
const block = (wall, glass, w, h, rows, cols, glow) => [B(wall, 0, h / 2, 0, w, h, 3), ...windows(glass, w, rows, cols, 1.52, glow), B('#3b3b40', 0, h + 0.1, 0, w + 0.3, 0.2, 3.3)];
const house = (wall, roof) => [B(wall, 0, 1.2, 0, 3, 2.4, 2.6), ['cone', roof, 0, 3.1, 0, 4.4, 1.5, 4], B('#4a3022', 0, 0.7, 1.32, 0.7, 1.4, 0.08), B('#ffe3a0', 0.95, 1.4, 1.32, 0.6, 0.6, 0.08, 0.3)];
const tree = (leaf, shape = 'ball') => [['cyl', '#5b3d28', 0, 0.9, 0, 0.45, 1.8, 0.45], [shape, leaf, 0, 2.6, 0, 2.2, 2.3, 2.2]];
const desk = (x, z) => [B('#b98a55', x, 0.95, z, 1.2, 0.1, 0.8), B('#555a63', x, 0.47, z, 1, 0.9, 0.06), B('#3566a8', x, 0.55, z + 0.8, 0.6, 0.1, 0.6), B('#3566a8', x, 0.95, z + 1.08, 0.6, 0.8, 0.08)];

const ASSETS = {
  'school building': () => block('#c9785a', '#bfe3ff', 9, 5.5, 3, 6),
  classroom: () => [B('#c8ad83', 0, 0.02, 0, 8, 0.04, 7), B('#e9e2cf', 0, 1.7, -3.5, 8, 3.4, 0.2), B('#e9e2cf', -4, 1.7, 0, 0.2, 3.4, 7), B('#24453a', 0, 1.9, -3.37, 3.8, 1.5, 0.06), B('#bfe3ff', -3.88, 2, -1.5, 0.06, 1.2, 1.6), B('#bfe3ff', -3.88, 2, 1.5, 0.06, 1.2, 1.6), ...[-2.4, 0, 2.4].flatMap((x) => [...desk(x, -0.8), ...desk(x, 1.4)])],
  corridor: () => [B('#d8d2c2', 0, 0.02, 0, 3.2, 0.04, 9), B('#e9e2cf', -1.7, 1.6, 0, 0.2, 3.2, 9), ...Array.from({ length: 10 }, (_, i) => B(i % 2 ? '#3e6f9e' : '#346089', -1.35, 1.1, i * 0.8 - 3.6, 0.5, 2.2, 0.74))],
  desk: () => desk(0, 0),
  'goal post': () => [B('#f2f2f2', -1.6, 1, 0, 0.14, 2, 0.14), B('#f2f2f2', 1.6, 1, 0, 0.14, 2, 0.14), B('#f2f2f2', 0, 2, 0, 3.34, 0.14, 0.14)],
  bench: () => [B('#8a5a33', 0, 0.55, 0, 2, 0.12, 0.6), B('#8a5a33', 0, 1, -0.3, 2, 0.5, 0.1), B('#333333', -0.8, 0.27, 0, 0.12, 0.55, 0.5), B('#333333', 0.8, 0.27, 0, 0.12, 0.55, 0.5)],
  apartment: () => block('#b7b0a6', '#9cc4e4', 5, 8, 5, 3),
  shop: () => [...block('#e0c9a0', '#bfe3ff', 4, 3, 1, 3), B('#c2383d', 0, 2.3, 1.9, 4.2, 0.15, 0.9)],
  'office tower': () => block('#56606e', '#a8d4f5', 4.5, 12, 7, 4),
  car: () => [B('#c9343a', 0, 0.65, 0, 1.5, 0.55, 3), B('#9ec9e8', 0, 1.15, -0.2, 1.35, 0.5, 1.5), ...[-1, 1].flatMap((x) => [-1, 1].map((z) => B('#17171a', x * 0.75, 0.33, z, 0.25, 0.65, 0.65)))],
  'street lamp': () => [['cyl', '#2e3138', 0, 1.8, 0, 0.14, 3.6, 0.14], ['ball', '#ffe6a3', 0, 3.7, 0, 0.45, 0.45, 0.45, 1]],
  road: () => [B('#3a3c42', 0, 0.01, 0, 4, 0.02, 12), ...[-4, -1.3, 1.3, 4].map((z) => B('#e8d25a', 0, 0.03, z, 0.14, 0.02, 1.2))],
  tree: () => tree('#3f8f45'),
  pine: () => tree('#2c6b45', 'cone'),
  rock: () => [['ball', '#7d7f86', 0, 0.4, 0, 1.5, 0.9, 1.2]],
  fence: () => [B('#9a7449', 0, 0.75, 0, 3, 0.12, 0.1), B('#9a7449', 0, 0.4, 0, 3, 0.12, 0.1), ...[-1.4, -0.7, 0, 0.7, 1.4].map((x) => B('#86633d', x, 0.5, 0, 0.14, 1, 0.14))],
  cottage: () => house('#d9c7a0', '#8a4a30'),
  'castle tower': () => [['cyl', '#8d8a84', 0, 3.5, 0, 3.2, 7, 3.2], ['cone', '#7a2f2a', 0, 8.2, 0, 4, 2.6, 4], B('#2a241f', 0, 0.9, 1.6, 1, 1.8, 0.15)],
  'stone wall': () => [B('#807c74', 0, 1.2, 0, 4, 2.4, 0.7), ...[-1.5, -0.5, 0.5, 1.5].map((x) => B('#8d8981', x, 2.65, 0, 0.55, 0.5, 0.75))],
  'market stall': () => [B('#8a5a33', 0, 0.8, 0, 2.2, 0.2, 1.1), B('#8a5a33', -1, 1.2, 0, 0.12, 2.4, 0.12), B('#8a5a33', 1, 1.2, 0, 0.12, 2.4, 0.12), B('#b8403a', 0, 2.5, 0, 2.6, 0.2, 1.5), ['ball', '#e58a2b', -0.5, 1.05, 0, 0.4, 0.4, 0.4], ['ball', '#69a83c', 0.4, 1.05, 0, 0.4, 0.4, 0.4]],
  well: () => [['cyl', '#83807a', 0, 0.45, 0, 1.6, 0.9, 1.6], B('#6b4a2e', -0.75, 1.4, 0, 0.12, 1.9, 0.12), B('#6b4a2e', 0.75, 1.4, 0, 0.12, 1.9, 0.12), ['cone', '#7a3b2c', 0, 2.6, 0, 2.2, 0.7, 2.2]],
  'magic tree': () => [...tree('#8b5cf6'), ['ball', '#f0abfc', 0.9, 2.2, 0.6, 0.35, 0.35, 0.35, 1]],
  crystal: () => [['cone', '#4fd1e0', 0, 1, 0, 0.9, 2, 0.9, 0.6], ['cone', '#7ee7f0', 0.6, 0.6, 0.2, 0.5, 1.2, 0.5, 0.6]],
  'giant mushroom': () => [['cyl', '#e8dcc4', 0, 0.9, 0, 0.7, 1.8, 0.7], ['cone', '#c4417a', 0, 2.3, 0, 2.8, 1.2, 2.8, 0.2]],
  temple: () => [B('#b9b29a', 0, 0.25, 0, 8, 0.5, 5), B('#b9b29a', 0, 4.4, 0, 8, 0.6, 5), ...[-3, -1, 1, 3].map((x) => ['cyl', '#cfc8ae', x, 2.4, 1.8, 0.7, 3.8, 0.7])],
  'neon tower': () => [B('#1b1f33', 0, 6, 0, 3.4, 12, 3.4), ...[2, 4.5, 7, 9.5].map((y, i) => B(i % 2 ? '#ff3fd0' : '#28e0ff', 0, y, 0, 3.55, 0.18, 3.55, 1))],
  'hover car': () => [B('#8ea0c0', 0, 1.1, 0, 1.5, 0.45, 2.8), ['ball', '#28e0ff', 0, 1.45, 0, 1.2, 0.7, 1.4, 0.3], B('#28e0ff', 0, 0.82, 0, 1.2, 0.08, 2.2, 1)],
  terminal: () => [B('#2b3047', 0, 0.7, 0, 0.9, 1.4, 0.5), B('#28e0ff', 0, 1.6, 0.1, 1.2, 0.8, 0.08, 0.9)],
  'dead tree': () => [['cyl', '#2e2623', 0, 1.4, 0, 0.4, 2.8, 0.4], B('#2e2623', 0.55, 2.3, 0, 1.3, 0.14, 0.14), B('#2e2623', -0.45, 2.7, 0, 1, 0.12, 0.12)],
  tombstone: () => [B('#6d7078', 0, 0.55, 0, 0.9, 1.1, 0.22), B('#54574f', 0, 0.06, 0.5, 1, 0.12, 1)],
  'haunted house': () => [...house('#3c3a44', '#1c1a22'), B('#9be04a', -0.9, 1.5, 1.34, 0.6, 0.6, 0.08, 1)],
  'hay bale': () => [['cyl', '#d1ad45', 0, 0.5, 0, 1.2, 1, 1.2]],
};

const W = (label, sky, ground, sun, assets, backdrop, starter) => ({ label, sky, ground, sun, assets: assets.split(','), backdrop: backdrop.split(','), starter });
export const WORLDS = {
  modern: W('Modern city', '#a9c8e8', '#8b8d91', 2.4, 'apartment,shop,office tower,car,street lamp,road,bench,tree,fence', 'office tower,apartment,shop', [['road', 5, 0], ['shop', -5, -6], ['apartment', 1, -8], ['street lamp', 2.5, -2], ['car', 5, -2]]),
  school: W('School / University', '#b7d9f5', '#7fa06a', 2.6, 'school building,classroom,corridor,desk,goal post,bench,tree,fence,road,street lamp,car', 'school building,tree,tree', [['school building', 0, -11], ['classroom', -8, -2], ['goal post', 7, -3], ['bench', 4, 1], ['tree', 6, -7]]),
  medieval: W('Medieval kingdom / town', '#c8d3e0', '#8a7a5c', 2.2, 'castle tower,stone wall,cottage,market stall,well,fence,tree,rock,hay bale', 'castle tower,cottage,cottage', [['castle tower', -6, -9], ['stone wall', -2, -9], ['cottage', 5, -6], ['market stall', -5, -2], ['well', 4, 0]]),
  fantasy: W('Fantasy world', '#8f7ac7', '#3f7a5c', 2, 'magic tree,crystal,giant mushroom,temple,rock,tree,pine', 'magic tree,pine,giant mushroom', [['temple', 0, -9], ['magic tree', -5, -3], ['crystal', 4, -2], ['giant mushroom', 6, -5]]),
  scifi: W('Futuristic / Sci-fi city', '#101735', '#252a40', 1.2, 'neon tower,hover car,terminal,road,bench', 'neon tower', [['neon tower', -6, -8], ['neon tower', 6, -10], ['hover car', 4, -2], ['terminal', -3, -1]]),
  village: W('Village / Countryside', '#bfe0f5', '#7cab52', 2.6, 'cottage,well,hay bale,fence,tree,pine,rock,market stall', 'tree,pine,cottage', [['cottage', -5, -6], ['cottage', 5, -7], ['fence', -3, -2], ['hay bale', 4, -1], ['well', 0, -5]]),
  horror: W('Horror / Dark world', '#14121c', '#2c2b30', 0.7, 'haunted house,dead tree,tombstone,fence,rock,street lamp', 'dead tree,dead tree,haunted house', [['haunted house', 0, -8], ['dead tree', -4, -3], ['tombstone', 3, -2], ['tombstone', 4.5, -3]]),
  custom: W('Custom world', '#a9c8e8', '#888888', 2.2, Object.keys(ASSETS).join(), 'tree', []),
};

// Keyword matching, not AI: pick a base world, extra objects and weather from a description.
export function readPrompt(text = '') {
  const has = (re) => re.test(text.toLowerCase());
  const base = [['school', /school|universit|classroom/], ['scifi', /futur|sci-?fi|cyber|space|neon/], ['horror', /horror|haunted|graveyard|creepy/], ['medieval', /medieval|castle|kingdom/], ['fantasy', /fantasy|magic|temple|enchant/], ['village', /village|countryside|farm|rural/], ['modern', /city|modern|town|street|tokyo|japan/]].find(([, re]) => has(re))?.[0] || 'village';
  const extras = [['school building', /school/], ['apartment', /apartment|flats/], ['shop', /shop|store|market/], ['road', /street|road/], ['tree', /tree|park|forest/], ['car', /\bcars?\b|traffic/]].filter(([, re]) => has(re)).map(([name]) => name);
  return { base, extras, rain: has(/rain|storm/), night: has(/night|midnight/) };
}

export const makeAsset = (name) => (ASSETS[name] ? build(ASSETS[name]()) : null);

export function makeWorld(type, prompt) {
  const read = readPrompt(prompt);
  const world = WORLDS[type === 'custom' ? read.base : type] || WORLDS.village;
  const night = type === 'custom' && read.night;
  const sky = night ? '#131a30' : type === 'custom' && read.rain ? '#77828f' : world.sky;
  const group = new THREE.Group();
  const ground = new THREE.Mesh(new THREE.CircleGeometry(45, 48), mat(world.ground));
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.01;
  ground.receiveShadow = true;
  const sun = new THREE.DirectionalLight(0xfff0d8, night ? 0.8 : world.sun);
  sun.position.set(8, 16, 10);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow.camera, { left: -16, right: 16, top: 16, bottom: -16 });
  group.add(ground, sun, new THREE.HemisphereLight(0xdbe6ff, 0x594a3c, night ? 0.8 : 1.3));
  const list = [...world.backdrop, ...(type === 'custom' ? read.extras.filter((n) => n !== 'road') : [])];
  for (let i = 0; i < 18; i++) {
    const item = makeAsset(list[i % list.length]);
    const a = (i / 18) * Math.PI * 2, r = 22 + (i % 3) * 3;
    item.position.set(Math.sin(a) * r, 0, Math.cos(a) * r);
    item.rotation.y = a + Math.PI;
    item.traverse((o) => { o.castShadow = false; });
    group.add(item);
  }
  let update = () => {};
  if (type === 'custom' && read.rain) {
    const pts = [];
    for (let i = 0; i < 600; i++) {
      const x = ((i * 73) % 300) / 10 - 15, y = ((i * 37) % 100) / 10, z = ((i * 131) % 300) / 10 - 15;
      pts.push(x, y, z, x, y + 0.45, z);
    }
    const geo = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    const rain = new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color: 0xbfd4ee, transparent: true, opacity: 0.55 }));
    const second = rain.clone();
    group.add(rain, second);
    update = (t) => { rain.position.y = -((t * 9) % 10); second.position.y = rain.position.y + 10; };
  }
  const starter = type === 'custom' ? [...world.starter, ...read.extras.map((n, i) => [n, -7 + i * 3.5, -5])] : world.starter;
  return { group, sky, update, starter, assets: WORLDS[type]?.assets || world.assets };
}
