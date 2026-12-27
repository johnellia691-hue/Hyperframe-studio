// Entry point both studios load in place of avatar.js (see the import map).
// Keeps the irises visible: hiding them for a blink left the eyes blank.
import { createAvatar as build } from './head.js';
export { cleanLook, FIELDS } from './head.js';

export function createAvatar(look) {
  const rig = build(look);
  const eyes = rig.head.children.find((o) => o.isGroup);
  const effect = rig.effect;
  rig.effect = (t) => {
    effect(t);
    eyes.visible = true;
  };
  return rig;
}
