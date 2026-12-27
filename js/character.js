import * as THREE from 'three';

const mat = (color, extra) => new THREE.MeshStandardMaterial({ color, roughness: 0.7, ...extra });
const skin = mat(0xd9a679), armor = mat(0x50586b, { metalness: 0.4 }), cloth = mat(0x49306b);
const leather = mat(0x3a2a20), dark = mat(0x14141a), gold = mat(0xc9a24b, { metalness: 0.6 });

function box(parent, w, h, d, material, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
  m.position.set(x, y, z);
  m.castShadow = true;
  parent.add(m);
  return m;
}

function joint(parent, x, y, z) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  parent.add(g);
  return g;
}

// The warrior faces +Z, so its right side is -X.
export function createWarrior() {
  const root = new THREE.Group();
  const hips = joint(root, 0, 1.12, 0);
  const torso = joint(hips, 0, 0, 0);
  box(torso, 0.9, 0.95, 0.48, armor, 0, 0.5, 0);
  box(torso, 0.94, 0.14, 0.52, leather, 0, 0.08, 0);
  box(torso, 0.34, 0.7, 0.04, cloth, 0, 0.45, 0.26);
  const head = joint(torso, 0, 0.99, 0);
  box(head, 0.56, 0.52, 0.52, skin, 0, 0.28, 0);
  box(head, 0.62, 0.2, 0.58, armor, 0, 0.56, 0);
  box(head, 0.09, 0.09, 0.02, dark, -0.12, 0.3, 0.27);
  box(head, 0.09, 0.09, 0.02, dark, 0.12, 0.3, 0.27);

  const arm = (side) => {
    const shoulder = joint(torso, side * 0.64, 0.86, 0);
    box(shoulder, 0.42, 0.24, 0.48, gold, 0, 0.04, 0);
    box(shoulder, 0.32, 0.46, 0.34, cloth, 0, -0.22, 0);
    const elbow = joint(shoulder, 0, -0.46, 0);
    box(elbow, 0.3, 0.4, 0.32, armor, 0, -0.18, 0);
    const hand = joint(elbow, 0, -0.48, 0);
    box(hand, 0.26, 0.22, 0.28, skin);
    return { shoulder, elbow, hand };
  };
  const leg = (side) => {
    const hip = joint(hips, side * 0.23, 0, 0);
    box(hip, 0.38, 0.55, 0.42, cloth, 0, -0.27, 0);
    const knee = joint(hip, 0, -0.55, 0);
    box(knee, 0.36, 0.45, 0.4, armor, 0, -0.22, 0);
    box(knee, 0.4, 0.16, 0.54, leather, 0, -0.49, 0.06);
    return { hip, knee };
  };
  const right = arm(-1), left = arm(1), legR = leg(-1), legL = leg(1);

  const sword = joint(right.hand, 0, 0, 0);
  sword.rotation.x = Math.PI / 2; // blade points forward from the fist
  box(sword, 0.09, 0.36, 0.09, leather);
  box(sword, 0.12, 0.1, 0.12, gold, 0, -0.22, 0);
  box(sword, 0.46, 0.08, 0.14, gold, 0, 0.21, 0);
  box(sword, 0.13, 1.25, 0.05, mat(0xdfd4ff, { metalness: 0.7, roughness: 0.25, emissive: 0x6d28d9, emissiveIntensity: 0.7 }), 0, 0.87, 0);
  const auras = [[0.26, 0.14, 0.35], [0.42, 0.26, 0.15]].map(([w, d, opacity]) => {
    const a = box(sword, w, 1.4, d, new THREE.MeshBasicMaterial({ color: 0x9333ea, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false }), 0, 0.9, 0);
    a.castShadow = false;
    return a;
  });
  const glow = new THREE.PointLight(0xa855f7, 4, 5);
  glow.position.y = 0.9;
  sword.add(glow);

  return { root, hips, torso, head, right, left, legR, legL, auras, glow };
}
