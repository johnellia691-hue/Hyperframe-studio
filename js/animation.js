import * as THREE from 'three';

const { lerp, damp, smoothstep } = THREE.MathUtils;
const SWING = 0.95; // seconds
// Keys: [progress, shoulder, elbow, wrist, torso twist]
const KEYS = [[0, -0.15, -0.35, 0, 0], [0.35, -2.7, -0.6, 0.4, -0.55], [0.6, -0.6, -0.1, 1.0, 0.6], [1, -0.15, -0.35, 0, 0]];

function swingPose(p) {
  const i = Math.max(1, KEYS.findIndex((k) => k[0] >= p));
  const a = KEYS[i - 1], b = KEYS[i];
  const u = smoothstep(p, a[0], b[0]);
  return a.map((v, n) => lerp(v, b[n], u));
}

export function createAnimator(anchor) {
  let target = 'idle', walk = 0, phase = 0, heading = 0, swingTime = -1;

  return {
    set(name) { target = name; },
    swing() { if (swingTime < 0) swingTime = 0; },
    update(dt, t, w) {
      walk = damp(walk, target === 'walk' ? 1 : 0, 6, dt);
      phase += dt * 4 * walk;
      const speed = 1.6 * walk;
      heading += (speed / 2.5) * dt;
      anchor.position.x += Math.sin(heading) * speed * dt;
      anchor.position.z += Math.cos(heading) * speed * dt;
      anchor.rotation.y = heading;

      const breathe = Math.sin(t * 2);
      const s = Math.sin(phase) * walk;
      w.hips.position.y = 1.12 + breathe * 0.012 * (1 - walk) + Math.abs(Math.cos(phase)) * 0.07 * walk;
      w.head.rotation.y = Math.sin(t * 0.7) * 0.15 * (1 - walk);
      w.legR.hip.rotation.x = s * 0.6;
      w.legL.hip.rotation.x = -s * 0.6;
      w.legR.knee.rotation.x = Math.max(0, -Math.cos(phase)) * 0.8 * walk;
      w.legL.knee.rotation.x = Math.max(0, Math.cos(phase)) * 0.8 * walk;
      if (w.cape) w.cape.rotation.x = 0.04 + walk * 0.4 + breathe * 0.02;

      let k = null, blend = 0;
      if (swingTime >= 0) {
        swingTime += dt;
        const p = Math.min(swingTime / SWING, 1);
        k = swingPose(p);
        blend = smoothstep(p, 0, 0.12) * (1 - smoothstep(p, 0.75, 1));
        if (p === 1) swingTime = -1;
      }
      const pose = (arm, side, swingStep, attacks) => {
        let x = -0.08 + swingStep * 0.5, elbow = -0.25, wrist = 0;
        if (k && attacks) {
          x = lerp(x, k[1], blend);
          elbow = lerp(elbow, k[2], blend);
          wrist = lerp(wrist, k[3], blend);
        }
        arm.shoulder.rotation.set(x, 0, side * (0.07 + breathe * 0.02));
        arm.elbow.rotation.x = elbow;
        arm.hand.rotation.x = wrist;
      };
      pose(w.right, -1, -s, true);
      pose(w.left, 1, s, w.dual);
      w.torso.rotation.y = lerp(s * 0.08, k ? k[4] * (w.dual ? 0.5 : 1) : 0, blend);
      w.effect(t);
    },
  };
}
