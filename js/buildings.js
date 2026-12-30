// Deterministic procedural buildings. Returns parts in the districts.js format:
// [shape, colour, x, y, z, w, h, d, glow, rotationY], front facing +z.
const P = (shape, c, x, y, z, w, h, d, glow = 0, ry = 0) => [shape, c, x, y, z, w, h, d, glow, ry];
const rnd = (n) => Math.abs(Math.sin(n * 91.7) * 43758.5453) % 1;

// floors, roof, window shape, footprint
const STYLES = {
  modern: { floors: [2, 8], roofs: ['flat', 'flat', 'step'], win: 'wide', plans: ['block', 'wing', 'step', 'twin'] },
  medieval: { floors: [2, 4], roofs: ['gable', 'gable', 'spire'], win: 'tall', plans: ['block', 'wing', 'tower', 'jetty'] },
  scifi: { floors: [4, 11], roofs: ['dome', 'spire', 'flat'], win: 'band', plans: ['step', 'twin', 'round', 'tower'] },
  school: { floors: [2, 3], roofs: ['flat', 'gable'], win: 'wide', plans: ['wing', 'block', 'twin'] },
  village: { floors: [1, 2], roofs: ['gable', 'gable', 'hip'], win: 'tall', plans: ['block', 'wing', 'jetty'] },
  horror: { floors: [2, 4], roofs: ['gable', 'spire', 'broken'], win: 'tall', plans: ['block', 'wing', 'tower'] },
  fantasy: { floors: [2, 6], roofs: ['spire', 'dome', 'spire'], win: 'tall', plans: ['round', 'tower', 'twin'] },
};

export function buildingParts(style, variant, c) {
  const s = STYLES[style] || STYLES.village;
  const r = (i) => rnd(variant * 17 + i + style.length * 101);
  const pick = (list, i) => list[Math.floor(r(i) * list.length)];
  const wall = c.walls[variant % c.walls.length], roof = c.roofs[(variant + 1) % c.roofs.length];
  const plan = s.plans[variant % s.plans.length], top = pick(s.roofs, 2);
  const floors = s.floors[0] + Math.floor(r(1) * (s.floors[1] - s.floors[0] + 1));
  const H = 1.9, h = floors * H + 0.5, w = 4.4 + r(3) * 2.2, d = 4 + r(4);
  const p = [];
  const box = (col, x, y, z, bw, bh, bd, glow, ry) => p.push(P('box', col, x, y, z, bw, bh, bd, glow, ry));

  const window = (x, y, z, i) => {
    const ww = s.win === 'wide' ? 1.1 : 0.7, wh = s.win === 'tall' ? 1.15 : 0.9;
    const broken = style === 'horror' && r(i + 40) > 0.6;
    box(c.trim, x, y, z, ww + 0.2, wh + 0.2, 0.1);
    box(broken ? '#0b0b0e' : c.glass, x, y, z + 0.05, ww, wh, 0.06, broken ? 0 : c.lit);
    box(c.trim, x, y, z + 0.1, 0.06, wh, 0.03);
    box(c.base, x, y - wh / 2 - 0.12, z + 0.12, ww + 0.35, 0.1, 0.25);
    if (broken) box(c.door, x, y, z + 0.14, ww + 0.3, 0.14, 0.05);
  };

  const roofOn = (x, y, z, rw, rd) => {
    if (top === 'gable' || top === 'broken') {
      p.push(P('gable', roof, x, y, z, rw + 0.7, top === 'broken' ? 1.3 : 2.4, rd + 0.5), P('gable', wall, x, y, z, rw - 0.2, top === 'broken' ? 1 : 2, rd + 0.58));
      box(c.base, x + rw * 0.28, y + 1.6, z - 0.8, 0.55, 2, 0.55);
      if (top === 'broken') for (let i = 0; i < 3; i++) box(c.door, x - 1 + i, y + 1.2, z, 0.14, 1.6 + r(i), 0.14);
    } else if (top === 'spire' || top === 'hip') {
      const rh = top === 'hip' ? 1.8 : 4;
      p.push(P('cone', roof, x, y + rh / 2, z, rw + 1.4, rh, rd + 1.4), P('ball', c.trim, x, y + rh + 0.15, z, 0.35, 0.35, 0.35, style === 'fantasy' ? 1 : 0));
    } else if (top === 'dome') {
      p.push(P('ball', c.glass, x, y, z, rw, rw * 0.8, rd, 0.4), P('cyl', c.trim, x, y + rw * 0.55, z, 0.12, 1.8, 0.12));
    } else {
      box(c.base, x, y + 0.15, z, rw + 0.3, 0.3, rd + 0.3);
      box(c.trim, x - rw * 0.2, y + 0.7, z, 1.3, 0.8, 1.1);
      if (top === 'step') box(wall, x + rw * 0.15, y + 0.9, z - 0.3, rw * 0.45, 1.5, rd * 0.5);
    }
  };

  // One volume: walls, plinth, floor bands, windows, roof.
  const volume = (x, z, vw, vd, vh, round) => {
    box(c.base, x, 0.25, z, vw + 0.3, 0.5, vd + 0.3);
    if (round) p.push(P('cyl', wall, x, vh / 2, z, vw, vh, vd));
    else box(wall, x, vh / 2, z, vw, vh, vd);
    const front = z + vd / 2 + 0.04, cols = round ? 1 : Math.max(1, Math.floor(vw / 1.6));
    for (let f = 0; f * H + H < vh; f++) {
      const y = 1.35 + f * H;
      if (round) p.push(P('cyl', c.trim, x, f * H + H + 0.3, z, vw + 0.2, 0.15, vd + 0.2));
      else box(c.trim, x, f * H + H + 0.3, z, vw + 0.12, 0.14, vd + 0.12);
      if (s.win === 'band' && !round) box(c.glass, x, y, z, vw + 0.08, 0.6, vd + 0.08, 0.8);
      else if (f > 0) for (let i = 0; i < cols; i++) window(x + (i - (cols - 1) / 2) * (vw / cols), y, front, f * 7 + i);
    }
    if (!round && ['medieval', 'village'].includes(style)) for (const k of [-0.5, -0.17, 0.17, 0.5]) box(c.door, x + k * vw, vh / 2, front, 0.14, vh, 0.08);
    roofOn(x, vh, z, vw, vd);
  };

  const main = plan === 'round' ? d : w;
  volume(0, 0, main, d, h, plan === 'round');
  if (plan === 'wing') volume(w / 2 + 0.9, 0.7, 2.2, d, Math.max(2.4, h - H), false);
  if (plan === 'tower') volume(-main / 2 - 0.5, 0.5, 2.2, 2.4, h + H * 1.5, true);
  if (plan === 'twin') for (const k of [-1, 1]) volume(k * (main / 2 + 0.6), -0.4, 1.8, 2.6, h * (0.6 + r(6 + k) * 0.6), style === 'fantasy');
  if (plan === 'step') volume(0.5, -0.5, w * 0.55, d * 0.6, h + H * 2, false);
  if (plan === 'jetty') box(wall, 0, h - H / 2, 0.35, w + 0.5, H, d);

  // Entrance: door, step, canopy or arch, and a sign on some variants.
  const z = d / 2 + 0.1;
  box(c.trim, 0, 1.05, z, 1.4, 2.1, 0.12);
  box(c.door, 0, 1, z + 0.08, 1.05, 1.9, 0.08);
  box(c.base, 0, 0.1, z + 0.5, 1.9, 0.2, 0.9);
  if (['medieval', 'fantasy', 'horror'].includes(style)) p.push(P('ball', c.base, 0, 2.15, z, 1.5, 0.7, 0.3));
  else box(roof, 0, 2.3, z + 0.45, 2.2, 0.14, 1.1);
  if (variant % 3 === 0) box(style === 'scifi' ? '#ff3fd0' : roof, 0, 2.75, z + 0.15, 2.4, 0.5, 0.1, style === 'scifi' ? 1 : 0);
  if (floors > 2 && variant % 2 && ['modern', 'village', 'horror'].includes(style)) {
    box(c.base, 0, H * 2 + 0.3, z + 0.35, 2.4, 0.14, 0.8);
    box(c.trim, 0, H * 2 + 0.95, z + 0.72, 2.4, 0.08, 0.08);
    for (let i = -2; i <= 2; i++) box(c.trim, i * 0.55, H * 2 + 0.65, z + 0.72, 0.07, 0.6, 0.07);
  }
  if (style === 'scifi') box('#28e0ff', w / 2 + 0.06, h / 2, z - 0.1, 0.12, h, 0.12, 1);
  if (style === 'fantasy') for (let i = 0; i < 4; i++) box('#8ff5ff', -1.2 + i * 0.8, 2.9, z, 0.18, 0.4, 0.06, 1);
  return p;
}
