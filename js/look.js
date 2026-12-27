// Shared look for the Character Creator and Scene Builder (v0.4.3, stage 1).
// Scene.onBeforeRender is three.js's hook before each frame, so both studios get the same rendering.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

const setups = new WeakMap();
let busy = false; // building the reflection map renders a scene of its own

function setup(renderer, scene) {
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const rim = new THREE.DirectionalLight(0xbcd4ff, 2.2); // edge light from behind the subject
  scene.add(rim);
  // Built between frames, never during one.
  setTimeout(() => {
    busy = true;
    const pmrem = new THREE.PMREMGenerator(renderer);
    const room = new RoomEnvironment(renderer);
    scene.environment = pmrem.fromScene(room, 0.04).texture;
    room.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); });
    pmrem.dispose();
    busy = false;
  });
  return rim;
}

function tune(o) {
  if (o.isDirectionalLight && o.castShadow) o.shadow.normalBias = 0.025;
  const m = o.material;
  if (!m?.isMeshStandardMaterial || m.userData.tuned) return;
  m.userData.tuned = true;
  const metal = m.metalness > 0.3;
  m.envMapIntensity = metal ? 1.15 : 0.22; // strong reflections on metal only
  if (metal) m.roughness = Math.min(m.roughness, 0.27);
  else if (!m.map) m.roughness = Math.min(m.roughness, 0.6); // slight sheen on skin and leather
}

THREE.Scene.prototype.onBeforeRender = function (renderer, scene, camera) {
  if (busy) return;
  let rim = setups.get(scene);
  if (!rim) setups.set(scene, (rim = setup(renderer, scene)));
  rim.position.set(-camera.position.x, 7, -camera.position.z);
  scene.traverse(tune);
};
