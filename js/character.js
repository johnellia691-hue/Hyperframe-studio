import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// Faces +Z; the character's right side is -X.
const cache = {};
function m(color, metal = 0, rough = 0.75) {
  return cache[color + ':' + metal] ||= new THREE.MeshStandardMaterial({ color, metalness: metal, roughness: rough, side: THREE.DoubleSide });
}
function mesh(p, geo, mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
  const o = new THREE.Mesh(geo, mat);
  o.position.set(x, y, z);
  o.rotation.set(rx, ry, rz);
  o.castShadow = o.userData.bake = true;
  p.add(o);
  return o;
}
const box = (p, w, h, d, mat, x, y, z, rx, ry, rz, r = 0.05) =>
  mesh(p, new RoundedBoxGeometry(w, h, d, 2, Math.min(r, w / 2.1, h / 2.1, d / 2.1)), mat, x, y, z, rx, ry, rz);
function joint(p, x = 0, y = 0, z = 0) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  p.add(g);
  return g;
}
// Merge static parts per joint and material to cut draw calls.
function bake(group) {
  const sets = new Map();
  for (const c of [...group.children]) {
    if (!c.userData.bake) { bake(c); continue; }
    c.updateMatrix();
    const g = c.geometry.index ? c.geometry.toNonIndexed() : c.geometry.clone();
    if (!sets.has(c.material)) sets.set(c.material, []);
    sets.get(c.material).push(g.applyMatrix4(c.matrix));
    group.remove(c);
  }
  sets.forEach((list, mat) => { mesh(group, mergeGeometries(list), mat).userData.bake = false; });
}

// Hair tufts: [x, y, z, tiltX, tiltZ, length]
const HAIR = {
  kael: [[-.22,.66,.22,2.3,.5,.34],[-.04,.68,.25,2.2,-.5,.38],[.16,.66,.23,2.4,-.8,.34],[-.2,.74,0,-.2,.7,.3],[.05,.77,.02,-.1,-.3,.34],[.24,.7,-.02,0,-.9,.3],[0,.7,-.2,-1,0,.32],[-.34,.45,-.05,3,-.25,.3],[.34,.45,-.05,3,.25,.3],[0,.3,-.31,3.1,0,.3],[-.2,.32,-.29,3,-.3,.28],[.2,.32,-.29,3,.3,.28]],
  alex: [[-.24,.64,.24,2.4,.7,.4],[-.06,.7,.26,2,-.9,.4],[.18,.67,.24,2.5,-.6,.42],[-.22,.76,0,-.3,.9,.34],[.04,.8,0,0,-.5,.36],[.26,.72,0,0,-1.1,.36],[0,.72,-.22,-1.2,0,.38],[-.36,.4,0,3,-.4,.38],[.36,.4,0,3,.4,.38],[0,.22,-.32,3.2,0,.38],[-.22,.24,-.3,3,-.4,.36],[.22,.24,-.3,3,.4,.36]],
  lucian: [[-.2,.72,.22,.5,-.7,.36],[0,.76,.24,.3,-1,.44],[.18,.72,.18,.2,-1.2,.4],[-.08,.78,0,-.5,-.9,.42],[.14,.76,-.08,-.7,-1,.38],[-.26,.66,.04,-.5,.5,.3],[0,.66,-.24,-1.6,-.3,.36],[-.22,.45,-.3,3.1,-.3,.24],[.2,.45,-.3,3.1,.3,.24]],
};
const LOOK = {
  kael: { hair: 0x17161b, eye: 0x2a1c16, coat: 0x25262b, trim: 0x553a2a, sleeve: 0x202126, metal: 0x5d5f64, legs: 0x1d1c20, boot: 0x46342a, aura: 0x7c22d9, bolt: 0xb45cff },
  alex: { hair: 0x5a3520, eye: 0x4a2a14, coat: 0x6b432b, trim: 0x3d281c, sleeve: 0x2b221e, metal: 0x9a9da3, legs: 0x2e231d, boot: 0x5c3d28, aura: 0x1d6bff, bolt: 0x8ac8ff },
  lucian: { hair: 0xd9d2c4, eye: 0x6e7780, coat: 0x23252b, trim: 0x4a3426, sleeve: 0x1a1b20, metal: 0x3b3e47, legs: 0x1a1b20, boot: 0x25272e, aura: 0xffc94d, bolt: 0xfff3c4 },
};

function makeSword(name, i, L) {
  const g = new THREE.Group();
  const royal = name === 'lucian', dark = royal && i === 1;
  const len = royal ? 1.3 : name === 'alex' ? 0.95 : 1.15;
  const blade = m(dark ? 0x3a3c45 : 0xc5c9d2, 0.75, 0.3);
  const guard = m(royal ? (dark ? 0x25262d : 0xc9a24b) : 0x777a80, 0.7, 0.4);
  box(g, .07, .34, .07, m(royal ? 0x1b1c22 : 0x4a2d1d), 0, 0, 0);
  mesh(g, new THREE.OctahedronGeometry(.085), guard, 0, -.22, 0);
  box(g, royal ? .46 : .36, .07, .1, guard, 0, .2, 0);
  if (royal && !dark) for (const y of [.2, -.22]) mesh(g, new THREE.OctahedronGeometry(.05), m(0x2f6fe0, 0.4, 0.2), 0, y, .07);
  box(g, .11, len, .035, blade, 0, .23 + len / 2, 0, 0, 0, 0, .015);
  mesh(g, new THREE.ConeGeometry(.078, .2, 4), blade, 0, .33 + len, 0).scale.z = .35;
  return { g, len };
}

export function createWarrior(name) {
  const L = LOOK[name], kael = name === 'kael', alex = name === 'alex', lucian = name === 'lucian';
  const skin = m(0xe0ab82), coat = m(L.coat, lucian ? .55 : 0, lucian ? .4 : .8), trim = m(L.trim), steel = m(L.metal, .7, .4);
  const silver = m(0xb9bec7, .8, .3), black = m(0x111114), hairM = m(L.hair, 0, .6), boot = m(L.boot, lucian ? .5 : 0, .6);
  const root = new THREE.Group();
  const hips = joint(root, 0, 1.12, 0), torso = joint(hips), head = joint(torso, 0, 1, 0);

  // Torso and layered outfit
  box(torso, .84, .96, .46, coat, 0, .5, 0, 0, 0, 0, .12);
  box(hips, .9, .34, .5, coat, 0, -.06, 0);
  box(torso, .9, .12, .53, trim, 0, .14, 0);
  box(torso, .17, .14, .04, lucian ? silver : steel, 0, .14, .28);
  box(torso, .5, .14, .5, lucian ? steel : m(L.sleeve), 0, .98, 0);
  if (lucian) {
    box(torso, .76, .52, .12, m(0x343741, .7, .35), 0, .64, .22);
    mesh(torso, new THREE.TorusGeometry(.12, .02, 6, 16), silver, 0, .72, .29);
    for (const s of [-1, 1]) {
      box(torso, .04, .34, .02, silver, s * .14, .66, .29, 0, 0, s * .6);
      box(hips, .34, .44, .1, coat, s * .24, -.2, .23, -.08, 0, s * .06);
      box(hips, .34, .035, .11, silver, s * .24, -.4, .25);
    }
  } else {
    for (const z of [.245, -.245]) {
      box(torso, .1, 1.02, .03, trim, 0, .56, z, 0, 0, .72);
      if (kael || z < 0) box(torso, .1, 1.02, .03, trim, 0, .56, z * 1.02, 0, 0, -.72);
    }
    if (alex) for (const y of [.36, .52, .68]) box(torso, .24, .04, .03, black, 0, y, .265);
    if (kael) box(hips, .22, .24, .14, trim, -.33, -.02, .3);
  }

  // Head and face
  box(head, .66, .6, .6, skin, 0, .32, 0, 0, 0, 0, .2);
  for (const s of [-1, 1]) {
    box(head, .12, .085, .02, m(0xf4efe8), s * .14, .33, .3);
    box(head, .065, .08, .02, m(L.eye), s * .135, .33, .31);
    box(head, .17, .035, .03, lucian ? m(0x8d857a) : hairM, s * .145, .43, .31, 0, 0, s * (alex ? .04 : .16));
  }
  box(head, .045, .09, .04, skin, 0, .25, .31);
  if (kael) box(head, .13, .022, .02, m(0x7a3f35), 0, .14, .3);
  else mesh(head, new THREE.TorusGeometry(.085, .012, 5, 12, Math.PI * .6), m(0x7a3f35), 0, alex ? .21 : .07, .302, 0, 0, Math.PI * (alex ? 1.2 : .2));
  box(head, .72, .24, .66, hairM, 0, .62, -.02, 0, 0, 0, .12);
  box(head, .7, .44, .2, hairM, 0, .42, -.26, 0, 0, 0, .1);
  for (const [x, y, z, rx, rz, len] of HAIR[name]) mesh(head, new THREE.ConeGeometry(.12, len, 5), hairM, x, y, z, rx, 0, rz).scale.z = .65;

  const arm = (s) => {
    const shoulder = joint(torso, s * .59, .84, 0);
    box(shoulder, .3, .52, .34, m(L.sleeve), 0, -.2, 0, 0, 0, 0, .09);
    if (!kael || s > 0) for (let k = 0; k < 3; k++)
      box(shoulder, .46 - k * .04, .15, .52 - k * .04, lucian || k === 0 ? steel : m(L.metal, .6, .5), s * (.03 + k * .025), .12 - k * .11, 0, 0, 0, -s * .22, .07);
    if (lucian) box(shoulder, .47, .03, .53, silver, s * .03, .07, 0, 0, 0, -s * .22);
    const elbow = joint(shoulder, 0, -.46, 0);
    box(elbow, .34, .42, .38, lucian ? coat : trim, 0, -.19, 0, 0, 0, 0, .08);
    for (const y of [-.08, -.3]) box(elbow, .36, .05, .4, lucian ? silver : black, 0, y, 0);
    const hand = joint(elbow, 0, -.49, 0);
    box(hand, .25, .2, .26, lucian ? black : skin, 0, 0, 0, 0, 0, 0, .08);
    box(hand, .08, .1, .1, lucian ? black : skin, -s * .13, .02, .1);
    if (!lucian) box(hand, .27, .08, .28, trim, 0, .07, 0);
    return { shoulder, elbow, hand };
  };
  const leg = (s) => {
    const hip = joint(hips, s * .22, 0, 0);
    box(hip, .36, .58, .4, m(L.legs), 0, -.28, 0, 0, 0, 0, .08);
    const knee = joint(hip, 0, -.55, 0);
    box(knee, .34, .3, .38, m(L.legs), 0, -.1, 0);
    box(knee, .4, .34, .44, boot, 0, -.34, 0, 0, 0, 0, .09);
    box(knee, .41, .2, .58, boot, 0, -.47, .07, 0, 0, 0, .09);
    box(knee, .45, .11, .49, lucian ? silver : boot, 0, -.19, 0);
    if (lucian) box(knee, .24, .24, .12, steel, 0, -.02, .2, 0, 0, Math.PI / 4);
    return { hip, knee };
  };
  const right = arm(-1), left = arm(1), legR = leg(-1), legL = leg(1);

  let cape;
  if (lucian) {
    cape = joint(torso, 0, .97, -.3);
    const g = new THREE.PlaneGeometry(1.05, 2, 8, 6), v = g.attributes.position;
    for (let i = 0; i < v.count; i++) {
      const x = v.getX(i), down = (1 - v.getY(i)) / 2;
      v.setXYZ(i, x * (.8 + down * .4), v.getY(i) - 1, -down * .12 + x * x * .25 + Math.sin(x * 14) * .025 * down);
    }
    g.computeVertexNormals();
    mesh(cape, g, m(0x24262d, 0, .9));
    box(torso, .5, .36, .2, m(0x24262d), 0, .86, -.33, .3, 0, 0, .1);
  }

  // Effects
  const glowMat = (color, opacity, normal) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, blending: normal ? THREE.NormalBlending : THREE.AdditiveBlending });
  const swarm = (p, count, geo, mat) => {
    const s = new THREE.InstancedMesh(geo, mat, count);
    s.frustumCulled = false;
    p.add(s);
    return s;
  };
  const effects = [], dummy = new THREE.Object3D(), a = new THREE.Vector3(), b = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  const put = (s, i) => { dummy.updateMatrix(); s.setMatrixAt(i, dummy.matrix); s.instanceMatrix.needsUpdate = true; };

  // Exactly one sword for Kael, two for Alex and Lucian.
  const swords = (kael ? [1] : [1, -1]).map((side, i) => {
    const { g, len } = makeSword(name, i, L);
    const rest = [side * .5, .06, .28];
    const scabbard = joint(hips, ...rest);
    scabbard.rotation.x = Math.PI + .8;
    box(scabbard, .17, len, .09, m(lucian ? 0x3b2b24 : 0x4a3022), 0, .24 + len / 2, 0);
    box(scabbard, .19, .08, .11, silver, 0, .3, 0);
    box(scabbard, .14, .14, .1, m(lucian ? 0xb9bec7 : 0x9a7b45, .7, .4), 0, .24 + len, 0);
    const fx = joint(g, 0, .23 + len / 2, 0);
    mesh(fx, new RoundedBoxGeometry(.24, len + .12, .14, 2, .06), glowMat(L.aura, .3)).userData.bake = false;
    const bolts = swarm(fx, 14, new THREE.BoxGeometry(1, 1, 1), glowMat(L.bolt, .95));
    const smoke = kael && swarm(fx, 9, new THREE.IcosahedronGeometry(.09, 0), glowMat(0x050008, .45, true));
    effects.push((t) => {
      const seed = Math.floor(t * 14);
      const rnd = (n) => (Math.sin(n * 127.1 + seed * 311.7 + i * 17) * 43758.5) % 1;
      for (let k = 0; k < 14; k++) {
        a.set(rnd(k) * .16, -len / 2 + k * len / 14, rnd(k + 30) * .12);
        b.set(rnd(k + 1) * .16, -len / 2 + (k + 1) * len / 14, rnd(k + 31) * .12);
        dummy.position.copy(a).add(b).multiplyScalar(.5);
        b.sub(a);
        dummy.scale.set(.018, b.length(), .018);
        dummy.quaternion.setFromUnitVectors(up, b.normalize());
        put(bolts, k);
      }
      if (smoke) for (let k = 0; k < 9; k++) {
        const u = (t * .45 + k / 9) % 1;
        dummy.position.set(Math.sin(k * 5 + t * 2) * .18 * u, -len / 2 + u * len * 1.2, Math.cos(k * 3 + t) * .14);
        dummy.scale.setScalar(.4 + Math.sin(u * Math.PI));
        put(smoke, k);
      }
    });
    return { g, fx, rest, hand: side > 0 ? (kael ? right : left).hand : right.hand, side };
  });
  // Dual wielders draw cross-body: the left-hip sword goes to the right hand.

  const motes = swarm(root, 28, new THREE.OctahedronGeometry(.028), glowMat(L.bolt, .8));
  const glow = new THREE.PointLight(L.aura, 3, 5);
  glow.position.set(0, 1.4, .8);
  root.add(glow);

  function setDrawn(drawn) {
    swords.forEach((s, i) => {
      const hand = swords.length === 1 || i === 0 ? right.hand : left.hand;
      (drawn ? hand : hips).add(s.g);
      s.g.position.set(...(drawn ? [0, 0, 0] : s.rest));
      s.g.rotation.set(drawn ? Math.PI / 2 : Math.PI + .8, 0, 0);
      s.fx.visible = drawn;
    });
  }
  setDrawn(false);
  bake(root);
  if (lucian) root.scale.set(1.1, 1.06, 1.1);

  function effect(t) {
    effects.forEach((f) => f(t));
    for (let k = 0; k < 28; k++) {
      const u = (t * .3 + k * .137) % 1, ang = k * 2.4 + t * .6;
      dummy.position.set(Math.cos(ang) * .82, u * 2.9, Math.sin(ang) * .65);
      dummy.quaternion.identity();
      dummy.scale.set(.6, (lucian ? 3.5 : alex ? 2.5 : 1.5) * Math.sin(u * Math.PI), .6);
      put(motes, k);
    }
    glow.intensity = (lucian ? 5 : 3) + Math.sin(t * 6);
  }

  return { root, hips, torso, head, right, left, legR, legL, cape, dual: !kael, setDrawn, effect };
}
