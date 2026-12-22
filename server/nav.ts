import type { MapDef, Point, Rect } from '../shared/map-types.ts';
import { toLocal } from '../shared/map.ts';

const CELL = 0.75, BODY = 0.55;
interface Grid { n: number; half: number; blocked: Uint8Array }
const grids = new WeakMap<MapDef, Grid>();

function stamp({ n, half, blocked }: Grid, r: Rect) {
  const reach = Math.hypot(r.w, r.d) / 2 + BODY, lo = (v: number) => Math.max(0, Math.floor((v - reach + half) / CELL)), hi = (v: number) => Math.min(n - 1, Math.ceil((v + reach + half) / CELL));
  for (let i = lo(r.x); i <= hi(r.x); i++) for (let j = lo(r.z); j <= hi(r.z); j++) {
    const { x, z } = toLocal({ x: i * CELL - half, z: j * CELL - half }, r);
    if (Math.abs(x) < r.w / 2 + BODY && Math.abs(z) < r.d / 2 + BODY) blocked[i * n + j] = 1;
  }
}
function gridFor(map: MapDef): Grid {
  let grid = grids.get(map);
  if (grid) return grid;
  const half = map.radius, n = Math.ceil(half * 2 / CELL) + 1;
  grid = { n, half, blocked: new Uint8Array(n * n) };
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) if (Math.hypot(i * CELL - half, j * CELL - half) > half - 1) grid.blocked[i * n + j] = 1;
  for (const r of map.colliders) stamp(grid, r);
  grids.set(map, grid);
  return grid;
}

/** Путь пешком в обход стен, деревьев и стоящих машин (extra). Пусто, если пройти нельзя. */
export function findPath(map: MapDef, from: Point, to: Point, extra: Rect[] = []): Point[] {
  const base = gridFor(map), grid = { ...base, blocked: extra.length ? base.blocked.slice() : base.blocked }, { n, half, blocked } = grid;
  for (const r of extra) stamp(grid, r);
  const cell = (v: number) => Math.max(0, Math.min(n - 1, Math.round((v + half) / CELL)));
  const point = (c: number): Point => ({ x: Math.floor(c / n) * CELL - half, z: c % n * CELL - half });
  /** Ближайшая свободная клетка: цель часто стоит вплотную к стене. */
  const free = (p: Point) => {
    const i = cell(p.x), j = cell(p.z);
    let best = -1, far = Infinity;
    for (let a = -4; a <= 4; a++) for (let b = -4; b <= 4; b++) {
      const x = i + a, z = j + b, c = x * n + z;
      if (x < 0 || z < 0 || x >= n || z >= n || blocked[c]) continue;
      const q = point(c), d = Math.hypot(q.x - p.x, q.z - p.z);
      if (d < far) { far = d; best = c; }
    }
    return best;
  };
  const start = free(from), goal = free(to);
  if (start < 0 || goal < 0) return [];
  const cost = new Float32Array(n * n).fill(Infinity), back = new Int32Array(n * n).fill(-1), end = point(goal);
  const heap: [number, number][] = [[0, start]];
  cost[start] = 0;
  const guess = (c: number) => { const p = point(c); return Math.hypot(p.x - end.x, p.z - end.z) / CELL; };
  while (heap.length) {
    const [rank, c] = heap[0]!, tail = heap.pop()!;
    if (heap.length) {
      heap[0] = tail;
      for (let i = 0; ;) {
        const l = i * 2 + 1, r = l + 1, m = r < heap.length && heap[r]![0] < heap[l]![0] ? r : l;
        if (m >= heap.length || heap[m]![0] >= heap[i]![0]) break;
        [heap[i], heap[m]] = [heap[m]!, heap[i]!];
        i = m;
      }
    }
    if (c === goal) break;
    if (rank > cost[c]! + guess(c) + 0.01) continue;
    const i = Math.floor(c / n), j = c % n;
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
      const x = i + a, z = j + b, q = x * n + z;
      if ((!a && !b) || x < 0 || z < 0 || x >= n || z >= n || blocked[q] || (a && b && (blocked[x * n + j] || blocked[i * n + z]))) continue;
      const g = cost[c]! + (a && b ? 1.414 : 1);
      if (g >= cost[q]! - 0.001) continue;
      cost[q] = g;
      back[q] = c;
      let k = heap.push([g + guess(q), q]) - 1;
      while (k > 0) { const up = (k - 1) >> 1; if (heap[up]![0] <= heap[k]![0]) break; [heap[up], heap[k]] = [heap[k]!, heap[up]!]; k = up; }
    }
  }
  if (back[goal] === -1 && goal !== start) return [];
  const path: Point[] = [];
  for (let c = goal; c !== -1; c = back[c]!) path.unshift(point(c));
  // Спрямляем лесенку: оставляем только точки, без которых путь задел бы препятствие.
  const clear = (a: Point, b: Point) => {
    const steps = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.35);
    for (let s = 1; s < steps; s++) if (blocked[cell(a.x + (b.x - a.x) * s / steps) * n + cell(a.z + (b.z - a.z) * s / steps)]) return false;
    return true;
  };
  const way: Point[] = [];
  for (let i = 0; i < path.length - 1;) {
    let k = Math.min(path.length - 1, i + 24);
    while (k > i + 1 && !clear(path[i]!, path[k]!)) k--;
    way.push(path[k]!);
    i = k;
  }
  return way;
}
