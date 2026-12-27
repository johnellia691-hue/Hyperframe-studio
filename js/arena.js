import * as THREE from 'three';

const mat = (color, extra) => new THREE.MeshStandardMaterial({ color, roughness: 0.92, ...extra });

function blocks(scene, size, spots, color) {
  const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(...size), mat(0xffffff), spots.length);
  const o = new THREE.Object3D(), c = new THREE.Color();
  spots.forEach(([x, y, z, ry = 0], i) => {
    o.position.set(x, y, z);
    o.rotation.y = ry;
    o.updateMatrix();
    mesh.setMatrixAt(i, o.matrix);
    mesh.setColorAt(i, c.set(color).multiplyScalar(0.82 + ((i * 37) % 11) / 30));
  });
  mesh.receiveShadow = true;
  scene.add(mesh);
}

export function createArena(scene) {
  scene.background = new THREE.Color(0x12141d);
  scene.fog = new THREE.Fog(0x12141d, 14, 34);

  const floor = [], walls = [];
  for (let x = -8; x <= 8; x++)
    for (let z = -8; z <= 8; z++) floor.push([x * 1.5, -0.15 - ((x * 7 + z * 13) & 3) * 0.008, z * 1.5]);
  blocks(scene, [1.45, 0.3, 1.45], floor, 0x666a73);

  for (let side = 0; side < 4; side++) {
    const a = side * Math.PI / 2, s = Math.sin(a), c = Math.cos(a);
    const put = (u, y) => walls.push([c * u + s * 12, y, -s * u + c * 12, a]);
    for (let row = 0; row < 5; row++)
      for (let i = -7; i <= 7; i++) put(i * 1.6 + (row % 2) * 0.8, 0.4 + row * 0.8);
    for (let i = -7; i <= 7; i += 2) put(i * 1.6, 4.4);
  }
  blocks(scene, [1.55, 0.76, 0.9], walls, 0x575b68);

  const flames = [];
  const shaft = new THREE.CylinderGeometry(0.45, 0.55, 4, 10);
  const cap = new THREE.BoxGeometry(1.3, 0.35, 1.3);
  const stone = mat(0x777a84, { flatShading: true });
  for (let i = 0; i < 8; i++) {
    const a = (i + 0.5) * Math.PI / 4, x = Math.sin(a) * 8.5, z = Math.cos(a) * 8.5;
    for (const [geo, y] of [[shaft, 2], [cap, 0.17], [cap, 4.15]]) {
      const m = new THREE.Mesh(geo, stone);
      m.position.set(x, y, z);
      m.castShadow = m.receiveShadow = true;
      scene.add(m);
    }
    if (i % 2) continue;
    const flame = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.45, 7), new THREE.MeshBasicMaterial({ color: 0xffa24a }));
    flame.position.set(x * 0.92, 2.6, z * 0.92);
    const light = new THREE.PointLight(0xff8a3c, 22, 13);
    light.position.copy(flame.position);
    scene.add(flame, light);
    flames.push({ flame, light });
  }

  scene.add(new THREE.HemisphereLight(0x8fa0d0, 0x2a2018, 1.1));
  const moon = new THREE.DirectionalLight(0xbfd0ff, 1.8);
  moon.position.set(5, 10, 6);
  moon.castShadow = true;
  moon.shadow.mapSize.set(1024, 1024);
  Object.assign(moon.shadow.camera, { left: -11, right: 11, top: 11, bottom: -11 });
  scene.add(moon);

  return (t) => flames.forEach(({ flame, light }, i) => {
    const f = Math.sin(t * 11 + i * 2) * Math.sin(t * 7 + i);
    flame.scale.y = 1 + f * 0.25;
    light.intensity = 22 + f * 5;
  });
}
