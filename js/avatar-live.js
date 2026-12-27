// Entry point both studios load in place of avatar.js (see the import map).
import { createAvatar as build } from './head.js';
export { cleanLook, FIELDS } from './head.js';

// Give the hair more body. The mesh is unindexed: the flat-shaded scalp cap has outward
// normals, while the smooth strand tubes have inward ones, so they are pushed opposite ways.
function thicken(mesh, amount) {
  const { position: p, normal: n } = mesh.geometry.attributes;
  for (let i = 0; i < p.count; i += 3) {
    const flat = [i + 1, i + 2].every((j) => n.getX(i) === n.getX(j) && n.getY(i) === n.getY(j) && n.getZ(i) === n.getZ(j));
    const by = flat ? amount : -amount;
    for (let j = i; j < i + 3; j++) p.setXYZ(j, p.getX(j) + n.getX(j) * by, p.getY(j) + n.getY(j) * by, p.getZ(j) + n.getZ(j) * by);
  }
  mesh.geometry.computeBoundingSphere();
}

export function createAvatar(look) {
  const rig = build(look);
  rig.head.children.forEach((o) => { if (o.material?.vertexColors) thicken(o, 0.022); });
  const eyes = rig.head.children.find((o) => o.isGroup);
  const effect = rig.effect;
  rig.effect = (t) => {
    effect(t);
    eyes.visible = true; // hiding the irises for a blink left the eyes blank
  };
  return rig;
}
