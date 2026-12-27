// Parametric Roblox-style character. Returns the same rig shape that animation.js drives.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

// [key, label, default, options (select) | [min, max] (slider) | undefined (color)]
export const FIELDS = {
  Body: [['height', 'Height', 1, [0.75, 1.3]], ['build', 'Body width', 1, [0.75, 1.35]], ['headSize', 'Head size', 1, [0.8, 1.3]], ['armSize', 'Arm thickness', 1, [0.7, 1.4]], ['legSize', 'Leg thickness', 1, [0.7, 1.3]], ['headShape', 'Head shape', 'soft', ['soft', 'blocky', 'round']], ['skin', 'Skin colour', '#e0ab82']],
  Face: [['hair', 'Hairstyle', 'short', ['none', 'short', 'spiky', 'long', 'ponytail', 'mohawk']], ['hairColor', 'Hair colour', '#4a2d1d'], ['eyes', 'Eyes', 'normal', ['normal', 'big', 'narrow']], ['eyeColor', 'Eye colour', '#2b4c7e'], ['brows', 'Brows', 'calm', ['calm', 'fierce', 'worried']], ['mouth', 'Mouth', 'smile', ['smile', 'neutral', 'frown']]],
  Clothes: [['outfit', 'Outfit', 'tunic', ['tunic', 'armor', 'robe']], ['shirt', 'Shirt colour', '#2f5d50'], ['pants', 'Pants colour', '#2b2a33'], ['boots', 'Boot colour', '#4a3022'], ['trim', 'Armor and trim', '#b08d4a'], ['cape', 'Cape', 'no', ['no', 'yes']], ['capeColor', 'Cape colour', '#7a1f2b'], ['extra', 'Accessory', 'none', ['none', 'shoulder pads', 'helmet', 'crown', 'glasses', 'scarf']]],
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

export function createAvatar(look) {
  const L = cleanLook(look);
  const mats = {};
  const m = (color, metal = 0, glow = 0) => (mats[color + metal + glow] ||= new THREE.MeshStandardMaterial({ color, metalness: metal, roughness: metal ? 0.35 : 0.75, emissive: color, emissiveIntensity: glow }));
  const mesh = (p, geo, mat, x = 0, y = 0, z = 0, rz = 0, rx = 0) => {
    const o = new THREE.Mesh(geo, mat);
    o.position.set(x, y, z);
    o.rotation.set(rx, 0, rz);
    o.castShadow = true;
    p.add(o);
    return o;
  };
  const box = (p, w, h, d, mat, x, y, z, rz, rx, r = 0.07) => mesh(p, new RoundedBoxGeometry(w, h, d, 2, Math.min(r, w / 2.1, h / 2.1, d / 2.1)), mat, x, y, z, rz, rx);
  const ball = (p, r, mat, x, y, z) => mesh(p, new THREE.SphereGeometry(r, 12, 8), mat, x, y, z);
  const cone = (p, r, h, mat, x, y, z, rz, rx) => mesh(p, new THREE.ConeGeometry(r, h, 6), mat, x, y, z, rz, rx);
  const joint = (p, x = 0, y = 0, z = 0) => {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    p.add(g);
    return g;
  };

  const root = new THREE.Group();
  const hips = joint(root, 0, 1.12, 0), torso = joint(hips), head = joint(torso, 0, 1, 0);
  const skin = m(L.skin), shirt = m(L.shirt), pants = m(L.pants), boots = m(L.boots), hair = m(L.hairColor);
  const armored = L.outfit === 'armor', trim = m(L.trim, 0.65), dark = m('#17161b');

  box(torso, 0.86, 0.96, 0.46, shirt, 0, 0.5, 0, 0, 0, 0.12);
  box(torso, 0.9, 0.13, 0.5, m('#3a2a20'), 0, 0.1, 0);
  box(torso, 0.16, 0.15, 0.04, trim, 0, 0.1, 0.26);
  if (armored) box(torso, 0.78, 0.56, 0.56, trim, 0, 0.64, 0, 0, 0, 0.14);
  if (L.outfit === 'robe') mesh(hips, new THREE.CylinderGeometry(0.45, 0.68, 0.85, 16, 1, true), m(L.shirt), 0, -0.36, 0).material.side = THREE.DoubleSide;
  else box(hips, 0.88, 0.26, 0.48, pants, 0, -0.04, 0);

  head.scale.setScalar(L.headSize);
  if (L.headShape === 'round') ball(head, 0.36, skin, 0, 0.33, 0);
  else box(head, 0.66, 0.62, 0.6, skin, 0, 0.32, 0, 0, 0, L.headShape === 'soft' ? 0.2 : 0.04);
  const front = L.headShape === 'round' ? 0.34 : 0.305;
  const eye = { normal: [0.11, 0.09], big: [0.14, 0.14], narrow: [0.13, 0.045] }[L.eyes];
  for (const s of [-1, 1]) {
    box(head, ...eye, 0.03, m('#f4efe8'), s * 0.14, 0.34, front);
    box(head, eye[0] * 0.55, eye[1] * 0.85, 0.03, m(L.eyeColor), s * 0.135, 0.34, front + 0.012);
    box(head, 0.17, 0.035, 0.04, L.hair === 'none' ? dark : hair, s * 0.145, 0.45, front, s * { calm: 0.04, fierce: 0.3, worried: -0.28 }[L.brows]);
  }
  const lips = m('#8a453a');
  box(head, 0.12, 0.028, 0.03, lips, 0, 0.16, front);
  if (L.mouth !== 'neutral') for (const s of [-1, 1]) box(head, 0.06, 0.028, 0.03, lips, s * 0.075, L.mouth === 'smile' ? 0.175 : 0.145, front, s * (L.mouth === 'smile' ? 0.5 : -0.5));

  if (L.hair !== 'none') {
    if (L.hair !== 'mohawk') {
      box(head, 0.72, 0.2, 0.66, hair, 0, 0.64, -0.02, 0, 0, 0.1);
      box(head, 0.7, 0.42, 0.18, hair, 0, 0.44, -0.29);
    }
    if (L.hair === 'long') box(head, 0.74, 0.8, 0.18, hair, 0, 0.2, -0.33);
    if (L.hair === 'ponytail') cone(head, 0.17, 0.75, hair, 0, 0.2, -0.46, 0, Math.PI - 0.35);
    if (L.hair === 'spiky') for (let i = 0; i < 11; i++) cone(head, 0.12, 0.34, hair, Math.sin(i * 2.4) * 0.27, 0.77, Math.cos(i * 2.4) * 0.22, -Math.sin(i * 2.4) * 0.6, Math.cos(i * 2.4) * 0.5);
    if (L.hair === 'mohawk') for (let i = 0; i < 6; i++) cone(head, 0.11, 0.4, hair, 0, 0.74 - Math.abs(i - 2) * 0.02, 0.24 - i * 0.11, 0, (2 - i) * 0.2);
  }
  if (L.extra === 'helmet') {
    box(head, 0.8, 0.34, 0.74, trim, 0, 0.67, 0, 0, 0, 0.16);
    cone(head, 0.09, 0.34, trim, 0, 0.98, 0);
  }
  if (L.extra === 'crown') for (let i = 0; i < 8; i++) cone(head, 0.07, 0.24, m('#e5b94a', 0.7), Math.sin((i * Math.PI) / 4) * 0.29, 0.84, Math.cos((i * Math.PI) / 4) * 0.27);
  if (L.extra === 'glasses') {
    for (const s of [-1, 1]) mesh(head, new THREE.TorusGeometry(0.1, 0.018, 6, 16), dark, s * 0.14, 0.34, front + 0.04);
    box(head, 0.09, 0.025, 0.02, dark, 0, 0.35, front + 0.04);
  }
  if (L.extra === 'scarf') {
    box(torso, 0.66, 0.2, 0.6, trim, 0, 0.98, 0);
    box(torso, 0.18, 0.5, 0.07, trim, 0.2, 0.68, 0.3);
  }

  const arm = (s) => {
    const w = 0.32 * L.armSize;
    const shoulder = joint(torso, s * (0.45 + w / 2), 0.84, 0);
    ball(shoulder, w * 0.56, shirt, 0, 0, 0);
    box(shoulder, w, 0.46, w, shirt, 0, -0.22, 0);
    if (L.extra === 'shoulder pads' || armored) box(shoulder, w + 0.16, 0.22, w + 0.18, trim, s * 0.04, 0.08, 0, -s * 0.2);
    const elbow = joint(shoulder, 0, -0.46, 0);
    ball(elbow, w * 0.5, shirt, 0, 0, 0);
    box(elbow, w, 0.42, w, armored ? trim : skin, 0, -0.21, 0);
    const hand = joint(elbow, 0, -0.49, 0);
    box(hand, w * 0.9, 0.2, w * 0.9, skin, 0, 0, 0);
    return { shoulder, elbow, hand };
  };
  const leg = (s) => {
    const w = 0.38 * L.legSize;
    const hip = joint(hips, s * 0.22, 0, 0);
    box(hip, w, 0.56, w, pants, 0, -0.28, 0);
    const knee = joint(hip, 0, -0.55, 0);
    ball(knee, w * 0.5, pants, 0, 0, 0);
    box(knee, w, 0.36, w, pants, 0, -0.18, 0);
    box(knee, w + 0.04, 0.24, w + 0.16, boots, 0, -0.45, 0.07);
    return { hip, knee };
  };
  const right = arm(-1), left = arm(1), legR = leg(-1), legL = leg(1);

  let cape;
  if (L.cape === 'yes') {
    cape = joint(torso, 0, 0.95, -0.3);
    box(cape, 0.94, 1.75, 0.06, m(L.capeColor), 0, -0.87, -0.02);
  }

  const makeWeapon = () => {
    const g = new THREE.Group();
    const blade = m(L.blade, 0.55, L.glow), grip = m(L.handle);
    const long = L.weapon === 'spear' || L.weapon === 'staff';
    box(g, 0.07, long ? 2.1 : L.weapon === 'axe' ? 1.1 : 0.36, 0.07, grip, 0, long ? 0.4 : L.weapon === 'axe' ? 0.35 : 0, 0);
    if (L.weapon === 'spear') cone(g, 0.13, 0.48, blade, 0, 1.68, 0);
    else if (L.weapon === 'staff') {
      ball(g, 0.18, blade, 0, 1.58, 0);
      mesh(g, new THREE.TorusGeometry(0.24, 0.03, 6, 20), trim, 0, 1.58, 0);
    } else if (L.weapon === 'axe') {
      box(g, 0.48, 0.4, 0.07, blade, 0.22, 0.75, 0);
      cone(g, 0.09, 0.26, blade, -0.15, 0.75, 0, Math.PI / 2);
    } else {
      box(g, 0.44, 0.08, 0.12, trim, 0, 0.21, 0);
      ball(g, 0.075, trim, 0, -0.22, 0);
      box(g, 0.12, 1.1, 0.04, blade, 0, 0.8, 0, 0, 0, 0.015);
      cone(g, 0.085, 0.22, blade, 0, 1.45, 0).scale.z = 0.35;
    }
    return g;
  };
  const count = L.weapon === 'none' ? 0 : L.weapon === 'dual swords' ? 2 : 1;
  const weapons = Array.from({ length: count }, makeWeapon);
  const setDrawn = (drawn) => weapons.forEach((g, i) => {
    (drawn ? (i ? left : right).hand : torso).add(g);
    if (drawn) g.position.set(0, 0, 0);
    else g.position.set(i ? -0.25 : 0.25, 0.75, -0.42);
    g.rotation.set(drawn ? Math.PI / 2 : 0, 0, drawn ? 0 : Math.PI + (i ? 0.5 : -0.5));
  });
  setDrawn(true);

  // Aura: a soft shell, or particles that flicker (lightning) or rise (flames).
  let effect = () => {};
  if (L.aura !== 'none') {
    const fx = new THREE.MeshBasicMaterial({ color: L.auraColor, transparent: true, opacity: L.aura === 'glow' ? 0.13 : 0.75, blending: THREE.AdditiveBlending, depthWrite: false });
    const light = new THREE.PointLight(L.auraColor, 4, 5);
    light.position.set(0, 1.4, -0.9);
    root.add(light);
    if (L.aura === 'glow') {
      const shell = mesh(root, new THREE.CapsuleGeometry(0.95, 1.5, 6, 20), fx, 0, 1.55, 0);
      shell.castShadow = false;
      effect = (t) => shell.scale.setScalar(1 + Math.sin(t * 3) * 0.04);
    } else {
      const flames = L.aura === 'flames';
      const parts = new THREE.InstancedMesh(flames ? new THREE.ConeGeometry(0.08, 0.34, 5) : new THREE.BoxGeometry(0.025, 0.36, 0.025), fx, 34);
      parts.frustumCulled = false;
      root.add(parts);
      const o = new THREE.Object3D();
      effect = (t) => {
        const step = Math.floor(t * 12);
        for (let i = 0; i < 34; i++) {
          const u = flames ? (t * 0.6 + i * 0.137) % 1 : Math.abs(Math.sin(i * 91.7 + step * 13.3));
          const a = i * 2.4 + (flames ? t : step);
          o.position.set(Math.cos(a) * 0.85, u * 2.8, Math.sin(a) * 0.65);
          o.rotation.z = flames ? 0 : Math.sin(i * 7 + step) * 1.2;
          o.scale.setScalar(flames ? 1.2 - u : 1);
          o.updateMatrix();
          parts.setMatrixAt(i, o.matrix);
        }
        parts.instanceMatrix.needsUpdate = true;
      };
    }
  }
  root.scale.set(L.build * L.height, L.height, L.build * L.height);

  const dispose = () => root.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); if (o.isInstancedMesh) o.dispose(); });
  return { root, hips, torso, head, right, left, legR, legL, cape, dual: count === 2, setDrawn, effect, dispose };
}
