import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

const HOME = new THREE.Vector3(3.6, 2.2, 6.4);

export function createCamera(canvas, subject) {
  const camera = new THREE.PerspectiveCamera(52, 1, 0.1, 80);
  const controls = new OrbitControls(camera, canvas);
  Object.assign(controls, { enableDamping: true, dampingFactor: 0.08, enablePan: false, minDistance: 3, maxDistance: 11, minPolarAngle: 0.25, maxPolarAngle: 1.52 });
  const goal = new THREE.Vector3(), move = new THREE.Vector3();
  let resetting = false;
  const follow = () => goal.set(subject.position.x, 1.4, subject.position.z);
  controls.target.copy(follow());
  camera.position.copy(goal).add(HOME);
  controls.addEventListener('start', () => { resetting = false; });

  return {
    camera,
    reset() { resetting = true; },
    update(dt) {
      const k = 1 - Math.exp(-6 * dt);
      move.copy(follow()).sub(controls.target).multiplyScalar(k);
      controls.target.add(move);
      camera.position.add(move);
      if (resetting) {
        move.copy(controls.target).add(HOME);
        camera.position.lerp(move, k);
        if (camera.position.distanceTo(move) < 0.02) resetting = false;
      }
      controls.update();
      // Keep the camera inside the walls.
      camera.position.x = THREE.MathUtils.clamp(camera.position.x, -11.2, 11.2);
      camera.position.z = THREE.MathUtils.clamp(camera.position.z, -11.2, 11.2);
      camera.lookAt(controls.target);
    },
  };
}
