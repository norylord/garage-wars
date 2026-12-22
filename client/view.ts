import type { Room } from '@colyseus/sdk';
import * as THREE from 'three';
import type { GameState } from '../server/state.ts';
import { mapFor } from '../shared/map.ts';
import type { MapDef } from '../shared/map-types.ts';
import { GADGETS, GAME, JOBS, MARKET, cameraPoint, canSee, isBlind, signPoint } from '../shared/game.ts';
import { GARAGE_COLORS, createCar, createCharacter, createGearItem, createItem, createPart, createTool, createVip, createWorld } from './assets/index.ts';
import type { CarKind, CharacterModel } from './assets/types.ts';
import { buildPrompt } from './prompt.ts';
import { icon } from './icons.ts';
import { createEffects } from './effects.ts';
import { createRides } from './rides.ts';
import { createEventView } from './event-view.ts';
import { RIDE } from '../shared/ride.ts';
import { createCamera, createCameraPost, createPatrol } from './props.ts';
import { createCityView, createGraffiti } from './city-view.ts';
import type { GearItem } from './assets/gear.ts';
import { createStage } from './stage.ts';
import { onSettings, settings, type Quality } from './settings.ts';
import type { createAudio } from './audio.ts';

interface Actor { slot: number; model: CharacterModel; label: HTMLSpanElement; seen: number }
interface CarActor { root: THREE.Group; label: HTMLSpanElement; text: HTMLElement; bar: HTMLElement; progress: number; busy: number; paint: THREE.Group | null }

const GADGET_MODELS: Record<string, 'oil' | 'rats' | 'lock' | 'trap'> = { puddle: 'oil', rats: 'rats', lock: 'lock', trap: 'trap' };
const isGear = (kind: string): kind is GearItem => kind === 'cash' || (!GADGET_MODELS[kind] && [...GADGETS, ...MARKET].some((g) => g.kind === kind));
const CAR_MODELS: CarKind[] = ['sedan', 'pickup', 'hatchback'];
/** Геометрия общая, а буферы экземпляров у каждой модели свои. */
const dispose = (root: THREE.Object3D) => {
  root.removeFromParent();
  root.traverse((o) => { if (o instanceof THREE.InstancedMesh) o.dispose(); });
};
const turnTo = (root: THREE.Object3D, angle: number, k: number) => {
  const turn = angle - root.rotation.y;
  root.rotation.y += Math.atan2(Math.sin(turn), Math.cos(turn)) * k;
};

const plank = new THREE.BoxGeometry(2.1, 0.8, 0.1), post = new THREE.BoxGeometry(0.12, 1.5, 0.12), bar = new THREE.BoxGeometry(0.7, 0.13, 0.13);
const wood = new THREE.MeshLambertMaterial({ color: 0x5b3a22 }), red = new THREE.MeshBasicMaterial({ color: 0xff3b2f });
const face = (text: string, color: string) => {
  const canvas = Object.assign(document.createElement('canvas'), { width: 420, height: 160 }), c = canvas.getContext('2d')!;
  c.fillStyle = '#fff3d6'; c.fillRect(0, 0, 420, 160);
  c.fillStyle = color; c.fillRect(12, 12, 396, 136);
  c.fillStyle = '#fff3d6'; c.font = '900 66px "Arial Black", Arial, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
  c.fillText(text, 210, 84, 370);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  return [wood, wood, wood, wood, new THREE.MeshLambertMaterial({ map }), wood];
};
const limoActions = new Set(['hook', 'unhook', 'service']);
const FACES = { open: face('ОТКРЫТО', '#2f8a4c'), closed: face('ЗАКРЫТО', '#c8321f') };

/** Красный крест над сломанным инструментом. */
function createCross() {
  const root = new THREE.Group();
  for (const side of [1, -1]) {
    const mesh = new THREE.Mesh(bar, red);
    mesh.rotation.set(-0.9, 0, side * Math.PI / 4, 'XYZ');
    root.add(mesh);
  }
  return root;
}

const CAMERA_OFFSET = new THREE.Vector3(0, 19, 13);
const SUN_OFFSET = new THREE.Vector3(-20, 40, 18);
/** Низкое утреннее солнце заставки и меню. */
const DAWN_OFFSET = new THREE.Vector3(-30, 24, 16);
const GRASS = 0x5f8f5a;
/** Кольцо, на котором разыгрывается сценка в меню. */
export const MENU_SIZE = 8;

export function createView(canvas: HTMLCanvasElement, labels: HTMLElement, audio: ReturnType<typeof createAudio>) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(GRASS);
  // В игре туман отодвинут за карту, а в меню прячет её край.
  const fog = scene.fog = new THREE.Fog(GRASS, 400, 500);
  const sky = new THREE.HemisphereLight(0xdcecff, 0x6f8a4a, 1.15);
  scene.add(sky);
  const sun = new THREE.DirectionalLight(0xffe2b0, 2.5);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.normalBias = 0.05;
  Object.assign(sun.shadow.camera, { left: -34, right: 34, top: 34, bottom: -34, near: 1, far: 100 });
  scene.add(sun, sun.target);

  /** Всё, что зависит от размера карты. */
  function buildLevel(map: MapDef) {
    const root = new THREE.Group(), world = createWorld(map);
    // Камера всегда смотрит с юга, поэтому и таблички всех сервисов повёрнуты на юг.
    const signs = map.garages.map((_, slot) => {
      const at = signPoint(map, slot), sign = new THREE.Group();
      const board = new THREE.Mesh(plank, FACES.open), leg = new THREE.Mesh(post, wood);
      board.position.y = 1.75;
      board.rotation.x = -0.6;
      leg.position.set(0, 0.75, -0.1);
      board.castShadow = leg.castShadow = true;
      sign.add(leg, board);
      sign.position.set(at.x, 0, at.z);
      root.add(sign);
      return board;
    });
    const guards = map.garages.map(({ floor }, slot) => {
      const at = cameraPoint(map, slot), post = createCameraPost(), patrol = createPatrol();
      post.root.position.set(at.x, 0, at.z);
      patrol.root.position.set(floor.x, 0, floor.z);
      post.root.rotation.y = patrol.root.rotation.y = floor.turn;
      post.set(0);
      root.add(post.root, patrol.root);
      return { post, patrol };
    });
    root.add(world.root);
    scene.add(root);
    return { map, world, signs, guards, root };
  }
  let level = buildLevel(mapFor(MENU_SIZE));

  const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 150);
  const target = new THREE.Vector3();
  const actors = new Map<string, Actor>();
  const cars = new Map<string, CarActor>();
  const items = new Map<string, THREE.Group>();
  const crosses = new Map<string, THREE.Group>();
  const point = new THREE.Vector3();
  const effects = createEffects(scene);
  const rides = createRides(scene, effects), event = createEventView(scene, level.map);
  const city = createCityView(scene, level.map, sun, sky, effects, rides);
  const offset = CAMERA_OFFSET.clone(), ahead = new THREE.Vector3();
  let room: Room<any, GameState> | null = null;
  let snap = true;

  const resize = () => {
    renderer.setSize(innerWidth, innerHeight, false);
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
  };
  addEventListener('resize', resize);
  resize();

  let quality: Quality = 'high';
  const pixelRatio = () => Math.min(devicePixelRatio, { high: 2, medium: 1.25, low: 1 }[quality]);

  /** Снимок всей карты сверху: фон миникарты всегда совпадает с настоящей картой. */
  function snapshot(): HTMLCanvasElement {
    const { radius } = level.map, w = radius * 2, d = w, shadow = sun.shadow.camera;
    const top = new THREE.OrthographicCamera(-w / 2, w / 2, d / 2, -d / 2, 1, 120);
    top.position.set(0, 80, 0);
    top.up.set(0, 0, -1);
    top.lookAt(0, 0, 0);
    sun.target.position.set(0, 0, 0);
    sun.position.copy(SUN_OFFSET).multiplyScalar(2);
    const side = shadow.right, far = shadow.far;
    const setShadow = (size: number, depth: number) => {
      Object.assign(shadow, { left: -size, right: size, top: size, bottom: -size, far: depth });
      shadow.updateProjectionMatrix();
    };
    if (room) city.noon(target, camera.position);
    setShadow(radius + 10, 220);
    // Прозрачное окно в кронах уводим под землю.
    level.world.setFocus(new THREE.Vector3(0, -500, 0), new THREE.Vector3(0, -510, 0));
    renderer.setPixelRatio(1);
    renderer.setSize(w * 4, d * 4, false);
    renderer.render(scene, top);
    const image = document.createElement('canvas');
    image.width = w * 4;
    image.height = d * 4;
    image.getContext('2d')!.drawImage(renderer.domElement, 0, 0, image.width, image.height);
    setShadow(side, far);
    renderer.setPixelRatio(pixelRatio());
    resize();
    return image;
  }
  let mapImage = document.createElement('canvas');
  const stage = createStage(scene, effects, audio);
  onSettings((s) => {
    if (s.quality === quality) return;
    quality = s.quality;
    renderer.setPixelRatio(pixelRatio());
    sun.castShadow = s.quality !== 'low';
    sun.shadow.mapSize.setScalar(s.quality === 'high' ? 2048 : 1024);
    sun.shadow.map?.dispose();
    sun.shadow.map = null;
    resize();
  });

  function remove(id: string, actor: Actor) {
    // Предмет из рук живёт дольше игрока, его место обновит syncItems.
    for (const item of [...actor.model.hand.children]) scene.add(item);
    dispose(actor.model.root);
    actor.label.remove();
    actors.delete(id);
  }

  /** Меняет карту, когда меняется число игроков. */
  function setMap(map: MapDef) {
    if (map === level.map) return;
    dispose(level.root);
    level = buildLevel(map);
    event.setMap(map);
    city.setMap(map);
    effects.clear();
  }
  function clearActors() {
    for (const [id, actor] of actors) remove(id, actor);
    for (const [id, car] of cars) removeCar(id, car);
    for (const root of items.values()) dispose(root);
    items.clear();
    rides.clear();
    event.clear();
    city.clear();
    effects.clear();
    for (const cross of crosses.values()) cross.removeFromParent();
    crosses.clear();
    snap = true;
  }

  function removeCar(id: string, car: CarActor) {
    dispose(car.root);
    car.label.remove();
    cars.delete(id);
  }

  function syncCars(dt: number) {
    const state = room?.state;
    if (!state?.cars) return;
    for (const [id, car] of cars) if (!state.cars.has(id)) removeCar(id, car);
    const mine = state.players.get(room!.sessionId)?.slot;
    state.cars.forEach((c, id) => {
      let car = cars.get(id);
      if (!car) {
        const label = document.createElement('span'), text = document.createElement('b'), bar = document.createElement('i');
        label.className = 'car';
        label.append(text, bar);
        labels.append(label);
        car = { root: c.vip ? createVip() : createCar(CAR_MODELS[c.model] ?? 'sedan'), label, text, bar, progress: c.progress, busy: 0, paint: null };
        car.root.position.set(c.x, 0, c.z);
        car.root.rotation.y = c.angle;
        scene.add(car.root);
        cars.set(id, car);
      }
      const { root, label } = car, k = 1 - Math.exp(-20 * dt);
      root.position.x += (c.x - root.position.x) * k;
      root.position.z += (c.z - root.position.z) * k;
      turnTo(root, c.angle, 1 - Math.exp(-7 * dt));
      label.hidden = c.place === 'leaving';
      const work = `${c.premium ? '★ ' : ''}${JOBS[c.job]!.name} · ${JOBS[c.job]!.toolName}${c.next >= 0 && c.owner === mine ? ' + ещё одна' : ''}`;
      const text = c.owner < 0 ? `VIP ×${GAME.vip.times}: зови первым` : c.vip ? `VIP ×${GAME.vip.times} · ${work}` : work;
      if (c.painted !== !!car.paint) {
        if (car.paint) car.paint.removeFromParent();
        car.paint = c.painted ? createGraffiti() : null;
        if (car.paint) root.add(car.paint);
      }
      if (c.place === 'bay') city.fuse(c, root.position.x, root.position.z, dt);
      label.classList.toggle('vip', c.vip);
      if (car.text.textContent !== text) car.text.textContent = text;
      const repairing = c.progress > 0;
      // Искры видно издалека: так вор узнаёт, что хозяин под капотом, не подходя близко.
      if (c.progress > car.progress) car.busy = 0.25;
      car.progress = c.progress;
      car.busy -= dt;
      if (car.busy > 0 && Math.random() < dt * 22) {
        const along = (Math.random() - 0.5) * 3.4;
        effects.sparks(root.position.x + Math.sin(c.angle) * along, 1.5, root.position.z + Math.cos(c.angle) * along);
        if (Math.random() < 0.35) effects.steam(root.position.x, root.position.z);
      }
      label.classList.toggle('own', c.owner === mine);
      label.classList.toggle('repair', repairing);
      label.classList.toggle('low', !repairing && c.patience < 15);
      car.bar.style.setProperty('--fill', `${Math.round((repairing ? c.progress : c.patience / GAME.patience) * 100)}%`);
    });
  }

  function syncItems() {
    const state = room?.state;
    if (!state?.items) return;
    for (const [id, root] of items) if (!state.items.has(id)) { dispose(root); items.delete(id); city.forget(id); }
    for (const [id, cross] of crosses) if (!state.items.get(id)?.broken) { cross.removeFromParent(); crosses.delete(id); }
    const taken = new Map<string, number>();
    state.items.forEach((item, id) => {
      const job = JOBS[item.job]!;
      let root = items.get(id);
      if (!root) {
        root = isGear(item.kind) ? createGearItem(item.kind) : GADGET_MODELS[item.kind] ? createItem(GADGET_MODELS[item.kind]!) : item.kind === 'camera' ? createCamera() : item.kind === 'tool' ? createTool(job.tool) : createPart(job.part);
        items.set(id, root);
      }
      const parent = item.place === 'held' ? actors.get(item.holder)?.model.hand ?? scene : scene;
      if (root.parent !== parent) parent.add(root);
      if (parent === scene) {
        // Второй такой же инструмент лежит рядом с первым, а не внутри него.
        const spot = `${item.place}${item.x},${item.z}`, copy = taken.get(spot) ?? 0;
        taken.set(spot, copy + 1);
        // На стойке предметы повёрнуты вместе с сервисом.
        const turn = item.place === 'rack' ? level.map.garages.reduce((a, b) => Math.hypot(a.floor.x - item.x, a.floor.z - item.z) < Math.hypot(b.floor.x - item.x, b.floor.z - item.z) ? a : b).floor.turn : 0;
        root.rotation.y = turn;
        root.position.set(item.x + Math.sin(turn) * copy * 0.4, item.place === 'rack' ? 1.09 + copy * 0.12 : 0.06, item.z + Math.cos(turn) * copy * 0.4);
      } else { root.position.set(0, 0, 0); root.rotation.y = 0; }
      root.rotation.z = item.broken ? 0.45 : 0;
      // Надетую коробку рисует city-view.
      root.visible = item.kind !== 'box' || item.place !== 'held';
      if (item.kind === 'tool') city.level(id, item.level, root);
      if (item.glued) root.position.y -= 0.06;
      if (item.broken) {
        if (!crosses.has(id)) { const cross = createCross(); crosses.set(id, cross); scene.add(cross); }
        crosses.get(id)!.position.set(item.x, 1.9 + Math.sin(performance.now() / 250) * 0.08, item.z);
      }
    });
  }

  function syncActors(dt: number) {
    const players = room?.state?.players;
    if (!players) return;
    for (const [id, actor] of actors) if (!players.has(id)) remove(id, actor);
    // ponytail: сглаживание вместо предсказания ввода, добавить предсказание, если при игре по сети мешает задержка.
    const k = 1 - Math.exp(-20 * dt), me = players.get(room!.sessionId);
    // ponytail: соперников прячет клиент, сервер координаты всё равно шлёт. Для игры с незнакомцами скрывать на сервере.
    const blind = room!.state.phase === 'playing' && !!me && isBlind(me);
    const boxes = new Set([...room!.state.items.values()].filter((i) => i.kind === 'box' && i.place === 'held').map((i) => i.holder));
    players.forEach((p, id) => {
      let actor = actors.get(id);
      // В лобби игроки пересаживаются, а с местом меняется и цвет.
      if (actor && actor.slot !== p.slot) { remove(id, actor); actor = undefined; }
      if (!actor) {
        actor = { slot: p.slot, model: createCharacter(GARAGE_COLORS[p.slot] ?? 0xffffff), label: document.createElement('span'), seen: 0 };
        actor.model.root.position.set(p.x, 0, p.z);
        actors.set(id, actor);
        scene.add(actor.model.root);
        labels.append(actor.label);
      }
      const { root } = actor.model, seat = p.driving ? rides.root(p.slot) : undefined;
      if (seat) {
        root.position.set(0, 0.32, -0.45).applyAxisAngle(THREE.Object3D.DEFAULT_UP, seat.rotation.y).add(seat.position);
        root.rotation.y = seat.rotation.y;
      } else {
        root.position.x += (p.x - root.position.x) * k;
        root.position.z += (p.z - root.position.z) * k;
        turnTo(root, p.angle, k);
        // Полёт после аварии: дуга и кувырок.
        const t = 1 - p.fly / RIDE.fly;
        root.position.y = p.fly > 0 ? Math.sin(t * Math.PI) * 2.6 : 0;
        root.rotation.x = p.fly > 0 ? t * Math.PI * 2 : 0;
      }
      // Мигание показывает неуязвимость после толчка.
      root.visible = p.stun > 0 || p.immunity === 0 || Math.floor(p.immunity * 8) % 2 === 0;
      if (id !== room?.sessionId) {
        // Пешего видно только рядом, водителя слышно и видно всегда. Из-под капота не видно никого.
        const hidden = blind || (room!.state.phase === 'playing' && !p.driving && !!me && !canSee(room!.state, me, p, level.map));
        actor.seen = Math.max(0, Math.min(1, actor.seen + (hidden ? -dt : dt) * 6));
        if (blind || actor.seen === 0) root.visible = false;
        root.scale.setScalar(Math.max(0.01, actor.seen));
        // Коробка без подписи: издалека это просто мусор.
        actor.label.hidden = hidden || boxes.has(id);
      }
      city.wear(id, p, boxes.has(id), root);
      actor.model.animate({ speed: p.driving ? 0 : p.speed, stunned: p.stun > 0, pushing: p.pushTime > 0 || p.working }, dt);
      const text = p.connected ? p.name : `${p.name} (нет связи)`;
      if (actor.label.textContent !== text) actor.label.textContent = text;
      if (id === room?.sessionId) {
        if (snap) target.copy(root.position);
        else target.lerp(root.position, 1 - Math.exp(-8 * dt));
        snap = false;
      }
    });
  }

  const limoLabel = document.createElement('span'), limoText = document.createElement('b'), limoBar = document.createElement('i'), limoArrow = document.createElement('div');
  limoLabel.className = 'car limo';
  limoLabel.append(limoText, limoBar);
  limoArrow.className = 'limo-arrow';
  limoArrow.append(icon('limo'), document.createElement('i'));
  labels.append(limoLabel, limoArrow);
  /** Лимузин подписан на экране, а за его краем на него показывает стрелка. */
  function syncLimo() {
    const state = room?.state, limo = state?.limo, live = !!limo && state!.phase === 'playing' && limo.phase === 'live';
    if (!live) { limoLabel.hidden = limoArrow.hidden = true; return; }
    const { x, y, z } = point.copy(event.limo.position).setY(1).project(camera), out = z > 1 || Math.abs(x) > 0.96 || Math.abs(y) > 0.94;
    limoLabel.hidden = out;
    limoArrow.hidden = !out;
    if (out) {
      const own = actors.get(room!.sessionId)?.model.root.position ?? target;
      const dx = limo.x - own.x, dz = limo.z - own.z, reach = Math.min((innerWidth / 2 - 250) / (Math.abs(dx) || 1), (innerHeight / 2 - 150) / (Math.abs(dz) || 1));
      limoArrow.style.transform = `translate(${innerWidth / 2 + dx * reach}px, ${innerHeight / 2 + dz * reach}px) translate(-50%, -50%)`;
      limoArrow.style.setProperty('--turn', `${Math.atan2(dz, dx)}rad`);
      return;
    }
    const text = `Золотой лимузин · $${limo.pay}`;
    if (limoText.textContent !== text) limoText.textContent = text;
    limoBar.style.setProperty('--fill', `${Math.round(limo.progress * 100)}%`);
    limoBar.hidden = limo.progress === 0;
    place(limoLabel, event.limo.position, 2.6);
  }

  const promptBox = document.createElement('div');
  promptBox.className = 'prompt';
  promptBox.hidden = true;
  labels.append(promptBox);
  /** Подсказка висит над предметом: «E Взять ключ». Строки пересоздаются, только когда меняется текст. */
  function syncPrompt() {
    const prompt = room?.state?.players ? buildPrompt(room.state, room.sessionId) : null;
    promptBox.hidden = !prompt;
    // Своё имя игрок и так знает, а подсказке оно мешает.
    const own = actors.get(room?.sessionId ?? '');
    if (own) own.label.hidden = !!prompt;
    if (prompt && limoActions.has(prompt.type)) limoLabel.hidden = true;
    if (!prompt) return;
    const key = prompt.rows.map((r) => r.key + r.text).join('|');
    if (promptBox.dataset.key !== key) {
      promptBox.dataset.key = key;
      promptBox.replaceChildren(...prompt.rows.map((r) => {
        const row = document.createElement('div'), cap = document.createElement('kbd'), text = document.createElement('span');
        row.className = `prompt-row${r.danger ? ' danger' : ''}${r.progress === null ? '' : ' hold'}`;
        cap.textContent = r.key;
        text.textContent = r.text;
        row.append(cap, text);
        return row;
      }));
    }
    prompt.rows.forEach((r, i) => (promptBox.children[i] as HTMLElement).style.setProperty('--progress', String(r.progress ?? 0)));
    place(promptBox, point.set(prompt.at.x, 0, prompt.at.z).clone(), prompt.height);
  }

  function place(label: HTMLElement, position: THREE.Vector3, height: number) {
    point.copy(position).setY(height).project(camera);
    // За спиной камеры проекция переворачивается, такие подписи уводим за экран.
    const x = point.z < 1 ? (point.x + 1) / 2 * innerWidth : -999;
    label.style.transform = `translate(${x}px, ${(1 - point.y) / 2 * innerHeight}px) translate(-50%, -100%)`;
  }

  let last = performance.now(), shot = false;
  renderer.setAnimationLoop((now: number) => {
    const dt = Math.min(Math.max(now - last, 0) / 1000, 0.1);
    last = now;
    const size = room?.state?.players?.size ? room.state.size : 0;
    if (size && (!shot || mapFor(size) !== level.map)) {
      clearActors();
      setMap(mapFor(size));
      mapImage = snapshot();
      shot = true;
    }
    if (room?.state?.rides) {
      const { players } = room.state;
      // Руль не передаётся: колёса поворачиваются по тому, как машина на самом деле разворачивается.
      rides.sync(room.state, (driver) => {
        const p = players.get(driver), seat = p && rides.root(p.slot);
        return p && seat ? Math.max(-1, Math.min(1, -Math.atan2(Math.sin(p.angle - seat.rotation.y), Math.cos(p.angle - seat.rotation.y)) * 7)) : 0;
      }, dt);
    }
    syncActors(dt);
    const self = room?.state?.players?.get(room.sessionId);
    if (self) { event.sync(room!.state, self, rides.root, dt); city.sync(room!.state, self, target, camera.position, dt); }
    if (room?.state?.phase === 'playing') level.map.machines.forEach((m, i) => {
      const spinning = [...room!.state.players.values()].some((p) => p.act === 'spin' && Math.hypot(p.x - m.x, p.z - m.z) < 3);
      if (spinning && Math.random() < dt * 9) effects.sparks(m.x, 2.7, m.z, 2);
      // Подкрученный автомат изредка дымит: внимательный заметит.
      if ((room!.state.machines[i]?.rig ?? -1) >= 0 && Math.random() < dt * 0.7) effects.steam(m.x, m.z);
    });
    effects.update(dt);
    syncCars(dt);
    syncItems();
    level.signs.forEach((board, slot) => { board.material = (room?.state?.garages?.get(String(slot))?.closed ?? 0) > 0 ? FACES.closed : FACES.open; });
    level.guards.forEach(({ post, patrol }, slot) => {
      const garage = room?.state?.garages?.get(String(slot));
      post.set(garage?.camera ?? 0);
      patrol.update((garage?.patrol ?? 0) > 0, dt);
    });
    // На скорости камера отъезжает и смотрит вперёд по ходу.
    const own = room?.state?.players?.get(room.sessionId), ride = own?.driving ? room!.state.rides.get(String(own.slot)) : undefined;
    const pace = ride ? Math.min(1, Math.abs(ride.speed) / RIDE.max) : 0, ease = 1 - Math.exp(-2.5 * dt);
    offset.lerp(point.copy(CAMERA_OFFSET).multiplyScalar(1 + (ride ? 0.12 : 0) + pace * 0.28), ease);
    ahead.lerp(point.set(ride ? Math.sin(ride.angle) * ride.speed * 0.28 : 0, 0, ride ? Math.cos(ride.angle) * ride.speed * 0.28 : 0), ease);
    const focus = point.copy(target).add(ahead).clone();
    camera.position.copy(focus).add(offset);
    camera.lookAt(focus);
    if (!room) target.copy(stage.update(dt, camera, sun, sky, !settings.motion));
    // Тени считаются только вокруг игрока. Шаг в 2 м, чтобы края теней не дрожали на ходу.
    sun.target.position.set(Math.round(target.x / 2) * 2, 0, Math.round(target.z / 2) * 2);
    sun.position.copy(sun.target.position).add(room ? SUN_OFFSET : DAWN_OFFSET);
    level.world.setFocus(actors.get(room?.sessionId ?? '')?.model.root.position ?? target, camera.position);
    renderer.render(scene, camera);
    for (const { model, label } of actors.values()) place(label, model.root.position, 2.3);
    for (const { root, label } of cars.values()) if (!label.hidden) place(label, root.position, 2.1);
    syncLimo();
    syncPrompt();
  });

  return {
    mapImage: () => mapImage,
    stage,
    setRoom(next: Room<any, GameState> | null) {
      clearActors();
      room = next;
      target.set(0, 0, 0);
      shot = false;
      if (!next) { setMap(mapFor(MENU_SIZE)); stage.play(false); return; }
      stage.hide();
      sun.color.setHex(0xffe2b0);
      sun.intensity = 2.5;
      sky.intensity = 1.15;
      (scene.background as THREE.Color).setHex(GRASS);
      fog.color.setHex(GRASS);
      fog.near = 400;
      fog.far = 500;
    },
  };
}
