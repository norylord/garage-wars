import * as THREE from 'three';
import type { GameState, Ride } from '../server/state.ts';
import { GARAGE_COLORS, createCar, createCharacter, createLimo, createTool } from './assets/index.ts';
import { mapFor } from '../shared/map.ts';
import type { createAudio } from './audio.ts';
import type { createEffects } from './effects.ts';
import { createRides } from './rides.ts';

type Key = readonly number[];
/** Плавная кривая через ключи [время, ...значения]. До первого и после последнего ключа её нет. */
export function curve(keys: readonly Key[], t: number): number[] | null {
  const i = keys.findIndex((k, n) => n < keys.length - 1 && t >= k[0]! && t <= keys[n + 1]![0]!);
  if (i < 0) return null;
  const a = keys[i]!, b = keys[i + 1]!, before = keys[i - 1] ?? a, after = keys[i + 2] ?? b;
  const span = b[0]! - a[0]!, u = (t - a[0]!) / span, u2 = u * u, u3 = u2 * u;
  return a.slice(1).map((from, n) => {
    const c = n + 1, to = b[c]!;
    // Стоящий на месте не должен проскакивать ключ и возвращаться.
    const still = (p: Key, q: Key) => p[c] === q[c];
    const m0 = still(a, b) || still(before, a) ? 0 : (to - before[c]!) / (b[0]! - before[0]!) * span;
    const m1 = still(a, b) || still(b, after) ? 0 : (after[c]! - from) / (after[0]! - a[0]!) * span;
    return (2 * u3 - 3 * u2 + 1) * from + (u3 - 2 * u2 + u) * m0 + (3 * u2 - 2 * u3) * to + (u3 - u2) * m1;
  });
}

const H = Math.PI / 2;
/** Сценка на 20 секунд по кругу. Заставка показывает её концовку, меню продолжает с начала. */
const LOOP = 20, INTRO = 14, SIGN = 19.1;
// Хозяин возвращается с погони, чинит, замечает вора и снова бежит за ним.
const owner: Key[] = [[0, -44, -17], [2.6, -33.5, -20], [4, -30, -26], [5.2, -27.7, -30.6], [16.9, -27.7, -30.6], [17.9, -30, -25.5], [18.9, -33.5, -19], [20, -44, -17]];
const thief: Key[] = [[7.5, -48, -17], [10.5, -34, -19.5], [12, -30.4, -26], [13.6, -35.6, -30.4], [16, -35.6, -30.4], [17, -30.4, -26], [18.1, -34, -18.6], [20, -49, -16]];
// x, z, угол: чинится, уезжает, а в конце влетает заносом и теряет колесо.
const away: Key[] = [[0, -22.6, -23, H + 2.3], [3.5, -22.6, -23, H + 2.3], [4.6, -19.5, -20.5, H + 0.6], [5.6, -11, -21, H], [6.6, 4, -21.2, H]];
const drift: Key[] = [[14.4, -64, -20.6, H], [15.6, -42, -20.4, H], [16.2, -33, -20.6, H + 0.75], [16.8, -26.6, -21.8, H + 1.7], [17.3, -23.4, -22.8, H + 2.2], [17.7, -22.6, -23, H + 2.3], [20, -22.6, -23, H + 2.3]];
const limoPath: Key[] = [[17.2, -58, -19.4], [20, 6, -20.2]];
// Камера заставки: точка съёмки и точка взгляда.
const shots: Key[] = [[14, -43, 2.6, -13, -31, 1.6, -27], [15.5, -39, 3, -12.6, -32, 1.4, -23], [17, -30, 4.6, -9.5, -28, 1, -22.5], [18.6, -30.5, 7.4, -6.5, -29.5, 0.8, -23], [20.2, -34, 10, -11, -34, 0.4, -26]];

const ring = mapFor(8);
/** Ключи записаны для прямой дороги перед сервисом в (−30, −30). На улице прямая сгибается в кольцо. Третье число: на сколько повернуть. */
function bend(x: number, z: number): [number, number, number] {
  const lx = x + 30, lz = z + 30, u = Math.max(0, Math.min(1, (lz - 5) / 2.5)), w = u * u * (3 - 2 * u), a = lx / ring.road, r = ring.ring - lz;
  return [lx + (r * Math.sin(a) - lx) * w, -r + (r - r * Math.cos(a)) * w, -a * w];
}
const HAZE = new THREE.Color(0xf3b98b), DAWN = new THREE.Color(0xff9d5c);

/** Живая сцена за меню и заставка. Правил игры здесь нет, только движение по ключам. */
export function createStage(scene: THREE.Scene, effects: ReturnType<typeof createEffects>, audio: ReturnType<typeof createAudio>) {
  const rides = createRides(scene, effects), limo = createLimo(), wrench = createTool('wrench');
  const people = [0, 1, 3].map((slot) => createCharacter(GARAGE_COLORS[slot]!));
  const [mechanic, robber, driver] = people as [typeof people[0], typeof people[0], typeof people[0]];
  const clients = [createCar('pickup'), createCar('sedan')];
  clients[0]!.position.set(4, 0, -1 - ring.ring);
  clients[1]!.position.set(-3.5, 0, -1 - ring.ring);
  const actors = [limo, ...people.map((p) => p.root), ...clients];
  scene.add(...actors);
  robber.hand.add(wrench);
  const ride = { slot: 3, x: 0, z: 0, angle: H, speed: 0, slip: 0, driver: 'x', loose: false, broken: false, boost: false, nitro: -1, bolts: false, flat: 0 };
  // rides.ts читает из состояния только список машин.
  const garage = { rides: new Map<string, Ride>() } as unknown as GameState;
  const eye = new THREE.Vector3(), look = new THREE.Vector3(), seat = new THREE.Vector3();
  let time = 0, intro = false, shake = 0, onSign = () => {}, onDone = () => {};

  function walk(model: typeof people[0], keys: Key[], dt: number, facing: number, busy = false) {
    const at = curve(keys, time), next = curve(keys, Math.min(time + 0.05, LOOP));
    model.root.visible = !!at;
    if (!at) return;
    const dx = next ? next[0]! - at[0]! : 0, dz = next ? next[1]! - at[1]! : 0, speed = Math.hypot(dx, dz) / 0.05;
    const [x, z] = bend(at[0]!, at[1]!);
    model.root.position.set(x, 0, z);
    const turn = (speed > 0.4 ? Math.atan2(dx, dz) : facing) - model.root.rotation.y;
    model.root.rotation.y += Math.atan2(Math.sin(turn), Math.cos(turn)) * (1 - Math.exp(-14 * dt));
    model.animate({ speed, stunned: false, pushing: busy && speed < 0.4 }, dt);
  }
  /** Звуки нужны только заставке: в меню они бы надоели. */
  const cue = (at: number, before: number, play: () => void) => { if (intro && before < at && time >= at) play(); };

  return {
    play(withIntro: boolean, sign = () => {}, done = () => {}) {
      intro = withIntro;
      time = withIntro ? INTRO : 0;
      shake = 0;
      onSign = sign;
      onDone = done;
      for (const a of actors) a.visible = true;
    },
    /** Сразу к меню: игрок пропустил заставку. */
    skip() {
      if (!intro) return;
      intro = false;
      time = 0;
      rides.clear();
    },
    hide() {
      intro = false;
      rides.clear();
      for (const a of actors) a.visible = false;
    },
    /** Двигает сценку и камеру. Возвращает точку, вокруг которой нужны тени. */
    update(dt: number, camera: THREE.PerspectiveCamera, sun: THREE.DirectionalLight, sky: THREE.HemisphereLight, calm: boolean) {
      const before = time;
      time += dt;

      cue(16.3, before, () => audio.play('steal', { volume: 0.5, pan: -0.3 }));
      cue(16.9, before, () => { audio.play('wheelOff'); audio.play('crash', { volume: 0.5, pan: 0.2 }); });
      cue(17.9, before, () => audio.play('horn', { volume: 0.7, pan: -0.4 }));
      cue(SIGN, before, () => { shake = 1; audio.play('crash'); audio.play('fall'); onSign(); });
      if (time >= LOOP) {
        time -= LOOP;
        if (intro) { intro = false; onDone(); }
      }

      const path = time < 10 ? away : drift, at = curve(path, time), next = curve(path, Math.min(time + 0.04, LOOP));
      if (at) {
        const dx = next ? (next[0]! - at[0]!) / 0.04 : 0, dz = next ? (next[1]! - at[1]!) / 0.04 : 0, sin = Math.sin(at[2]!), cos = Math.cos(at[2]!);
        const [x, z, turn] = bend(at[0]!, at[1]!);
        Object.assign(ride, { x, z, angle: at[2]! + turn, speed: dx * sin + dz * cos, slip: Math.abs(dx * cos - dz * sin), broken: time > 16.9 || time < 2.6 });
        garage.rides.set('3', ride as unknown as Ride);
        if (intro) audio.loop('intro', 'engine', { volume: 0.6, pan: Math.max(-0.8, Math.min(0.8, (at[0]! + 30) / 20)) }, Math.min(1, Math.hypot(dx, dz) / 18));
        if (intro && ride.slip > 3) audio.loop('intro-skid', 'skid', { volume: 0.7, pan: 0 }, 0.8);
      } else garage.rides.delete('3');
      rides.sync(garage, () => time > 16 && time < 17.4 ? 0.9 : 0, dt);
      const car = rides.root(3);
      driver.root.visible = !!car;
      if (car) {
        driver.root.position.copy(seat.set(0, 0.32, -0.45).applyAxisAngle(THREE.Object3D.DEFAULT_UP, car.rotation.y)).add(car.position);
        driver.root.rotation.y = car.rotation.y;
        driver.animate({ speed: 0, stunned: false, pushing: true }, dt);
      }

      const repairing = time > 5.3 && time < 16.8;
      walk(mechanic, owner, dt, H, true);
      walk(robber, thief, dt, -H, true);
      wrench.visible = time > 15.6;
      if (repairing && Math.random() < dt * 24) {
        const along = Math.random() * 2.4 - 1.6;
        effects.sparks(3.3, 1.5, -1 - ring.ring + along);
        if (Math.random() < 0.3) effects.steam(4, -1 - ring.ring);
      }
      const gold = curve(limoPath, time);
      limo.visible = !!gold;
      if (gold) { const [x, z, turn] = bend(gold[0]!, gold[1]!); limo.position.set(x, 0, z); limo.rotation.y = H + turn; }

      const shot = intro ? curve(shots, time) : null;
      const south = 30 - ring.ring;
      if (shot) { eye.set(shot[0]! + 30, shot[1]!, shot[2]! + south); look.set(shot[3]! + 30, shot[4]!, shot[5]! + south); }
      else {
        // Меню стоит слева, поэтому сервис сдвинут в правую часть кадра.
        const sway = calm ? 0 : performance.now() / 1000, wide = camera.aspect > 1.5 ? 0 : 2.5;
        const k = 1 - Math.exp(-2.2 * dt);
        eye.lerp(seat.set(-6 + wide + Math.sin(sway * 0.21) * 1.6, 10.4 + Math.sin(sway * 0.17) * 0.5, south - 13.5), eye.lengthSq() ? k : 1);
        look.lerp(seat.set(-6 + wide, 0.4, south - 27), look.lengthSq() ? k : 1);
      }
      shake = Math.max(0, shake - dt * 2.4);
      camera.position.copy(eye);
      camera.lookAt(look);
      const jolt = calm ? 0 : shake * shake * 0.35;
      camera.position.x += Math.sin(time * 71) * jolt;
      camera.position.y += Math.sin(time * 93) * jolt;

      // Рассвет: в начале заставки темнее и рыжее, к меню светлеет.
      const day = intro ? Math.min(1, (time - INTRO) / 5) : 1;
      sun.color.copy(DAWN).lerp(HAZE, day * 0.55);
      sun.intensity = 1.5 + day * 1.5;
      sky.intensity = 0.55 + day * 0.5;
      (scene.background as THREE.Color).copy(DAWN).lerp(HAZE, day);
      scene.fog!.color.copy(scene.background as THREE.Color);
      Object.assign(scene.fog as THREE.Fog, { near: 24, far: 78 });
      return look;
    },
  };
}
