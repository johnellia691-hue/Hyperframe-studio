// Parametric Roblox-style character. Returns the same rig shape that animation.js drives.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// [key, label, default, options (select) | [min, max] (slider) | undefined (color)]
// Existing keys and option names must stay, so saved characters keep their look.
export const FIELDS = {
  Body: [['height', 'Height', 1, [0.75, 1.3]], ['build', 'Body width', 1, [0.75, 1.35]], ['headSize', 'Head size', 1, [0.8, 1.3]], ['armSize', 'Arm thickness', 1, [0.7, 1.4]], ['legSize', 'Leg thickness', 1, [0.7, 1.3]], ['headShape', 'Head shape', 'soft', ['soft', 'blocky', 'round']], ['skin', 'Skin colour', '#e0ab82']],
  Face: [['hair', 'Hairstyle', 'short', ['none', 'short', 'spiky', 'long', 'ponytail', 'mohawk', 'side part', 'bob', 'curly', 'braids']], ['hairColor', 'Hair colour', '#4a2d1d'], ['eyes', 'Eyes', 'normal', ['normal', 'big', 'narrow', 'round', 'sharp', 'sleepy']], ['eyeColor', 'Eye colour', '#2b4c7e'], ['brows', 'Brows', 'calm', ['calm', 'fierce', 'worried', 'raised']], ['mouth', 'Mouth', 'smile', ['smile', 'neutral', 'frown', 'grin', 'open', 'smirk']]],
  Clothes: [['outfit', 'Outfit', 'tunic', ['tunic', 'armor', 'robe', 'jacket', 'coat']], ['armorStyle', 'Armor and helmet style', 'medieval', ['medieval', 'modern', 'futuristic', 'fantasy']], ['shirt', 'Shirt colour', '#2f5d50'], ['pants', 'Pants colour', '#2b2a33'], ['boots', 'Boot colour', '#4a3022'], ['trim', 'Armor and trim', '#b08d4a'], ['cape', 'Cape', 'no', ['no', 'yes']], ['capeColor', 'Cape colour', '#7a1f2b'], ['extra', 'Accessory', 'none', ['none', 'shoulder pads', 'helmet', 'crown', 'glasses', 'scarf']]],
  Weapon: [['weapon', 'Weapon', 'sword', ['none', 'sword', 'dual swords', 'axe', 'spear', 'staff']], ['blade', 'Blade or gem colour', '#c9d2e0'], ['handle', 'Handle colour', '#4a2d1d'], ['glow', 'Weapon glow', 0.3, [0, 1.5]], ['aura', 'Aura', 'none', ['none', 'glow', 'lightning', 'flames']], ['auraColor', 'Aura colour', '#8b3dff']],
};

// Fill defaults and reject anything invalid (for example from an imported backup).
export function cleanLook(look = {}) {
  const out = {};
  for (const [key, , def, opt] of Object.values(FIELDS).flat()) {
    const v = look[key];
    if (typeof def === 'number') out[key] = Number.isFinite(v) ? Math.min(opt[1], Math.max(opt[0], v)) : def;
    else out[key] = (opt ? opt.includes(v) : /^#[0-9a-f]{6}$/i.test(v)) ? v : def;
  }
  return out;
}

// Small shared surface patterns: a cloth weave and brushed, riveted metal.
const maps = {};
function surface(kind) {
  if (maps[kind]) return maps[kind];
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  g.fillStyle = '#f2f2f2';
  g.fillRect(0, 0, 64, 64);
  g.fillStyle = 'rgba(0,0,0,.1)';
  for (let i = 0; i < 64; i += 4) {
    if (kind === 'cloth') { g.fillRect(i, 0, 1, 64); g.fillRect(0, i + 2, 64, 1); }
    else g.fillRect(0, i + ((i * 7) % 3), 64, 1);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(2, 2);
  return (maps[kind] = t);
}
const shade = (color, k) => '#' + new THREE.Color(color).multiplyScalar(k).getHexString();

export function createAvatar(look) {
  const L = cleanLook(look);
  const mats = {};
  const m = (color, metal = 0, glow = 0, map) => (mats[[color, metal, glow, map]] ||= new THREE.MeshStandardMaterial({ color, metalness: metal, roughness: metal ? 0.32 : 0.72, emissive: color, emissiveIntensity: glow, map: map ? surface(map) : null }));
  const mesh = (p, geo, mat, x = 0, y = 0, z = 0, rz = 0, rx = 0, ry = 0) => {
    const o = new THREE.Mesh(geo, mat);
    o.position.set(x, y, z);
    o.rotation.set(rx, ry, rz);
    o.castShadow = o.userData.bake = true;
    p.add(o);
    return o;
  };
  const box = (p, w, h, d, mat, x, y, z, rz, rx, r = 0.04, ry) => mesh(p, new RoundedBoxGeometry(w, h, d, 2, Math.min(r, w / 2.1, h / 2.1, d / 2.1)), mat, x, y, z, rz, rx, ry);
  const ball = (p, r, mat, x, y, z) => mesh(p, new THREE.SphereGeometry(r, 10, 7), mat, x, y, z);
  const cone = (p, r, h, mat, x, y, z, rz, rx) => mesh(p, new THREE.ConeGeometry(r, h, 6), mat, x, y, z, rz, rx);
  const cyl = (p, rt, rb, h, mat, x, y, z, rz, rx, seg = 10) => mesh(p, new THREE.CylinderGeometry(rt, rb, h, seg), mat, x, y, z, rz, rx);
  const ring = (p, r, tube, mat, x, y, z, arc = Math.PI * 2, rz, rx) => mesh(p, new THREE.TorusGeometry(r, tube, 5, 16, arc), mat, x, y, z, rz, rx);
  const plate = (p, points, depth, mat, x, y, z) => {
    const shape = new THREE.Shape(points.map(([a, b]) => new THREE.Vector2(a, b)));
    const geo = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.012, bevelSegments: 1 });
    return mesh(p, geo, mat, x, y, z - depth / 2);
  };
  const joint = (p, x = 0, y = 0, z = 0) => {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    p.add(g);
    return g;
  };

  const root = new THREE.Group();
  const hips = joint(root, 0, 1.12, 0), torso = joint(hips), head = joint(torso, 0, 1, 0);
  const skin = m(L.skin), skinDark = m(shade(L.skin, 0.82)), dark = m('#17161b'), white = m('#f6f2ea');
  const shirt = m(L.shirt, 0, 0, 'cloth'), shirtDark = m(shade(L.shirt, 0.65), 0, 0, 'cloth');
  const pants = m(L.pants, 0, 0, 'cloth'), seam = m(shade(L.pants, 0.6));
  const boots = m(L.boots), sole = m(shade(L.boots, 0.5)), leather = m('#3a2a20');
  const trim = m(L.trim, 0.6, 0, 'metal'), trimDark = m(shade(L.trim, 0.55), 0.6, 0, 'metal'), shine = m('#dfe4ea', 0.7);
  const style = L.armorStyle, armored = L.outfit === 'armor', long = L.outfit === 'coat' || L.outfit === 'robe';
  const neon = m(L.auraColor, 0, 0.9), gem = m(L.auraColor, 0.3, 0.45);

  // Torso: shirt, collar, seams and belt, then the chosen layer on top.
  box(torso, 0.86, 0.96, 0.46, shirt, 0, 0.5, 0, 0, 0, 0.11);
  cyl(torso, 0.17, 0.2, 0.09, skin, 0, 1, 0);
  for (const s of [-1, 1]) {
    box(torso, 0.24, 0.09, 0.05, shirtDark, s * 0.13, 0.94, 0.235, -s * 0.45);
    box(torso, 0.015, 0.76, 0.01, shirtDark, s * 0.34, 0.54, 0.232);
  }
  box(torso, 0.9, 0.12, 0.5, leather, 0, 0.1, 0);
  box(torso, 0.19, 0.15, 0.04, trim, 0, 0.1, 0.26);
  box(torso, 0.11, 0.08, 0.05, leather, 0, 0.1, 0.265);
  box(torso, 0.17, 0.19, 0.11, leather, -0.31, 0.01, 0.26);
  box(torso, 0.18, 0.06, 0.12, sole, -0.31, 0.09, 0.262);
  if (L.outfit === 'tunic') {
    for (let i = 0; i < 3; i++) for (const s of [-1, 1]) box(torso, 0.13, 0.016, 0.012, leather, 0, 0.62 + i * 0.09, 0.235, s * 0.5);
    box(torso, 0.085, 1.02, 0.025, leather, 0, 0.55, -0.24, 0.7);
    box(torso, 0.085, 1.02, 0.025, leather, 0, 0.55, 0.245, -0.7);
  }
  if (L.outfit === 'jacket' || L.outfit === 'coat') {
    const coat = m(shade(L.shirt, 0.55), 0, 0, 'cloth');
    box(torso, 0.2, 0.78, 0.03, white, 0, 0.56, 0.228);
    for (const s of [-1, 1]) {
      box(torso, 0.33, 0.9, 0.06, coat, s * 0.28, 0.52, 0.235);
      box(torso, 0.13, 0.38, 0.03, shirt, s * 0.15, 0.77, 0.275, -s * 0.3);
      box(torso, 0.2, 0.035, 0.02, trimDark, s * 0.28, 0.36, 0.272);
      for (const y of [0.3, 0.48]) if (s > 0) ball(torso, 0.026, trim, 0.135, y, 0.275);
    }
    box(torso, 0.9, 0.9, 0.07, coat, 0, 0.52, -0.22);
  }
  if (armored) {
    box(torso, 0.8, 0.6, 0.56, trim, 0, 0.66, 0, 0, 0, 0.14);
    for (let i = 0; i < 3; i++) box(torso, 0.72 - i * 0.05, 0.11, 0.55, i % 2 ? trim : trimDark, 0, 0.32 - i * 0.075, 0);
    if (style === 'medieval') {
      box(torso, 0.04, 0.54, 0.03, shine, 0, 0.66, 0.29);
      for (const x of [-0.32, 0.32]) for (const y of [0.46, 0.86]) ball(torso, 0.03, shine, x, y, 0.28);
    } else if (style === 'modern') {
      for (const x of [-0.24, 0, 0.24]) box(torso, 0.19, 0.22, 0.09, dark, x, 0.45, 0.31);
      for (const s of [-1, 1]) box(torso, 0.11, 0.55, 0.04, dark, s * 0.25, 0.78, 0.29);
    } else if (style === 'futuristic') {
      ring(torso, 0.11, 0.025, neon, 0, 0.7, 0.3);
      ball(torso, 0.06, neon, 0, 0.7, 0.29);
      for (const s of [-1, 1]) box(torso, 0.025, 0.42, 0.02, neon, s * 0.28, 0.66, 0.29, s * 0.35);
    } else {
      mesh(torso, new THREE.OctahedronGeometry(0.11), gem, 0, 0.71, 0.3);
      for (const s of [-1, 1]) {
        ring(torso, 0.15, 0.018, shine, s * 0.2, 0.68, 0.29, Math.PI, s * 1.2);
        ring(torso, 0.08, 0.015, shine, s * 0.25, 0.52, 0.29, Math.PI * 1.5, s);
      }
    }
  }
  box(hips, 0.88, 0.26, 0.48, pants, 0, -0.04, 0);
  if (long) {
    const cloth = m(shade(L.shirt, L.outfit === 'coat' ? 0.55 : 1), 0, 0, 'cloth');
    cloth.side = THREE.DoubleSide;
    const gap = L.outfit === 'coat' ? 0.9 : 0;
    mesh(hips, new THREE.CylinderGeometry(0.47, 0.66, 0.82, 18, 1, true, gap / 2, Math.PI * 2 - gap), cloth, 0, -0.34, 0).scale.z = 0.72;
    if (L.outfit === 'robe') box(hips, 0.16, 0.8, 0.03, trim, 0, -0.34, 0.42, 0, -0.13);
  } else if (L.outfit === 'tunic') for (const s of [-1, 1]) box(hips, 0.4, 0.3, 0.05, shirt, s * 0.22, -0.11, 0.255, s * 0.06);

  // Head and face
  head.scale.setScalar(L.headSize);
  const roundHead = L.headShape === 'round';
  if (roundHead) ball(head, 0.36, skin, 0, 0.33, 0).geometry = new THREE.SphereGeometry(0.36, 22, 16);
  else box(head, 0.66, 0.62, 0.6, skin, 0, 0.32, 0, 0, 0, L.headShape === 'soft' ? 0.19 : 0.04);
  const front = roundHead ? 0.328 : 0.302;
  const [ew, eh] = { normal: [0.12, 0.1], big: [0.145, 0.14], narrow: [0.13, 0.05], round: [0.115, 0.115], sharp: [0.14, 0.068], sleepy: [0.125, 0.075] }[L.eyes];
  const hair = m(L.hairColor), hairLight = m(shade(L.hairColor, 1.35));
  const browMat = L.hair === 'none' ? dark : m(shade(L.hairColor, 0.75));
  for (const s of [-1, 1]) {
    const x = s * 0.14, tilt = L.eyes === 'sharp' ? s * 0.16 : 0;
    if (L.eyes === 'round') cyl(head, ew / 2, ew / 2, 0.02, white, x, 0.34, front, 0, Math.PI / 2, 16);
    else box(head, ew, eh, 0.02, white, x, 0.34, front, tilt);
    const r = Math.min(eh * 0.46, 0.048);
    cyl(head, r, r, 0.014, m(L.eyeColor), x - s * 0.008, 0.338, front + 0.014, 0, Math.PI / 2, 14);
    cyl(head, r * 0.52, r * 0.52, 0.012, dark, x - s * 0.008, 0.338, front + 0.023, 0, Math.PI / 2, 10);
    ball(head, r * 0.24, white, x + 0.008, 0.338 + r * 0.36, front + 0.031);
    box(head, ew + 0.025, 0.022, 0.028, dark, x, 0.34 + eh / 2, front + 0.008, tilt);
    if (L.eyes === 'sleepy') box(head, ew + 0.012, eh * 0.4, 0.024, skinDark, x, 0.34 + eh * 0.3, front + 0.028);
    const angle = s * { calm: 0.04, fierce: 0.33, worried: -0.3, raised: -0.06 }[L.brows];
    box(head, 0.17, 0.038, 0.035, browMat, s * 0.145, L.brows === 'raised' ? 0.5 : 0.455, front + 0.008, angle);
    ball(head, 0.075, skin, s * (roundHead ? 0.355 : 0.335), 0.3, -0.02).scale.x = 0.55;
    ball(head, 0.032, skinDark, s * (roundHead ? 0.385 : 0.368), 0.3, -0.01);
  }
  box(head, 0.055, 0.1, 0.05, skinDark, 0, 0.26, front + 0.004, 0, 0, 0.02);
  const lips = m('#8a453a');
  if (L.mouth === 'smile') ring(head, 0.09, 0.014, lips, 0, 0.2, front + 0.004, Math.PI * 0.62, Math.PI * 1.19);
  if (L.mouth === 'frown') ring(head, 0.09, 0.014, lips, 0, 0.07, front + 0.004, Math.PI * 0.62, Math.PI * 0.19);
  if (L.mouth === 'neutral') box(head, 0.13, 0.024, 0.02, lips, 0, 0.15, front);
  if (L.mouth === 'smirk') {
    box(head, 0.13, 0.024, 0.02, lips, -0.005, 0.15, front, 0.12);
    box(head, 0.035, 0.022, 0.02, lips, 0.075, 0.172, front, 0.8);
  }
  if (L.mouth === 'open') {
    ball(head, 0.055, m('#4a1d1d'), 0, 0.14, front - 0.02).scale.set(1, 1.15, 0.6);
    ring(head, 0.058, 0.01, lips, 0, 0.14, front + 0.006);
  }
  if (L.mouth === 'grin') {
    box(head, 0.2, 0.085, 0.02, lips, 0, 0.15, front, 0, 0, 0.04);
    box(head, 0.17, 0.045, 0.022, white, 0, 0.162, front + 0.005);
  }

  // Hair: a shaped base plus layered, tapered locks in two tones.
  if (L.hair !== 'none') {
    const lock = (x, y, z, len, r, rx, rz, i) => { cone(head, r, len, i % 3 ? hair : hairLight, x, y, z, rz, rx).scale.z = 0.55; };
    const h = L.hair;
    if (h !== 'mohawk') {
      box(head, 0.72, 0.18, 0.66, hair, 0, 0.64, -0.02, 0, 0, 0.09);
      box(head, 0.71, 0.42, 0.18, hair, 0, 0.45, -0.28, 0, 0, 0.08);
      for (const s of [-1, 1]) box(head, 0.07, 0.28, 0.3, hair, s * 0.34, 0.5, -0.12);
    }
    if (h === 'short') for (let i = 0; i < 7; i++) lock(-0.27 + i * 0.09, 0.66, 0.29, 0.2 + (i % 3) * 0.04, 0.075, 2.75, 0.3, i);
    if (h === 'side part') {
      for (let i = 0; i < 7; i++) lock(-0.2 + i * 0.08, 0.7 - i * 0.012, 0.25, 0.42, 0.09, 1.9, -1.15, i);
      box(head, 0.03, 0.02, 0.5, skinDark, -0.17, 0.732, 0);
    }
    if (h === 'spiky') for (let i = 0; i < 16; i++) {
      const a = i * 2.4, r = 0.1 + (i % 3) * 0.1;
      lock(Math.sin(a) * r, 0.79 - r * 0.2, Math.cos(a) * r, 0.34 - r * 0.2, 0.1, Math.cos(a) * r * 2.8, -Math.sin(a) * r * 2.8, i);
    }
    if (h === 'long') {
      for (let i = 0; i < 9; i++) lock(-0.32 + i * 0.08, 0.16 + (i % 2) * 0.05, -0.33, 0.78, 0.1, Math.PI - 0.08, (i - 4) * 0.025, i);
      for (const s of [-1, 1]) for (let i = 0; i < 2; i++) lock(s * (0.35 - i * 0.02), 0.27, 0.04 - i * 0.14, 0.66, 0.085, Math.PI, s * 0.06, i);
    }
    if (h === 'bob') {
      for (const s of [-1, 1]) box(head, 0.13, 0.52, 0.46, hair, s * 0.35, 0.34, -0.05, -s * 0.07, 0, 0.06);
      box(head, 0.7, 0.3, 0.16, hair, 0, 0.18, -0.3, 0, 0, 0.07);
    }
    if (h === 'bob' || h === 'long') for (let i = 0; i < 6; i++) lock(-0.22 + i * 0.09, 0.62, 0.3, 0.22, 0.085, 2.85, -0.25, i);
    if (h === 'ponytail') {
      ring(head, 0.1, 0.035, trim, 0, 0.52, -0.4, Math.PI * 2, 0, 1.1);
      for (let i = 0; i < 5; i++) lock((i - 2) * 0.05, 0.19 - (i % 2) * 0.05, -0.48 - (i % 2) * 0.03, 0.7, 0.09, Math.PI - 0.22, (i - 2) * 0.09, i);
      for (let i = 0; i < 5; i++) lock(-0.18 + i * 0.09, 0.66, 0.28, 0.2, 0.07, 2.6, 0.5, i);
    }
    if (h === 'curly') for (let i = 0; i < 40; i++) {
      const a = i * 2.4, up = i / 40;
      const z = Math.cos(a) * 0.34 * (1 - up * 0.6);
      ball(head, 0.095 + (i % 3) * 0.012, i % 4 ? hair : hairLight, Math.sin(a) * 0.36 * (1 - up * 0.6), 0.5 + up * 0.3, z > 0.15 ? z * 0.4 : z);
    }
    if (h === 'braids') {
      for (const s of [-1, 1]) {
        for (let i = 0; i < 8; i++) ball(head, 0.085 - i * 0.005, i % 2 ? hair : hairLight, s * (0.37 + (i % 2) * 0.02), 0.38 - i * 0.1, -0.08 + i * 0.022);
        ring(head, 0.045, 0.018, trim, s * 0.37, -0.4, 0.09, Math.PI * 2, 0, Math.PI / 2);
      }
      for (let i = 0; i < 6; i++) lock(-0.22 + i * 0.09, 0.66, 0.29, 0.2, 0.08, 2.75, i < 3 ? -0.7 : 0.7, i);
    }
    if (h === 'mohawk') {
      box(head, 0.16, 0.08, 0.62, hair, 0, 0.65, -0.02);
      for (let i = 0; i < 9; i++) lock(0, 0.8 - Math.abs(i - 3) * 0.022, 0.27 - i * 0.072, 0.4, 0.1, (3 - i) * 0.16, 0, i);
    }
  }

  // Accessories
  if (L.extra === 'helmet') {
    cyl(head, 0.3, 0.44, 0.28, trim, 0, 0.7, 0, 0, 0, style === 'medieval' ? 8 : 20);
    ball(head, 0.3, trim, 0, 0.8, 0).scale.y = 0.55;
    ring(head, 0.43, 0.03, trimDark, 0, 0.58, 0, Math.PI * 2, 0, Math.PI / 2);
    for (const s of [-1, 1]) box(head, 0.08, 0.34, 0.26, trim, s * 0.37, 0.4, -0.04);
    if (style === 'medieval') {
      box(head, 0.055, 0.24, 0.04, trim, 0, 0.49, 0.41);
      box(head, 0.05, 0.14, 0.52, m(L.capeColor), 0, 0.99, -0.03, 0, 0, 0.02);
    } else if (style === 'modern') box(head, 0.62, 0.09, 0.05, dark, 0, 0.62, 0.39);
    else if (style === 'futuristic') {
      box(head, 0.66, 0.07, 0.05, neon, 0, 0.58, 0.41);
      for (const s of [-1, 1]) cyl(head, 0.02, 0.02, 0.3, neon, s * 0.42, 0.72, -0.1);
    } else {
      mesh(head, new THREE.OctahedronGeometry(0.08), gem, 0, 0.7, 0.38);
      for (const s of [-1, 1]) for (let i = 0; i < 3; i++) cone(head, 0.055, 0.42 - i * 0.08, shine, s * (0.42 + i * 0.05), 0.82 - i * 0.09, -0.08, -s * (0.5 + i * 0.3));
    }
  }
  if (L.extra === 'crown') {
    const gold = m('#e5b94a', 0.7);
    ring(head, 0.29, 0.04, gold, 0, 0.76, 0, Math.PI * 2, 0, Math.PI / 2);
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4;
      cone(head, 0.06, i % 2 ? 0.17 : 0.27, gold, Math.sin(a) * 0.29, 0.88, Math.cos(a) * 0.29);
      if (!(i % 2)) ball(head, 0.035, gem, Math.sin(a) * 0.325, 0.77, Math.cos(a) * 0.325);
    }
  }
  if (L.extra === 'glasses') {
    for (const s of [-1, 1]) {
      ring(head, 0.1, 0.014, dark, s * 0.14, 0.34, front + 0.05);
      box(head, 0.014, 0.018, 0.34, dark, s * 0.345, 0.36, front - 0.11);
      box(head, 0.11, 0.018, 0.018, dark, s * 0.29, 0.36, front + 0.05);
    }
    box(head, 0.09, 0.018, 0.018, dark, 0, 0.36, front + 0.05);
  }
  if (L.extra === 'scarf') {
    ring(torso, 0.27, 0.085, trim, 0, 0.98, 0, Math.PI * 2, 0, Math.PI / 2);
    for (const s of [0, 1]) box(torso, 0.15, 0.48 - s * 0.14, 0.05, s ? trimDark : trim, 0.17 + s * 0.11, 0.73 + s * 0.05, 0.31 - s * 0.012, s * 0.2);
  }

  const arm = (s) => {
    const w = 0.32 * L.armSize;
    const sleeve = L.outfit === 'jacket' || L.outfit === 'coat' ? m(shade(L.shirt, 0.55), 0, 0, 'cloth') : shirt;
    const shoulder = joint(torso, s * (0.45 + w / 2), 0.84, 0);
    ball(shoulder, w * 0.56, sleeve, 0, 0, 0);
    box(shoulder, w, 0.46, w, sleeve, 0, -0.22, 0, 0, 0, 0.07);
    box(shoulder, w + 0.015, 0.04, w + 0.015, shirtDark, 0, -0.36, 0);
    if (L.extra === 'shoulder pads' || armored) {
      for (let i = 0; i < 3; i++) box(shoulder, w + 0.2 - i * 0.04, 0.13, w + 0.22 - i * 0.04, i === 1 ? trimDark : trim, s * (0.03 + i * 0.025), 0.13 - i * 0.1, 0, -s * 0.22, 0, 0.06);
      if (style === 'fantasy') cone(shoulder, 0.07, 0.3, shine, s * 0.14, 0.3, 0, -s * 0.6);
      else if (style === 'futuristic') box(shoulder, w + 0.22, 0.025, w + 0.24, neon, s * 0.03, 0.09, 0, -s * 0.22);
      else ball(shoulder, 0.04, shine, s * 0.04, 0.14, w / 2 + 0.11);
    }
    const elbow = joint(shoulder, 0, -0.46, 0);
    ball(elbow, w * 0.52, armored ? trimDark : sleeve, 0, 0, 0);
    const covered = armored || L.outfit !== 'tunic';
    box(elbow, w * 0.96, 0.42, w * 0.96, covered ? sleeve : skin, 0, -0.21, 0, 0, 0, 0.07);
    box(elbow, w + 0.04, armored ? 0.3 : 0.1, w + 0.04, armored ? trim : leather, 0, armored ? -0.25 : -0.34, 0);
    if (armored) for (const y of [-0.13, -0.37]) box(elbow, w + 0.06, 0.035, w + 0.06, style === 'futuristic' ? neon : shine, 0, y, 0);
    const hand = joint(elbow, 0, -0.49, 0);
    const glove = armored ? trimDark : skin;
    box(hand, w * 0.9, 0.19, w * 0.82, glove, 0, 0, -0.02, 0, 0, 0.06);
    for (let i = 0; i < 4; i++) box(hand, w * 0.19, 0.08, 0.1, glove, (i - 1.5) * w * 0.22, -0.055, w * 0.4, 0, 0, 0.025);
    box(hand, 0.08, 0.09, 0.11, glove, -s * w * 0.48, 0.035, 0.07, 0, 0, 0.03);
    if (armored) box(hand, w * 0.96, 0.07, w * 0.9, trim, 0, 0.08, -0.02);
    return { shoulder, elbow, hand };
  };
  const leg = (s) => {
    const w = 0.38 * L.legSize;
    const hip = joint(hips, s * 0.22, 0, 0);
    box(hip, w, 0.56, w, pants, 0, -0.28, 0, 0, 0, 0.07);
    box(hip, 0.014, 0.5, 0.012, seam, s * w * 0.18, -0.29, w / 2);
    box(hip, 0.02, 0.18, w * 0.55, seam, s * w * 0.5, -0.17, 0);
    const knee = joint(hip, 0, -0.55, 0);
    ball(knee, w * 0.5, pants, 0, 0, 0);
    box(knee, w, 0.36, w, pants, 0, -0.18, 0);
    box(knee, w + 0.05, 0.27, w + 0.13, boots, 0, -0.43, 0.055, 0, 0, 0.07);
    box(knee, w + 0.07, 0.055, w + 0.18, sole, 0, -0.555, 0.065, 0, 0, 0.02);
    box(knee, w + 0.08, 0.09, w + 0.09, boots, 0, -0.29, 0);
    for (let i = 0; i < 2; i++) box(knee, w * 0.5, 0.025, 0.02, sole, 0, -0.39 - i * 0.07, w / 2 + 0.125);
    if (armored) {
      box(knee, w * 0.82, 0.28, 0.07, trim, 0, -0.17, w / 2 + 0.02);
      box(knee, w * 0.55, 0.16, 0.09, trimDark, 0, 0, w / 2 + 0.03, 0, 0, 0.05);
      box(knee, 0.025, 0.24, 0.03, style === 'futuristic' ? neon : shine, 0, -0.17, w / 2 + 0.06);
    }
    return { hip, knee };
  };
  const right = arm(-1), left = arm(1), legR = leg(-1), legL = leg(1);

  let cape;
  if (L.cape === 'yes') {
    cape = joint(torso, 0, 0.95, -0.3);
    const geo = new THREE.PlaneGeometry(1, 1.75, 16, 8), v = geo.attributes.position;
    for (let i = 0; i < v.count; i++) {
      const x = v.getX(i), down = 0.5 - v.getY(i) / 1.75;
      v.setXYZ(i, x * (0.85 + down * 0.35), -down * 1.75, Math.sin(x * 22) * 0.045 * down - down * 0.08 + x * x * 0.2);
    }
    geo.computeVertexNormals();
    const fabric = m(L.capeColor, 0, 0, 'cloth');
    fabric.side = THREE.DoubleSide;
    mesh(cape, geo, fabric);
    for (const s of [-1, 1]) ball(torso, 0.055, trim, s * 0.36, 0.93, 0.2);
  }

  const makeWeapon = () => {
    const g = new THREE.Group();
    const blade = m(L.blade, 0.55, L.glow), edge = m(shade(L.blade, 0.6), 0.55, L.glow), grip = m(L.handle);
    const pole = L.weapon === 'spear' || L.weapon === 'staff';
    const len = pole ? 2.1 : L.weapon === 'axe' ? 1.15 : 0.36, mid = pole ? 0.4 : L.weapon === 'axe' ? 0.37 : 0;
    cyl(g, 0.036, 0.04, len, grip, 0, mid, 0);
    for (let i = 0; i < 6; i++) ring(g, 0.042, 0.009, leather, 0, -0.14 + i * 0.056, 0, Math.PI * 2, 0, Math.PI / 2);
    if (pole) for (const y of [-0.62, 1.3]) cyl(g, 0.055, 0.055, 0.08, trim, 0, y, 0);
    if (L.weapon === 'spear') {
      plate(g, [[0, 0], [0.14, 0.17], [0, 0.55], [-0.14, 0.17]], 0.035, blade, 0, 1.45, 0);
      box(g, 0.022, 0.42, 0.065, edge, 0, 1.68, 0);
      for (const s of [-1, 1]) cone(g, 0.04, 0.2, trim, s * 0.1, 1.47, 0, -s * 2.3);
      cone(g, 0.06, 0.22, m(L.capeColor), 0, 1.29, 0, Math.PI);
    } else if (L.weapon === 'staff') {
      mesh(g, new THREE.OctahedronGeometry(0.16), blade, 0, 1.66, 0).scale.y = 1.35;
      ring(g, 0.24, 0.028, trim, 0, 1.64, 0, Math.PI * 1.55, Math.PI * 0.72);
      for (let i = 0; i < 4; i++) cone(g, 0.035, 0.32, trim, Math.sin(i * 1.57) * 0.1, 1.45, Math.cos(i * 1.57) * 0.1, -Math.sin(i * 1.57) * 0.5, Math.cos(i * 1.57) * 0.5);
    } else if (L.weapon === 'axe') {
      plate(g, [[0, -0.1], [0.2, -0.16], [0.36, -0.32], [0.48, -0.02], [0.4, 0.3], [0.22, 0.13], [0, 0.1]], 0.05, blade, 0.02, 0.8, 0);
      plate(g, [[0, -0.07], [-0.24, 0], [0, 0.07]], 0.04, edge, -0.02, 0.8, 0);
      cyl(g, 0.065, 0.065, 0.24, trim, 0, 0.8, 0);
      cone(g, 0.045, 0.2, trim, 0, 1.03, 0);
      ring(g, 0.09, 0.018, trim, 0.2, 0.8, 0.04);
    } else {
      plate(g, [[-0.07, 0], [0.07, 0], [0.063, 1.08], [0, 1.34], [-0.063, 1.08]], 0.028, blade, 0, 0.24, 0);
      box(g, 0.022, 0.92, 0.056, edge, 0, 0.77, 0);
      for (const s of [-1, 1]) {
        box(g, 0.24, 0.065, 0.1, trim, s * 0.12, 0.22, 0, s * 0.2);
        ball(g, 0.048, trim, s * 0.245, 0.247, 0);
      }
      mesh(g, new THREE.OctahedronGeometry(0.065), gem, 0, 0.22, 0.065);
      mesh(g, new THREE.OctahedronGeometry(0.085), trim, 0, -0.23, 0);
    }
    return g;
  };
  const count = L.weapon === 'none' ? 0 : L.weapon === 'dual swords' ? 2 : 1;
  const weapons = Array.from({ length: count }, makeWeapon);

  // Merge static parts per joint and material so the detail stays cheap to draw.
  const bake = (group) => {
    const sets = new Map();
    for (const o of [...group.children]) {
      if (!o.userData.bake) { bake(o); continue; }
      o.updateMatrix();
      const geo = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
      if (!sets.has(o.material)) sets.set(o.material, []);
      sets.get(o.material).push(geo.applyMatrix4(o.matrix));
      o.geometry.dispose();
      group.remove(o);
    }
    sets.forEach((list, material) => {
      mesh(group, mergeGeometries(list), material).userData.bake = false;
      list.forEach((g) => g.dispose());
    });
  };
  weapons.forEach(bake);
  bake(root);

  const setDrawn = (drawn) => weapons.forEach((g, i) => {
    (drawn ? (i ? left : right).hand : torso).add(g);
    if (drawn) g.position.set(0, 0, 0);
    else g.position.set(i ? -0.25 : 0.25, 0.75, -0.42);
    g.rotation.set(drawn ? Math.PI / 2 : 0, 0, drawn ? 0 : Math.PI + (i ? 0.5 : -0.5));
  });
  setDrawn(true);

  // Aura: layered shells, jagged bolts or two-tone rising flames.
  let effect = () => {};
  if (L.aura !== 'none') {
    const glowing = (color, opacity) => new THREE.MeshBasicMaterial({ color, opacity, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
    const light = new THREE.PointLight(L.auraColor, 4, 5);
    light.position.set(0, 1.4, -0.9);
    root.add(light);
    if (L.aura === 'glow') {
      const shells = [[0.82, 0.1], [1.02, 0.05]].map(([r, a]) => {
        const shell = new THREE.Mesh(new THREE.CapsuleGeometry(r, 1.5, 6, 20), glowing(L.auraColor, a));
        shell.position.y = 1.55;
        root.add(shell);
        return shell;
      });
      effect = (t) => {
        shells.forEach((s, i) => s.scale.setScalar(1 + Math.sin(t * 3 + i * 2) * 0.05));
        light.intensity = 4 + Math.sin(t * 3);
      };
    } else {
      const flames = L.aura === 'flames';
      const swarm = (geo, material) => {
        const s = new THREE.InstancedMesh(geo, material, 30);
        s.frustumCulled = false;
        root.add(s);
        return s;
      };
      const shape = () => (flames ? new THREE.ConeGeometry(0.1, 0.42, 6) : new THREE.BoxGeometry(0.024, 1, 0.024));
      const outer = swarm(shape(), glowing(L.auraColor, flames ? 0.55 : 0.95));
      const core = flames && swarm(new THREE.ConeGeometry(0.045, 0.24, 5), glowing('#fff1c4', 0.8));
      const o = new THREE.Object3D(), a = new THREE.Vector3(), b = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
      const rnd = (n) => Math.abs(Math.sin(n * 91.7) * 43758.5) % 1;
      effect = (t) => {
        const step = Math.floor(t * 12);
        for (let i = 0; i < 30; i++) {
          if (flames) {
            const u = (t * 0.6 + i * 0.137) % 1, ang = i * 2.4 + t;
            o.position.set(Math.cos(ang) * 0.8 * (1 - u * 0.35), u * 2.8, Math.sin(ang) * 0.62);
            o.rotation.set(0, 0, Math.sin(t * 6 + i) * 0.2);
            o.scale.setScalar(1.25 - u);
          } else {
            // Five bolts of six joined segments.
            const bolt = Math.floor(i / 6), k = i % 6, ang = bolt * 1.257 + step * 0.9;
            const point = (v, n) => v.set(Math.cos(ang) * 0.8 + (rnd(n + step) - 0.5) * 0.35, 0.3 + bolt * 0.25 + n % 7 * 0.27, Math.sin(ang) * 0.6 + (rnd(n + step + 3) - 0.5) * 0.3);
            point(a, bolt * 7 + k);
            point(b, bolt * 7 + k + 1);
            o.position.copy(a).add(b).multiplyScalar(0.5);
            b.sub(a);
            o.scale.set(1, b.length(), 1);
            o.quaternion.setFromUnitVectors(up, b.normalize());
          }
          o.updateMatrix();
          outer.setMatrixAt(i, o.matrix);
          if (core) core.setMatrixAt(i, o.matrix);
        }
        outer.instanceMatrix.needsUpdate = true;
        if (core) core.instanceMatrix.needsUpdate = true;
        light.intensity = 4 + rnd(step) * 2;
      };
    }
  }
  root.scale.set(L.build * L.height, L.height, L.build * L.height);

  const dispose = () => root.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); if (o.isInstancedMesh) o.dispose(); });
  return { root, hips, torso, head, right, left, legR, legL, cape, dual: count === 2, setDrawn, effect, dispose };
}
