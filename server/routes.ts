import type { GarageDef, MapDef, Point } from '../shared/map-types.ts';
import { place, toLocal } from '../shared/map.ts';

/** reverse: едет задним ходом, не разворачиваясь. jump: мгновенно переносится за краем карты. */
export interface Waypoint extends Point { reverse?: boolean; jump?: boolean }

/** Точки в осях сервиса: x вдоль фасада, z к улице. */
const path = (g: GarageDef, points: [number, number, boolean?][]): Waypoint[] =>
  points.map(([x, z, reverse]) => ({ ...place(g, x, z), reverse }));
const bay = (g: GarageDef, spot: number) => toLocal(g.bays[spot]!, g.floor);

/** Точка по углу от сервиса и расстоянию от центра карты. */
const polar = (map: MapDef, angle: number, r: number): [number, number] => [r * Math.sin(angle), map.ring - r * Math.cos(angle)];
/** По кольцу от угла до угла, шагами около трёх метров. */
function arc(map: MapDef, from: number, to: number): [number, number][] {
  const steps = Math.max(1, Math.ceil((to - from) * map.road / 3));
  return to <= from ? [polar(map, to, map.road)] : Array.from({ length: steps + 1 }, (_, i) => polar(map, from + (to - from) * i / steps, map.road));
}
// Клиенты ездят по кольцу в одну сторону: въезжают слева от сервиса, уезжают направо.
const edge = (map: MapDef) => map.radius + 12;
const side = (map: MapDef) => Math.PI / map.size;

export const arrive = (map: MapDef, g: GarageDef, spot: number): Waypoint[] => {
  const q = toLocal(g.queue[spot]!, g.floor), a = -side(map), near = map.road + 5;
  return path(g, [polar(map, a + 1.3 / edge(map), edge(map)), polar(map, a + 1.3 / near, near),
    ...arc(map, a + 4 / map.road, -11 / map.road), [-8, 12.4], [q.x, 12.4], [q.x, q.z]]);
};
export const enterBay = (g: GarageDef, spot: number): Waypoint[] => {
  const b = bay(g, spot);
  return path(g, [[0, 6.2], [0, 3.7], [b.x, b.z + 2], [b.x, b.z]]);
};
const out = (map: MapDef, from: number): [number, number][] => {
  const a = side(map), near = map.road + 5;
  return [...arc(map, from / map.road, a - 4 / map.road), polar(map, a - 1.3 / near, near), polar(map, a - 1.3 / edge(map), edge(map))];
};
export const leaveQueue = (map: MapDef, g: GarageDef, from: Point): Waypoint[] =>
  path(g, [[toLocal(from, g.floor).x, 14, true], [9, 14], ...out(map, 12)]);
/** Из бокса через боковой проход, чтобы не пересекать очередь. */
export const leaveBay = (map: MapDef, g: GarageDef, spot: number): Waypoint[] =>
  path(g, [[bay(g, spot).x, 2.1, true], [6.5, 1.7], [11.5, 1.7], [13.5, 6], ...out(map, 15)]);
