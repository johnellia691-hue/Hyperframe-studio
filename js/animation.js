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

export function createAnimator(w) {
  let target = 'idle', walk = 0, phase = 0, heading = 0, swingTime = -1;

  return {
    set(name) { target = name; },
    swing() { if (swingTime < 0) swingTime = 0; },
    update(dt, t) {
      walk = damp(walk, target === 'walk' ? 1 : 0, 6, dt);
      phase += dt * 4 * walk;
      // Walk a circle of radius 2.5 so the warrior stays in the arena.
      const speed = 1.6 * walk;
      heading += (speed / 2.5) * dt;
      w.root.position.x += Math.sin(heading) * speed * dt;
      w.root.position.z += Math.cos(heading) * speed * dt;
      w.root.rotation.y = heading;

      const breathe = Math.sin(t * 2);
      const s = Math.sin(phase) * walk;
      w.hips.position.y = 1.12 + breathe * 0.012 * (1 - walk) + Math.abs(Math.cos(phase)) * 0.07 * walk;
      w.head.rotation.y = Math.sin(t * 0.7) * 0.18 * (1 - walk);
      w.legR.hip.rotation.x = s * 0.6;
      w.legL.hip.rotation.x = -s * 0.6;
      w.legR.knee.rotation.x = Math.max(0, -Math.cos(phase)) * 0.8 * walk;
      w.legL.knee.rotation.x = Math.max(0, Math.cos(phase)) * 0.8 * walk;
      w.left.shoulder.rotation.set(s * 0.55, 0, 0.05 + breathe * 0.025);
      w.left.elbow.rotation.x = -0.2 - 0.2 * walk;

      let arm = -0.15 - s * 0.25 + breathe * 0.03, elbow = -0.35, wrist = 0, twist = s * 0.08;
      if (swingTime >= 0) {
        swingTime += dt;
        const p = Math.min(swingTime / SWING, 1);
        const k = swingPose(p);
        const blend = smoothstep(p, 0, 0.12) * (1 - smoothstep(p, 0.75, 1));
        arm = lerp(arm, k[1], blend);
        elbow = lerp(elbow, k[2], blend);
        wrist = lerp(wrist, k[3], blend);
        twist = lerp(twist, k[4], blend);
        if (p === 1) swingTime = -1;
      }
      w.right.shoulder.rotation.set(arm, 0, -0.05);
      w.right.elbow.rotation.x = elbow;
      w.right.hand.rotation.x = wrist;
      w.torso.rotation.y = twist;

      const pulse = Math.sin(t * 5);
      w.auras.forEach((a, i) => a.scale.set(1 + pulse * 0.08 * (i + 1), 1, 1 + pulse * 0.1));
      w.glow.intensity = 4 + pulse;
    },
  };
}
