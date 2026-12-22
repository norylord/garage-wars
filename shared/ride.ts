import type { MapDef, Point, Rect } from './map-types.ts';
import { place, toLocal, toWorld, vergeDistance } from './map.ts';

/** Аркадная машина: быстрая, скользкая, прощает ошибки. Метры, секунды, радианы. */
export const RIDE = {
  accel: 15, brake: 26, reverse: 10, coast: 4, handbrake: 5, handbrakeGas: 9,
  max: 17, maxGrass: 11, maxTires: 15, motor: 1.15, maxReverse: 6,
  turn: 2.7, handbrakeTurn: 1.35,
  /** Насколько быстро гаснет боковое скольжение. Меньше: длиннее занос. */
  grip: 5.5, gripGrass: 3, gripHandbrake: 1.5,
  /** Доля погашенного скольжения, которая возвращается в скорость. */
  carry: 0.35,
  bounce: 0.45,
  /** Машина для столкновений: два круга на расстоянии axle от центра. */
  radius: 0.9, axle: 0.9,
  /** С какой скорости машина сбивает пешехода. */
  knock: 5,
  /** Удар, от которого водитель роняет предмет. */
  crash: 7,
  /** Скорость и время, после которых открученное колесо отваливается. */
  strainSpeed: 9, strain: 1.3,
  /** Скорость, с которой улетает водитель, и время полёта. */
  launch: 60, fly: 0.9, stun: 2,
  /** Во сколько раз дольше откручивать усиленные болты. */
  boltsFactor: 3,
  /** Нитро: множитель скорости, секунды полного бака и его восполнения. */
  nitro: { power: 1.5, tank: 2.5, refill: 12 },
  /** Масло под колёсами: сколько секунд не держит дорогу и как сильно крутит. */
  slick: 1.3, slickSpin: 7,
  loosen: 2, check: 1.5, rebolt: 4, enter: 1.2, guard: 45,
} as const;

/** Лимузин на буксире. rope: длина троса, snap: насколько он может растянуться. */
export const TOW = { axle: 1.9, nose: 2.8, rear: 1.6, rope: 1.4, snap: 3.5, reel: 3, power: 0.45 } as const;

/** axle: у длинной машины круги стоят дальше от центра. */
export interface RideBody extends Point { angle: number; speed: number; slip: number; axle?: number }
export interface RideMotion { vx: number; vz: number; spin: number }
export interface Controls { steer: number; gas: number; handbrake: boolean; broken: boolean; /** Множитель скорости: нитро или буксир. */ power?: number; slick?: boolean; /** Множитель сцепления: дождь. */ grip?: number; /** Хорошие шины: по траве едет быстрее. */ tires?: boolean }

const fall = (v: number, by: number) => Math.sign(v) * Math.max(0, Math.abs(v) - by);
type Shape = Point & { angle: number; axle?: number };
/** Место на оси машины: вперёд от центра на along метров. */
export const onAxis = (r: Shape, along: number): Point => ({ x: r.x + Math.sin(r.angle) * along, z: r.z + Math.cos(r.angle) * along });
/** Круги вдоль корпуса. У длинной машины есть средний, чтобы в бок нельзя было провалиться. */
const sides = (r: Shape) => (r.axle ? [1, -1, 0] : [1, -1]);
const circle = (r: Shape, side: number) => onAxis(r, (r.axle ?? RIDE.axle) * side);
/** Расстояние от точки до борта. */
export const gapTo = (p: Point, r: Shape) =>
  Math.max(0, Math.min(...sides(r).map((s) => { const c = circle(r, s); return Math.hypot(p.x - c.x, p.z - c.z); })) - RIDE.radius);

/** Вектор, который выталкивает круг из прямоугольника. */
function escape(p: Point, r: Rect, radius: number): Point | null {
  const { x: dx, z: dz } = toLocal(p, r), hw = r.w / 2, hd = r.d / 2;
  const ox = dx - Math.max(-hw, Math.min(hw, dx)), oz = dz - Math.max(-hd, Math.min(hd, dz)), dist = Math.hypot(ox, oz);
  if (dist >= radius) return null;
  const world = (x: number, z: number) => toWorld({ x: 0, z: 0, turn: r.turn }, x, z);
  if (dist > 0) return world((ox / dist) * (radius - dist), (oz / dist) * (radius - dist));
  const px = hw - Math.abs(dx), pz = hd - Math.abs(dz);
  return px < pz ? world((dx < 0 ? -1 : 1) * (px + radius), 0) : world(0, (dz < 0 ? -1 : 1) * (pz + radius));
}

/** Сдвигает машину и гасит скорость навстречу препятствию. side: каким концом ударилась. */
function shove(r: RideBody, m: RideMotion, by: Point, side: number): void {
  const depth = Math.hypot(by.x, by.z);
  if (depth === 0) return;
  const nx = by.x / depth, nz = by.z / depth, hit = m.vx * nx + m.vz * nz;
  r.x += by.x;
  r.z += by.z;
  // Удар концом разворачивает машину вдоль стены, иначе она упиралась бы в неё.
  r.angle += (nx * Math.cos(r.angle) - nz * Math.sin(r.angle)) * side * Math.min(depth, 0.15) / (r.axle ?? RIDE.axle);
  if (hit >= 0) return;
  m.vx -= (1 + RIDE.bounce) * hit * nx;
  m.vz -= (1 + RIDE.bounce) * hit * nz;
}

export function stepRide(r: RideBody, m: RideMotion, c: Controls, map: MapDef, dt: number): void {
  const grass = vergeDistance(map, r.x, r.z) > 0, power = c.power ?? 1, top = grass ? c.tires ? RIDE.maxTires : RIDE.maxGrass : RIDE.max;
  let fx = Math.sin(r.angle), fz = Math.cos(r.angle);
  const before = m.vx * fx + m.vz * fz;
  // Направо по ходу машины: угол уменьшается. Задним ходом руль работает наоборот.
  const steering = c.broken ? 0 : -c.steer * RIDE.turn * (c.handbrake ? RIDE.handbrakeTurn : 1) * (before < -0.5 && c.gas <= 0 && !c.handbrake ? -1 : 1) * Math.min(1, Math.hypot(m.vx, m.vz) / 5);
  r.angle += (steering + m.spin) * dt;
  m.spin *= Math.exp(-1.5 * dt);

  fx = Math.sin(r.angle); fz = Math.cos(r.angle);
  let forward = m.vx * fx + m.vz * fz, side = m.vx * fz - m.vz * fx;
  if (c.broken) forward = fall(forward, 9 * dt);
  else if (c.handbrake) forward = c.gas > 0 && forward < RIDE.max * 0.7 ? forward + RIDE.handbrakeGas * dt : fall(forward, RIDE.handbrake * dt);
  else if (c.gas > 0) forward += (forward < 0 ? RIDE.brake : forward > top * power ? 0 : RIDE.accel * Math.max(1, power)) * dt;
  else if (c.gas < 0) forward -= (forward > 0 ? RIDE.brake : RIDE.reverse) * dt;
  else forward = fall(forward, RIDE.coast * dt);

  const grip = c.slick ? 0.4 : (c.handbrake ? RIDE.gripHandbrake : grass && !c.tires ? RIDE.gripGrass : RIDE.grip) * (c.grip ?? 1);
  const kept = side * Math.exp(-grip * dt);
  if (!c.handbrake && !c.broken) forward += Math.sign(forward) * Math.abs(side - kept) * RIDE.carry;
  side = kept;
  // Лишняя скорость уходит плавно: съезд на траву не похож на удар.
  const max = top * power, limit = forward < 0 ? RIDE.maxReverse : max;
  if (Math.abs(forward) > limit) forward = Math.sign(forward) * (limit + (Math.abs(forward) - limit) * Math.exp(-4 * dt));
  m.vx = fx * forward + fz * side;
  m.vz = fz * forward - fx * side;

  // В сервисы не заезжает: там клиенты, стойки и узкие проходы.
  // Дальше 3 м от машины за один шаг не уехать, поэтому остальное не проверяется.
  const solid = [...map.colliders, ...map.garages.map((g) => g.floor)].filter((q) => Math.hypot(r.x - q.x, r.z - q.z) < Math.hypot(q.w, q.d) / 2 + 6);
  const steps = Math.max(1, Math.ceil(Math.hypot(m.vx, m.vz) * dt / 0.3));
  for (let i = 0; i < steps; i++) {
    r.x += m.vx * dt / steps;
    r.z += m.vz * dt / steps;
    for (const rect of solid) {
      for (const side of sides(r)) {
        const by = escape(circle(r, side), rect, RIDE.radius);
        if (by) shove(r, m, by, side);
      }
    }
    for (const side of sides(r)) {
      const p = circle(r, side);
      const far = Math.hypot(p.x, p.z), over = far - map.radius + RIDE.radius;
      if (over > 0) shove(r, m, { x: -p.x / far * over, z: -p.z / far * over }, side);
    }
  }
  r.speed = m.vx * Math.sin(r.angle) + m.vz * Math.cos(r.angle);
  r.slip = Math.abs(m.vx * Math.cos(r.angle) - m.vz * Math.sin(r.angle));
}

/** Выталкивает пешехода из машины. Возвращает направление удара или null. */
export function touch(r: Shape, p: Point, radius: number): Point | null {
  let hit: Point | null = null;
  for (const c of sides(r).map((s) => circle(r, s))) {
    const dx = p.x - c.x, dz = p.z - c.z, dist = Math.hypot(dx, dz) || 0.001, gap = RIDE.radius + radius - dist;
    if (gap <= 0) continue;
    hit = { x: dx / dist, z: dz / dist };
    p.x += hit.x * gap;
    p.z += hit.z * gap;
  }
  return hit;
}

/** Столкновение двух машин. heavy: вторая не сдвигается, всё достаётся первой. Возвращает скорости сближения: кто ехал навстречу быстрее, тот и таранил. */
export function collide(a: RideBody, ma: RideMotion, b: RideBody, mb: RideMotion, heavy = false): { a: number; b: number } | null {
  if (Math.hypot(a.x - b.x, a.z - b.z) > RIDE.radius * 2 + (a.axle ?? RIDE.axle) + (b.axle ?? RIDE.axle)) return null;
  for (const i of sides(a)) for (const j of sides(b)) {
    const ca = circle(a, i), cb = circle(b, j);
    const dx = cb.x - ca.x, dz = cb.z - ca.z, dist = Math.hypot(dx, dz) || 0.001, gap = RIDE.radius * 2 - dist;
    if (gap <= 0) continue;
    const nx = dx / dist, nz = dz / dist, va = ma.vx * nx + ma.vz * nz, vb = -(mb.vx * nx + mb.vz * nz);
    const share = heavy ? 1 : 0.5;
    a.x -= nx * gap * share; a.z -= nz * gap * share;
    if (!heavy) { b.x += nx * gap / 2; b.z += nz * gap / 2; }
    const closing = va + vb;
    if (closing <= 0) return null;
    const push = closing * (1 + RIDE.bounce) * share;
    ma.vx -= nx * push; ma.vz -= nz * push;
    if (!heavy) { mb.vx += nx * push; mb.vz += nz * push; }
    ma.spin -= i * (nx * Math.cos(a.angle) - nz * Math.sin(a.angle)) * push * 0.25;
    if (!heavy) mb.spin += j * (nx * Math.cos(b.angle) - nz * Math.sin(b.angle)) * push * 0.25;
    return { a: va, b: vb };
  }
  return null;
}

/** Тянет лимузин за машиной, как прицеп. Возвращает false, если трос порвался. */
export function tow(r: RideBody, m: RideMotion, limo: RideBody, lm: RideMotion, rope: number): boolean {
  const hitch = onAxis(r, -TOW.rear), nose = onAxis(limo, TOW.nose);
  const dx = hitch.x - nose.x, dz = hitch.z - nose.z, dist = Math.hypot(dx, dz), excess = dist - rope;
  if (excess > TOW.snap) return false;
  if (excess <= 0) return true;
  const nx = dx / dist, nz = dz / dist, axle = onAxis(limo, -TOW.axle);
  nose.x += nx * excess; nose.z += nz * excess;
  limo.angle = Math.atan2(nose.x - axle.x, nose.z - axle.z);
  Object.assign(limo, onAxis({ ...nose, angle: limo.angle }, -TOW.nose));
  const pull = Math.max(0, m.vx * nx + m.vz * nz);
  Object.assign(lm, { vx: nx * pull, vz: nz * pull });
  return true;
}

/** Личная стоянка у внешнего угла сервиса, капотом к дороге. */
export const parkingSpot = (map: MapDef, slot: number) => {
  const g = map.garages[slot]!;
  return { ...place(g, -11, 2.5), angle: g.floor.turn };
};
