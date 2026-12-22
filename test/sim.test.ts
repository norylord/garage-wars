import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CONFIG } from '../shared/config.ts';
import type { MapDef } from '../shared/map-types.ts';
import { mapFor } from '../shared/map.ts';
import { createMotion, parseInput, push, separate, stepBody, type Body } from '../shared/sim.ts';

const MAP = mapFor(4), R = CONFIG.player.radius;
const DT = 1 / CONFIG.tickRate;
const body = (x: number, z: number, angle = 0): Body =>
  ({ x, z, angle, speed: 0, stun: 0, immunity: 0, pushTime: 0 });
const mapWith = (...colliders: MapDef['colliders']): MapDef => ({ ...MAP, colliders });

test('ввод: мусор отклоняется, длина ограничена', () => {
  for (const bad of [null, 1, {}, { x: NaN, z: 0 }, { x: Infinity, z: 0 }, { x: '1', z: 0 }]) assert.equal(parseInput(bad), null);
  const v = parseInput({ x: 100, z: 100 });
  assert.ok(v && Math.abs(Math.hypot(v.x, v.z) - 1) < 1e-9);
});

test('скорость движения одинакова по прямой и по диагонали', () => {
  for (const input of [{ x: 1, z: 0 }, parseInput({ x: 1, z: 1 })!]) {
    const b = body(0, 0), m = { ...createMotion(), input };
    for (let i = 0; i < CONFIG.tickRate; i++) stepBody(b, m, mapWith(), DT);
    assert.ok(Math.abs(Math.hypot(b.x, b.z) - CONFIG.player.speed) < 0.01);
  }
});

test('стена и граница карты останавливают, даже при отлёте', () => {
  const b = body(0, 0), m = createMotion();
  m.kx = 100;
  for (let i = 0; i < 60; i++) stepBody(b, m, mapWith({ x: 3, z: 0, w: 0.2, d: 10 }), DT);
  assert.ok(b.x <= 2.9 - R + 1e-6 && b.x > 2);
  const c = body(0, 0), cm = { ...createMotion(), input: { x: 1, z: 0 } };
  for (let i = 0; i < 600; i++) stepBody(c, cm, mapWith(), DT);
  assert.ok(Math.abs(c.x - (MAP.radius - R)) < 1e-6);
  // Повёрнутая на 45° стена выталкивает по своей нормали.
  const t = body(1, 0);
  stepBody(t, createMotion(), mapWith({ x: 0, z: 0, w: 10, d: 2, turn: Math.PI / 4 }), DT);
  assert.ok(Math.abs((t.x + t.z) / Math.SQRT2 - (1 + R)) < 1e-6 && Math.abs((t.x - t.z) - 1) < 1e-6, `${t.x} ${t.z}`);
});

test('толчок: оглушает, потом 3 с неуязвимости, потом снова действует', () => {
  const a = body(0, 0), b = body(0, 1.2), am = createMotion(), bm = createMotion();
  const others = [[a, am], [b, bm]] as const;
  assert.deepEqual(push(a, am, others, mapWith()), [b]);
  assert.equal(b.stun, CONFIG.push.stun);
  assert.deepEqual(push(a, am, others, mapWith()), [], 'перезарядка');
  bm.input = { x: 1, z: 0 };
  stepBody(b, bm, mapWith(), DT);
  assert.equal(b.speed, 0, 'оглушённый не бежит');
  bm.input = { x: 0, z: 0 };
  const wait = (s: number) => { for (let i = 0; i < Math.round(s / DT); i++) { stepBody(a, am, mapWith(), DT); stepBody(b, bm, mapWith(), DT); } };
  wait(2);
  assert.ok(b.z > 3, 'отлетел');
  b.x = 0; b.z = 1.2;
  assert.deepEqual(push(a, am, others, mapWith()), [], 'неуязвим');
  wait(2.2);
  b.x = 0; b.z = 1.2;
  assert.deepEqual(push(a, am, others, mapWith()), [b]);
});

test('толчок не действует за спину, издалека и сквозь стену', () => {
  const hit = (z: number, map = mapWith()) => {
    const a = body(0, 0), b = body(0, z);
    return push(a, createMotion(), [[b, createMotion()]], map).length;
  };
  assert.equal(hit(1.2), 1);
  assert.equal(hit(-1.2), 0);
  assert.equal(hit(3), 0);
  assert.equal(hit(1.5, mapWith({ x: 0, z: 0.75, w: 4, d: 0.2 })), 0);
});

test('игроки расходятся, даже стоя в одной точке', () => {
  const a = body(0, 0), b = body(0, 0);
  separate([a, b], mapWith());
  assert.ok(Math.hypot(a.x - b.x, a.z - b.z) >= R * 2 - 1e-6);
});
