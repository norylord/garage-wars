import * as THREE from 'three';
import { mapFor } from '../shared/map.ts';
import { createCar, createWorld } from './assets/index.ts';
import { createSky, type Beam } from './sky.ts';

const renderer = new THREE.WebGLRenderer({ canvas: document.querySelector('canvas')!, antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
renderer.shadowMap.enabled = true;
const scene = new THREE.Scene(), map = mapFor(4), world = createWorld(map);
const sun = new THREE.DirectionalLight(), sky = new THREE.HemisphereLight();
const focus = new THREE.Vector3(0, 0, -map.road);
sun.target.position.copy(focus);
sun.position.set(-20, 40, 18).add(focus);
sun.castShadow = true;
sun.shadow.mapSize.set(1024, 1024);
Object.assign(sun.shadow.camera, { left: -25, right: 25, top: 25, bottom: -25, far: 100 });
sun.shadow.camera.updateProjectionMatrix();
sun.shadow.normalBias = .05;
scene.add(world.root, sun, sun.target, sky);
const weather = createSky(scene, sun, sky);
weather.setMap(map);
const own = { x: -3, z: focus.z + .7, angle: Math.PI / 2.5 };
const others = [{ x: 4, z: focus.z - 1.5, angle: -1.9 }];
function addCar(kind: 'pickup' | 'sedan', b: Beam) {
  const car = createCar(kind);
  car.position.set(b.x, 0, b.z);
  car.rotation.y = b.angle;
  scene.add(car);
}
addCar('pickup', own);
addCar('sedan', others[0]!);

const camera = new THREE.PerspectiveCamera(42, 1, .1, 150);
camera.position.set(0, 19, 13).add(focus);
camera.lookAt(focus);
world.setFocus(focus, camera.position);
function resize() {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight, false);
}
addEventListener('resize', resize);
resize();
const input = (id: string) => document.querySelector<HTMLInputElement>('#' + id)!;
const state = { dark: 0, rain: 0, fog: 0 }, lights = input('lights');
for (const key of ['dark', 'rain', 'fog'] as const) {
  const control = input(key);
  control.oninput = () => { state[key] = control.valueAsNumber; };
}
const off: Beam[] = [];
let last = performance.now();
renderer.setAnimationLoop(now => {
  weather.update(state, focus, camera.position, lights.checked ? others : off, lights.checked ? own : null,
    Math.min(.1, Math.max(0, now - last) / 1000));
  last = now;
  renderer.render(scene, camera);
});
