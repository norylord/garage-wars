import {
  BoxGeometry, Color, DirectionalLight, Group, HemisphereLight, Mesh, MeshStandardMaterial,
  PerspectiveCamera, Scene, Vector3, WebGLRenderer,
} from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { mapFor } from '../shared/map.ts';
import { createPart, createCar, createCharacter, createItem, createRide, createTool, createWorld, GARAGE_COLORS } from './assets/index.ts';
import type { CharacterModel, CharacterPose } from './assets/types.ts';
import { createArmor, createBox, createGate, createGearItem, createGarageExtras, createHandcuffs,
  createMarket, createNails, createSkunkCloud, createToolStars, createVip, createWeapon,
  createLimo, createPuddle, createTrap, createRats, createRackLock, createNitro } from './assets/index.ts';

// preview.html?size=8 показывает карту на восемь игроков.
const MAP = mapFor(Number(new URLSearchParams(location.search).get('size')) || 8);
const canvas = document.querySelector('canvas')!;
const renderer = new WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
const scene = new Scene();
scene.background = new Color(0x5f8f5a);
const world = createWorld(MAP);
scene.add(world.root, new HemisphereLight(0xdcecff, 0x6f8a4a, 1.15));
const sun = new DirectionalLight(0xffe2b0, 2.5);
sun.position.set(-40, 80, 36);
sun.castShadow = true;
Object.assign(sun.shadow.camera, { left: -80, right: 80, top: 80, bottom: -80, far: 220 });
sun.shadow.camera.updateProjectionMatrix();
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.normalBias = .024;
scene.add(sun);

const camera = new PerspectiveCamera(42, 1, .05, 300);
const controls = new OrbitControls(camera, canvas);
controls.enableDamping = true;
controls.minDistance = .7;
controls.maxDistance = 270;
controls.maxPolarAngle = Math.PI*.48;
const models: { label: string; model: Group; size: number }[] = [];
const actors: { actor: CharacterModel; pose: CharacterPose }[] = [];
const poses = ['Покой', 'Бег', 'Оглушение', 'Толчок'];
GARAGE_COLORS.forEach((color, i) => {
  const actor = createCharacter(color);
  actors.push({ actor, pose: { speed: i === 1 ? 6 : 0, stunned: i === 2, pushing: i === 3 } });
  models.push({ label: poses[i] ?? `Механик ${i + 1}`, model: actor.root, size: 2.1 });
});
for (const [kind,label] of [['sedan','Седан'],['pickup','Пикап'],['hatchback','Хетчбэк']] as const)
  models.push({ label, model: createCar(kind), size: 4.5 });
for (const [kind,label] of [['wrench','Ключ'],['jack','Домкрат'],['scanner','Сканер']] as const)
  models.push({ label, model: createTool(kind), size: 1.35 });
for (const [kind,label] of [['oil','Масло'],['rats','Крысы'],['lock','Замок'],['bell','Колокольчик'],['trap','Капкан']] as const)
  models.push({ label, model: createItem(kind), size: 1.35 });

for (const [kind,label] of [['oil','Золотая канистра'],['wheel','Спортивное колесо'],['engine','Мотор']] as const)
  models.push({ label, model: createPart(kind), size: .8 });

models.push({ label: 'Хот-род механика', model: createRide(0xdf5835).root, size: 4.5 });
const rats = createRats();
models.push(
  { label: 'Золотой лимузин', model: createLimo(), size: 5.6 },
  { label: 'Масляная лужа', model: createPuddle(), size: 2.2 },
  { label: 'Взведённый капкан', model: createTrap(), size: .8 },
  { label: 'Бегающие крысы', model: rats.root, size: 2.6 },
  { label: 'Цепь на стойку', model: createRackLock(), size: 2.6 },
  { label: 'Баллоны нитро', model: createNitro(), size: .9 },
);

const gate = createGate(), idleGate = createGate(), cloud = createSkunkCloud();
gate.set('next');
models.push(
  { label: 'Маскировочная коробка', model: createBox(), size: 1.65 },
  { label: 'Следующие ворота', model: gate.root, size: 8 },
  { label: 'Неактивные ворота', model: idleGate.root, size: 8 },
  { label: 'Чёрный рынок', model: createMarket(), size: 2.8 },
  { label: 'VIP-клиент', model: createVip(), size: 4.5 },
  { label: 'Облако скунса', model: cloud.root, size: 8.5 },
  { label: 'Россыпь гвоздей', model: createNails(), size: 2.4 },
);
for (const [kind,label] of [['spray','Баллончик'],['cracker','Петарды'],['glue','Клей'],
  ['skunk','Скунс в клетке'],['pick','Отмычки'],['box','Сложенная коробка'],['cash','Пачка денег']] as const)
  models.push({ label, model: createGearItem(kind), size: .95 });
for (const [kind,label] of [['paint','Краскомёт'],['magnet','Магнит'],['nails','Ящик гвоздей']] as const) {
  const ride = createRide(0xdf5835);
  ride.body.add(createWeapon(kind), createArmor());
  models.push({ label, model: ride.root, size: 4.8 });
}
for (const level of [2,3]) {
  const model = createTool('wrench');
  const sample = new Group();
  sample.add(model,createToolStars(level));
  models.push({ label: `Ключ · уровень ${level}`, model: sample, size: 1.5 });
}
const cuffed = createCharacter(GARAGE_COLORS[0]!);
cuffed.root.add(createHandcuffs());
models.push({ label: 'Наручники', model: cuffed.root, size: 2.1 });

const extras = createGarageExtras(GARAGE_COLORS[0]!);
const { x, z, turn } = MAP.garages[0].floor;
extras.root.position.set(x,0,z);
extras.root.rotation.y = turn;
world.root.add(extras.root);
const upgrades = { bays: 3, queue: 4, sign: true, siren: true, generator: true, safe: 1, dark: true };

const gallery = new Group();
scene.add(gallery);
const select = document.querySelector('select')!;
const rowZ = 0;
const widths = models.map(({size}) => Math.max(3,size+1));
const rowWidth = widths.reduce((a,b) => a+b,0);
let left = -rowWidth/2;
models.forEach(({ label, model }, i) => {
  const width = widths[i]!;
  model.position.set(left+width/2, 0, rowZ);
  left += width;
  gallery.add(model);
  select.add(new Option(label, String(i)));
});
const plinth = new Mesh(new BoxGeometry(rowWidth,.5,10), new MeshStandardMaterial({ color:0x829694 }));
plinth.position.set(0,-.25,rowZ);
plinth.receiveShadow = true;
gallery.add(plinth);
const mapButton = document.querySelector<HTMLButtonElement>('#map')!;
const rowButton = document.querySelector<HTMLButtonElement>('#row')!;
let view: 'map'|'row'|'model' = 'map';
function frame() {
  const focus = new Vector3();
  let span = 2 * MAP.radius;
  if (view === 'row') { focus.z = rowZ; span = rowWidth; }
  if (view === 'model') {
    const entry = models[Number(select.value)]!;
    focus.copy(entry.model.position);
    focus.y = entry.size*.26;
    span = entry.size*1.35;
  }
  const direction = view === 'map' ? new Vector3(.055,.99,.69) :
    view === 'row' ? new Vector3(0,.62,1) : new Vector3(.6,.74,1);
  const height = view === 'map' ? 2 * MAP.radius : view === 'row' ? 6 : span;
  const halfFov = Math.tan(camera.fov*Math.PI/360);
  const nearestCorner = view === 'map' ? MAP.radius*direction.clone().normalize().z : 0;
  const distance = Math.max(span/camera.aspect,height)*.56 / halfFov + nearestCorner;
  controls.maxDistance = Math.max(270, distance*1.1);
  camera.far = controls.maxDistance + 180;
  camera.updateProjectionMatrix();
  controls.target.copy(focus);
  camera.position.copy(focus).addScaledVector(direction.normalize(), distance);
  world.root.visible = view === 'map';
  gallery.visible = !world.root.visible;
  controls.update();
  mapButton.setAttribute('aria-pressed',String(view === 'map'));
  rowButton.setAttribute('aria-pressed',String(view === 'row'));
}
mapButton.onclick = () => { view = 'map'; select.value = ''; frame(); };
rowButton.onclick = () => { view = 'row'; select.value = ''; frame(); };
select.onchange = () => { view = select.value ? 'model' : 'row'; frame(); };
function resize() {
  renderer.setSize(canvas.clientWidth, canvas.clientHeight, false);
  camera.aspect = canvas.clientWidth/canvas.clientHeight;
  camera.updateProjectionMatrix();
  frame();
}
window.addEventListener('resize',resize);
resize();
let previous = performance.now();
renderer.setAnimationLoop((now) => {
  const dt = Math.max(0,Math.min(.1,(now-previous)/1000));
  previous = now;
  for (const {actor,pose} of actors) actor.animate(pose,dt);
  if (gallery.visible) {
    rats.animate(now/1000);
    cloud.animate(now/1000);
  } else extras.set(upgrades,now/1000);
  controls.update();
  world.setFocus(controls.target, camera.position);
  renderer.render(scene,camera);
});
