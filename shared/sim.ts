import { CONFIG } from './config.ts';
import type { MapDef, Point, Rect } from './map-types.ts';
import { toLocal, toWorld } from './map.ts';

export interface Body {
  x: number; z: number;
  /** Угол поворота вокруг Y: 0 смотрит в +Z. */
  angle: number;
  speed: number;
  stun: number; immunity: number; pushTime: number;
}

/** Служебные данные, которые не нужны клиентам. */
export interface Motion { input: Point; kx: number; kz: number; cooldown: number }

export const createMotion = (): Motion => ({ input: { x: 0, z: 0 }, kx: 0, kz: 0, cooldown: 0 });

/** Ввод приходит от клиента, поэтому проверяется целиком. */
export function parseInput(raw: unknown): Point | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const { x, z } = raw as Record<string, unknown>;
  if (typeof x !== 'number' || typeof z !== 'number' || !Number.isFinite(x) || !Number.isFinite(z)) return null;
  const len = Math.hypot(x, z);
  if (!Number.isFinite(len)) return null;
  return len > 1 ? { x: x / len, z: z / len } : { x, z };
}

function resolveRect(p: Point, r: Rect, radius: number): void {
  const hw = r.w / 2, hd = r.d / 2;
  if (Math.abs(p.x - r.x) > hw + hd + radius || Math.abs(p.z - r.z) > hw + hd + radius) return;
  const { x: dx, z: dz } = toLocal(p, r);
  const ox = dx - Math.max(-hw, Math.min(hw, dx));
  const oz = dz - Math.max(-hd, Math.min(hd, dz));
  const dist = Math.hypot(ox, oz);
  if (dist >= radius) return;
  if (dist > 0) {
    const k = radius / dist - 1;
    Object.assign(p, toWorld(r, dx + ox * k, dz + oz * k));
    return;
  }
  // Центр внутри прямоугольника: выходим через ближайшую сторону.
  const px = hw - Math.abs(dx), pz = hd - Math.abs(dz);
  Object.assign(p, px < pz ? toWorld(r, (dx < 0 ? -1 : 1) * (hw + radius), dz) : toWorld(r, dx, (dz < 0 ? -1 : 1) * (hd + radius)));
}

export function resolveMap(p: Point, map: MapDef): void {
  const radius = CONFIG.player.radius;
  // Два прохода, чтобы не застревать в углах между соседними стенами.
  for (let i = 0; i < 2; i++) for (const r of map.colliders) resolveRect(p, r, radius);
  const far = Math.hypot(p.x, p.z), edge = map.radius - radius;
  if (far > edge) { p.x *= edge / far; p.z *= edge / far; }
}

const decay = (v: number, dt: number) => Math.max(0, v - dt);

export function stepBody(b: Body, m: Motion, map: MapDef, dt: number): void {
  // Неуязвимость отсчитывается после оглушения.
  if (b.stun > 0) b.stun = decay(b.stun, dt);
  else b.immunity = decay(b.immunity, dt);
  b.pushTime = decay(b.pushTime, dt);
  m.cooldown = decay(m.cooldown, dt);

  const free = b.stun === 0;
  const vx = free ? m.input.x * CONFIG.player.speed : 0;
  const vz = free ? m.input.z * CONFIG.player.speed : 0;
  b.speed = Math.hypot(vx, vz);
  if (b.speed > 0.01) b.angle = Math.atan2(vx, vz);

  // Короткие шаги, чтобы при отлёте не проскочить тонкую стену.
  const dx = (vx + m.kx) * dt, dz = (vz + m.kz) * dt;
  const steps = Math.max(1, Math.ceil(Math.hypot(dx, dz) / (CONFIG.player.radius / 2)));
  for (let i = 0; i < steps; i++) {
    b.x += dx / steps;
    b.z += dz / steps;
    resolveMap(b, map);
  }
  const k = Math.exp(-CONFIG.push.damping * dt);
  m.kx *= k;
  m.kz *= k;
}

/** Игроки не проходят друг сквозь друга. */
export function separate(bodies: readonly Body[], map: MapDef): void {
  const min = CONFIG.player.radius * 2;
  bodies.forEach((a, i) => bodies.slice(i + 1).forEach((b) => {
    let dx = b.x - a.x, dz = b.z - a.z;
    let dist = Math.hypot(dx, dz);
    if (dist >= min) return;
    if (dist === 0) { dx = 1; dz = 0; dist = 1; }
    const shift = (min - Math.hypot(b.x - a.x, b.z - a.z)) / 2;
    a.x -= (dx / dist) * shift; a.z -= (dz / dist) * shift;
    b.x += (dx / dist) * shift; b.z += (dz / dist) * shift;
    resolveMap(a, map);
    resolveMap(b, map);
  }));
}

/** Пересекает ли отрезок прямоугольник: сквозь стену толкать нельзя. */
function blocked(a: Point, b: Point, r: Rect): boolean {
  let t0 = 0, t1 = 1;
  const from = toLocal(a, r), to = toLocal(b, r);
  for (const [p, d, h] of [[from.x, to.x - from.x, r.w / 2], [from.z, to.z - from.z, r.d / 2]] as const) {
    if (d === 0) { if (Math.abs(p) >= h) return false; continue; }
    const u = (-h - p) / d, v = (h - p) / d;
    t0 = Math.max(t0, Math.min(u, v));
    t1 = Math.min(t1, Math.max(u, v));
  }
  return t0 < t1;
}

/** Толкает всех перед игроком, возвращает задетых. */
export function push<T extends Body>(self: T, m: Motion, others: Iterable<readonly [T, Motion]>, map: MapDef): T[] {
  const cfg = CONFIG.push;
  if (self.stun > 0 || m.cooldown > 0) return [];
  m.cooldown = cfg.cooldown;
  self.pushTime = cfg.animation;
  const fx = Math.sin(self.angle), fz = Math.cos(self.angle);
  const hit: T[] = [];
  for (const [o, om] of others) {
    if (o === self || o.stun > 0 || o.immunity > 0) continue;
    const dx = o.x - self.x, dz = o.z - self.z;
    const dist = Math.hypot(dx, dz);
    if (dist > cfg.range) continue;
    const nx = dist ? dx / dist : fx, nz = dist ? dz / dist : fz;
    if (nx * fx + nz * fz < cfg.minDot || map.colliders.some((r) => blocked(self, o, r))) continue;
    om.kx = nx * cfg.speed;
    om.kz = nz * cfg.speed;
    o.stun = cfg.stun;
    o.immunity = cfg.immunity;
    hit.push(o);
  }
  return hit;
}
