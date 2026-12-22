import { CONFIG } from './config.ts';
import type { GarageDef, MapDef, Point, Rect } from './map-types.ts';

export type Fixture = 'wall' | 'rack' | 'pine' | 'birch' | 'stump' | 'boulder' | 'log' | 'scrap' | 'shop' | 'slot' | 'bank' | 'phone' | 'safe' | 'fuse' | 'fire' | 'lantern';
export interface FixtureRect extends Rect { fixture: Fixture; garage?: number; /** В какую сторону от столба висит фонарь. */ side?: number }

/** Точка мира в осях прямоугольника. */
export function toLocal(p: Point, r: Point & { turn?: number }): Point {
  const x = p.x - r.x, z = p.z - r.z;
  if (!r.turn) return { x, z };
  const s = Math.sin(r.turn), c = Math.cos(r.turn);
  return { x: x * c - z * s, z: x * s + z * c };
}
/** Обратно: точка в осях прямоугольника в точку мира. */
export function toWorld(r: Point & { turn?: number }, x: number, z: number): Point {
  const s = Math.sin(r.turn ?? 0), c = Math.cos(r.turn ?? 0);
  return { x: r.x + x * c + z * s, z: r.z - x * s + z * c };
}
/** Место у сервиса: x вдоль фасада, z от центра сервиса к улице. */
export const place = (g: GarageDef, x: number, z: number): Point => toWorld(g.floor, x, z);

export function noise(x: number, z: number, salt: number) {
  let n = Math.imul(x, 73856093) ^ Math.imul(z, 19349663) ^ Math.imul(salt, 83492791);
  n = Math.imul(n ^ n >>> 16, 0x45d9f3b);
  return ((n ^ n >>> 16) >>> 0) / 4294967296;
}

/** Радиус кольца: чем больше игроков, тем шире, чтобы до соседа было бежать 8–10 секунд. */
const RING: Record<number, number> = { 2: 32, 3: 36, 4: 42, 5: 46, 6: 49, 7: 52, 8: 55 };
export const MIN_SIZE = 2;
/** Половины ширины дорог, радиус площади и расстояние от сервиса до середины дороги. */
export const ROADS = { ring: 3.05, spoke: 1.6, lane: 1.5, access: 2.9, plaza: 12, front: 8.5 };
/** Тропинки у каждого сервиса: боковой выезд и личная стоянка. Отрезки x1, z1, x2, z2. */
export const LANES = [[8, 1.7, 12, 2.2], [12, 2.2, 14, 8], [-11, 2, -11, 8]] as const;

/** Угол сектора, в котором лежит точка, отсчитанный от середины ближайшего сервиса. */
export function sectorOf(map: Pick<MapDef, 'size'>, x: number, z: number) {
  const step = 2 * Math.PI / map.size, angle = Math.atan2(x, -z);
  return angle - step * Math.round(angle / step);
}
const segment = (x: number, z: number, ax: number, az: number, bx: number, bz: number) => {
  const dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)));
  return Math.hypot(x - ax - t * dx, z - az - t * dz);
};
/** Расстояние до края ближайшей дороги (метры), на дороге меньше нуля. То же самое считает шейдер в terrain.ts. */
export function vergeDistance(map: Pick<MapDef, 'size' | 'ring' | 'road'>, x: number, z: number) {
  const r = Math.hypot(x, z), a = sectorOf(map, x, z), lx = r * Math.sin(a), lz = map.ring - r * Math.cos(a);
  return Math.min(
    Math.abs(r - map.road) - ROADS.ring,
    r - ROADS.plaza,
    segment(lx, lz, 0, 0, 0, map.ring - 5) - ROADS.spoke,
    ...LANES.map(([ax, az, bx, bz]) => segment(lx, lz, ax, az, bx, bz) - ROADS.lane),
    r > map.road ? r * Math.sin(Math.PI / map.size - Math.abs(a)) - ROADS.access : Infinity,
  );
}

/** Фонари у каждого сервиса, в его осях. */
export function lanternSites(map: Pick<MapDef, 'size' | 'ring' | 'road'>): (Point & { side: number })[] {
  const r = map.road + 6.5, a = Math.PI / map.size - 3.6 / r;
  return [{ x: -3.2, z: 5.2, side: -1 }, { x: 2.5, z: 16.5, side: 1 }, { x: r * Math.sin(a), z: map.ring - r * Math.cos(a), side: -1 }];
}
export const shopLanterns: Point[] = [{ x: 5.6, z: 2.6 }, { x: -5.6, z: 2.6 }, { x: 5.6, z: -2.6 }, { x: -5.6, z: -2.6 }];

function build(size: number): MapDef {
  const ring = RING[size]!, road = ring - ROADS.front, radius = ring + 15, base = { size, ring, road };
  const colliders: FixtureRect[] = [];
  // Первый сервис стоит на севере, остальные по часовой стрелке через равные углы.
  const sectors = Array.from({ length: size }, (_, i) => {
    const angle = 2 * Math.PI * i / size;
    return { x: ring * Math.sin(angle), z: -ring * Math.cos(angle), turn: -angle };
  });
  const fixture = (fixture: Fixture, x: number, z: number, w: number, d: number) => colliders.push({ fixture, x, z, w, d });
  const local = (i: number, fixture: Fixture, x: number, z: number, w: number, d: number, more: Partial<FixtureRect> = {}) =>
    colliders.push({ fixture, ...toWorld(sectors[i]!, x, z), w, d, turn: sectors[i]!.turn, ...more });

  const garages = sectors.map((s, i): GarageDef => {
    local(i, 'wall', 0, -5.2, 16.8, 0.4, { garage: i });
    local(i, 'wall', -8.2, 0, 0.4, 10, { garage: i });
    // Боковой проход ведёт к соседям в обход очереди.
    for (const sign of [-1, 1]) {
      local(i, 'wall', 8.2, sign * 3.75, 0.4, 2.5, { garage: i });
      local(i, 'wall', sign * 5.6, 5.2, 5.6, 0.4, { garage: i });
    }
    local(i, 'rack', -7.25, -1, 1.5, 3.2, { garage: i });
    const at = (x: number, z: number) => toWorld(s, x, z);
    const box = (kind: Fixture, x: number, z: number, w: number, d: number): Rect => {
      local(i, kind, x, z, w, d, { garage: i });
      return { ...at(x, z), w, d, turn: s.turn };
    };
    return {
      floor: { ...s, w: 16, d: 10 }, spawn: at(0, 0), entrance: at(0, 5.2),
      bays: [at(4, -1), at(-3.5, -1), at(0.25, -1)], queue: [at(4, 8.3), at(0, 8.3), at(-4, 8.3), at(-8, 8.3)],
      safe: box('safe', -7.4, 4.3, 1.1, 1), fuse: box('fuse', -8.55, -4, 0.3, 0.9),
    };
  });
  const shop: MapDef['shop'] = { building: { x: 0, z: 0, w: 7, d: 5 }, counters: [{ x: 0, z: -3.75 }, { x: 0, z: 3.75 }] };
  fixture('shop', 0, 0, 7, 5);
  const machines: MapDef['machines'] = [{ x: 5.2, z: 0.4, w: 1.7, d: 1.2 }, { x: -5.2, z: 0.4, w: 1.7, d: 1.2 }];
  for (const m of machines) colliders.push({ fixture: 'slot', ...m, side: Math.sign(m.x) });
  const bank: Rect = { x: -2.7, z: 3, w: 1.2, d: 0.9 }, phone: Rect = { x: 2.7, z: 3, w: 1.1, d: 0.9 };
  colliders.push({ fixture: 'bank', ...bank }, { fixture: 'phone', ...phone });
  const pile = (sx: number, sz: number) => ({ x: sx * 7.4, z: sz * 7.4, w: 3, d: 3 });
  const dumps: MapDef['dumps'] = [pile(-1, -1), pile(1, 1), ...(size > 4 ? [pile(1, -1), pile(-1, 1)] : [])];
  for (const r of dumps) fixture('scrap', r.x, r.z, r.w, r.d);
  if (size <= 4) for (const s of [-1, 1]) fixture('fire', s * 7.4, s * -7.4, 1.15, 1.15);
  for (const p of shopLanterns) colliders.push({ fixture: 'lantern', ...p, w: 0.26, d: 0.26, side: Math.sign(p.x) });
  sectors.forEach((_, i) => { for (const { x, z, side } of lanternSites(base)) local(i, 'lantern', x, z, 0.26, 0.26, { side }); });

  // Лес одного сектора повторяется у каждого сервиса, поэтому карта одинакова для всех.
  const wood: (Rect & { kind: Fixture })[] = lanternSites(base).map((p) => ({ ...p, w: 0.26, d: 0.26, kind: 'lantern' }));
  const half = Math.ceil(radius / 5.1);
  for (let i = -half; i <= half; i++) for (let j = -3; j <= half * 2; j++) {
    const x = i * 5.1 + (noise(i, j, 1) - 0.5) * 1.7, z = j * 5.1 + (noise(i, j, 2) - 0.5) * 1.7;
    const r = Math.hypot(x, ring - z), angle = Math.atan2(x, ring - z);
    if (r > radius - 1 || Math.abs(angle) > Math.PI / size || r * Math.sin(Math.min(Math.PI / 2, Math.PI / size - Math.abs(angle))) < 0.9) continue;
    const roll = noise(i, j, 3), kind: Fixture = roll < 0.46 ? 'pine' : roll < 0.73 ? 'birch' : roll < 0.83 ? 'log' : roll < 0.92 ? 'boulder' : 'stump';
    const w = kind === 'log' ? 2 : kind === 'boulder' ? 1.5 : 0.64, d = kind === 'log' ? 0.64 : w;
    // Свободны дороги с обочиной, сам сервис и место, где разворачиваются клиенты.
    const p = toWorld(sectors[0]!, x, z);
    if (vergeDistance(base, p.x, p.z) < 1.1 + w / 2 || (Math.abs(x) < 10.3 && Math.abs(z) < 7.5) || (Math.abs(x) < 15.5 && z > 0 && z < 15.8)) continue;
    if (wood.some((o) => Math.hypot(Math.max(0, Math.abs(x - o.x) - (w + o.w) / 2), Math.max(0, Math.abs(z - o.z) - (d + o.d) / 2)) <= 1.3)) continue;
    wood.push({ kind, x, z, w, d });
  }
  sectors.forEach((_, i) => { for (const { kind, x, z, w, d } of wood) if (kind !== 'lantern') local(i, kind, x, z, w, d); });
  // Рынок прячется в стороне от дорог, где торговцу и покупателю хватает места между деревьями.
  const clearings: Point[] = [];
  for (let r = ROADS.plaza + 5; r < road - 6; r++) for (let k = 0; k < size * 6; k++) {
    const a = (k + 0.5) * Math.PI / size / 3, p = { x: r * Math.sin(a), z: -r * Math.cos(a) };
    if (vergeDistance(base, p.x, p.z) < 2.5 || clearings.some((c) => Math.hypot(c.x - p.x, c.z - p.z) < 9)) continue;
    if (colliders.every((c) => Math.hypot(c.x - p.x, c.z - p.z) > 1.9 + Math.max(c.w, c.d) / 2)) clearings.push(p);
  }
  return { size, ring, road, radius, garages: garages as MapDef['garages'], shop, dumps, machines, bank, phone, clearings, colliders, lights: colliders.filter((c) => c.fixture === 'lantern' || c.fixture === 'fire') };
}

/** Ворота гонки по кольцу, по ходу движения клиентов: у каждого сервиса и между ними. */
export const raceGates = (map: MapDef): (Point & { angle: number })[] => Array.from({ length: map.size * 2 }, (_, i) => {
  const a = Math.PI * i / map.size;
  return { x: map.road * Math.sin(a), z: -map.road * Math.cos(a), angle: Math.PI / 2 - a };
});

const maps = new Map<number, MapDef>();
/** Карта на столько сервисов, сколько игроков. Одинаковая на сервере и у всех игроков. */
export function mapFor(players: number): MapDef {
  const size = Math.max(MIN_SIZE, Math.min(CONFIG.maxPlayers, Math.floor(players) || 0));
  let map = maps.get(size);
  if (!map) maps.set(size, map = build(size));
  return map;
}
