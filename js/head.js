// v0.4.3 stage 3: replaces the avatar's head (skull, face, hair, head accessories).
// Pages map ./js/avatar.js to this file; the base model is imported with ?base.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { createAvatar as baseAvatar, cleanLook, FIELDS } from './avatar.js?base';
export { cleanLook, FIELDS };

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const CY = 0.33, FRONT = 0.3;
const tone = (c, k) => new THREE.Color(c).multiplyScalar(k);

function buildHead(head, L) {
  const round = L.headShape === 'round', n = round ? 2 : L.headShape === 'blocky' ? 9 : 4.5;
  const half = round ? [0.36, 0.36, 0.36] : [0.33, 0.31, 0.3];
  const mats = {};
  const mat = (color, o = {}) => (mats[color + JSON.stringify(o)] ||= new THREE.MeshStandardMaterial({ color, roughness: 0.55, ...o }));
  const sets = new Map();
  const put = (geo, material, x = 0, y = 0, z = 0, rz = 0, rx = 0, ry = 0, s) => {
    const g = geo.index ? geo.toNonIndexed() : geo;
    if (g !== geo) geo.dispose();
    if (s) g.scale(...s);
    g.applyMatrix4(new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), V(1, 1, 1)));
    if (!sets.has(material)) sets.set(material, []);
    sets.get(material).push(g);
  };

  // A point on the head surface by direction (azimuth 0 = face, elevation up), pushed out by `off`.
  const surf = (az, el, off = 1) => {
    const a = THREE.MathUtils.degToRad(az), e = THREE.MathUtils.degToRad(el);
    const d = V(Math.cos(e) * Math.sin(a), Math.sin(e), Math.cos(e) * Math.cos(a));
    const r = Math.pow(d.toArray().reduce((sum, v, i) => sum + Math.pow(Math.abs(v) / half[i], n), 0), -1 / n);
    return d.multiplyScalar(r * off).add(V(0, CY, 0));
  };
  // Wrap flat face shapes onto the curved head.
  const faceZ = (x, y) => (round ? Math.sqrt(Math.max(0.02, 0.1296 - x * x - (y - CY) ** 2)) - FRONT : 0);
  const onFace = (g) => {
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) p.setZ(i, p.getZ(i) + faceZ(p.getX(i), p.getY(i)));
    g.computeVertexNormals();
    return g;
  };
  const shape = (draw) => { const s = new THREE.Shape(); draw(s); return s; };
  const flat = (s, material, z) => { const g = new THREE.ShapeGeometry(s, 14); g.translate(0, 0, FRONT + z); put(onFace(g), material); };
  const line = (pts, radius, material, z = 0.012) => {
    const curve = new THREE.CatmullRomCurve3(pts.map(([x, y]) => V(x, y, FRONT + z + faceZ(x, y))));
    put(new THREE.TubeGeometry(curve, 16, radius, 6), material);
    for (const t of [0, 1]) { const p = curve.getPoint(t); put(new THREE.SphereGeometry(radius, 6, 4), material, p.x, p.y, p.z); }
  };

  const skin = mat(L.skin, { roughness: 0.5 }), shadow = mat('#' + tone(L.skin, 0.84).getHexString());
  if (round) put(new THREE.SphereGeometry(0.36, 32, 24), skin, 0, CY, 0);
  else put(new RoundedBoxGeometry(0.66, 0.62, 0.6, 5, L.headShape === 'soft' ? 0.19 : 0.05), skin, 0, CY, 0);
  for (const s of [-1, 1]) {
    const x = s * (half[0] + 0.005);
    put(new THREE.TorusGeometry(0.05, 0.025, 8, 14), skin, x, 0.3, -0.02, 0, 0, Math.PI / 2);
    put(new THREE.SphereGeometry(0.035, 8, 6), shadow, x - s * 0.005, 0.3, -0.02);
  }

  // Iris painted once: gradient, pupil and two highlights.
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  const disc = (x, y, r, fill) => { g.fillStyle = fill; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); };
  const grad = g.createLinearGradient(0, 0, 0, 128);
  grad.addColorStop(0, '#' + tone(L.eyeColor, 0.35).getHexString());
  grad.addColorStop(1, '#' + tone(L.eyeColor, 1.9).getHexString());
  disc(64, 64, 64, '#' + tone(L.eyeColor, 0.3).getHexString());
  disc(64, 64, 56, grad);
  disc(64, 62, 26, '#0b0a10');
  disc(86, 38, 15, '#fff');
  disc(44, 90, 7, 'rgba(255,255,255,.85)');
  const irisMap = new THREE.CanvasTexture(c);
  irisMap.colorSpace = THREE.SRGBColorSpace;
  const iris = new THREE.MeshBasicMaterial({ map: irisMap });
  const white = mat('#fbf8f2', { emissive: '#3a3836' }), lash = mat('#1d1418');
  const hairDark = L.hair === 'none' ? '#2a1d17' : '#' + tone(L.hairColor, 0.6).getHexString();
  // Eye outline: half width, top height, bottom height, outer corner lift.
  const [w, up, low, lift] = { normal: [0.078, 0.058, 0.048, 0.008], big: [0.088, 0.08, 0.062, 0.006], narrow: [0.085, 0.032, 0.026, 0.006], round: [0.07, 0.072, 0.07, 0], sharp: [0.09, 0.042, 0.036, 0.034], sleepy: [0.08, 0.026, 0.048, -0.008] }[L.eyes];
  const eyes = new THREE.Group();
  const ey = 0.335;
  eyes.position.y = ey;
  for (const s of [-1, 1]) {
    const x = s * 0.14, inner = x - s * w, outer = x + s * w;
    flat(shape((p) => { p.moveTo(inner, ey); p.quadraticCurveTo(x, ey + up * 2, outer, ey + lift); p.quadraticCurveTo(x, ey - low * 2, inner, ey); }), white, 0.004);
    const r = Math.min(w * 0.68, (up + low) * 0.62);
    const disk = new THREE.CircleGeometry(r, 24);
    // Trim the iris to the eyelids.
    const p = disk.attributes.position;
    for (let i = 0; i < p.count; i++) p.setY(i, THREE.MathUtils.clamp(p.getY(i), -low * 0.88, up * 0.88));
    const m = new THREE.Mesh(disk, iris);
    m.position.set(x - s * 0.006, 0, FRONT + 0.009 + faceZ(x, ey));
    eyes.add(m);
    line([[inner, ey], [x, ey + up], [outer, ey + lift]], 0.0125, lash);
    line([[outer, ey + lift], [outer + s * 0.018, ey + lift + 0.014]], 0.007, lash);
    line([[inner, ey - 0.004], [x, ey - low], [outer, ey + lift]], 0.004, shadow, 0.008);
    if (L.eyes === 'sleepy') line([[inner, ey + 0.03], [x, ey + up + 0.028], [outer, ey + 0.02]], 0.008, shadow);
    // Brows: inner, middle, outer heights.
    const [a, b, d] = { calm: [0, 0.018, 0.004], fierce: [-0.042, 0.004, 0.028], worried: [0.036, 0.012, -0.02], raised: [0.032, 0.058, 0.03] }[L.brows];
    const by = 0.452 + (L.eyes === 'big' || L.eyes === 'round' ? 0.022 : 0);
    flat(shape((p) => {
      const x0 = x - s * 0.085, x1 = x + s * 0.095;
      p.moveTo(x0, by + a - 0.018); p.quadraticCurveTo(x, by + b - 0.006, x1, by + d); p.quadraticCurveTo(x, by + b + 0.034, x0, by + a + 0.02);
    }), mat(hairDark), 0.014);
    flat(shape((p) => p.absellipse(s * 0.21, 0.225, 0.05, 0.027, 0, Math.PI * 2)), mat('#e8736a', { transparent: true, opacity: 0.28, depthWrite: false }), 0.003);
  }
  put(new THREE.SphereGeometry(0.034, 12, 8), skin, 0, 0.248, FRONT + faceZ(0, 0.248) - 0.004, 0, -0.3, 0, [1, 1.35, 0.85]);

  const lip = mat('#9c4f47'), mouthDark = mat('#4b1c22'), teeth = mat('#fffdf7', { emissive: '#44423e' });
  const M = 0.15;
  if (L.mouth === 'smile') line([[-0.08, M + 0.025], [-0.035, M - 0.008], [0.035, M - 0.008], [0.08, M + 0.025]], 0.011, lip);
  if (L.mouth === 'frown') line([[-0.075, M - 0.02], [0, M + 0.014], [0.075, M - 0.02]], 0.011, lip);
  if (L.mouth === 'neutral') line([[-0.06, M], [0, M - 0.004], [0.06, M]], 0.01, lip);
  if (L.mouth === 'smirk') line([[-0.065, M - 0.004], [0, M - 0.012], [0.05, M + 0.006], [0.09, M + 0.038]], 0.011, lip);
  if (L.mouth === 'grin') {
    flat(shape((p) => { p.moveTo(-0.105, M + 0.03); p.quadraticCurveTo(0, M + 0.014, 0.105, M + 0.03); p.quadraticCurveTo(0, M - 0.11, -0.105, M + 0.03); }), mouthDark, 0.006);
    flat(shape((p) => { p.moveTo(-0.088, M + 0.022); p.quadraticCurveTo(0, M + 0.008, 0.088, M + 0.022); p.quadraticCurveTo(0, M - 0.045, -0.088, M + 0.022); }), teeth, 0.009);
  }
  if (L.mouth === 'open') {
    flat(shape((p) => p.absellipse(0, M - 0.012, 0.045, 0.054, 0, Math.PI * 2)), mouthDark, 0.006);
    flat(shape((p) => p.absellipse(0, M - 0.04, 0.028, 0.019, 0, Math.PI * 2)), mat('#d9707a'), 0.009);
  }

  // Hair: tapered strands swept along curves, darker at the root.
  const hairMat = mat('#ffffff', { vertexColors: true, roughness: 0.42, side: THREE.DoubleSide });
  const tint = (geo, k) => {
    const col = tone(L.hairColor, k), a = new Float32Array(geo.attributes.position.count * 3);
    for (let i = 0; i < a.length; i += 3) col.toArray(a, i);
    geo.setAttribute('color', new THREE.BufferAttribute(a, 3));
    geo.deleteAttribute('uv');
    return geo;
  };
  let count = 0;
  const strand = (pts, width, thick = width * 0.45, blunt = false) => {
    const curve = new THREE.CatmullRomCurve3(pts), S = 12, R = 6;
    const pos = [], col = [], idx = [];
    const vary = 0.86 + ((count++ * 37) % 10) / 28;
    for (let i = 0; i <= S; i++) {
      const t = i / S, p = curve.getPoint(t), tan = curve.getTangent(t);
      const out = p.clone().sub(V(0, CY, 0)).normalize();
      const side = V(0, 0, 0).crossVectors(tan, out).normalize();
      const nrm = V(0, 0, 0).crossVectors(side, tan).normalize();
      const taper = (blunt ? 1 - t * 0.4 : Math.pow(1 - t, 0.6)) * (0.65 + 0.35 * Math.sin(Math.min(1, t * 2.5) * Math.PI / 2)) + 0.03;
      const color = tone(L.hairColor, vary * (0.72 + 0.6 * t));
      for (let j = 0; j < R; j++) {
        const a = (j / R) * Math.PI * 2;
        pos.push(...p.clone().addScaledVector(side, Math.cos(a) * width * taper).addScaledVector(nrm, Math.sin(a) * thick * taper).toArray());
        col.push(color.r, color.g, color.b);
        if (i < S) {
          const q = i * R + j, r = i * R + ((j + 1) % R);
          idx.push(q, r, q + R, r, r + R, q + R);
        }
      }
    }
    const geo = new THREE.BufferGeometry().setIndex(idx);
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    geo.computeVertexNormals();
    put(geo, hairMat);
  };
  const helmet = L.extra === 'helmet';
  // A strand given as [azimuth, elevation, lift] points that hug the head.
  const lock = (width, ...pts) => strand(pts.map(([a, e, o]) => surf(a, e, helmet ? Math.min(o, 1.08) : o)), width);
  // Close-fitting cap; `edge` is the lowest elevation at each azimuth.
  const cap = (edge, k = 0.82) => {
    const sphere = new THREE.SphereGeometry(1, 40, 24).toNonIndexed(), p = sphere.attributes.position, keep = [];
    for (let i = 0; i < p.count; i += 3) {
      const tri = [0, 1, 2].map((j) => {
        const v = V(p.getX(i + j), p.getY(i + j), p.getZ(i + j)).normalize();
        return [Math.atan2(v.x, v.z) * 57.3, Math.asin(THREE.MathUtils.clamp(v.y, -1, 1)) * 57.3];
      });
      if (tri.every(([a, e]) => e >= edge(Math.abs(a)) - 4)) for (const [a, e] of tri) keep.push(...surf(a, Math.max(e, edge(Math.abs(a))), 1.045).toArray());
    }
    sphere.dispose();
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(keep, 3));
    geo.computeVertexNormals();
    put(tint(geo, k), hairMat);
  };
  const hairline = (a) => (a < 50 ? 46 : a < 100 ? 16 : -28);
  const span = (n2, from, to, fn) => { for (let i = 0; i < n2; i++) fn(from + ((to - from) * i) / (n2 - 1), i); };
  const backAndSides = (end = -22, lift = 1.09) => {
    span(17, 70, 290, (a, i) => lock(0.085, [180 + (a - 180) * 0.3, 82, 1.06], [a, 40 + (i % 2) * 8, lift + 0.05], [a + 8, end + (i % 3) * 5, lift]));
  };
  const h = L.hair;
  if (h !== 'none' && h !== 'mohawk') cap(hairline);
  if (h === 'short') {
    backAndSides();
    span(9, -52, 52, (a, i) => lock(0.072, [a * 0.6 - 25, 80, 1.04], [a - 6, 62, 1.19], [a + 14, 40 + (i % 3) * 4, 1.11]));
  }
  if (h === 'side part') {
    backAndSides();
    span(9, 0, 1, (t) => lock(0.1, [-42, 46 + t * 38, 1.05], [-6 + t * 30, 58 + t * 18, 1.24 - t * 0.08], [52 + t * 40, 30 + t * 14, 1.09]));
    span(4, 0, 1, (t) => lock(0.075, [-42, 48 + t * 34, 1.05], [-66 - t * 20, 50 + t * 12, 1.12], [-80 - t * 30, 14, 1.07]));
  }
  if (h === 'spiky') {
    backAndSides(-14);
    for (let i = 0; i < 34; i++) {
      const az = i * 137.5, el = 88 - i * 1.7;
      lock(0.085, [az, el - 8, 1.02], [az, el, 1.3], [az + 10, Math.min(89, el + 9), 1.52 + (i % 3) * 0.06]);
    }
    span(5, -40, 40, (a) => lock(0.065, [a, 66, 1.05], [a + 6, 54, 1.28], [a + 18, 40, 1.27]));
  }
  if (h === 'long' || h === 'bob') {
    const tip = h === 'long' ? -0.34 : 0.04;
    span(21, 62, 298, (a, i) => {
      const low2 = surf(a, -8, 1.14);
      const end = V(low2.x * (h === 'bob' ? 0.84 : 1.04), tip + (i % 3) * 0.04, low2.z * (h === 'bob' ? 0.84 : 1.02));
      strand([surf(180 + (a - 180) * 0.3, 82, 1.06), surf(a, 38, helmet ? 1.08 : 1.17), low2, V(low2.x * 1.04, (low2.y + tip) / 2, low2.z * 1.02), end], 0.092, 0.038);
    });
    // Curtain fringe parted near the middle.
    for (const s of [-1, 1]) span(5, 0, 1, (t) => lock(0.085, [s * 4, 80 - t * 8, 1.04], [s * (20 + t * 26), 62 - t * 12, 1.19], [s * (48 + t * 30), 30 - t * 30, 1.12]));
  }
  if (h === 'ponytail') {
    span(20, 15, 345, (a, i) => lock(0.08, [a, a < 60 || a > 300 ? 50 : -10, 1.05], [(a + 180) / 2, 58, 1.13], [180, 36 - (i % 3) * 3, 1.1]));
    for (let i = 0; i < 13; i++) {
      const x = ((i % 5) - 2) * 0.045, z = -0.39 - (i % 3) * 0.035;
      strand([V(x * 0.3, 0.53, -0.32), V(x, 0.62, z - 0.1), V(x * 1.6, 0.28, z - 0.17), V(x * 2.4, -0.02 - (i % 4) * 0.06, z - 0.09)], 0.075);
    }
    put(new THREE.TorusGeometry(0.085, 0.035, 8, 16), mat(L.trim, { metalness: 0.6 }), 0, 0.56, -0.36, 0, 1);
    for (const s of [-1, 1]) lock(0.04, [s * 20, 52, 1.06], [s * 50, 30, 1.14], [s * 58, -14, 1.1]);
  }
  if (h === 'mohawk') {
    cap((a) => (a < 50 ? 52 : a < 100 ? 34 : -16), 0.4);
    for (let i = 0; i < 27; i++) {
      const t = Math.floor(i / 3) / 8, ang = 48 + t * 172, az = ang > 90 ? 180 : 0, el = ang > 90 ? 180 - ang : ang;
      const x = ((i % 3) - 1) * 0.038;
      const pts = [surf(az, el, 1), surf(az, el, helmet ? 1.05 : 1.34), surf(az, Math.max(-20, el - (az ? 20 : -14)), helmet ? 1.08 : 1.62 - t * 0.22)];
      strand(pts.map((p, k) => p.setX(x * (1 - k * 0.3))), 0.062, 0.05);
    }
  }
  if (h === 'curly') {
    for (let i = 0; i < 70; i++) {
      const az = i * 137.5, el = 86 - i * 1.45, front = Math.cos(az / 57.3) > 0.55;
      if (front && el < 46) continue;
      const base = surf(az, el, helmet ? 1.01 : 1.09), out = base.clone().sub(V(0, CY, 0)).normalize();
      const u = V(0, 0, 0).crossVectors(out, V(0.3, 1, 0.2)).normalize(), v = V(0, 0, 0).crossVectors(out, u);
      strand(Array.from({ length: 9 }, (_, k) => base.clone().addScaledVector(out, k * 0.011).addScaledVector(u, Math.cos(k * 1.2 + i) * 0.06).addScaledVector(v, Math.sin(k * 1.2 + i) * 0.06)), 0.037, 0.035);
    }
  }
  if (h === 'braids') {
    backAndSides(-18, 1.07);
    for (const s of [-1, 1]) {
      span(4, 0, 1, (t) => lock(0.085, [s * 3, 58 + t * 26, 1.05], [s * (38 + t * 24), 50 + t * 6, 1.15], [s * (82 + t * 30), 4, 1.11]));
      for (let k = 0; k < 3; k++) strand(Array.from({ length: 22 }, (_, i) => {
        const t = i / 21, a = t * 22 + (k * Math.PI * 2) / 3, fat = 1 - t * 0.45;
        return V(s * (0.37 + Math.sin(t * 3) * 0.03) + Math.sin(a) * 0.045 * fat, 0.36 - t * 0.78, -0.05 + t * 0.2 + Math.sin(a * 2) * 0.03 * fat);
      }), 0.05, 0.045, true);
      put(new THREE.TorusGeometry(0.038, 0.018, 6, 12), mat(L.trim, { metalness: 0.6 }), s * 0.375, -0.4, 0.145, 0, Math.PI / 2);
    }
  }

  // Head accessories
  const trim = mat(L.trim, { metalness: 0.6, roughness: 0.3 }), trimDark = mat('#' + tone(L.trim, 0.55).getHexString(), { metalness: 0.6 });
  const gem = mat(L.auraColor, { emissive: L.auraColor, emissiveIntensity: 0.6 }), top = half[1] + CY;
  if (helmet) {
    const shell = new THREE.SphereGeometry(1, 28, 14, 0, Math.PI * 2, 0, Math.PI / 2);
    put(shell, trim, 0, 0.53, 0, 0, 0, 0, [half[0] * 1.3, top - 0.34, half[2] * 1.32]);
    put(new THREE.TorusGeometry(1, 0.08, 8, 32), trimDark, 0, 0.54, 0, 0, Math.PI / 2, 0, [half[0] * 1.3, half[2] * 1.32, 0.4]);
    for (const s of [-1, 1]) put(new RoundedBoxGeometry(0.07, 0.34, 0.26, 2, 0.03), trim, s * (half[0] + 0.045), 0.37, -0.05);
    const style = L.armorStyle;
    if (style === 'medieval') {
      put(new RoundedBoxGeometry(0.055, 0.2, 0.05, 2, 0.02), trim, 0, 0.46, half[2] + 0.07);
      put(new THREE.TorusGeometry(0.27, 0.05, 6, 20, Math.PI), mat(L.capeColor), 0, 0.6, -0.02, 0, 0, Math.PI / 2, [1, 1.3, 0.7]);
    } else if (style === 'fantasy') {
      put(new THREE.OctahedronGeometry(0.07), gem, 0, 0.62, half[2] * 1.33);
      for (const s of [-1, 1]) for (let i = 0; i < 3; i++) put(new THREE.ConeGeometry(0.05, 0.42 - i * 0.08, 8), mat('#e8ecf2', { metalness: 0.7 }), s * (0.45 + i * 0.05), 0.78 - i * 0.09, -0.08, -s * (0.5 + i * 0.3), 0, 0, [1, 1, 0.4]);
    } else put(new RoundedBoxGeometry(0.62, 0.07, 0.05, 2, 0.02), style === 'futuristic' ? gem : lash, 0, 0.55, half[2] * 1.32);
  }
  if (L.extra === 'crown') {
    const gold = mat('#e5b94a', { metalness: 0.75, roughness: 0.25 }), y = top + 0.11;
    put(new THREE.CylinderGeometry(0.27, 0.25, 0.09, 24, 1, true), mat('#e5b94a', { metalness: 0.75, roughness: 0.25, side: THREE.DoubleSide }), 0, y, 0);
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4, x = Math.sin(a) * 0.265, z = Math.cos(a) * 0.265;
      put(new THREE.ConeGeometry(0.05, i % 2 ? 0.1 : 0.18, 6), gold, x, y + (i % 2 ? 0.09 : 0.13), z);
      if (!(i % 2)) put(new THREE.OctahedronGeometry(0.033), gem, x * 1.04, y, z * 1.04);
    }
  }
  if (L.extra === 'glasses') {
    const z = FRONT + (round ? 0.075 : 0.055);
    for (const s of [-1, 1]) {
      put(new THREE.TorusGeometry(0.108, 0.011, 8, 28), lash, s * 0.14, 0.335, z);
      put(new THREE.BoxGeometry(0.014, 0.016, z + 0.04), lash, s * (half[0] + 0.02), 0.35, z / 2 - 0.02);
      put(new THREE.BoxGeometry(half[0] - 0.225, 0.016, 0.014), lash, s * (0.248 + (half[0] - 0.225) / 2), 0.35, z);
    }
    line([[-0.033, 0.35], [0, 0.366], [0.033, 0.35]], 0.009, lash, z - FRONT);
  }

  sets.forEach((list, material) => {
    const mesh = new THREE.Mesh(mergeGeometries(list), material);
    list.forEach((item) => item.dispose());
    mesh.castShadow = !material.transparent;
    head.add(mesh);
  });
  // Eyes: shift the group's children down so it can squash around the eye line to blink.
  head.add(eyes);
  return { eyes, irisMap };
}

export function createAvatar(look) {
  const L = cleanLook(look);
  const rig = baseAvatar({ ...L, hair: 'none' });
  rig.head.traverse((o) => o.geometry?.dispose());
  rig.head.clear();
  const { eyes, irisMap } = buildHead(rig.head, L);
  const { effect, dispose } = rig;
  const offset = Math.random() * 4;
  rig.effect = (t) => {
    effect(t);
    const open = (t + offset) % 4.2 > 0.13;
    // Only the irises hide during a blink; lids and whites stay.
    eyes.visible = open;
  };
  rig.dispose = () => { irisMap.dispose(); dispose(); };
  return rig;
}
