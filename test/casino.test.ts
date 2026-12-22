import assert from 'node:assert/strict';
import { test } from 'node:test';
import { GAME, GOODS, atMachine } from '../shared/game.ts';
import { mapFor } from '../shared/map.ts';
import { Round } from '../server/round.ts';
import { GameState, Player } from '../server/state.ts';

const MAP = mapFor(4), DT = 1 / 30, { casino } = GAME;
function setup(random: () => number) {
  const state = new GameState(), sent: [number, string][] = [];
  const players = [0, 1].map((slot) => {
    const p = new Player();
    Object.assign(p, { slot, name: `Игрок${slot}` });
    state.players.set(`p${slot}`, p);
    return p;
  }) as [Player, Player];
  const round = new Round(state, MAP, (slot, text) => { sent.push([slot, text]); }, random);
  round.start();
  for (const p of players) Object.assign(p, { x: MAP.machines[0].x, z: MAP.machines[0].z + 1.4, money: 1000 });
  const hold = (id: string, key: 'e' | 'f', s = 2.1) => { round.use(id, key, true); for (let t = 0; t < s; t += DT) round.tick(DT); round.use(id, key, false); };
  return { state, round, players, sent, hold, machine: state.machines[0]! };
}

test('автомат: ставка с ползунка списывается один раз, в долг нельзя', () => {
  const g = setup(() => 0.99), [a] = g.players;
  assert.equal(atMachine(a, MAP), 0);
  g.round.bet('p0', 50);
  for (const bad of [0, -20, 55, 12, 1e9, NaN, Infinity, '20', null]) g.round.bet('p0', bad);
  assert.equal(a.stake, 50, 'неправильные ставки отброшены');
  g.round.use('p0', 'e', true); g.round.tick(DT);
  assert.deepEqual([a.act, a.money], ['spin', 1000], 'пока крутится, деньги на месте');
  g.round.use('p0', 'e', false); g.round.tick(DT);
  assert.equal(a.money, 1000, 'отпустил раньше: ставки нет');
  g.hold('p0', 'e', 6);
  assert.equal(a.money, 950, 'одно удержание: одна ставка');
  assert.ok(new Set(g.machine.reels).size > 1, 'проигрыш не показывает три одинаковых');
  a.money = 49;
  g.hold('p0', 'e');
  assert.equal(a.money, 49);
  assert.match(g.sent.at(-1)![1], /Не хватает/);
});

test('иксы умножают ставку, а самый большой выигрыш меньше цены всего магазина', () => {
  let edge = 0;
  casino.prizes.forEach(({ times, chance }, face) => {
    const roll = edge + chance / 2, g = setup(() => roll), [a] = g.players;
    edge += chance;
    g.round.bet('p0', 30);
    g.hold('p0', 'e');
    assert.deepEqual([a.money, g.machine.win, g.machine.reels], [970 + 30 * times, 30 * times, String(face).repeat(3)]);
  });
  assert.ok(casino.max * Math.max(...casino.prizes.map((p) => p.times)) < GOODS.reduce((sum, g) => sum + g.price, 0));
});

test('подкрутка: ставка соперника уходит автору один раз, сам автор играет честно', () => {
  const g = setup(() => 0), [a, b] = g.players;
  g.round.bet('p1', 40);
  g.hold('p0', 'f');
  assert.equal(g.machine.rig, 0);
  g.hold('p1', 'e');
  assert.deepEqual([a.money, b.money, g.machine.rig, g.machine.win], [1040, 960, -1, 0]);
  g.hold('p0', 'f'); g.hold('p0', 'e');
  assert.deepEqual([g.machine.win, g.machine.rig], [casino.stake * 2, 0]);
  g.round.leave('p0');
  assert.equal(g.machine.rig, -1, 'вышел из игры: подкрутка пропала');
});

test('проигрывают 70% ставок, возвращается около 94%', () => {
  // mulberry32: одинаковая последовательность в каждом запуске.
  let seed = 7;
  const random = () => { seed = seed + 0x6d2b79f5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 2 ** 32; };
  const g = setup(random), [a] = g.players, spins = 300_000;
  a.money = 1e9;
  let lost = 0;
  for (let i = 0; i < spins; i++) { g.round['spin'](a, g.machine); if (!g.machine.win) lost++; }
  const back = 1 + (a.money - 1e9) / (spins * casino.stake);
  console.log('возврат', back.toFixed(3), 'проигрышей', (lost / spins).toFixed(3));
  assert.ok(Math.abs(back - 0.94) < 0.015 && Math.abs(lost / spins - 0.7) < 0.01);
});
