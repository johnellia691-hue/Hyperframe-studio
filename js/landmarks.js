// v0.5.0: landmarks around the outer districts. scene.html maps details.js to this file.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { makeWorld as base, makeAsset, release } from './lighting.js';
import { readPrompt } from './worlds.js';
export { makeAsset, release };

const GEO = { box: new THREE.BoxGeometry(1, 1, 1), cyl: new THREE.CylinderGeometry(0.5, 0.5, 1, 10), cone: new THREE.ConeGeometry(0.5, 1, 8), ball: new THREE.IcosahedronGeometry(0.5, 1), ring: new THREE.TorusGeometry(0.5, 0.06, 6, 24), gem: new THREE.OctahedronGeometry(0.5) };
for (const k in GEO) { const g = GEO[k].index ? GEO[k].toNonIndexed() : GEO[k]; g.deleteAttribute('uv'); g.clearGroups(); GEO[k] = g; }

const cache = {};
let out;
const add = (s, c, x, y, z, w, h, d, glow = 0, rz = 0, rx = 0) => out.push([s, c, x, y, z, w, h, d, glow, rz, rx]);
const box = (c, x, y, z, w, h, d, glow, rz) => add('box', c, x, y, z, w, h, d, glow, rz);
const cyl = (c, x, z, r, h, y = 0) => add('cyl', c, x, y + h / 2, z, r, h, r);
// Hall with plinth, window rows, framed door and pitched or flat roof.
const hall = (x, z, w, h, d, wall, roof, pitched = true, glass = '#9fd0ee', glow = 0) => {
  box('#77736b', x, 0.3, z, w + 0.6, 0.6, d + 0.6);
  box(wall, x, h / 2, z, w, h, d);
  for (let y = 1.8; y < h - 0.6; y += 2.4) for (let i = -w / 2 + 1.2; i < w / 2 - 0.6; i += 2) if (y > 3 || Math.abs(i) > 1.4) box(glass, x + i, y, z + d / 2 + 0.05, 1, 1.3, 0.1, glow);
  box('#3b2a20', x, 1.4, z + d / 2 + 0.1, 1.8, 2.8, 0.2);
  box(roof, x, 3.1, z + d / 2 + 0.6, 3, 0.25, 1.4);
  if (pitched) for (const s of [-1, 1]) box(roof, x + s * w / 4, h + w / 8, z, w * 0.58, 0.35, d + 0.8, 0, -s * 0.47);
  else { box(roof, x, h + 0.25, z, w + 0.4, 0.5, d + 0.4); box('#8b8d91', x + w / 4, h + 1, z, 2, 1.2, 2); }
};
const tower = (x, z, r, h, wall, cap, glow = 0) => {
  cyl(wall, x, z, r, h); cyl(cap, x, z, r * 1.2, 0.6, h);
  add('cone', cap, x, h + 0.6 + r * 0.7, z, r * 1.35, r * 1.4, r * 1.35, glow);
  for (let y = 3; y < h; y += 3.5) box('#f2cf7a', x, y, z + r / 2, 0.5, 1, 0.15, 0.4);
};
const wallRun = (x, z, w, c, h = 4) => { box(c, x, h / 2, z, w, h, 1.2); for (let i = -w / 2 + 0.6; i < w / 2; i += 2) box(c, x + i, h + 0.4, z, 1, 0.8, 1.2); };
const castle = (wall, cap) => {
  hall(0, -2, 10, 10, 7, wall, cap, false);
  for (const x of [-9, 9]) for (const z of [-7, 7]) tower(x, z, 3.6, 11, wall, cap);
  wallRun(0, -7, 15, wall); for (const x of [-5, 5]) wallRun(x, 7, 5, wall); box(wall, 0, 4.5, 7, 5.5, 1.5, 1.6);
};
const bridge = (c, broken) => {
  box('#3f6f8f', 0, 0.05, 0, 8, 0.1, 16);
  for (let i = -4; i <= 4; i++) { if (broken && Math.abs(i) < 2) continue; const y = 2.4 - i * i * 0.13; box(c, i * 1.8, y, 0, 1.85, 0.6, 5); for (const z of [-2.4, 2.4]) box(c, i * 1.8, y + 0.8, z, 1.85, 1, 0.3); box(c, i * 1.8, y / 2, 0, 0.5, y, 4); }
};
const market = () => { for (let i = 0; i < 8; i++) { const x = (i % 4) * 5 - 7.5, z = i < 4 ? -4 : 4; box('#8b6a44', x, 0.8, z, 3, 1.6, 1.6); for (const s of [-1.4, 1.4]) box('#5a3d28', x + s, 1.8, z, 0.15, 3.6, 0.15); box(['#c2383d', '#2f66b0', '#e0b96e'][i % 3], x, 3.7, z, 3.6, 0.2, 2.8, 0, 0.12); add('ball', '#d9772b', x, 1.9, z, 1.2, 0.6, 0.8); } };
const fountain = (c) => { cyl(c, 0, 0, 8, 1); cyl('#4fb8e0', 0, 0, 7, 0.2, 0.9); cyl(c, 0, 0, 1.2, 4); cyl(c, 0, 0, 3.6, 0.4, 3); add('ball', '#8fe0ff', 0, 4.8, 0, 1.4, 2, 1.4, 0.4); for (const x of [-7, 7]) for (const z of [-7, 7]) { cyl('#5b3d28', x, z, 0.5, 2); add('ball', '#4f8f45', x, 3, z, 3, 2.6, 3); } };
const court = (floor, track) => { if (track) for (let i = 0; i < 32; i++) { const a = i * Math.PI / 16; box('#b8503c', Math.cos(a) * 9, 0.1, Math.sin(a) * 7, 2.4, 0.15, 2.4); } box(floor, 0, 0.12, 0, 13, 0.1, 9); box('#f4f4ee', 0, 0.2, 0, 0.2, 0.05, 9); for (const s of [-1, 1]) { box('#d8d8d8', s * 6, 1.8, 0, 0.2, 3.6, 0.2); box('#f4f4ee', s * 6, 3.5, 0, 0.15, 1.4, 2.2); add('ring', '#e0662b', s * 5.3, 3, 0, 1.2, 1.2, 1.2, 0, 0, Math.PI / 2); } };
const graves = () => { for (let i = 0; i < 28; i++) { const x = (i % 7) * 2.6 - 7.8, z = Math.floor(i / 7) * 3 - 4.5; box('#8a8a90', x, 0.7, z, 1, 1.4, 0.3, 0, ((i % 5) - 2) * 0.08); if (i % 3 === 0) box('#8a8a90', x, 1.1, z, 1.6, 0.25, 0.3); } wallRun(0, -8, 20, '#4a474f', 1.4); };
const statue = (c) => { for (const x of [-5, 5]) { box(c, x, 1, 0, 4, 2, 4); for (const s of [-0.7, 0.7]) box(c, x + s, 3.6, 0, 1, 3.2, 1.2); box(c, x, 7, 0, 3.2, 3.8, 1.8); add('ball', c, x, 10, 0, 2, 2.2, 2); box('#e8c766', x + 2.2, 7.5, 0, 0.3, 9, 0.3, 0.3); } };
const crystals = () => { for (let i = 0; i < 11; i++) { const a = i * 2.4, r = i * 0.8, h = 9 - i * 0.6; add('gem', i % 2 ? '#c77dff' : '#4fd1e0', Math.cos(a) * r, h / 2, Math.sin(a) * r, h / 3, h, h / 3, 0.8, Math.cos(a) * r * 0.04); } };
const floating = () => { for (const [x, y, z, s] of [[0, 11, 0, 9], [-7, 7, 4, 5], [7, 15, -4, 4]]) { add('cone', '#6a5a78', x, y - s / 3, z, s, s * 0.7, s, 0, Math.PI); cyl('#6fae72', x, z, s, 0.5, y); tower(x, z, s / 4, 1, '#e5dcf0', '#7a4fc4'); add('ring', '#7ee7f0', x, y - s * 0.6, z, s, s, s, 0.9, 0, Math.PI / 2); } };
const reactor = () => { cyl('#3a4058', 0, 0, 12, 2); add('cyl', '#28c8ff', 0, 7, 0, 3, 10, 3, 1); for (const y of [4, 7, 10]) add('ring', '#8fa0c8', 0, y, 0, 8, 8, 8, 0, 0, Math.PI / 2); cyl('#3a4058', 0, 0, 5, 1.5, 12); for (const x of [-6, 6]) for (const z of [-6, 6]) { cyl('#545f8c', x, z, 2, 9); add('ball', '#28c8ff', x, 9.8, z, 1.6, 1.6, 1.6, 1); } };
const spaceport = () => { cyl('#343b58', 0, 0, 19, 0.5); add('ring', '#ff3fd0', 0, 0.6, 0, 16, 16, 4, 1, 0, Math.PI / 2); cyl('#c8d0e8', 0, 0, 4, 10, 2); add('cone', '#c2383d', 0, 14.5, 0, 4, 5, 4); for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2; box('#c2383d', Math.cos(a) * 2.6, 2.5, Math.sin(a) * 2.6, i % 2 ? 0.4 : 2, 4.5, i % 2 ? 2 : 0.4); } tower(-8, -5, 2, 14, '#545f8c', '#28c8ff', 0.8); };
const highway = () => { box('#2b304a', 0, 7, 0, 20, 0.6, 6); for (const z of [-3, 3]) box('#28e0ff', 0, 7.5, z, 20, 0.2, 0.2, 1); for (const x of [-8, 0, 8]) cyl('#3a4058', x, 0, 1.2, 7); box('#c8d0e8', 3, 8.2, 0, 4, 1.6, 2.4); };
const holo = () => { cyl('#3a4058', 0, 0, 9, 1); add('gem', '#7ee7f0', 0, 9, 0, 6, 9, 6, 1); for (const [y, s, rx] of [[9, 11, 1.2], [9, 13, 1.9], [3, 8, Math.PI / 2]]) add('ring', '#ff3fd0', 0, y, 0, s, s, 3, 1, 0, rx); };
const windmill = () => { tower(0, 0, 6, 11, '#eadbb5', '#9a4b33'); for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + 0.6; box('#f4efe2', Math.cos(a) * 4, 10 + Math.sin(a) * 4, 3.5, 7, 1.4, 0.2, 0, a); } add('ball', '#54371f', 0, 10, 3.5, 1, 1, 1); };
const farm = () => { hall(-5, -5, 8, 5, 7, '#a93b32', '#6a4a36'); for (let i = 0; i < 12; i++) { box('#6e5134', i * 1.6 - 9, 0.1, 5, 1.2, 0.2, 9); box(i % 4 < 2 ? '#c9b04a' : '#7a9a3a', i * 1.6 - 9, 0.6, 5, 0.6, 0.9, 9); } cyl('#c9c1aa', 5, -5, 4, 8); add('ball', '#9a4b33', 5, 8, -5, 4, 3, 4); };
const forest = () => { box('#96774f', 0, 0.08, 0, 3, 0.1, 20); for (let i = 0; i < 18; i++) { const x = (i % 2 ? 1 : -1) * (3.5 + (i % 3) * 2.4), z = i - 9; cyl('#5b3d28', x, z, 0.6, 2); add('cone', '#3f7a44', x, 4.5, z, 3, 5.5, 3); } for (const x of [-2, 2]) box('#6b4a2e', x, 1.8, 9, 0.4, 3.6, 0.4); box('#8b6a44', 0, 3.7, 9, 5, 0.6, 0.4); };
const park = (dead) => { fountain(dead ? '#55525c' : '#c4c2bc'); for (let i = 0; i < 40; i++) { const a = i * 2.4, r = 5 + (i % 5); add(dead ? 'cone' : 'ball', dead ? '#3c4a2e' : '#d9577a', Math.cos(a) * r, 0.5, Math.sin(a) * r, 0.9, dead ? 1.8 : 0.7, 0.9); } };
const houses = (walls, roof, ruined) => { for (let i = 0; i < 6; i++) { const x = (i % 3) * 7 - 7, z = i < 3 ? -5 : 5; hall(x, z, 5, ruined && i % 2 ? 3 : 4.5, 5, walls[i % walls.length], roof, !(ruined && i % 2), ruined ? '#151318' : '#9fd0ee'); if (ruined) box('#2a211e', x + 1, 4.5, z, 0.3, 6, 0.3, 0, 0.8); else box('#8a867c', x + 1.5, 6, z, 0.8, 2, 0.8); } };
const block = (walls, h, roof = '#56545c') => { walls.forEach((c, i) => hall((i - (walls.length - 1) / 2) * 7, i % 2 * -3, 6, h - (i % 2) * 4, 7, c, roof, false)); };

// Open ground per world, measured against roads and district scenery. Same order as LANDMARKS.
const SPOTS = {
  medieval: [[-44, -50], [0, 30], [14, 30], [-40, -6], [44, -6], [-38, 22], [44, 30]],
  modern: [[-42, -6], [42, -8], [-40, 22], [0, 30], [-14, 30], [44, 22], [-44, -48]],
  scifi: [[-40, -4], [0, 58], [40, -6], [-38, 22], [0, 32], [40, 22], [-16, 30]],
  school: [[-40, 22], [0, 30], [-14, 32], [0, 58], [44, 24], [14, 30], [-18, -48]],
  village: [[-42, -8], [0, 58], [0, 30], [18, -48], [44, 22], [42, -6], [46, -48]],
  horror: [[-40, -6], [42, -6], [-2, 32], [12, 32], [-42, 22], [0, 58], [18, -50]],
  fantasy: [[44, -6], [46, -50], [14, 30], [-38, -6], [-40, 22], [44, 22], [-14, 32]],
};
export const LANDMARKS = {
  medieval: [['Castle', () => castle('#a9a39a', '#46566b')], ['Blacksmith', () => { hall(-2, 0, 9, 5, 7, '#77736b', '#5d4a3c'); box('#8a3f2e', 4, 4.5, -2, 2, 9, 2); box('#ff7a2b', 5, 1.2, 3, 2, 1, 1.5, 1); box('#222222', 3, 1.2, 5, 1.6, 0.6, 0.7); }], ['Tavern', () => { hall(0, 0, 12, 8, 8, '#e2d3ac', '#8a3f2e', true, '#f2cf7a', 0.5); for (const x of [-4, 0, 4]) cyl('#6b4a2e', x, 6, 1.6, 1.4); box('#e8c766', 6.6, 4, 4.3, 1.6, 1.2, 0.15); }], ['Market square', market], ['Stone bridge', () => bridge('#9a958c')], ['Gate and watchtowers', () => { for (const x of [-6, 6]) tower(x, 0, 4, 13, '#a9a39a', '#8a3f2e'); box('#a9a39a', 0, 7, 0, 8, 3, 3); for (let x = -3; x <= 3; x++) box('#33302c', x, 3, 0, 0.2, 5.5, 0.2); }], ['Town fountain', () => fountain('#a9a39a')]],
  modern: [['Shopping centre', () => { hall(0, 0, 18, 7, 10, '#e2e4e8', '#c2383d', false, '#6fa8d0', 0.2); box('#2f66b0', 0, 6, 5.3, 9, 1.4, 0.2, 0.4); }], ['Skyscrapers', () => block(['#6f8fb0', '#8fa3b5', '#4f6a8a'], 32, '#eef0f2')], ['Parking garage', () => { for (let y = 0; y < 4; y++) { box('#8b8d91', 0, y * 3 + 0.3, 0, 16, 0.5, 10); box('#c4c2bc', 0, y * 3 + 1, 5, 16, 0.9, 0.2); for (let x = -5; x <= 5; x += 5) box(['#c2383d', '#2f66b0', '#e0b96e'][(y + x / 5 + 3) % 3], x, y * 3 + 1.2, 1, 2, 1.2, 3.5); } for (const x of [-7.8, 7.8]) for (const z of [-4.8, 4.8]) box('#77736b', x, 4.8, z, 0.6, 9.6, 0.6); }], ['Petrol station', () => { hall(0, -5, 9, 4, 4, '#eef0f2', '#c2383d', false); box('#c2383d', 0, 5, 3, 14, 0.7, 7); for (const x of [-4, 4]) { box('#eef0f2', x, 2.5, 3, 0.4, 5, 0.4); box('#2f7d5a', x + 1.2, 1, 3, 0.8, 2, 0.6); } }], ['Office complex', () => block(['#d9d3c5', '#d9d3c5'], 17)], ['Apartments', () => houses(['#c7785a', '#e0b96e', '#9b6f82'], '#56545c')], ['City park', () => park()]],
  scifi: [['Research facility', () => { hall(0, 0, 14, 6, 9, '#c8d0e8', '#3c4468', false, '#28c8ff', 1); add('ball', '#8fa0c8', -3, 7, 0, 7, 6, 7); tower(9, -3, 2, 12, '#545f8c', '#28c8ff', 1); }], ['Spaceport', spaceport], ['Spire towers', () => { for (const [x, h] of [[-6, 24], [0, 34], [6, 20]]) { tower(x, 0, 4, h, '#333a58', '#545f8c'); for (let y = 5; y < h; y += 6) add('ring', '#28c8ff', x, y, 0, 4.6, 4.6, 2, 1, 0, Math.PI / 2); } }], ['Elevated highway', highway], ['Hologram plaza', holo], ['Transit station', () => { highway(); hall(0, -6, 16, 5, 5, '#242a44', '#545f8c', false, '#28c8ff', 1); }], ['Energy reactor', reactor]],
  school: [['Main campus', () => { hall(0, 0, 18, 8, 8, '#b9624a', '#56545c'); tower(0, -2, 4, 13, '#e2d6bd', '#7a3b32'); }], ['Gymnasium', () => { hall(0, 0, 13, 7, 11, '#e2d6bd', '#2f4f86'); }], ['Cafeteria', () => { hall(0, -4, 14, 4.5, 6, '#c98560', '#56545c', false); for (let x = -5; x <= 5; x += 5) { cyl('#f4efe2', x, 3, 2, 1); add('cone', '#c2383d', x, 3.4, 3, 3.4, 1, 3.4); cyl('#d8d8d8', x, 3, 0.15, 3); } }], ['Sports stadium', () => { court('#4f9a4a'); for (const s of [-1, 1]) for (let i = 0; i < 4; i++) box(i % 2 ? '#2f4f86' : '#c9c4b8', 0, 0.5 + i * 0.8, s * (6 + i * 1.4), 16, 0.8, 1.4); for (const x of [-9, 9]) { box('#8b8d91', x, 6, 0, 0.3, 12, 0.3); box('#fff4c2', x, 12, 0, 0.6, 1.4, 3, 1); } }], ['Running track', () => court('#4f9a4a', true)], ['Basketball court', () => court('#c98540')], ['Playground and parking', () => { for (let x = -8; x <= 8; x += 4) { box('#f4f4ee', x, 0.1, 6, 0.15, 0.05, 6); if (x < 8) box('#2f66b0', x + 2, 0.9, 6, 2.2, 1.4, 4); } box('#c2383d', -4, 2.5, -4, 3, 0.3, 3); box('#e0b96e', 0, 1.3, -4, 5.5, 0.25, 1.4, 0, -0.45); for (const x of [3, 9]) box('#56545c', x, 2, -4, 0.25, 4, 0.25); box('#56545c', 6, 4, -4, 6, 0.25, 0.25); }]],
  village: [['Great barns', () => { for (const x of [-5.5, 5.5]) hall(x, 0, 9, 6, 10, '#a93b32', '#6a4a36'); }], ['Farm and fields', farm], ['Windmill', windmill], ['Cottages', () => houses(['#eadbb5', '#d3a679'], '#9a4b33')], ['Stone bridge', () => bridge('#8a867c')], ['Marketplace', market], ['Forest path', forest]],
  horror: [['Abandoned hospital', () => { hall(0, 0, 16, 11, 8, '#6a6a70', '#2a2028', false, '#151318'); box('#8a1f1f', 0, 9, 4.2, 0.8, 3, 0.2, 0.5); box('#8a1f1f', 0, 9, 4.2, 3, 0.8, 0.2, 0.5); box('#17151c', 5, 10, 4.2, 4, 2, 0.3, 0, 0.5); }], ['Old cemetery', graves], ['Ruined mansion', () => { hall(-2, 0, 11, 8, 8, '#45424c', '#17151c', true, '#b4e85a', 0.5); tower(6, -1, 3.5, 12, '#393c40', '#17151c'); box('#2a211e', 2, 9, 4, 0.4, 7, 0.4, 0, 1); }], ['Abandoned factory', () => { hall(0, 0, 15, 7, 9, '#4d423f', '#2a2028', false, '#151318'); for (const x of [-5, 0]) cyl('#5a3a30', x, -6, 2, 16); }], ['Broken bridge', () => bridge('#4a474f', true)], ['Overgrown park', () => park(true)], ['Damaged homes', () => houses(['#45424c', '#4d423f'], '#2a2028', true)]],
  fantasy: [['Magic temple', () => { for (let i = 0; i < 3; i++) box('#a9a0b8', 0, 0.4 + i * 0.8, 0, 20 - i * 2, 0.8, 16 - i * 2); for (let x = -6; x <= 6; x += 3) for (const z of [-4, 4]) cyl('#e5dcf0', x, z, 1.1, 8, 2.4); box('#e8c766', 0, 11, 0, 15, 1, 11); add('cone', '#7a4fc4', 0, 14.5, 0, 14, 6, 11); add('gem', '#7ee7f0', 0, 6, 0, 2.5, 4, 2.5, 1); }], ['Ancient castle', () => castle('#e5dcf0', '#7a4fc4')], ['Guardian statues', () => statue('#a9a0b8')], ['Mage towers', () => { for (const [x, h] of [[-6, 16], [0, 24], [6, 13]]) { tower(x, 0, 3.5, h, '#cfe3d6', '#2f8f9d'); add('gem', '#c77dff', x, h + 7, 0, 1.5, 2.5, 1.5, 1); } }], ['Ancient ruins', () => { for (let i = 0; i < 10; i++) cyl('#b7b0a0', (i % 5) * 4 - 8, i < 5 ? -4 : 4, 1.4, 2 + (i * 3) % 7); box('#b7b0a0', -6, 6, -4, 6, 0.8, 1.6, 0, 0.12); box('#b7b0a0', 1, 0.8, 0, 8, 1.2, 1.2, 0, 0.1); }], ['Floating isles', floating], ['Crystal grove', crystals]],
};

function build(list, spots, areas) {
  const sets = new Map(), o = new THREE.Object3D(), group = new THREE.Group();
  list.forEach(([, make], i) => {
    out = [];
    make();
    const [px, pz] = spots[i], area = new THREE.Box3();
    areas.push(area);
    for (const [s, color, x, y, z, w, h, d, glow, rz, rx] of out) {
      // Turn each landmark so its front faces the centre of the map.
      o.position.set(px + (px < 0 ? z : -z), y, pz + (px < 0 ? -x : x));
      o.rotation.set(0, px < 0 ? Math.PI / 2 : -Math.PI / 2, 0);
      o.scale.set(1, 1, 1);
      o.updateMatrix();
      const local = new THREE.Matrix4().compose(new THREE.Vector3(), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, 0, rz, 'ZXY')), new THREE.Vector3(w, h, d));
      const key = color + glow;
      if (!sets.has(key)) sets.set(key, { color, glow, parts: [] });
      const part = GEO[s].clone().applyMatrix4(local).applyMatrix4(o.matrix);
      part.computeBoundingBox();
      area.union(part.boundingBox);
      sets.get(key).parts.push(part);
    }
  });
  for (const { color, glow, parts } of sets.values()) {
    const mesh = new THREE.Mesh(mergeGeometries(parts), (cache[color + glow] ||= new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: glow, roughness: 0.85, flatShading: true })));
    parts.forEach((g) => g.dispose());
    mesh.receiveShadow = true;
    mesh.userData.owned = true;
    group.add(mesh);
  }
  return group;
}

// Hide existing trees, lamps and buildings that would poke through a landmark.
function clear(root, areas) {
  const m = new THREE.Matrix4(), p = new THREE.Vector3(), zero = new THREE.Matrix4().makeScale(0, 0, 0);
  root.traverse((o) => {
    if (!o.isInstancedMesh) return;
    for (let i = 0; i < o.count; i++) {
      o.getMatrixAt(i, m); p.setFromMatrixPosition(m);
      if (areas.some(({ min, max }) => p.x > min.x - 2 && p.x < max.x + 2 && p.z > min.z - 2 && p.z < max.z + 2)) o.setMatrixAt(i, zero);
    }
    o.instanceMatrix.needsUpdate = true;
  });
}

export function makeWorld(type, prompt) {
  const world = base(type, prompt);
  const id = type === 'custom' ? readPrompt(prompt).base : type;
  const key = LANDMARKS[id] ? id : 'village', areas = [];
  const marks = build(LANDMARKS[key], SPOTS[key], areas);
  clear(world.group, areas);
  world.group.add(marks);
  return world;
}
