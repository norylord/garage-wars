import { GOODS, atDump, atShop, priceOf, rectDistance, signPoint, type Action, type ActionKey } from '../shared/game.ts';
import { place, raceGates, toWorld } from '../shared/map.ts';
import type { Point } from '../shared/map-types.ts';
import { findPath } from './nav.ts';
import type { Round } from './round.ts';
import type { Car, Player } from './state.ts';
import type { Sim } from './step.ts';

const NAMES = ['Гайка', 'Болтик', 'Шплинт', 'Ниппель', 'Карданыч', 'Домкратыч', 'Солярик', 'Шестерёнка'];

/** Дойти до места и сделать там дело. type: чего ждём от клавиши, press: разовая покупка вместо клавиши. */
interface Goal { at: Point; key: ActionKey; type?: Action['type']; press?: () => void; left: number; near: number; item?: string }
interface Brain {
  goal: Goal | null; path: Point[]; repath: number; think: number;
  /** Застрял: сколько стоит на месте и сколько ещё обходить боком. */
  stuck: number; last: Point; dodge: number; side: Point; holding: ActionKey | null;
  /** Склонность к подлянкам 0–1 и до какой ступени лезет в сейф. */
  temper: number; nerve: number; check: number; aim: number;
  races: boolean; reverse: number; pushIn: number; prankIn: number;
}

/** Соперники для одиночной игры и для проверки баланса. Жмут те же клавиши, что и люди. */
export class Bots {
  private brains = new Map<string, Brain>();
  private count = 0;
  private readonly round: Round;
  private readonly sim: Sim;
  constructor(round: Round, sim: Sim) { this.round = round; this.sim = sim; }

  newId() { return `bot${this.count++}`; }
  newName() {
    const used = new Set(this.round.players().map((p) => p.name));
    return NAMES.find((n) => !used.has(n)) ?? 'Бот';
  }

  private brain(id: string): Brain {
    let b = this.brains.get(id);
    if (!b) this.brains.set(id, b = {
      goal: null, path: [], repath: 0, think: Math.random(), stuck: 0, last: { x: 0, z: 0 }, dodge: 0, side: { x: 0, z: 0 }, holding: null,
      temper: 0.3 + Math.random() * 0.6, nerve: 2 + Math.floor(Math.random() * 4), check: -1, aim: 0, races: false, reverse: 0, pushIn: 0, prankIn: 30 + Math.random() * 30,
    });
    return b;
  }

  tick(dt: number) {
    const { state } = this.round;
    for (const id of this.brains.keys()) if (!state.players.has(id)) this.brains.delete(id);
    for (const [id, p] of state.players) {
      if (!p.bot) continue;
      const motion = this.sim.motions.get(id);
      if (!motion) continue;
      motion.input = state.phase === 'playing' ? this.act(id, p, this.brain(id), dt) : { x: 0, z: 0 };
    }
  }

  private press(id: string, b: Brain, key: ActionKey | null) {
    if (b.holding === key) return;
    if (b.holding) this.round.use(id, b.holding, false);
    if (key) this.round.use(id, key, true);
    b.holding = key;
  }

  /** Возвращает ввод: пешком это направление, за рулём руль и газ. */
  private act(id: string, p: Player, b: Brain, dt: number): Point {
    const still = { x: 0, z: 0 };
    b.pushIn -= dt;
    b.prankIn -= dt;
    if (p.stun > 0) { this.press(id, b, null); b.goal = null; b.path = []; return still; }
    if (p.heist >= 0) return this.crack(id, p, b);
    if (p.driving) return this.drive(id, p, b, dt);
    const foe = this.intruder(p);
    if (foe) {
      this.press(id, b, null);
      const dx = foe.x - p.x, dz = foe.z - p.z, far = Math.hypot(dx, dz) || 1;
      if (far < 1.5 && b.pushIn <= 0) { p.angle = Math.atan2(dx, dz); this.sim.push(id); b.pushIn = 1.1; }
      b.goal = null;
      return this.walk(p, b, foe, dt);
    }
    if (!b.goal) {
      this.press(id, b, null);
      b.think -= dt;
      if (b.think > 0) return still;
      b.think = 0.3 + Math.random() * 0.6;
      b.goal = this.decide(id, p, b);
      b.path = [];
      b.repath = 0;
      if (!b.goal) return still;
    }
    const { goal } = b;
    if ((goal.left -= dt) <= 0) { b.goal = null; return still; }
    if (goal.press) {
      if (Math.hypot(goal.at.x - p.x, goal.at.z - p.z) > goal.near) return this.walk(p, b, goal.at, dt);
      goal.press();
      b.goal = null;
      return still;
    }
    const action = this.round.action(goal.key, id, p);
    // Инструменты лежат рядом: ждём, пока под рукой окажется нужный.
    if (action?.type === goal.type && (!goal.item || action!.item?.id === goal.item)) {
      if (b.holding !== goal.key) { this.press(id, b, goal.key); if (action!.seconds === 0) { this.press(id, b, null); b.goal = null; } }
      return still;
    }
    // Клавиша зажата, а действие пропало: значит, готово или сорвали.
    if (b.holding) { this.press(id, b, null); b.goal = null; return still; }
    if (Math.hypot(goal.at.x - p.x, goal.at.z - p.z) < 0.35) { b.goal = null; return still; }
    return this.walk(p, b, goal.at, dt);
  }

  private walk(p: Player, b: Brain, to: Point, dt: number): Point {
    b.repath -= dt;
    b.dodge -= dt;
    if (b.dodge > 0) return b.side;
    if (Math.hypot(p.x - b.last.x, p.z - b.last.z) > 0.35) { b.last = { x: p.x, z: p.z }; b.stuck = 0; } else if ((b.stuck += dt) > 0.7) {
      const a = Math.random() * Math.PI * 2;
      Object.assign(b, { stuck: 0, dodge: 0.45, side: { x: Math.sin(a), z: Math.cos(a) }, path: [], repath: 0 });
      return b.side;
    }
    const end = b.path.at(-1);
    if (b.repath <= 0 && (!end || Math.hypot(end.x - to.x, end.z - to.z) > 1.5)) {
      b.repath = 0.8;
      b.path = findPath(this.round.map, p, to, this.round.obstacles());
    }
    while (b.path[0] && Math.hypot(b.path[0].x - p.x, b.path[0].z - p.z) < 0.5) b.path.shift();
    const next = b.path[0] ?? to, dx = next.x - p.x, dz = next.z - p.z, far = Math.hypot(dx, dz) || 1;
    return { x: dx / far, z: dz / far };
  }

  /** Чужой в моём сервисе или вор рядом. Под капотом бот, как и человек, никого не видит. */
  private intruder(p: Player): Player | undefined {
    const home = this.round.map.garages[p.slot]!, garage = this.round.garage(p.slot);
    if (p.act === 'repair' && !(garage?.camera === 1 && garage.alarm > 0)) return;
    return this.round.players().find((o) => o !== p && !o.driving && o.stun === 0 && o.immunity === 0
      && rectDistance(o, home.floor) < 2.5 && Math.hypot(o.x - p.x, o.z - p.z) < (garage && garage.alarm > 0 ? 30 : 7));
  }

  private decide(id: string, p: Player, b: Brain): Goal | null {
    const { round } = this, { state, map } = round, home = map.garages[p.slot]!, garage = round.garage(p.slot)!, held = round.held(id);
    const go = (at: Point, type: Action['type'], key: ActionKey = 'e', left = 35): Goal => ({ at, type, key, left, near: 0.4 });
    const buy = (at: Point, press: () => void): Goal => ({ at, key: 'e', press, left: 30, near: 0.9 });
    const counter = p.z < 0 ? map.shop.counters[0] : map.shop.counters[1], random = Math.random;
    const beside = (c: Car) => { const s = [1, -1].map((k) => toWorld({ x: c.x, z: c.z, turn: c.angle }, 1.5 * k, 0)); return s.sort((q, w) => Math.hypot(q.x - p.x, q.z - p.z) - Math.hypot(w.x - p.x, w.z - p.z))[0]!; };
    const items = [...state.items.values()], cars = [...state.cars.values()];

    const money = items.find((i) => i.kind === 'cash' && Math.hypot(i.x - p.x, i.z - p.z) < 8);
    if (money) return { at: money, key: 'e', press: () => {}, left: 5, near: 0.7 };
    const { race } = state;
    if (race.phase === 'soon' && b.temper > 0.45 && !held) {
      const ride = state.rides.get(String(p.slot));
      if (ride && !ride.broken && Math.hypot(ride.x - p.x, ride.z - p.z) < 40) { b.races = true; return go(toWorld({ x: ride.x, z: ride.z, turn: ride.angle }, 1.6, 0), 'enter'); }
    }
    if (held && held.kind !== 'tool' && held.kind !== 'part') { const prank = this.useGadget(p, held.kind); if (prank) return prank; round.drop(id); return null; }
    // Сначала беды: без света и с закрытым сервисом много не заработать.
    if (garage.dark > 8) return go(place(home, -9.5, -4), 'relight');
    if (garage.closed > 6) return go(signPoint(map, p.slot), 'open');
    const rats = [...state.hazards.values()].find((h) => h.kind === 'rats' && h.slot === p.slot);
    if (rats && !held) return go(rats, 'chase');
    if (p.money > 220 + b.temper * 200) return garage.safe > 700 && random() < 0.6 ? go({ x: map.bank.x, z: map.bank.z + 1.1 }, 'bank') : go(place(home, -7.2, 3.1), 'stash');

    const spree = b.prankIn <= 0 && this.round.players().length > 1;
    const car = cars.filter((c) => c.owner === p.slot && c.place === 'bay' && c.parked).sort((q, w) => Number(w.vip) - Number(q.vip) || w.progress - q.progress || q.patience - w.patience)[0];
    if (car && !(spree && random() < b.temper * 0.5)) {
      const own = items.find((i) => i.kind === 'tool' && i.job === car.job && i.owner === p.slot && i.place !== 'ground');
      if (held?.kind === 'part') return held.job === car.job && !car.premium && car.progress === 0 ? go(beside(car), 'install') : (round.drop(id), null);
      if (held && held.job === car.job) return go(beside(car), 'repair');
      if (held) return go(place(home, -5.8, held.job - 2), 'putBack');
      if (car.painted) return go(beside(car), 'wash', 'f');
      if (own?.broken) return go(place(home, -5.8, own.job - 2), 'fix');
      if (own) return { ...go(place(home, -5.8, own.job - 2), 'pick'), item: own.id };
      const [dump] = [...map.dumps].sort((q, w) => Math.hypot(q.x - p.x, q.z - p.z) - Math.hypot(w.x - p.x, w.z - p.z));
      return go({ x: dump!.x - Math.sign(dump!.x) * 2.3, z: dump!.z }, 'replace');
    }
    if (held) return held.kind === 'tool' ? go(place(home, -5.8, held.job - 2), 'putBack') : (round.drop(id), null);
    // Свободная минута: прокачка, VIP или пакость.
    const vip = cars.find((c) => c.owner < 0 && c.parked);
    if (vip && random() < 0.6) return go(beside(vip), 'invite');
    const funds = p.money + p.bank, wish = this.wish(p);
    if (wish !== undefined && funds >= priceOf(wish, state.length) + 60 && random() < 0.35) return buy(counter, () => { if (atShop(p, map)) round.buy(id, wish); });
    if (spree) { b.prankIn = 45 + random() * 60 * (1.2 - b.temper); return this.prank(id, p, go, buy, beside); }
    const spot = place(home, 0, 2.5);
    return Math.hypot(spot.x - p.x, spot.z - p.z) > 3 ? { at: spot, key: 'e', press: () => {}, left: 20, near: 1 } : null;
  }

  /** Что купить следующим: номер товара. */
  private wish(p: Player): number | undefined {
    const garage = this.round.garage(p.slot)!, level = (job: number) => Math.max(0, ...[...this.round.state.items.values()].filter((i) => i.kind === 'tool' && i.job === job && i.owner === p.slot).map((i) => i.level));
    const id = level(2) === 1 ? 8 : !garage.sign ? 17 : level(1) === 1 ? 7 : garage.bays === 2 ? 15 : !garage.vault ? 20 : level(0) === 1 ? 6 : garage.queue === 3 ? 16 : undefined;
    return id !== undefined && GOODS[id] ? id : undefined;
  }

  private rival(p: Player): Player | undefined {
    const others = this.round.players().filter((o) => o !== p && !(this.round.garage(o.slot)?.patrol));
    const leader = others.find((o) => o.slot === this.round.state.leader);
    return leader && Math.random() < 0.5 ? leader : others[Math.floor(Math.random() * others.length)];
  }

  private prank(id: string, p: Player, go: (at: Point, type: Action['type'], key?: ActionKey) => Goal, buy: (at: Point, press: () => void) => Goal, beside: (c: Car) => Point): Goal | null {
    const { round } = this, { map, state } = round, foe = this.rival(p);
    if (!foe) return null;
    const garage = round.garage(foe.slot), home = map.garages[foe.slot]!;
    if (!garage) return null;
    const plans: (() => Goal | null)[] = [
      () => garage.safe >= 150 && garage.safeGuard === 0 ? go(place(home, -7.2, 3.1), 'crack') : null,
      () => { const [tool] = [...state.items.values()].filter((i) => i.kind === 'tool' && i.owner === foe.slot && i.job > 0 && i.place === 'rack' && !i.broken); return tool ? go(place(home, -5.8, tool.job - 2), Math.random() < 0.6 ? 'steal' : 'break', Math.random() < 0.6 ? 'e' : 'f') : null; },
      () => { const car = [...state.cars.values()].find((c) => c.owner === foe.slot && c.place === 'queue' && c.parked && !c.premium); return car ? go(beside(car), 'poach') : null; },
      () => garage.closed === 0 && garage.cooldown === 0 ? go(signPoint(map, foe.slot), 'close') : null,
      () => garage.dark === 0 && garage.fuseGuard === 0 && !garage.generator ? go(place(home, -9.5, -4), 'blackout') : null,
      () => p.phoneGuard === 0 ? go({ x: map.phone.x, z: map.phone.z + 1.1 }, 'call') : null,
      () => { const dump = map.dumps[0], kind = [0, 1, 3, 4, 5, 6][Math.floor(Math.random() * 6)]!; return buy({ x: dump.x + 2.4, z: dump.z }, () => { if (atDump(p, map)) round.buy(id, kind); }); },
    ];
    for (let i = 0; i < 4; i++) { const plan = plans[Math.floor(Math.random() * plans.length)]!(); if (plan) { if (plan.type === 'steal') plan.key = 'e'; if (plan.type === 'break') plan.key = 'f'; return plan; } }
    return null;
  }

  private useGadget(p: Player, kind: string): Goal | null {
    const { map, state } = this.round, foe = this.rival(p);
    if (!foe) return null;
    const home = map.garages[foe.slot]!, goal = (at: Point, type: Action['type']): Goal => ({ at, type, key: 'e', left: 30, near: 0.4 });
    const car = [...state.cars.values()].find((c) => c.owner === foe.slot && c.parked && c.place === 'bay');
    if (kind === 'puddle') return goal(place(home, 0, 6), 'pour');
    if (kind === 'trap') return goal(place(home, 0, 5.8), 'trap');
    if (kind === 'rats') return goal(place(home, 0, 3.8), 'rats');
    if (kind === 'glue') return goal(place(home, -5.8, 0), 'glue');
    if (car && (kind === 'spray' || kind === 'cracker')) return goal(toWorld({ x: car.x, z: car.z, turn: car.angle }, 1.5, 0), kind === 'spray' ? 'spray' : 'plant');
    return null;
  }

  private crack(id: string, p: Player, b: Brain): Point {
    this.press(id, b, null);
    const time = this.round.heists.time(id) / p.sweep;
    if (b.check !== p.check) {
      b.check = p.check;
      // Чем уже зона, тем чаще промах, как у человека.
      b.aim = p.zone + p.width / 2 + (Math.random() - 0.5) * 0.13;
    }
    if (p.stage >= b.nerve) {
      const { entrance } = this.round.map.garages[p.heist] ?? this.round.map.garages[0], dx = entrance.x - p.x, dz = entrance.z - p.z, far = Math.hypot(dx, dz) || 1;
      return { x: dx / far, z: dz / far };
    }
    if (time >= b.aim) this.round.heists.press(id, time);
    return { x: 0, z: 0 };
  }

  /** За рулём бот только гоняет: до ворот по прямой, застрял, сдал назад. */
  private drive(id: string, p: Player, b: Brain, dt: number): Point {
    const { race } = this.round.state, ride = this.round.state.rides.get(String(p.slot));
    if (!ride || race.phase === 'wait' || p.finish || !b.races) {
      b.races = false;
      if (ride && Math.abs(ride.speed) > 2) return { x: 0, z: ride.speed > 0 ? 1 : -1 };
      this.press(id, b, null);
      this.press(id, b, 'e');
      this.press(id, b, null);
      b.goal = null;
      return { x: 0, z: 0 };
    }
    const gates = raceGates(this.round.map);
    // До старта подъезжает к дороге и ждёт.
    const near = gates.map((g, i) => ({ i, d: Math.hypot(g.x - p.x, g.z - p.z) })).sort((x, y) => x.d - y.d)[0]!;
    const next = gates[p.gate >= 0 ? p.gate : near.i]!;
    if (race.phase === 'soon' && near.d < 3) return { x: 0, z: ride.speed > 0.5 ? 1 : 0 };
    const turn = Math.atan2(next.x - p.x, next.z - p.z) - ride.angle, off = Math.atan2(Math.sin(turn), Math.cos(turn));
    if (Math.abs(ride.speed) < 1) b.stuck += dt; else b.stuck = 0;
    if (b.stuck > 1.2) { b.stuck = 0; b.reverse = 0.9; }
    if ((b.reverse -= dt) > 0) return { x: Math.sign(off), z: 1 };
    return { x: Math.abs(off) < 0.08 ? 0 : -Math.sign(off), z: Math.abs(off) > 1.2 && ride.speed > 8 ? 1 : -1 };
  }
}
