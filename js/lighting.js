// v0.4.8.1: sci-fi and horror lighting. scene.html maps details.js to this file.
// Restyles the world and placed objects only: characters and saved data are untouched.
import * as THREE from 'three';
import { makeWorld as baseWorld, makeAsset as baseAsset, release } from './magic.js';
import { readPrompt } from './worlds.js';
export { release };
let current; // world whose profile newly placed objects should follow

const PROFILES = {
  scifi: {
    exposure: 1, sky: '#1d2760', fog: ['#2b3575', 75, 235],
    sun: ['#f2f1ff', 2], hemi: ['#d3daf5', '#6a5d72', 1.7],
    tint: '#8c97bd', lift: 0.11, self: 0.06,
  },
  horror: {
    exposure: 1.05, sky: '#1b1d30', fog: ['#272a3e', 40, 150],
    sun: ['#b4c2e6', 1.7], hemi: ['#999eb8', '#463c3c', 1.5],
    tint: '#8a8fae', lift: 0.12, self: 0.02,
  },
};
const METAL = ['242a44', '333a58', '1a1e33', '3c4468', '545f8c', '3a4058', '8fa0c8', '2b304a', '8ea0c0', '1b1f33', '2b3047'];
const WINDOWS = ['#28c8ff', '#8f6bff', '#ffc14d', '#3f7dff']; // one per sci-fi building shape
const cache = new Map();

// World materials are shared between worlds, so change copies, never the originals.
function variant(key, source, edit) {
  const id = key + source.uuid;
  if (!cache.has(id)) {
    const m = source.clone();
    m.userData = { tuned: true }; // stops look.js overriding these settings
    m.envMapIntensity = 0.06;
    edit(m);
    cache.set(id, m);
  }
  return cache.get(id);
}

const glass = (color, glow) => (m) => { m.color.set(color); m.emissive.set(color); m.emissiveIntensity = glow; };

function restyle(group, name) {
  const p = PROFILES[name], tint = new THREE.Color(p.tint);
  let shape = 0;
  group.traverse((o) => {
    const m = o.material;
    if (!o.isMesh || !m?.isMeshStandardMaterial) return;
    const hex = m.color.getHexString();
    if (name === 'scifi' && hex === '28c8ff') {
      const i = shape++ % 4;
      o.material = variant('win' + i, m, glass(WINDOWS[i], 0.95));
    } else if (name === 'horror' && hex === 'b4e85a') {
      if (o.isInstancedMesh && m.emissiveIntensity === 1) { // street lamp bulbs: mostly dead
        o.material = variant('dead', m, glass('#5a5146', 0.08));
      } else { // two of the four building shapes keep a dim warm light
        const on = shape++ % 2 === 0;
        o.material = variant(on ? 'warm' : 'dark', m, on ? glass('#ffa64d', 0.55) : glass('#343a52', 0.05));
      }
    } else if (m.emissiveIntensity < 0.1) {
      o.material = variant(name, m, (c) => {
        c.color.lerp(tint, p.lift);
        c.emissive.copy(c.color);
        c.emissiveIntensity = p.self;
        if (name === 'scifi' && METAL.includes(hex)) Object.assign(c, { metalness: 0.45, roughness: 0.32, envMapIntensity: 0.85 });
      });
    }
  });
}

// Fake light pools and glows: additive quads and spheres, no extra dynamic lights.
function radial() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.45, 'rgba(255,255,255,0.4)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g;
  x.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}
const POOL = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
const BALL = new THREE.SphereGeometry(0.3, 8, 6);
let glowMap;

function instanced(group, geometry, material, spots) {
  const mesh = new THREE.InstancedMesh(geometry, material, spots.length), o = new THREE.Object3D(), c = new THREE.Color();
  spots.forEach(([x, y, z, size, color], i) => {
    o.position.set(x, y, z);
    o.scale.setScalar(size);
    o.updateMatrix();
    mesh.setMatrixAt(i, o.matrix);
    mesh.setColorAt(i, c.set(color));
  });
  mesh.frustumCulled = false;
  group.add(mesh);
}

const poolMat = (opacity) => new THREE.MeshBasicMaterial({ map: (glowMap ||= radial()), transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false });
let scifiPool, horrorPool, bulbMat, moonMat;

// Lamp positions match districts.js, generator positions match quality.js.
function extras(group, name) {
  const pools = [], bulbs = [];
  let n = 0;
  for (let z = -80; z <= 80; z += 14) for (const a of [-30, 30]) {
    const x = a - 3.6 + 0.75, k = n++;
    if (name === 'scifi') pools.push([x, 0.09, z, 9, ['#28e0ff', '#7a5cff', '#2f6bff', '#28e0ff', '#ffc14d'][k % 5]]);
    else if (k % 3 === 0) {
      pools.push([x, 0.09, z, 8, '#ffa852']);
      bulbs.push([x, 3.35, z, 1, '#ffc070']);
    }
  }
  if (name === 'scifi') {
    let m = 0;
    for (const a of [-30, 30]) for (let z = -76; z <= 76; z += 19) {
      const k = m++ % 3;
      if (k === 0 && ![-34, 8, 44].some((s) => Math.abs(z - s) < 7)) pools.push([a + 3.7, 0.1, z + 4, 6, '#28e0ff']);
    }
    for (const z of [-12, 12]) for (const x of [-12, 12]) pools.push([x, 0.08, z, 13, x * z > 0 ? '#7a5cff' : '#28b8ff']);
  }
  instanced(group, POOL, name === 'scifi' ? (scifiPool ||= poolMat(0.45)) : (horrorPool ||= poolMat(0.75)), pools);
  if (bulbs.length) instanced(group, BALL, (bulbMat ||= new THREE.MeshBasicMaterial()), bulbs);
  if (name === 'horror') {
    const moon = new THREE.Mesh(BALL, (moonMat ||= new THREE.MeshBasicMaterial({ color: '#dbe6ff', fog: false })));
    moon.position.set(-55, 48, -150);
    moon.scale.setScalar(20);
    group.add(moon);
  }
}

// Placed objects get the same treatment. Glowing parts keep their own look.
export function makeAsset(assetName) {
  const asset = baseAsset(assetName);
  if (asset && PROFILES[current]) restyle(asset, current);
  return asset;
}

export function makeWorld(type, prompt) {
  const world = baseWorld(type, prompt);
  const name = type === 'custom' ? readPrompt(prompt).base : type;
  const p = PROFILES[name];
  current = name;
  const sun = world.group.children.find((o) => o.isDirectionalLight);
  const hemi = world.group.children.find((o) => o.isHemisphereLight);

  // All worlds: a wider, softer, cleaner shadow area at the same map size.
  Object.assign(sun.shadow.camera, { left: -20, right: 20, top: 20, bottom: -20 });
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.bias = -0.0004;

  // Sets exposure each frame, and resets it when switching to an unchanged world.
  const probe = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 0, 0, 0, 0, 0, 0], 3)), new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }));
  probe.userData.owned = true;
  probe.frustumCulled = false;
  probe.onBeforeRender = (renderer) => { renderer.toneMappingExposure = p?.exposure ?? 0.8; };
  world.group.add(probe);
  if (!p) return world;

  sun.color.set(p.sun[0]);
  sun.intensity = p.sun[1];
  hemi.color.set(p.hemi[0]);
  hemi.groundColor.set(p.hemi[1]);
  hemi.intensity = p.hemi[2];

  let done = false;
  const { update } = world;
  return {
    ...world,
    sky: p.sky,
    update(t) {
      update(t); // districts.js resets fog distances here, so ours come after
      if (!done) { // first frame: districts and props have been added by now
        done = true;
        restyle(world.group, name);
        extras(world.group, name);
      }
      const fog = world.group.parent?.fog;
      if (fog) { fog.color.set(p.fog[0]); fog.near = p.fog[1]; fog.far = p.fog[2]; }
    },
  };
}
