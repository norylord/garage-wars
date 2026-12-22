import assert from 'node:assert/strict';
import { test } from 'node:test';
import { GAME, JOBS, appeal, rackSpot, rectDistance, signPoint } from '../shared/game.ts';
import { RIDE, parkingSpot } from '../shared/ride.ts';
import { mapFor, place } from '../shared/map.ts';
import { arrive, enterBay, leaveBay, leaveQueue } from '../server/routes.ts';
import { Round } from '../server/round.ts';
import { GameState, Player, type Car } from '../server/state.ts';

const DT = 1 / 30, MAP = mapFor(4);
/** Место в осях сервиса: x вдоль фасада, z к улице. */
const at = (slot: number, x: number, z: number) => place(MAP.garages[slot]!, x, z);
const BARE = { ...MAP, colliders: [] };
/** Почти прямая дорога вдоль z = −1000 без препятствий. */
const LONG = { ...BARE, garages: [] as unknown as typeof MAP.garages, ring: 1008.5, road: 1000, radius: 2000 };
function setup(count = 1, random = () => 0) {
  const state = new GameState(), toasts: string[] = [], sent: [number, string][] = [];
  const players = Array.from({ length: count }, (_, slot) => {
    const p = new Player();
    p.slot = slot;
    state.players.set(`p${slot}`, p);
    return p;
  });
  const round = new Round(state, MAP, (slot, text) => { toasts.push(text); sent.push([slot, text]); }, random);
  round.start();
  const run = (s: number) => { for (let i = 0; i < Math.round(s / DT); i++) round.tick(DT); };
  const until = (check: () => boolean, limit = 60) => { for (let t = 0; !check(); t += DT) { assert.ok(t < limit, 'не дождались'); round.tick(DT); } };
  const cars = () => [...state.cars.values()];
  const bayCar = () => { until(() => cars().some((c) => c.place === 'bay' && c.parked)); return cars().find((c) => c.place === 'bay' && c.parked)!; };
  const go = (p: Player, x: number, z: number) => { p.x = x; p.z = z; };
  const press = (id = 'p0') => { round.use(id, 'e', true); round.use(id, 'e', false); };
  const hold = (s: number, id = 'p0', key: 'e' | 'f' = 'e') => { round.use(id, key, true); run(s); round.use(id, key, false); };
  const takeTool = (p: Player, job: number) => { const s = at(p.slot, -6, job - 2); go(p, s.x, s.z); press(`p${p.slot}`); };
  const toCar = (p: Player, c: Car) => go(p, c.x + 1.4, c.z);
  return { state, round, players, p: players[0]!, toasts, sent, run, until, cars, bayCar, go, press, takeTool, toCar, hold };
}

test('обычный ремонт: инструмент, удержание E, деньги и +4', () => {
  const g = setup(), car = g.bayCar();
  assert.equal(car.job, 0);
  g.takeTool(g.p, 1);
  g.toCar(g.p, car);
  g.round.use('p0', 'e', true); g.run(1);
  assert.equal(car.progress, 0, 'не тот инструмент');
  g.round.use('p0', 'e', false);
  g.takeTool(g.p, 1);
  assert.equal(g.round.held('p0'), undefined, 'вернул на стойку');
  g.takeTool(g.p, 0);
  g.toCar(g.p, car);
  g.round.use('p0', 'e', true); g.run(2);
  const half = car.progress;
  assert.ok(half > 0.35 && half < 0.45);
  g.round.use('p0', 'e', false); g.run(1);
  assert.equal(car.progress, half, 'прогресс сохраняется');
  g.round.use('p0', 'e', true); g.run(3.1);
  assert.equal(g.p.money, JOBS[0].pay);
  assert.equal(car.place, 'leaving');
  assert.ok(g.p.rating >= GAME.rating.start + GAME.rating.repair - 1);
});

test('крутая деталь: покупка, установка до ремонта, +15', () => {
  const g = setup(), car = g.bayCar();
  g.round.buy('p0', 0);
  assert.equal(g.round.held('p0'), undefined, 'не у магазина');
  const shop = MAP.shop.counters[0];
  g.go(g.p, shop.x, shop.z);
  g.round.buy('p0', 0);
  assert.equal(g.round.held('p0'), undefined, 'в долг нельзя');
  g.p.money = 100;
  for (const bad of [-1, 6, 0.5, NaN, '0', null, 'length']) g.round.buy('p0', bad);
  assert.equal(g.p.money, 100);
  g.round.buy('p0', 0);
  g.round.buy('p0', 0);
  assert.equal(g.p.money, 80, 'вторая не помещается в руки');
  g.toCar(g.p, car);
  g.press();
  assert.equal(car.premium, true);
  assert.equal(g.round.held('p0'), undefined);
  g.takeTool(g.p, 0);
  g.toCar(g.p, car);
  const before = g.p.rating;
  g.round.use('p0', 'e', true); g.run(5.1);
  assert.equal(g.p.money, 80 + JOBS[0].pay);
  assert.ok(g.p.rating - before >= GAME.rating.premium - 1);
});

test('деталь нельзя поставить на начатый ремонт', () => {
  const g = setup(), car = g.bayCar();
  car.progress = 0.1;
  g.p.money = 100;
  g.go(g.p, 0, MAP.shop.counters[0].z);
  g.round.buy('p0', 0);
  g.toCar(g.p, car);
  g.press();
  assert.equal(car.premium, false);
  assert.ok(g.round.held('p0'));
});

test('толчок выбивает деталь, и её подбирает соперник, а чужой инструмент пока нет', () => {
  const g = setup(2), [a, b] = g.players as [Player, Player];
  a.money = 100;
  g.go(a, 0, MAP.shop.counters[0].z);
  g.round.buy('p0', 2);
  g.round.hit('p0');
  assert.equal(g.round.held('p0'), undefined);
  g.go(b, a.x + 1, a.z);
  g.press('p1');
  assert.equal(g.round.held('p1')?.job, 2);
  g.round.drop('p1');
  const spot = rackSpot(MAP, 0, 0);
  g.go(b, spot.x + 1, spot.z);
  g.press('p1');
  assert.equal(g.round.held('p1'), undefined);
});

test('клиент не дождался: −10 и машина уезжает с карты', () => {
  const g = setup(), car = g.bayCar(), id = car.id;
  g.until(() => car.place === 'leaving', GAME.patience + 5);
  assert.equal(g.p.rating, GAME.rating.start - GAME.rating.lost);
  g.until(() => !g.state.cars.has(id), 20);
});

test('места не пересекаются, очередь не больше трёх, боксов два', () => {
  const g = setup(2, Math.random);
  for (let i = 0; i < 300 / DT; i++) {
    g.round.tick(DT);
    const taken = g.cars().filter((c) => c.place !== 'leaving').map((c) => `${c.owner}${c.place}${c.spot}`);
    assert.equal(new Set(taken).size, taken.length);
    assert.ok(taken.length <= 10);
  }
});

test('клиенты чаще выбирают сервис с высоким рейтингом', () => {
  let seed = 7;
  const g = setup(2, () => (seed = (seed * 16807) % 2147483647) / 2147483647);
  const count = [0, 0], seen = new Set<string>();
  for (let i = 0; i < 500 / DT; i++) {
    g.players[0]!.rating = 90; g.players[1]!.rating = 15; g.state.timeLeft = 100;
    g.round.tick(DT);
    for (const c of g.cars()) if (!seen.has(c.id)) { seen.add(c.id); count[c.owner]!++; if (c.place !== 'leaving') g.state.cars.delete(c.id); }
  }
  assert.ok(count[0]! > count[1]! * 2.5, count.join(':'));
});

test('рейтинг выше 50 падает, конец раунда всё останавливает, новый всё сбрасывает', () => {
  const g = setup();
  g.p.rating = 60;
  g.run(12.1);
  assert.equal(g.p.rating, 58);
  g.p.money = 500;
  g.state.timeLeft = 0.01;
  g.run(0.1);
  assert.equal(g.state.phase, 'results');
  g.go(g.p, 0, MAP.shop.counters[0].z);
  g.round.buy('p0', 0);
  assert.equal(g.p.money, 500);
  g.round.start();
  assert.deepEqual([g.p.money, g.p.rating, g.state.items.size, g.state.cars.size], [0, 50, 3, 0]);
});

test('ушедший игрок забирает инструменты, его клиенты уезжают', () => {
  const g = setup(2), car = g.bayCar();
  g.takeTool(g.p, 0);
  g.round.leave('p0');
  g.state.players.delete('p0');
  assert.equal(car.place, 'leaving');
  assert.ok([...g.state.items.values()].every((i) => i.owner === 1));
});

test('машины не едут сквозь стены и деревья на карте любого размера', () => {
  for (let size = 2; size <= 8; size++) {
    const map = mapFor(size), g = map.garages[size - 1]!;
    const routes = [
      ...g.queue.flatMap((q, i) => [arrive(map, g, i), [q, ...leaveQueue(map, g, q)], ...g.bays.map((_, b) => [q, ...enterBay(g, b)])]),
      ...g.bays.map((b, i) => [b, ...leaveBay(map, g, i)]),
    ];
    for (const route of routes) for (let i = 1; i < route.length; i++) {
      const a = route[i - 1]!, b = route[i]!, n = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.2);
      for (let k = 0; k <= n; k++) {
        const p = { x: a.x + ((b.x - a.x) * k) / n, z: a.z + ((b.z - a.z) * k) / n };
        const hit = map.colliders.find((r) => rectDistance(p, r) < 0.79);
        assert.equal(hit, undefined, `${size}: (${p.x.toFixed(1)}, ${p.z.toFixed(1)}) ${JSON.stringify(hit)}`);
      }
    }
  }
});

test('итог раунда не меняется, когда победитель выходит', () => {
  const g = setup(2);
  g.players[1]!.money = 300;
  g.state.timeLeft = 0.01;
  g.run(0.1);
  g.round.leave('p1');
  g.state.players.delete('p1');
  assert.deepEqual([...g.state.results].map((r) => [r.id, r.money]), [['p1', 300], ['p0', 0]]);
  g.round.start();
  assert.equal(g.state.results.length, 0);
});

test('машина на пути в бокс уезжает через вход, а не сквозь стену', () => {
  const g = setup(4);
  g.until(() => g.cars().some((c) => c.place === 'bay' && !c.parked));
  const car = g.cars().find((c) => c.place === 'bay')!, id = car.id;
  g.round.leave(`p${car.owner}`);
  g.until(() => {
    const wall = MAP.colliders.find((r) => rectDistance(car, r) === 0);
    assert.equal(wall, undefined);
    return !g.state.cars.has(id);
  }, 30);
});

const ofJob = (g: ReturnType<typeof setup>, owner: number, job: number) =>
  [...g.state.items.values()].filter((i) => i.kind === 'tool' && i.owner === owner && i.job === job);
/** Ставит игрока у инструмента на стойке сервиса. */
const atRack = (g: ReturnType<typeof setup>, p: Player, slot: number, job: number) => {
  const s = at(slot, -5.9, job - 2);
  g.go(p, s.x, s.z);
};

test('кража: удержание 1 с, тревога у жертвы, дубль ускоряет ремонт на 25%, замена на свалке', () => {
  const g = setup(2), [a, b] = g.players as [Player, Player];
  atRack(g, a, 1, 1);
  g.hold(0.5);
  assert.equal(g.round.held('p0'), undefined, 'рано отпустил');
  assert.ok(g.state.garages.get('1')!.alarm > 0);
  assert.equal(g.toasts.filter((t) => t.includes('воруют')).length, 1);
  g.hold(1.1);
  assert.equal(g.round.held('p0')?.job, 1);
  assert.equal(ofJob(g, 1, 1).length, 0);
  assert.deepEqual([a.money, a.rating], [0, GAME.rating.start], 'без штрафа');
  atRack(g, a, 0, 1);
  g.press();
  assert.equal(ofJob(g, 0, 1).filter((i) => i.place === 'rack').length, 2);
  g.press();
  const car = g.bayCar();
  Object.assign(car, { owner: 0, job: 1, progress: 0 });
  g.toCar(a, car);
  g.round.use('p0', 'e', true); g.run(1);
  assert.ok(Math.abs(car.progress - GAME.spareBoost / JOBS[1].seconds) < 0.01, String(car.progress));
  const dump = MAP.dumps[0];
  g.go(b, dump.x, dump.z + dump.d / 2 + 1);
  g.hold(1.6, 'p1');
  assert.equal(g.round.held('p1')?.job, 1);
});

test('ключ нельзя украсть, сломать и подобрать', () => {
  const g = setup(2), [a, b] = g.players as [Player, Player];
  atRack(g, a, 1, 0);
  for (const i of [...g.state.items.values()]) if (i.owner === 1 && i.job !== 0) g.state.items.delete(i.id);
  g.hold(4); g.hold(4, 'p0', 'f');
  assert.equal(g.round.held('p0'), undefined);
  assert.equal(ofJob(g, 1, 0)[0]!.broken, false);
  atRack(g, b, 1, 0);
  g.press('p1'); g.go(b, 0, 20); g.round.drop('p1');
  g.go(a, 0, 20); g.press();
  assert.equal(g.round.held('p0'), undefined);
});

test('толчок прерывает кражу, а у вора с добычей выбивает её: подобрать может хозяин', () => {
  const g = setup(2), [a, b] = g.players as [Player, Player];
  atRack(g, a, 1, 2);
  g.round.use('p0', 'e', true); g.run(0.8);
  a.stun = 1; g.round.hit('p0'); g.run(1);
  assert.equal(g.round.held('p0'), undefined);
  a.stun = 0;
  g.hold(1.1);
  g.go(a, 10, -30); g.round.hit('p0');
  g.go(b, 10, -30); g.press('p1');
  assert.equal(g.round.held('p1')?.owner, 1);
});

test('поломка F: не взять и не украсть, хозяин чинит 10 с с сохранением прогресса', () => {
  const g = setup(2), [a, b] = g.players as [Player, Player];
  atRack(g, a, 1, 2);
  g.hold(3.1, 'p0', 'f');
  const tool = ofJob(g, 1, 2)[0]!;
  assert.equal(tool.broken, true);
  atRack(g, b, 1, 2);
  g.hold(6, 'p1');
  assert.ok(tool.fix > 0.55 && tool.broken);
  g.hold(4.2, 'p1');
  assert.equal(tool.broken, false);
  g.press('p1');
  assert.equal(g.round.held('p1')?.id, tool.id);
});

test('переманивание: клиент уезжает к вору, начатый ремонт и полная очередь защищают', () => {
  const g = setup(2), a = g.p, car = g.bayCar();
  Object.assign(car, { owner: 0 });
  const b = g.players[1]!;
  g.toCar(b, car);
  car.progress = 0.1;
  g.hold(3.2, 'p1');
  assert.equal(car.owner, 0, 'ремонт начат');
  car.progress = 0; car.patience = 20;
  g.hold(3.2, 'p1');
  assert.equal(car.owner, 1);
  assert.equal(car.patience, GAME.prank.poachedPatience);
  assert.equal(a.rating, GAME.rating.start, 'жертва не теряет репутацию');
  g.until(() => car.parked, 40);
  assert.ok(Math.sign(car.x) === 1, 'приехал к новому сервису');
});

test('«Закрыто»: клиенты не едут, хозяин открывает за 1 с, повтор через 45 с, само снимается через 30 с', () => {
  const g = setup(2), [a, b] = g.players as [Player, Player], garage = g.state.garages.get('1')!;
  const s = signPoint(MAP, 1);
  g.go(a, s.x, s.z + 0.8);
  g.hold(2.1);
  assert.ok(garage.closed > 29);
  g.go(b, s.x, s.z + 0.8);
  g.hold(1.1, 'p1');
  assert.equal(garage.closed, 0);
  g.hold(2.1);
  assert.equal(garage.closed, 0, 'пауза на повтор');
  g.run(GAME.prank.closeCooldown);
  g.hold(2.1);
  assert.ok(garage.closed > 0);
  const before = g.cars().filter((c) => c.owner === 1).length;
  g.run(29);
  assert.ok(g.cars().filter((c) => c.owner === 1).length <= before);
  g.run(2);
  assert.equal(garage.closed, 0);
});

test('свой брошенный инструмент не превращается в бесплатный дубль', () => {
  const g = setup(), dump = MAP.dumps[0];
  g.takeTool(g.p, 1);
  g.go(g.p, 0, 20); g.round.drop('p0');
  g.go(g.p, dump.x, dump.z + dump.d / 2 + 1);
  g.hold(1.6);
  assert.equal(ofJob(g, 0, 1).length, 1);
  assert.equal(g.round.held('p0')?.job, 1);
});

/** Хозяин p1 чинит машину и не видит соперников. */
function repairing(g: ReturnType<typeof setup>) {
  const b = g.players[1]!, car = g.bayCar();
  Object.assign(car, { owner: 1, job: 0 });
  g.takeTool(b, 0);
  g.toCar(b, car);
  g.round.use('p1', 'e', true); g.run(0.1);
  return car;
}

test('под капотом: тревоги нет, о краже узнаёшь, когда вылез', () => {
  const g = setup(2), [a] = g.players as [Player, Player];
  repairing(g);
  atRack(g, a, 1, 1);
  g.hold(1.1);
  assert.equal(g.round.held('p0')?.job, 1);
  const news = () => g.sent.filter(([slot, t]) => slot === 1 && /ворую|украл/.test(t)).length;
  assert.equal(news(), 0);
  assert.equal(g.state.garages.get('1')!.alarm, 0);
  g.round.use('p1', 'e', false); g.run(0.1);
  assert.equal(news(), 1);
});

test('камера: покупка, установка, сигнал под капотом, отключение и включение', () => {
  const g = setup(2), [a, b] = g.players as [Player, Player], garage = g.state.garages.get('1')!;
  const shop = MAP.shop.counters[0], spot = at(1, 0, -3.3);
  b.money = 100;
  g.go(b, shop.x, shop.z); g.round.buy('p1', 3);
  assert.deepEqual([b.money, g.round.held('p1')?.kind], [60, 'camera']);
  g.go(b, spot.x, spot.z); g.hold(2.1, 'p1');
  assert.deepEqual([garage.camera, g.round.held('p1')], [1, undefined]);
  g.go(b, shop.x, shop.z); g.round.buy('p1', 3);
  assert.equal(b.money, 60, 'вторая не нужна');
  repairing(g);
  atRack(g, a, 1, 1); g.hold(0.3);
  assert.ok(garage.alarm > 0);
  assert.ok(g.sent.some(([slot, t]) => slot === 1 && t.startsWith('Камера: ')));
  g.go(a, spot.x, spot.z); g.hold(2.1);
  assert.equal(garage.camera, 2);
  assert.ok(g.sent.some(([slot, t]) => slot === 1 && t.startsWith('Камера отключена!')));
  g.round.use('p1', 'e', false); g.round.drop('p1');
  g.go(a, 0, 20);
  g.go(b, spot.x, spot.z); g.hold(1.1, 'p1');
  assert.equal(garage.camera, 1);
});

test('патруль: третья подлянка за 90 с, чужих выводит, вредить нельзя, через 30 с уезжает', () => {
  const g = setup(2), [a] = g.players as [Player, Player], garage = g.state.garages.get('1')!;
  atRack(g, a, 1, 1); g.hold(3.1, 'p0', 'f');
  atRack(g, a, 1, 2); g.hold(3.1, 'p0', 'f');
  assert.equal(garage.patrol, 0);
  const s = signPoint(MAP, 1);
  g.go(a, s.x, s.z + 0.8); g.hold(2.1);
  assert.ok(garage.patrol > 29);
  const money = [a.money, a.rating];
  atRack(g, a, 1, 0); g.run(0.1);
  assert.ok(rectDistance(a, MAP.garages[1]!.floor) > 1, 'за воротами');
  assert.deepEqual([a.money, a.rating], money, 'без штрафа');
  garage.closed = 0; garage.cooldown = 0;
  g.go(a, s.x, s.z + 0.8); g.hold(2.5);
  assert.equal(garage.closed, 0, 'под охраной');
  g.run(30);
  assert.equal(garage.patrol, 0);
  g.hold(2.1);
  assert.ok(garage.closed > 0, 'после патруля снова можно');
});

test('патруль не приезжает, если подлянки растянуты', () => {
  const g = setup(2), a = g.p, garage = g.state.garages.get('1')!, s = signPoint(MAP, 1);
  for (let i = 0; i < 4; i++) {
    Object.assign(garage, { closed: 0, cooldown: 0 });
    g.go(a, s.x, s.z + 0.8); g.hold(2.1);
    assert.equal(garage.patrol, 0);
    g.run(50);
  }
});

/** Сажает игрока в машину на прямой дороге. */
function driver(g: ReturnType<typeof setup>, slot = 0) {
  const p = g.players[slot]!, ride = g.state.rides.get(String(slot))!, spot = parkingSpot(MAP, slot);
  g.go(p, spot.x + 1.6, spot.z);
  g.press(`p${slot}`);
  return { p, ride };
}
const drive = (g: ReturnType<typeof setup>, s: number, inputs: Record<string, { x: number; z: number }>, map: typeof MAP = MAP) => {
  for (let i = 0; i < Math.round(s / DT); i++) { g.round.moveRides(DT, (id) => inputs[id] ?? { x: 0, z: 0 }, map); g.round.tick(DT); }
};

test('своя машина: сел, разогнался, вышел; чужая не заводится', () => {
  const g = setup(2), { p, ride } = driver(g);
  assert.deepEqual([p.driving, ride.driver], [true, 'p0']);
  Object.assign(ride, { x: -20, z: -1000, angle: Math.PI / 2 });
  drive(g, 3, { p0: { x: 0, z: -1 } }, LONG);
  assert.ok(ride.speed > 15 && ride.speed < 19, String(ride.speed));
  assert.ok(ride.x > 10 && Math.abs(ride.z + 1000) < 0.1);
  assert.deepEqual([p.x, p.z], [ride.x, ride.z]);
  Object.assign(ride, { x: 0, z: -33.5 });
  g.press();
  assert.deepEqual([p.driving, ride.driver], [false, '']);
  const other = g.state.rides.get('1')!;
  g.go(p, other.x + 1.6, other.z); g.press();
  assert.equal(p.driving, false);
});

test('машина не проходит сквозь стены и не заезжает в сервис', () => {
  for (const [x, z, angle] of [[0, -31, Math.PI], [0, 12, Math.PI], [32, 0.5, Math.PI / 2], [38, 38, 0.8], [10, 38, 0.4]] as const) {
    const g = setup(), { ride } = driver(g);
    Object.assign(ride, { x, z, angle });
    drive(g, 4, { p0: { x: 0.3, z: -1 } });
    for (const s of [1, -1]) {
      const c = { x: ride.x + Math.sin(ride.angle) * RIDE.axle * s, z: ride.z + Math.cos(ride.angle) * RIDE.axle * s };
      for (const r of [...MAP.colliders, ...MAP.garages.map((m) => m.floor)]) assert.ok(rectDistance(c, r) > RIDE.radius - 0.35, `${x},${z}: внутри препятствия`);
      assert.ok(Math.hypot(c.x, c.z) <= MAP.radius);
    }
    assert.ok(Number.isFinite(ride.x + ride.z + ride.angle));
  }
});

test('ручник даёт длинный занос', () => {
  const slip = (brake: boolean) => {
    const g = setup(), { ride } = driver(g);
    Object.assign(ride, { x: -20, z: -1000, angle: Math.PI / 2 });
    drive(g, 2, { p0: { x: 0, z: -1 } }, LONG);
    g.round.handbrake('p0', brake);
    let max = 0;
    for (let i = 0; i < 12; i++) { drive(g, DT, { p0: { x: 1, z: -1 } }, LONG); max = Math.max(max, ride.slip); }
    return max;
  };
  assert.ok(slip(true) > 5 && slip(true) > slip(false) * 1.5, `${slip(true)} ${slip(false)}`);
});

test('болты: откручены тихо, на скорости колесо отлетает, водитель летит и роняет предмет', () => {
  const g = setup(2), [a, b] = g.players as [Player, Player], ride = g.state.rides.get('1')!, flights: string[] = [];
  g.round.launch = (id) => flights.push(id);
  g.go(a, ride.x + 1.6, ride.z);
  g.hold(RIDE.loosen + 0.1, 'p0', 'f');
  assert.equal(ride.loose, true);
  assert.equal(g.sent.filter(([slot]) => slot === 1).length, 0, 'хозяин ничего не знает');
  g.takeTool(b, 0);
  driver(g, 1);
  assert.equal(b.driving, true, 'с инструментом в руках тоже можно ехать');
  Object.assign(ride, { x: 20, z: -1000, angle: -Math.PI / 2 });
  g.go(a, 0, 40);
  drive(g, 3, { p1: { x: 0, z: -1 } }, LONG);
  assert.deepEqual([ride.broken, ride.loose, b.driving, flights[0]], [true, false, false, 'p1']);
  assert.equal(g.round.held('p1'), undefined);
  assert.ok(g.sent.some(([slot, t]) => slot === 0 && t.startsWith('Сработало!')));
  Object.assign(b, { stun: 0 });
  g.go(b, ride.x, ride.z + 1.6); g.press('p1');
  assert.equal(b.driving, false, 'без колеса не едет');
  g.hold(RIDE.rebolt + 0.1, 'p1');
  assert.equal(ride.broken, false);
  g.go(a, ride.x, ride.z + 1.6); g.hold(RIDE.loosen + 0.1, 'p0', 'f');
  assert.equal(ride.loose, false, 'пауза после починки');
});

test('проверка болтов спасает, камера предупреждает', () => {
  const g = setup(2), [a, b] = g.players as [Player, Player], ride = g.state.rides.get('1')!;
  g.state.garages.get('1')!.camera = 1;
  g.go(a, ride.x + 1.6, ride.z);
  g.hold(RIDE.loosen + 0.1, 'p0', 'f');
  assert.ok(g.sent.some(([slot, t]) => slot === 1 && t.includes('у твоей машины')));
  g.go(a, 0, 40);
  g.go(b, ride.x + 1.6, ride.z);
  g.hold(RIDE.check + 0.1, 'p1', 'f');
  assert.equal(ride.loose, false);
  assert.ok(ride.guard > 40);
});

test('машина сбивает соперника, но не хозяина', () => {
  const g = setup(2), { p, ride } = driver(g), b = g.players[1]!;
  Object.assign(ride, { x: -20, z: -1000, angle: Math.PI / 2 });
  g.go(b, -5, -1000);
  drive(g, 2, { p0: { x: 0, z: -1 } }, LONG);
  assert.ok(b.stun > 0 || b.immunity > 0);
  assert.equal(p.stun, 0);
});

test('в заносе машина слушается руля и продолжает ехать', () => {
  const g = setup(), { ride } = driver(g);
  Object.assign(ride, { x: 0, z: -1000, angle: 0 });
  const go = (s: number, x: number) => { for (let i = 0; i < s * 30; i++) g.round.moveRides(DT, () => ({ x, z: -1 }), LONG); };
  go(2, 0);
  const from = ride.angle;
  g.round.handbrake('p0', true); go(1.5, 1);
  assert.ok(from - ride.angle > 3, `повернула на ${from - ride.angle}`);
  g.round.handbrake('p0', false); go(1, 0);
  assert.ok(ride.speed > 9, `после заноса набирает ход: ${ride.speed}`);
});

const NO_INPUT = () => ({ x: 0, z: 0 });
/** Ведёт машину p0 по точкам, как живой водитель. */
function steerAlong(g: ReturnType<typeof setup>, way: [number, number][], limit = 25) {
  const ride = g.state.rides.get('0')!;
  let time = 0;
  for (const [x, z] of way) while (Math.hypot(ride.x - x, ride.z - z) > 3) {
    const want = Math.atan2(x - ride.x, z - ride.z), turn = Math.atan2(Math.sin(want - ride.angle), Math.cos(want - ride.angle));
    g.round.moveRides(DT, () => ({ x: turn > 0.1 ? -1 : turn < -0.1 ? 1 : 0, z: -1 }), MAP);
    g.round.tick(DT);
    assert.ok((time += DT) < limit, `не доехал до ${x},${z}: стоит в ${ride.x.toFixed(1)},${ride.z.toFixed(1)}`);
  }
  return time;
}
const limoLive = (g: ReturnType<typeof setup>) => { g.state.limo.timer = 0.01; g.run(DT); assert.equal(g.state.limo.phase, 'live'); return g.state.limo; };
const sit = (g: ReturnType<typeof setup>, slot: number, x: number, z: number, angle: number) => {
  const ride = g.state.rides.get(String(slot))!, p = g.players[slot]!;
  Object.assign(ride, { x, z, angle, driver: `p${slot}` });
  Object.assign(p, { driving: true, x, z });
  return ride;
};

test('лимузин: подцепил, дотащил по тропе, починил, получил деньги', () => {
  const g = setup(2), limo = g.state.limo;
  assert.equal(limo.timer, GAME.limo.first);
  g.run(GAME.limo.first - GAME.limo.warn + 0.1);
  assert.ok(g.sent.some(([slot, text]) => slot === 1 && text.includes('золотой лимузин')), 'предупредили всех');
  limoLive(g);
  sit(g, 0, -5, limo.z, -Math.PI / 2);
  g.hold(GAME.limo.hook + 0.1);
  assert.deepEqual([limo.tow, limo.end], [0, -1], 'зацепил за ближний конец');
  const time = steerAlong(g, [[-4, -12], [0, -20], [0, -28], [-8, -33], [-15, -32]]);
  assert.equal(limo.tow, 0, 'трос выдержал');
  assert.ok(time > 3 && time < 14, `дорога заняла ${time.toFixed(1)} с`);
  g.press();
  assert.equal(limo.tow, -1);
  assert.equal(g.p.driving, false);
  const cash = g.p.money, pay = limo.pay;
  g.go(g.p, limo.x - 1.6, limo.z);
  g.hold(GAME.limo.repair + 0.2);
  assert.equal(g.p.money, cash + pay);
  assert.equal(limo.phase, 'wait');
  assert.equal(limo.pay, GAME.limo.pay[1], 'следующий дороже');
});

test('лимузин: таран срывает трос, пеший отцепляет, чужой двор не платит', () => {
  const g = setup(2), limo = limoLive(g);
  sit(g, 0, -20, -21.5, -Math.PI / 2);
  Object.assign(limo, { x: -15, z: -21.5, angle: -Math.PI / 2, tow: 0 });
  sit(g, 1, -21, -14, Math.PI);
  g.round.moveRides(DT, NO_INPUT, BARE);
  assert.equal(limo.tow, 0);
  for (let i = 0; i < 60 && limo.tow === 0; i++) g.round.moveRides(DT, (id) => ({ x: 0, z: id === 'p1' ? -1 : 0 }), BARE);
  assert.equal(limo.tow, -1, 'протаранили');
  g.round.use('p1', 'e', true); g.round.use('p1', 'e', false);
  assert.equal(g.players[1]!.driving, false);
  limo.tow = 0;
  g.go(g.players[1]!, limo.x + 1, limo.z + 1.4);
  g.hold(GAME.limo.unhook + 0.1, 'p1');
  assert.equal(limo.tow, -1, 'отцепили трос');
  g.hold(3, 'p1');
  assert.equal(limo.progress, 0, 'в чужом дворе не починить');
});

test('лимузин: без желающих уезжает, трос рвётся, если застрял', () => {
  const g = setup(1), limo = limoLive(g);
  g.run(GAME.limo.stay + 0.1);
  assert.equal(limo.phase, 'wait');
  // Между лимузинами идёт гонка, и до её конца он ждёт.
  g.run(GAME.race.after + GAME.race.warn + 0.1);
  assert.equal(g.state.race.phase, 'live');
  g.run(GAME.race.limit);
  limoLive(g);
  sit(g, 0, 7, limo.z, Math.PI / 2);
  limo.tow = 0;
  const wall = { x: 1, z: limo.z, w: 0.5, d: 30 }, map = { ...MAP, colliders: [wall] };
  Object.assign(limo, { x: -3 });
  for (let i = 0; i < 90; i++) g.round.moveRides(DT, () => ({ x: 0, z: -1 }), map);
  assert.equal(limo.tow, -1);
  assert.ok(limo.x < 1, 'сквозь стену не протащило');
});

const take = (g: ReturnType<typeof setup>, kind: number, slot = 0) => {
  const p = g.players[slot]!;
  g.go(p, MAP.dumps[0].x, MAP.dumps[0].z + 2.2);
  g.round.buy(`p${slot}`, kind);
  assert.ok(g.round.held(`p${slot}`), 'предмет взят');
};

test('лужа роняет пешего и крутит машину, хватает на три раза', () => {
  const g = setup(2), [a, b] = g.players as [Player, Player];
  take(g, 0);
  g.go(a, 0, -33.5); a.angle = Math.PI / 2;
  g.hold(GAME.gadget.puddle + 0.1);
  const [puddle] = [...g.state.hazards.values()];
  assert.ok(puddle && puddle.x > 1);
  g.go(b, puddle.x, puddle.z); b.speed = 6;
  g.round.hazards();
  assert.ok(b.stun > 1.5);
  g.go(b, 30, 30);
  const ride = sit(g, 0, puddle.x - 4, puddle.z, Math.PI / 2);
  for (let i = 0; i < 45; i++) { g.round.moveRides(DT, () => ({ x: 0, z: -1 }), BARE); g.round.hazards(); }
  assert.ok(Math.abs(ride.angle - Math.PI / 2) > 1, 'закрутило');
  assert.equal(puddle.uses, 1);
  // Водитель оставляет лужу позади себя.
  Object.assign([...g.state.items.values()][0]!, { kind: 'puddle', place: 'held', holder: 'p0' });
  g.round.use('p0', 'f', true);
  assert.equal(g.state.hazards.size, 2);
});

test('капкан ловит только чужих, крысы отнимают клиентов, замок задерживает вора', () => {
  const g = setup(2), [a, b] = g.players as [Player, Player];
  take(g, 3);
  g.go(a, 0, -30);
  g.hold(GAME.gadget.trap + 0.1);
  g.round.hazards();
  assert.equal(a.stun, 0);
  g.go(b, 0, -30);
  g.round.hazards();
  assert.ok(b.stun > 0 && g.state.hazards.size === 0);
  b.stun = 0;
  g.run(0.1);

  take(g, 1, 1);
  g.go(b, 0, -40);
  g.hold(GAME.gadget.rats + 0.1, 'p1');
  const [rats] = [...g.state.hazards.values()];
  assert.equal(rats?.slot, 0);
  assert.equal(appeal(50, 0, true), 30);
  g.go(b, 30, 30);
  g.go(a, rats!.x, rats!.z);
  g.hold(GAME.gadget.chase + 0.1);
  assert.equal(g.state.hazards.size, 0);
  assert.ok(g.state.garages.get('0')!.ratsGuard > 0, 'сразу вернуть нельзя');

  take(g, 2);
  const rack = rackSpot(MAP, 0, 1);
  g.go(a, rack.x + 1, rack.z);
  g.hold(GAME.gadget.lock + 0.1);
  assert.equal(g.state.garages.get('0')!.lock, true);
  g.go(a, 40, 40);
  g.go(b, rack.x + 1, rack.z);
  g.hold(GAME.prank.steal + 1, 'p1');
  assert.equal(g.round.held('p1'), undefined, 'замок держит');
  g.hold(GAME.prank.steal + GAME.lock.delay + 0.1, 'p1');
  assert.ok(g.round.held('p1'));
  assert.equal(g.state.garages.get('0')!.lock, false, 'замок одноразовый');
});

test('нитро ускоряет и кончается, болты держат дольше, улучшения покупаются один раз', () => {
  const g = setup(2), shop = MAP.shop.counters[0], p = g.p;
  g.go(p, shop.x, shop.z);
  p.money = 200;
  g.round.buy('p0', 4); g.round.buy('p0', 4); g.round.buy('p0', 5);
  assert.equal(p.money, 200 - GAME.upgrades.nitro - GAME.upgrades.bolts);
  const ride = sit(g, 0, -20, -1000, Math.PI / 2);
  g.round.nitro('p0', true);
  let top = 0;
  for (let i = 0; i < 60; i++) { g.round.moveRides(DT, () => ({ x: 0, z: -1 }), LONG); top = Math.max(top, ride.speed); }
  assert.ok(top > RIDE.max * 1.25, `разогнался до ${top}`);
  for (let i = 0; i < 40; i++) g.round.moveRides(DT, () => ({ x: 0, z: -1 }), LONG);
  assert.ok(ride.nitro < 0.25);
  Object.assign(ride, { x: -20, z: -21.5, angle: 0, driver: '' }); p.driving = false; g.go(p, 40, 40);
  g.go(g.players[1]!, -18.2, -21.5);
  g.hold(RIDE.loosen + 1, 'p1', 'f');
  assert.equal(ride.loose, false);
  g.hold(RIDE.loosen * RIDE.boltsFactor + 0.1, 'p1', 'f');
  assert.equal(ride.loose, true);
});

test('едущий клиент сбивает личную машину, а не проезжает сквозь неё', () => {
  const g = setup(1);
  g.until(() => g.cars().length > 0);
  const car = g.cars()[0]!, ride = g.state.rides.get('0')!;
  g.run(0.5);
  Object.assign(ride, { x: car.x + Math.sin(car.angle) * 6, z: car.z + Math.cos(car.angle) * 6, angle: 0 });
  const from = { x: ride.x, z: ride.z };
  let near = 9;
  for (let i = 0; i < 40; i++) { g.round.tick(DT); g.round.moveRides(DT, NO_INPUT, MAP); near = Math.min(near, Math.hypot(ride.x - car.x, ride.z - car.z)); }
  assert.ok(Math.hypot(ride.x - from.x, ride.z - from.z) > 1, 'сдвинуло');
  assert.ok(near > 1.3, `машины не слились: ${near}`);
});
