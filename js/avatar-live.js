// Entry point both studios load in place of avatar.js (see the import map).
import { createAvatar as build } from './head.js';
export { cleanLook, FIELDS } from './head.js';

// Give the hair more body: push each surface out along its normals.
function thicken(mesh, amount) {
  const { position, normal } = mesh.geometry.attributes;
  for (let i = 0; i < position.count; i++)
    position.setXYZ(i, position.getX(i) + normal.getX(i) * amount, position.getY(i) + normal.getY(i) * amount, position.getZ(i) + normal.getZ(i) * amount);
  mesh.geometry.computeBoundingSphere();
}

export function createAvatar(look) {
  const rig = build(look);
  rig.head.children.forEach((o) => { if (o.material?.vertexColors) thicken(o, 0.014); });
  const eyes = rig.head.children.find((o) => o.isGroup);
  const effect = rig.effect;
  rig.effect = (t) => {
    effect(t);
    eyes.visible = true; // hiding the irises for a blink left the eyes blank
  };
  return rig;
}
