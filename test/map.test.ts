import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CONFIG } from '../shared/config.ts';
import { rectDistance } from '../shared/game.ts';
import type { Point } from '../shared/map-types.ts';
import { mapFor, toLocal, toWorld } from '../shared/map.ts';
import { parkingSpot } from '../shared/ride.ts';

const STEP = 0.5, R = CONFIG.player.radius;
// 16 направлений: погрешность длины пути не больше 3%.
const MOVES = [[1, 0], [0, 1], [1, 1], [2, 1], [1, 2]].flatMap(([a = 0, b = 0]) =>
  [[a, b], [-a, b], [a, -b], [-a, -b]]).filter(([a, b], i, all) =>
  all.findIndex(([c, d]) => c === a && d === b) === i) as [number, number][];

function grid(size: number) {
  const map = mapFor(size), edge = map.radius - R, side = Math.floor(2 * map.radius / STEP) + 1;
  const at = (i: number) => ({ x: (i % side) * STEP - map.radius, z: Math.floor(i / side) * STEP - map.radius });
  const cell = (p: Point) => Math.round((p.z + map.radius) / STEP) * side + Math.round((p.x + map.radius) / STEP);
  const free = new Uint8Array(side * side).map((_, i) => Math.hypot(at(i).x, at(i).z) <= edge ? 1 : 0);
  for (const r of map.colliders) {
    const reach = Math.hypot(r.w, r.d) / 2 + 1, c = cell(r), n = Math.ceil(reach / STEP);
    for (let dz = -n; dz <= n; dz++) for (let dx = -n; dx <= n; dx++) { const i = c + dz * side + dx; if (free[i] && rectDistance(at(i), r) < R) free[i] = 0; }
  }
  /** Время бега в секундах от точки до каждой клетки. */
  function times(from: Point): Float64Array {
    const dist = new Float64Array(side * side).fill(Infinity), buckets: number[][] = [[cell(from)]];
    dist[cell(from)] = 0;
    for (let b = 0; b < buckets.length; b++) for (const i of buckets[b] ?? []) {
      if (Math.floor(dist[i]! / STEP) !== b) continue;
      const cx = i % side, cz = Math.floor(i / side);
      for (const [dx, dz] of MOVES) {
        const x = cx + dx, z = cz + dz, j = z * side + x;
        if (x < 0 || z < 0 || x >= side || z >= side || !free[j]) continue;
        if (Math.abs(dx) + Math.abs(dz) > 2 && !(free[(cz + Math.trunc(dz / 2)) * side + cx + Math.trunc(dx / 2)]
          && free[(cz + Math.sign(dz)) * side + cx + Math.sign(dx)])) continue;
        const next = dist[i]! + Math.hypot(dx, dz) * STEP;
        if (next < dist[j]! - 1e-9) { dist[j] = next; (buckets[Math.floor(next / STEP)] ??= []).push(j); }
      }
    }
    return dist.map((d) => d / CONFIG.player.speed);
  }
  return { map, free, at, cell, times };
}

test('оси прямоугольника: туда и обратно', () => {
  const r = { x: 3, z: -4, turn: 0.7 }, p = toWorld(r, 2, 5), q = toLocal(p, r);
  assert.ok(Math.abs(q.x - 2) < 1e-9 && Math.abs(q.z - 5) < 1e-9);
});

for (let size = 2; size <= CONFIG.maxPlayers; size++) test(`кольцо на ${size}: всё свободно, достижимо и честно`, () => {
  const { map, free, at, cell, times } = grid(size);
  assert.equal(map.garages.length, size);
  map.garages.forEach((g, slot) => {
    for (const p of [g.spawn, g.entrance, ...g.bays, ...g.queue, parkingSpot(map, slot)]) for (const r of map.colliders)
      assert.ok(rectDistance(p, r) >= R, `${slot} ${JSON.stringify(p)} ${JSON.stringify(r)}`);
  });
  const all = map.garages.map((g) => times(g.spawn));
  const next = map.garages.map((_, i) => all[i]![cell(map.garages[(i + 1) % size]!.spawn)]!);
  const near = (t: Float64Array, spots: { x: number; z: number; w: number; d: number }[], reach: number) => {
    let best = Infinity;
    t.forEach((v, i) => { if (v < best && spots.some((r) => rectDistance(at(i), r) <= reach)) best = v; });
    return best;
  };
  const shop = all.map((t) => near(t, [map.shop.building], 2.5)), dump = all.map((t) => near(t, map.dumps, 1.5));
  console.log(size, 'сосед', next.map((v) => +v.toFixed(1)), 'магазин', shop.map((v) => +v.toFixed(1)), 'свалка', dump.map((v) => +v.toFixed(1)));
  for (const v of next) assert.ok(v > 7.5 && v < 12, `сосед ${v}`);
  for (const v of shop) assert.ok(v > 3.5 && v < 9, `магазин ${v}`);
  assert.ok(Math.max(...next) - Math.min(...next) < 0.6 && Math.max(...shop) - Math.min(...shop) < 0.7, 'нечестно');
  assert.ok(Math.max(...dump) - Math.min(...dump) < 1.7, 'до свалки нечестно');
  const lost = free.reduce((n, ok, i) => n + (ok && all[0]![i] === Infinity ? 1 : 0), 0);
  assert.ok(lost / free.length < 0.005, `недостижимых клеток: ${lost}`);
});
