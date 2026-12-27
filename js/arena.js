import * as THREE from 'three';

const TAU = Math.PI * 2;
const GAP = 0.24; // half-angle of the grand entrance, which faces -Z

function canvasTexture(w, h, draw, rx = 1, ry = 1) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d'));
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(rx, ry);
  t.anisotropy = 4;
  return t;
}

function bricks(rx, ry) {
  return canvasTexture(256, 256, (g) => {
    g.fillStyle = '#5d574f';
    g.fillRect(0, 0, 256, 256);
    for (let row = 0; row < 8; row++)
      for (let i = -1; i < 4; i++) {
        const v = 165 + ((row * 53 + ((i + 4) % 4) * 31) % 60);
        const x = i * 64 + (row % 2) * 32;
        g.fillStyle = `rgb(${v},${v - 8},${v - 20})`;
        g.fillRect(x + 2, row * 32 + 2, 60, 28);
        g.fillStyle = 'rgba(40,32,24,.18)';
        for (let k = 0; k < 14; k++) g.fillRect(x + 4 + ((k * 23 + row * 7) % 54), row * 32 + 4 + ((k * 13) % 22), 3, 2);
      }
  }, rx, ry);
}

const stone = (rx, ry, color = 0xffffff, extra) => {
  const map = bricks(rx, ry);
  return new THREE.MeshStandardMaterial({ map, bumpMap: map, bumpScale: 1.5, color, roughness: 0.95, ...extra });
};
const plain = (color, extra) => new THREE.MeshStandardMaterial({ color, roughness: 0.9, ...extra });

function add(scene, geo, material, x = 0, y = 0, z = 0, cast = true) {
  const m = new THREE.Mesh(geo, material);
  m.position.set(x, y, z);
  m.castShadow = cast;
  m.receiveShadow = true;
  scene.add(m);
  return m;
}

// spots: [x, y, z, rotationY, scaleX, scaleY, scaleZ, color]
function many(scene, geo, material, spots, cast = false) {
  const mesh = new THREE.InstancedMesh(geo, material, spots.length);
  const o = new THREE.Object3D(), c = new THREE.Color();
  spots.forEach(([x, y, z, ry = 0, sx = 1, sy = 1, sz = 1, color], i) => {
    o.position.set(x, y, z);
    o.rotation.y = ry;
    o.scale.set(sx, sy, sz);
    o.updateMatrix();
    mesh.setMatrixAt(i, o.matrix);
    if (color !== undefined) mesh.setColorAt(i, c.set(color));
  });
  mesh.castShadow = cast;
  mesh.receiveShadow = true;
  scene.add(mesh);
}

const polar = (r, a, y) => [Math.sin(a) * r, y, Math.cos(a) * r, a];
const inGate = (a, pad = 0) => Math.abs(a - Math.PI) < GAP + pad;

export function createArena(scene) {
  scene.background = canvasTexture(4, 256, (g) => {
    const sky = g.createLinearGradient(0, 0, 0, 256);
    sky.addColorStop(0, '#2d4a7a');
    sky.addColorStop(0.45, '#8fa6c4');
    sky.addColorStop(0.7, '#f0c999');
    g.fillStyle = sky;
    g.fillRect(0, 0, 4, 256);
  });
  scene.fog = new THREE.Fog(0xcdb8a2, 55, 190);

  // Ground and circular fighting platform (top surface at y = 0).
  const flat = (r, y, material) => { add(scene, new THREE.CircleGeometry(r, 64), material, 0, y, 0, false).rotation.x = -Math.PI / 2; };
  flat(220, -0.65, plain(0x80705a));
  flat(20, -0.6, plain(0xb89a6e));
  add(scene, new THREE.CylinderGeometry(10, 10.6, 0.6, 64), stone(20, 1, 0xbbb2a4), 0, -0.31, 0, false);
  flat(10, 0.001, stone(7, 7, 0xc9bfae));
  for (const r of [3.6, 9.4]) add(scene, new THREE.RingGeometry(r, r + 0.22, 64), plain(0x6b4a35), 0, 0.008, 0, false).rotation.x = -Math.PI / 2;

  // Three levels of stepped stands, open at the entrance.
  const profile = [[20, -0.6]], seats = [];
  let r = 20, y = -0.6;
  for (let level = 0; level < 3; level++) {
    y += 1.7;
    profile.push([r, y]);
    for (let step = 0; step < 3; step++) {
      for (let a = level * 0.01; a < TAU; a += 0.75 / r) {
        const n = seats.length;
        if (!inGate(a, 0.04) && (n * 7) % 11 && Math.floor(a * 14 / TAU * 2) % 7)
          seats.push([...polar(r + 0.6, a, y + 0.38), 1, 0.8 + (n % 5) * 0.1, 1, [0x8c3b32, 0x31527a, 0x9a8455, 0x4f6a45, 0x6d4a70, 0xd8cbb0][(n * 13) % 6]]);
        else seats.push([0, -20, 0]);
      }
      r += 1.2;
      profile.push([r, y]);
      y += 0.6;
      profile.push([r, y]);
    }
    y -= 0.6;
    profile.pop();
  }
  profile.push([35.5, y], [35.5, -0.6]);
  const stands = stone(70, 6, 0xb3a896, { side: THREE.DoubleSide, flatShading: true });
  add(scene, new THREE.LatheGeometry(profile.map(([px, py]) => new THREE.Vector2(px, py)), 96, Math.PI + GAP, TAU - GAP * 2), stands, 0, 0, 0, false);
  many(scene, new THREE.BoxGeometry(0.45, 0.75, 0.35), plain(0xffffff), seats);

  // Outer wall, battlements, buttresses and banners.
  add(scene, new THREE.CylinderGeometry(36, 36, 15, 96, 1, true, Math.PI + GAP, TAU - GAP * 2), stone(70, 5, 0xa79d8e, { side: THREE.DoubleSide }), 0, 6.9, 0);
  const merlons = [], buttresses = [], banners = [], poles = [];
  for (let i = 0; i < 90; i++) {
    const a = (i / 90) * TAU;
    if (!inGate(a, 0.02)) merlons.push(polar(36, a, 15));
  }
  for (let i = 0; i < 24; i++) {
    const a = ((i + 0.5) / 24) * TAU;
    if (inGate(a, 0.12)) continue;
    buttresses.push(polar(35.6, a, 8));
    banners.push([...polar(34.9, a, 12), 1, 1, 1, i % 2 ? 0x8e1f25 : 0x1f3f7a]);
    poles.push(polar(34.9, a, 14.3));
  }
  many(scene, new THREE.BoxGeometry(1.4, 1.4, 1.2), stone(1, 1, 0xa79d8e), merlons);
  many(scene, new THREE.BoxGeometry(1.3, 17, 1.3), stone(1, 8, 0xc0b5a3), buttresses, true);
  const cloth = new THREE.PlaneGeometry(2.2, 4.4, 1, 4);
  const pos = cloth.attributes.position;
  for (let i = 0; i < pos.count; i++) if (pos.getY(i) < -2 && Math.abs(pos.getX(i)) < 0.1) pos.setY(i, -2.2);
  many(scene, cloth, plain(0xffffff, { side: THREE.DoubleSide }), banners);
  many(scene, new THREE.BoxGeometry(2.6, 0.18, 0.18), plain(0xc9a24b), poles);

  // Grand entrance: twin towers, arch and raised portcullis.
  const towerStone = stone(8, 8, 0xb8ad9c), roof = plain(0x6a2b27);
  for (const s of [-1, 1]) {
    const [x, , z] = polar(36, Math.PI + s * (GAP + 0.04), 0);
    add(scene, new THREE.CylinderGeometry(2.6, 3, 22, 20), towerStone, x, 10.4, z);
    add(scene, new THREE.ConeGeometry(3.4, 6, 20), roof, x, 24.4, z);
    add(scene, new THREE.PlaneGeometry(2.2, 7), plain(0x8e1f25, { side: THREE.DoubleSide }), x, 13, z + 3.05, false);
  }
  add(scene, new THREE.BoxGeometry(15, 4, 2.4), stone(6, 2, 0xb8ad9c), 0, 14, -35.3);
  add(scene, new THREE.TorusGeometry(6.2, 0.8, 8, 32, Math.PI), towerStone, 0, 6, -35);
  const bars = [];
  for (let i = -5; i <= 5; i++) bars.push([i * 1.1, 10.8, -35.4]);
  many(scene, new THREE.BoxGeometry(0.18, 3, 0.18), plain(0x26231f, { metalness: 0.6 }), bars);

  // Pillars around the sand, and four braziers beside the platform.
  const shafts = [], caps = [];
  for (let i = 0; i < 10; i++) {
    const a = ((i + 0.5) / 10) * TAU;
    if (inGate(a, 0.2)) continue;
    shafts.push(polar(18.6, a, 2.4));
    caps.push(polar(18.6, a, -0.3), polar(18.6, a, 5.6));
  }
  many(scene, new THREE.CylinderGeometry(0.55, 0.7, 6, 12), stone(3, 3), shafts, true);
  many(scene, new THREE.BoxGeometry(1.7, 0.5, 1.7), stone(1, 1), caps, true);
  const flames = [];
  for (let i = 0; i < 4; i++) {
    const [x, , z] = polar(11.5, Math.PI / 4 + (i * Math.PI) / 2, 0);
    add(scene, new THREE.CylinderGeometry(0.5, 0.2, 1.8, 8), plain(0x2c2926, { metalness: 0.6 }), x, 0.3, z);
    const flame = add(scene, new THREE.ConeGeometry(0.36, 1, 8), new THREE.MeshBasicMaterial({ color: 0xffa23a }), x, 1.7, z, false);
    const light = new THREE.PointLight(0xff8a3c, 18, 12);
    light.position.set(x, 2.2, z);
    scene.add(light);
    flames.push({ flame, light });
  }

  // Town beyond the walls, rising toward a castle behind the gate.
  const houses = [], roofs = [];
  const house = (x, z, w, h, i) => {
    houses.push([x, h / 2 - 0.6, z, i, w, h, w, [0xd6c4a0, 0xb9a488, 0xcbb7a0, 0x9d9388][i % 4]]);
    roofs.push([x, h - 0.6 + w * 0.35, z, i + Math.PI / 4, w, w * 0.7, w, [0x7d3529, 0x5b4036, 0x3f4a5c][i % 3]]);
  };
  for (let i = 0; i < 130; i++) {
    const a = i * 2.39996, d = 46 + ((i * 37) % 55);
    house(Math.sin(a) * d, Math.cos(a) * d, 3 + (i % 4), 5 + ((i * 7) % 13), i);
  }
  for (let i = 0; i < 24; i++) house(((i * 17) % 41) - 20, -46 - i * 2.4, 3 + (i % 3), 3 + i * 0.4, i);
  many(scene, new THREE.BoxGeometry(1, 1, 1), plain(0xffffff), houses);
  many(scene, new THREE.ConeGeometry(0.75, 1, 4), plain(0xffffff, { flatShading: true }), roofs);
  for (const [x, h] of [[-9, 26], [0, 36], [10, 29]]) {
    add(scene, new THREE.CylinderGeometry(3.5, 4, h, 12), towerStone, x, h / 2, -110, false);
    add(scene, new THREE.ConeGeometry(4.6, 9, 12), roof, x, h + 4.5, -110, false);
  }

  // Low afternoon sun.
  scene.add(new THREE.HemisphereLight(0xbfd2ff, 0x6b543a, 1.15));
  const sun = new THREE.DirectionalLight(0xffd29a, 2.8);
  sun.position.set(-38, 40, 20);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.normalBias = 0.05;
  Object.assign(sun.shadow.camera, { left: -42, right: 42, top: 42, bottom: -42, far: 130 });
  scene.add(sun);

  return (t) => flames.forEach(({ flame, light }, i) => {
    const f = Math.sin(t * 11 + i * 2) * Math.sin(t * 7 + i);
    flame.scale.y = 1 + f * 0.25;
    light.intensity = 18 + f * 5;
  });
}
