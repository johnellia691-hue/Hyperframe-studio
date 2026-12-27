import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

const HOME = new THREE.Vector3(5, 11, 27); // wide opening view, facing the entrance

export function createCamera(canvas, subject) {
  const camera = new THREE.PerspectiveCamera(52, 1, 0.1, 400);
  const controls = new OrbitControls(camera, canvas);
  Object.assign(controls, { enableDamping: true, dampingFactor: 0.08, enablePan: false, minDistance: 4, maxDistance: 34, minPolarAngle: 0.25, maxPolarAngle: 1.54 });
  const goal = new THREE.Vector3(), move = new THREE.Vector3();
  let resetting = false;
  const follow = () => goal.set(subject.position.x, 1.8, subject.position.z);
  controls.target.copy(follow());
  camera.position.copy(goal).add(HOME);
  controls.addEventListener('start', () => { resetting = false; });

  return {
    camera,
    reset() { resetting = true; },
    update(dt) {
      // Portrait screens get a wider lens so more of the stadium fits.
      const fov = camera.aspect < 1 ? 68 : 52;
      if (camera.fov !== fov) {
        camera.fov = fov;
        camera.updateProjectionMatrix();
      }
      const k = 1 - Math.exp(-6 * dt);
      move.copy(follow()).sub(controls.target).multiplyScalar(k);
      controls.target.add(move);
      camera.position.add(move);
      if (resetting) {
        move.copy(controls.target).add(HOME);
        camera.position.lerp(move, k);
        if (camera.position.distanceTo(move) < 0.05) resetting = false;
      }
      controls.update();
      // Stay above the stands when orbiting far out.
      const r = Math.hypot(camera.position.x, camera.position.z);
      camera.position.y = Math.max(camera.position.y, 0.5, (r - 18) * 0.62 + 2);
      camera.lookAt(controls.target);
    },
  };
}
