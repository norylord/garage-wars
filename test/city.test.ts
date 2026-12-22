import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CONTRACTS, GAME, GOODS, JOBS, PAGES, canSee, darkness, isNight, priceOf, wealth } from '../shared/game.ts';
import { mapFor, place, raceGates, toWorld } from '../shared/map.ts';
import { createMotion } from '../shared/sim.ts';
import { Bots } from '../server/bots.ts';
import { findPath } from '../server/nav.ts';
import { Round } from '../server/round.ts';
import { GameState, Player, type Car } from '../server/state.ts';
import { Sim } from '../server/step.ts';

const DT = 1 / 30, MAP = mapFor(4);
function setup(count = 2, random = () => 0.5) {
  const state = new GameState(), sent: [number, string][] = [];
  state.size = 4;
  const players = Array.from({ length: count }, (_, slot) => {
    const p = new Player();
    Object.assign(p, { slot, name: `Игрок${slot}` });
    state.players.set(`p${slot}`, p);
    return p;
  });
  const round = new Round(state, MAP, (slot, text) => { sent.push([slot, text]); }, random);
  round.start();
  const run = (s: number) => { for (let i = 0; i < Math.round(s / DT); i++) round.tick(DT); };
  const hold = (s: number, id: string, key: 'e' | 'f' = 'e') => { round.use(id, key, true); run(s); round.use(id, key, false); };
  /** Место в осях сервиса. */
  const go = (p: Player, slot: number, x: number, z: number) => Object.assign(p, place(MAP.garages[slot]!, x, z));
  const shop = (p: Player) => Object.assign(p, MAP.shop.counters[1]);
  const bay = (slot: number) => {
    for (let i = 0; i < 3000; i++) {
      const car = [...state.cars.values()].find((c) => c.owner === slot && c.place === 'bay' && c.parked);
      if (car) return car;
      round.tick(DT);
    }
    return assert.fail('клиент не приехал');
  };
  const beside = (p: Player, c: Car) => Object.assign(p, toWorld({ x: c.x, z: c.z, turn: c.angle }, 1.4, 0));
  const give = (id: string, kind: string) => { round.drop(id); const item = (round as any).addItem(kind, 0, -1); Object.assign(item, { place: 'held', holder: id }); return item; };
  const tool = (id: string, slot: number, job: number) => { const item = [...state.items.values()].find((i) => i.kind === 'tool' && i.owner === slot && i.job === job)!; Object.assign(item, { place: 'held', holder: id }); return item; };
  return { state, round, players, a: players[0]!, b: players[1]!, sent, run, hold, go, shop, bay, beside, give, tool };
}

test('карман: при падении высыпается часть, подбирает кто угодно, в сейфе и банке деньги целы', () => {
  const g = setup();
  g.a.money = 200;
  g.go(g.a, 0, 0, 0);
  g.round.hit('p0');
  assert.equal(g.a.money, 140);
  Object.assign(g.b, { x: g.a.x, z: g.a.z });
  g.a.stun = 1;
  g.run(0.1);
  assert.equal(g.b.money, 60, 'подобрал соперник');
  g.a.stun = 0;
  g.go(g.b, 1, 0, 0);
  g.go(g.a, 0, -7.2, 3.2);
  g.hold(1, 'p0');
  assert.deepEqual([g.a.money, g.round.garage(0)!.safe], [0, 140]);
  g.round.hit('p0');
  assert.equal(g.round.garage(0)!.safe, 140);
  g.hold(1, 'p0', 'f');
  assert.equal(g.a.money, 140, 'забрал обратно');
  Object.assign(g.a, { x: MAP.bank.x, z: MAP.bank.z + 1.1 });
  g.hold(1.4, 'p0');
  assert.deepEqual([g.a.money, g.a.bank], [0, 126], 'комиссия 10%');
  assert.equal(wealth(g.a, g.round.garage(0)), 126);
});

const crackable = (safe = 1000) => {
  const g = setup();
  g.round.garage(1)!.safe = safe;
  g.go(g.a, 1, -7.2, 3.2);
  g.hold(1.3, 'p0');
  assert.equal(g.a.heist, 1, 'взлом начался');
  g.a.task = -1; // Иначе за взлом ещё и задание заплатит.
  /** Ждёт стрелку в зоне и жмёт. */
  const hit = () => { const aim = (g.a.zone + g.a.width / 2) * g.a.sweep; while (g.round.heists.time('p0') < aim) g.round.tick(DT); g.a.task = -1; g.round.heists.press('p0', g.a.zone + g.a.width / 2); };
  return { ...g, hit };
};

test('сейф: чем дальше, тем труднее, все ступени забирают всё', () => {
  const g = crackable(), widths: number[] = [];
  for (let i = 0; i < GAME.heist.share.length; i++) { widths.push(g.a.width); g.hit(); }
  assert.deepEqual([...widths].sort((x, y) => y - x), widths);
  assert.deepEqual([g.a.heist, g.a.money, g.round.garage(1)!.safe], [-1, 1000, 0]);
  assert.ok(g.round.garage(1)!.safeGuard > 0, 'сразу второй раз нельзя');
  assert.ok(Math.abs(GAME.heist.share.reduce((x: number, y) => x + y, 0) - 1) < 1e-9);
});

test('сейф: ушёл сам, унёс часть. Промах: вяжут, деньги вернулись', () => {
  const g = crackable();
  g.hit(); g.hit();
  g.go(g.a, 1, 0, 0);
  g.run(0.1);
  assert.deepEqual([g.a.heist, g.a.money, g.round.garage(1)!.safe], [-1, 180, 820]);

  const bad = crackable();
  bad.hit();
  while (bad.round.heists.time('p0') < 0.05) bad.round.tick(DT);
  for (const junk of ['0.5', NaN, null, {}]) bad.round.heists.press('p0', junk);
  assert.equal(bad.a.heist, 1, 'мусор из сети не считается нажатием');
  // Прислать «я был в зоне», когда стрелка туда ещё не дошла, нельзя.
  bad.round.heists.press('p0', bad.a.zone + 0.01);
  assert.deepEqual([bad.a.heist, bad.a.money, bad.round.garage(1)!.safe], [-1, 0, 1000]);
  assert.ok(bad.a.stun >= 7 && bad.a.arrest > 7);

  const slow = crackable();
  slow.run(4);
  assert.ok(slow.a.arrest > 0, 'проспал зону');

  const pushed = crackable();
  pushed.hit();
  pushed.round.hit('p0');
  assert.deepEqual([pushed.a.heist, pushed.round.garage(1)!.safe], [-1, 1000], 'толчок срывает взлом');
});

test('прокачка: уровни инструмента ускоряют ремонт и едут вместе с кражей, повторно не продаётся', () => {
  const g = setup();
  g.a.bank = 5000;
  g.shop(g.a);
  const id = GOODS.findIndex((x) => x.id === 'tool' && x.job === 0);
  g.round.buy('p0', id); g.round.buy('p0', id); g.round.buy('p0', id);
  assert.equal(g.a.bank, 5000 - 120 - 240, 'третий уровень последний');
  for (const page of PAGES) for (const i of page.goods) if (GOODS[i]!.id !== 'part' && GOODS[i]!.id !== 'camera' && GOODS[i]!.id !== 'tool') g.round.buy('p0', i);
  const garage = g.round.garage(0)!, ride = g.state.rides.get('0')!, left = g.a.bank;
  assert.deepEqual([garage.bays, garage.queue, garage.sign, garage.siren, garage.generator, garage.vault], [3, 4, true, true, true, true]);
  assert.deepEqual([ride.motor, ride.armor, ride.tires, ride.weapon], [true, true, true, 'nails']);
  g.round.buy('p0', GOODS.findIndex((x) => x.id === 'bays'));
  assert.equal(g.a.bank, left);
  const car = g.bay(0);
  car.job = 0;
  g.tool('p0', 0, 0);
  g.beside(g.a, car);
  g.hold(JOBS[0].seconds / 1.5 + 0.1, 'p0');
  assert.equal(car.place, 'leaving', 'ключ третьего уровня чинит в полтора раза быстрее');
  assert.ok(priceOf(15, 3600) > priceOf(15, 600), 'в долгом раунде прокачка дороже');
  assert.equal([...new Set(PAGES.flatMap((p) => p.goods))].length, GOODS.length, 'каждый товар на одной странице');
});

test('пакости с машиной: краска режет оплату, петарда взрывается, проверка спасает', () => {
  const g = setup(), car = g.bay(1);
  Object.assign(car, { job: 0, patience: 60 });
  g.beside(g.a, car);
  g.give('p0', 'spray');
  g.hold(2.1, 'p0');
  assert.ok(car.painted);
  g.give('p0', 'cracker');
  g.hold(1.6, 'p0');
  assert.equal(car.bomb, 0);
  g.go(g.a, 0, 0, 0);
  g.tool('p1', 1, 0);
  g.beside(g.b, car);
  g.hold(1, 'p1');
  assert.ok(g.b.stun > 0 && car.progress === 0 && Number(car.bomb) === -1, 'БАБАХ');
  g.b.stun = 0;
  g.tool('p1', 1, 0);
  g.beside(g.b, car);
  const before = g.b.money;
  g.hold(5.2, 'p1');
  assert.equal(g.b.money - before, 40, 'за раскрашенную платят половину');

  const safe = setup(), next = safe.bay(1);
  Object.assign(next, { bomb: 0, patience: 60 });
  safe.beside(safe.b, next);
  safe.hold(1.3, 'p1', 'f');
  assert.equal(next.bomb, -1);
});

test('клей, свет, скунс и лжеклиент', () => {
  const g = setup();
  g.bay(1);
  g.give('p0', 'glue');
  g.go(g.a, 1, -5.8, 0);
  g.hold(1.1, 'p0');
  const jack = [...g.state.items.values()].find((i) => i.glued)!;
  assert.ok(jack.job > 0, 'ключ приклеить нельзя');
  g.go(g.b, 1, -5.8, jack.job - 2);
  g.hold(2, 'p1');
  assert.equal(jack.place, 'rack', 'отдирать долго');
  g.hold(4.1, 'p1');
  assert.equal(jack.place, 'held');
  g.round.drop('p1');

  g.go(g.b, 1, 0, 0);
  g.go(g.a, 1, -9.5, -4);
  g.hold(2.1, 'p0');
  assert.ok(g.round.garage(1)!.dark > 20);
  g.go(g.b, 1, -9.5, -4.4);
  g.hold(2.1, 'p1');
  assert.equal(g.round.garage(1)!.dark, 0);

  Object.assign(g.a, { x: MAP.phone.x, z: MAP.phone.z + 1.1 });
  const cars = g.state.cars.size;
  g.hold(2.1, 'p0');
  assert.ok(g.state.cars.size > cars && g.a.phoneGuard > 40);
  const fake = [...g.state.cars.values()].at(-1)!;
  assert.equal(fake.owner, 1);

  g.round.garage(1)!.patrol = 0;
  g.give('p0', 'skunk');
  g.go(g.a, 1, 0, 3);
  g.hold(1.1, 'p0');
  assert.ok(g.round.garage(1)!.skunk > 0);
  assert.ok(![...g.state.cars.values()].some((c) => c.owner === 1 && c.place === 'queue'), 'очередь разбежалась');
});

test('защита от лёгкой победы: заказы лидера сложнее, за подлянку ему город платит', () => {
  const g = setup(2, () => 0), car = g.bay(0);
  (g.round as any).earned.set(0, GAME.heat.every * 2);
  Object.assign(car, { job: 0, next: 1, patience: 60 });
  g.tool('p0', 0, 0);
  g.beside(g.a, car);
  g.hold(5.1, 'p0');
  assert.deepEqual([car.place, Number(car.job), car.next, car.progress], ['bay', 1, -1, 0], 'вторая поломка');
  assert.equal(g.round.garage(0)!.heat, 2);
  g.a.bank = 1000;
  g.state.timeLeft = g.state.length - GAME.bounty.after - 1;
  g.run(0.1);
  assert.equal(g.state.leader, 0);
  const before = g.b.money;
  g.go(g.b, 0, 3.6, 6.5);
  g.hold(2.1, 'p1');
  assert.equal(g.b.money - before, GAME.bounty.pay);
});

test('VIP достаётся первому, чужому двору уже нет, платит втрое', () => {
  const g = setup();
  (g.round as any).city.vipIn = 0;
  g.run(20);
  const vip = [...g.state.cars.values()].find((c) => c.vip)!;
  assert.deepEqual([vip.owner, vip.parked], [-1, true]);
  g.beside(g.a, vip);
  g.hold(1.6, 'p0');
  assert.equal(vip.owner, 0);
  assert.equal(g.round.action('e', 'p1', Object.assign(g.b, { x: g.a.x, z: g.a.z }))?.type, undefined);
  g.go(g.a, 0, 0, 0);
  for (let i = 0; i < 2400 && !(vip.place === 'bay' && vip.parked); i++) { vip.patience = 60; g.round.tick(DT); }
  assert.equal(vip.place, 'bay', 'доехал своим ходом');
  Object.assign(vip, { job: 0, next: -1 });
  g.tool('p0', 0, 0);
  g.beside(g.a, vip);
  const before = g.a.money;
  g.hold(5.1, 'p0');
  assert.equal(g.a.money - before, JOBS[0].pay * GAME.vip.times);

  // Никто не позвал: уезжает сам и никому не портит репутацию.
  const lone = setup(1);
  (lone.round as any).city.vipIn = 0;
  lone.run(20 + GAME.vip.patience + 25);
  assert.ok(![...lone.state.cars.values()].some((c) => c.vip));
});

test('гонка: круг с любых ворот, срезать нельзя, призы по местам', () => {
  const g = setup(), gates = raceGates(MAP), { race } = g.state;
  Object.assign(race, { phase: 'soon', timer: 0.01, goal: gates.length });
  g.run(0.1);
  assert.equal(race.phase, 'live');
  for (const p of g.players) p.driving = true;
  const to = (p: Player, i: number) => { Object.assign(p, { x: gates[i % gates.length]!.x, z: gates[i % gates.length]!.z }); g.round.tick(DT); };
  to(g.a, 3);
  to(g.a, 6);
  assert.deepEqual([g.a.gate, g.a.passed], [4, 0], 'ворота по порядку');
  for (let i = 4; i < 3 + gates.length; i++) to(g.a, i);
  assert.equal(g.a.finish, 0);
  to(g.a, 3);
  assert.deepEqual([g.a.finish, g.a.money], [1, GAME.race.prizes[0]]);
  assert.equal(race.phase, 'live', 'второй ещё едет');
  for (let i = 0; i <= gates.length; i++) to(g.b, i);
  assert.deepEqual([g.b.money, race.phase], [GAME.race.prizes[1], 'wait']);
});

test('навеска: краска, магнит, гвозди', () => {
  const g = setup(), ride = g.state.rides.get('0')!, foe = g.state.rides.get('1')!;
  Object.assign(ride, { x: 0, z: 9, angle: 0, weapon: 'paint', driver: 'p0' });
  Object.assign(g.a, { driving: true, x: 0, z: 9 });
  Object.assign(g.b, { x: 0, z: 15 });
  g.round.fire('p0');
  assert.ok(g.b.paint > 0 && ride.reload > 0);
  g.b.paint = 0;
  g.round.fire('p0');
  assert.equal(g.b.paint, 0, 'перезаряжается');
  Object.assign(ride, { weapon: 'magnet', reload: 0 });
  const jack = g.tool('p1', 1, 1);
  g.round.fire('p0');
  assert.deepEqual([jack.holder, jack.owner], ['p0', 0]);
  Object.assign(ride, { weapon: 'nails', reload: 0 });
  g.round.fire('p0');
  const nails = [...g.state.hazards.values()].find((h) => h.kind === 'nails')!;
  Object.assign(foe, { x: nails.x, z: nails.z, speed: 8 });
  g.round.hazards();
  assert.ok(foe.flat > 0);
});

test('день, ночь и разгон: видно хуже, фонарь выдаёт, выплаты растут', () => {
  assert.deepEqual([darkness(0), darkness(GAME.day.light + GAME.day.dusk + 1)], [0, 1]);
  const night = { length: 600, timeLeft: 600 - GAME.day.light - GAME.day.dusk - 5, weather: 'clear' }, day = { ...night, timeLeft: 600 };
  assert.ok(isNight(night) && !isNight(day));
  const me = { x: 0, z: 40, angle: 0, driving: false }, bare = { ...MAP, lights: [] };
  assert.ok(canSee(day, me, { x: 0, z: 48 }, bare));
  assert.ok(!canSee(night, me, { x: 0, z: 48 }, bare));
  assert.ok(canSee(night, me, { x: 0, z: 48 }, { ...MAP, lights: [{ x: 1, z: 48 }] }), 'под фонарём видно');
  assert.ok(canSee(night, { ...me, driving: true }, { x: 0, z: 54 }, bare), 'в свете фар видно');
  const g = setup();
  g.state.timeLeft = GAME.rush.last - 1;
  assert.equal(g.round.earn(g.a, 100), 200);
});

test('задания выполняются и платят, рынок открывается ночью, звания раздаются', () => {
  const g = setup();
  g.a.task = CONTRACTS.findIndex((c) => c.kind === 'repair');
  for (let i = 0; i < 4; i++) g.round.did(g.a, 'repair');
  assert.deepEqual([g.a.money, g.a.task], [100, -1]);
  g.state.timeLeft = g.state.length - GAME.day.light - GAME.day.dusk;
  g.run(0.1);
  const { market } = g.state;
  assert.ok(market.open);
  Object.assign(g.a, { x: market.x + 1, z: market.z });
  g.round.buy('p0', 2);
  assert.deepEqual([g.round.held('p0')?.kind, g.a.money], ['box', 60]);
  g.b.bank = 10;
  g.state.timeLeft = 0.01;
  g.run(0.1);
  assert.deepEqual([...g.state.results].map((r) => [r.name, r.title]), [['Игрок0', 'Золотые руки'], ['Игрок1', 'Честный труженик']]);
});

test('соперник вышел: гонка идёт дальше, добыча не пропадает, невыполнимое задание меняется', () => {
  const g = setup(), gates = raceGates(MAP), { race } = g.state;
  const leave = (id: string) => { g.round.leave(id); g.state.players.delete(id); };
  Object.assign(race, { phase: 'live', timer: 60, goal: 1, finished: 1 });
  g.b.finish = 1;
  leave('p1');
  g.run(0.1);
  assert.equal(race.phase, 'live');
  g.a.driving = true;
  for (const gate of [gates[0]!, gates[1]!]) { Object.assign(g.a, { x: gate.x, z: gate.z }); g.round.tick(DT); }
  assert.deepEqual([g.a.money, race.phase], [GAME.race.prizes[1], 'wait']);

  const h = crackable();
  h.hit();
  h.a.task = 0;
  h.round.leave('p1');
  h.state.players.delete('p1');
  h.run(0.1);
  assert.deepEqual([h.a.heist, h.a.money, h.a.haul, h.a.task], [-1, 80, 0, -1]);
});

test('ключ магнитом не вырвать, а второй такой же инструмент не прокачивается по ошибке', () => {
  const g = setup(), ride = g.state.rides.get('0')!;
  Object.assign(ride, { x: 0, z: 9, angle: 0, weapon: 'magnet' });
  Object.assign(g.a, { driving: true, x: 0, z: 9 });
  Object.assign(g.b, { x: 0, z: 14 });
  const wrench = g.tool('p1', 1, 0);
  g.round.fire('p0');
  assert.equal(wrench.holder, 'p1');
  Object.assign(g.a, { driving: false, money: 1000 });
  g.shop(g.a);
  const jacks = [...g.state.items.values()].filter((i) => i.kind === 'tool' && i.job === 1);
  for (const j of jacks) j.owner = 0;
  jacks[0]!.level = GAME.tools.max;
  g.round.buy('p0', 7);
  assert.equal(g.a.money, 1000);
});

test('навигация обходит стены, поляны свободны', () => {
  for (const n of [2, 8]) {
    const map = mapFor(n);
    assert.ok(map.clearings.length > 0);
    const path = findPath(map, map.garages[0].spawn, map.garages[1]!.spawn);
    assert.ok(path.length > 2, 'путь есть');
    for (const p of path) assert.ok(!map.colliders.some((r) => { const s = Math.sin(r.turn ?? 0), c = Math.cos(r.turn ?? 0), x = p.x - r.x, z = p.z - r.z; return Math.abs(x * c - z * s) < r.w / 2 && Math.abs(x * s + z * c) < r.d / 2; }));
  }
});

test('восемь ботов доигрывают раунд, зарабатывают и пакостят', () => {
  const state = new GameState();
  state.size = 8;
  const round = new Round(state, mapFor(8)), sim = new Sim(round), bots = new Bots(round, sim);
  for (let i = 0; i < 8; i++) {
    const p = new Player(), id = bots.newId();
    Object.assign(p, { slot: i, name: bots.newName(), bot: true });
    state.players.set(id, p);
    sim.motions.set(id, createMotion());
  }
  round.start();
  while (state.phase === 'playing') { bots.tick(DT); sim.tick(DT); }
  const money = [...state.results].map((r) => r.money);
  assert.equal(money.length, 8);
  assert.ok(money.every((m) => Number.isFinite(m) && m >= 0));
  assert.ok(money.reduce((a, b) => a + b) > 2000, `всего ${money}`);
  assert.equal(new Set([...state.results].map((r) => r.title).filter((t) => t !== 'Честный труженик')).size, [...state.results].filter((r) => r.title !== 'Честный труженик').length, 'звания не повторяются');
});
