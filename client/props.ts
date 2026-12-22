import * as THREE from 'three';
import { createCar, createCharacter } from './assets/index.ts';

const lambert = (color: number) => new THREE.MeshLambertMaterial({ color });
const shell = lambert(0xf2ead8), dark = lambert(0x22343a), on = new THREE.MeshBasicMaterial({ color: 0xff3b2f }), off = lambert(0x4b5557);
const box = new THREE.BoxGeometry(1, 1, 1);
function part(root: THREE.Object3D, material: THREE.Material, x: number, y: number, z: number, w: number, h: number, d: number) {
  const mesh = new THREE.Mesh(box, material);
  mesh.position.set(x, y, z);
  mesh.scale.set(w, h, d);
  mesh.castShadow = true;
  root.add(mesh);
  return mesh;
}

/** Камера без столба: в руках и на земле. */
export function createCamera() {
  const root = new THREE.Group();
  part(root, shell, 0, 0.2, 0, 0.34, 0.3, 0.62);
  part(root, dark, 0, 0.2, 0.36, 0.24, 0.22, 0.14);
  return Object.assign(root, { lamp: part(root, on, 0, 0.39, -0.12, 0.13, 0.1, 0.13) });
}

/** Камера на столбе в сервисе. Отключённая опущена и без красного огонька. */
export function createCameraPost() {
  const root = new THREE.Group(), head = createCamera();
  part(root, dark, 0, 1, 0, 0.13, 2, 0.13);
  head.position.y = 2;
  root.add(head);
  return {
    root,
    set(state: number) {
      root.visible = state > 0;
      head.rotation.x = state === 1 ? 0.25 : 1.1;
      head.lamp.material = state === 1 ? on : off;
    },
  };
}

const blue = new THREE.MeshBasicMaterial({ color: 0x3f8cff }), red = new THREE.MeshBasicMaterial({ color: 0xff4030 });
/** Машина патруля с мигалками и дежурный у входа. Всё в осях сервиса. */
export function createPatrol() {
  const root = new THREE.Group(), car = createCar('police'), officer = createCharacter(0x2f5fd0);
  const lamps = [part(car, blue, -0.3, 1.66, -0.16, 0.42, 0.18, 0.26), part(car, red, 0.3, 1.66, -0.16, 0.42, 0.18, 0.26)];
  car.rotation.y = -Math.PI / 2;
  // Место между очередью и выездом из бокса, маршруты клиентов здесь не проходят.
  car.position.set(0, 0, 8.2);
  officer.root.position.set(-2, 0, 6.1);
  root.add(car, officer.root);
  root.visible = false;
  return {
    root,
    update(active: boolean, dt: number) {
      if (active && !root.visible) car.position.x = 18;
      root.visible = active;
      if (!active) return;
      car.position.x += (9 - car.position.x) * (1 - Math.exp(-3 * dt));
      const blink = Math.floor(performance.now() / 300) % 2;
      lamps.forEach((lamp, i) => { lamp.scale.y = i === blink ? 0.3 : 0.12; });
      officer.animate({ speed: 0, stunned: false, pushing: false }, dt);
    },
  };
}
