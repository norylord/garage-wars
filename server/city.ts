import { CONTRACTS, GAME, isNight, wealth } from '../shared/game.ts';
import { raceGates } from '../shared/map.ts';
import type { Round } from './round.ts';
import { vipArrive, vipLeave } from './routes.ts';
import { Car, type Player } from './state.ts';

const { race: RACE, vip: VIP, weather: WEATHER } = GAME;

/** Всё, что происходит в городе само: гонки, VIP, погода, рынок, задания и награда за лидера. */
export class City {
  private vipIn = 0;
  private skyIn = 0;
  private night = false;
  private rushed = false;
  private raced = true;
  private readonly round: Round;
  constructor(round: Round) { this.round = round; }

  start() {
    const { state } = this.round;
    this.vipIn = VIP.first;
    this.skyIn = WEATHER.first;
    this.night = this.rushed = false;
    this.raced = true;
    Object.assign(state, { weather: 'clear', leader: -1 });
    Object.assign(state.race, { phase: 'wait', timer: 0, goal: 0, finished: 0 });
    state.market.open = false;
  }

  tick(dt: number) {
    const { state } = this.round;
    this.race(dt);
    this.vip(dt);
    this.sky(dt);
    this.contracts(dt);
    this.bounty();
    if (!this.rushed && this.round.rush) {
      this.rushed = true;
      this.round.announce(`Финальный разгон! Все выплаты ×${GAME.rush.times} до конца раунда`, true);
    }
    for (const p of state.players.values()) {
      p.paint = Math.max(0, p.paint - dt);
      p.arrest = Math.max(0, p.arrest - dt);
      p.phoneGuard = Math.max(0, p.phoneGuard - dt);
    }
  }

  /** Гонка идёт в паузе между лимузинами. */
  private race(dt: number) {
    const { state } = this.round, { race, limo } = state;
    if (race.phase === 'wait') {
      if (limo.phase === 'live') { this.raced = false; return; }
      if (this.raced || limo.timer > GAME.limo.pause - RACE.after || state.timeLeft < RACE.limit + RACE.warn) return;
      this.raced = true;
      Object.assign(race, { phase: 'soon', timer: RACE.warn, finished: 0, goal: state.size * 2 * (state.size < 4 ? 2 : 1) });
      this.round.announce(`Гонка через ${RACE.warn} с! Бегом к своей машине. Приз $${RACE.prizes[0]}`, true);
      return;
    }
    race.timer = Math.max(0, race.timer - dt);
    if (race.phase === 'soon') {
      if (race.timer > 0) return;
      for (const p of state.players.values()) Object.assign(p, { gate: -1, passed: 0, finish: 0 });
      Object.assign(race, { phase: 'live', timer: RACE.limit });
      this.round.announce('Поехали! Круг по стрелкам, начать можно с любых ворот', true);
      return;
    }
    const gates = raceGates(this.round.map);
    for (const p of state.players.values()) {
      if (!p.driving || p.finish) continue;
      const at = gates.findIndex((g) => Math.hypot(g.x - p.x, g.z - p.z) < RACE.reach);
      if (at < 0 || (p.gate >= 0 && at !== p.gate)) continue;
      // Первые ворота только открывают круг: последними будут они же.
      if (p.gate >= 0) p.passed++;
      p.gate = (at + 1) % gates.length;
      if (p.passed < race.goal) continue;
      p.finish = ++race.finished;
      const prize = RACE.prizes[p.finish - 1] ?? 0;
      if (!prize) continue;
      const won = this.round.earn(p, prize);
      if (p.finish === 1) this.round.did(p, 'race');
      this.round.notify(p.slot, `Финиш! Место ${p.finish}: +$${won}`, true);
      this.round.announce(`${p.name} на финише, место ${p.finish}`, false, p.slot);
    }
    // Считаем тех, кто ещё в комнате: выход финалиста не отменяет гонку остальным.
    if (race.timer > 0 && race.finished < RACE.prizes.length && this.round.players().some((p) => !p.finish)) return;
    if (race.finished === 0) this.round.announce('Гонка окончена, до финиша не доехал никто', false);
    race.phase = 'wait';
    for (const p of state.players.values()) Object.assign(p, { gate: -1, passed: 0 });
  }

  private vip(dt: number) {
    this.vipIn -= dt;
    const { state, map, random } = this.round;
    if (this.vipIn > 0 || state.timeLeft < 60) return;
    this.vipIn += VIP.every;
    const garage = map.garages[Math.floor(random() * map.size)]!, route = vipArrive(map, garage), from = route.shift()!;
    const car = new Car();
    Object.assign(car, { owner: -1, spot: map.garages.indexOf(garage), place: 'vip', vip: true, job: Math.floor(random() * 3), x: from.x, z: from.z, angle: Math.atan2(-from.x, -from.z), patience: VIP.patience });
    this.round.addCar(car, route);
    this.round.announce(`VIP едет на площадь: платит ×${VIP.times}. Позови его первым!`, true);
  }

  vipExit(car: Car) { return vipLeave(this.round.map, this.round.map.garages[car.spot] ?? this.round.map.garages[0]); }

  private sky(dt: number) {
    const { state, map, random } = this.round, night = isNight(state);
    if (night !== this.night) {
      this.night = night;
      const site = map.clearings[Math.floor(random() * map.clearings.length)];
      if (night && site) Object.assign(state.market, { open: true, x: site.x, z: site.z });
      else state.market.open = false;
      this.round.announce(night ? 'Ночь: видно хуже, ремонт дороже. В лесу открылся чёрный рынок' : 'Рассвело, чёрный рынок свернулся', true);
    }
    this.skyIn -= dt;
    if (this.skyIn > 0) return;
    this.skyIn += WEATHER.min + random() * (WEATHER.max - WEATHER.min);
    const roll = random();
    // Два ненастья подряд не бывает.
    state.weather = state.weather !== 'clear' || roll < 0.3 ? 'clear' : roll < 0.7 ? 'rain' : 'fog';
    if (state.weather !== 'clear') this.round.announce(state.weather === 'rain' ? 'Дождь: машины скользят' : 'Туман: видно хуже', true);
  }

  private contracts(dt: number) {
    const { random } = this.round, players = this.round.players();
    for (const p of players) {
      p.taskTime -= dt;
      // Все соперники вышли: такое задание больше не выполнить.
      if (players.length < 2 && CONTRACTS[p.task]?.rivals) p.taskTime = 0;
      if (p.taskTime > 0) continue;
      if (p.task >= 0) { Object.assign(p, { task: -1, taskTime: GAME.contract.pause }); continue; }
      const choice = CONTRACTS.map((c, i) => ({ c, i })).filter(({ c }) => players.length > 1 || !c.rivals);
      Object.assign(p, { task: choice[Math.floor(random() * choice.length)]!.i, taskDone: 0, taskTime: GAME.contract.limit });
    }
  }

  /** Игрок что-то сделал: двигает его задание. */
  progress(p: Player, kind: string) {
    const task = CONTRACTS[p.task];
    if (!task || task.kind !== kind || ++p.taskDone < task.goal) return;
    const paid = this.round.earn(p, task.pay);
    Object.assign(p, { task: -1, taskDone: 0, taskTime: GAME.contract.pause });
    this.round.notify(p.slot, `Задание выполнено: +$${paid}`, true);
  }

  private bounty() {
    const { state } = this.round, { lead, after } = GAME.bounty;
    const top = this.round.players().map((p) => ({ slot: p.slot, money: wealth(p, this.round.garage(p.slot)) })).sort((a, b) => b.money - a.money);
    const slot = top.length > 1 && state.length - state.timeLeft > after && top[0]!.money - top[1]!.money >= lead ? top[0]!.slot : -1;
    // Небольшой обгон награду не снимает, иначе она мигала бы.
    if (slot === state.leader || (slot < 0 && top[0]?.slot === state.leader)) return;
    state.leader = slot;
    if (slot < 0) return;
    this.round.notify(slot, `Ты впереди. За подлянки тебе город платит по $${GAME.bounty.pay}`, false);
  }
}
