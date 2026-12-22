import { GADGETS, GAME, GOODS, JOBS, MARKET, WEAPONS, appeal, atDump, atShop, carRect, findAction, inYard, isBlind, isNight, priceOf, rackSpot, rectDistance, wealth, type Action, type ActionKey , isSafeTool } from '../shared/game.ts';
import { CONFIG } from '../shared/config.ts';
import type { MapDef, Point, Rect } from '../shared/map-types.ts';
import { RIDE, TOW, collide, onAxis, parkingSpot, stepRide, touch, tow, type RideMotion } from '../shared/ride.ts';
import { resolveMap } from '../shared/sim.ts';
import { place } from '../shared/map.ts';
import { City } from './city.ts';
import { Heists } from './heist.ts';
import { arrive, enterBay, leaveBay, leaveQueue, vipAccept, type Waypoint } from './routes.ts';
import { Car, Garage, Hazard, Item, Machine, Result, Ride, type GameState, type Player } from './state.ts';

/** Сообщение владельцу сервиса. */
export type Notify = (slot: number, text: string, good: boolean) => void;

/** Звание в итогах достаётся тому, у кого больше всего очков в этом деле. */
const TITLES: [string, string][] = [
  ['robbed', 'Медвежатник'], ['race', 'Король кольца'], ['busted', 'Рецидивист'], ['steal', 'Главный вор'], ['spin', 'Лудоман'],
  ['knock', 'Вышибала'], ['poach', 'Змей-искуситель'], ['prank', 'Гений пакостей'], ['suffer', 'Жертва года'], ['repair', 'Золотые руки'],
];

/** Нажатая клавиша. done: действие выполнено, для следующего нужно нажать заново. */
interface Hold { key: ActionKey; target: string; time: number; done: boolean }

const ALARMS: Partial<Record<Action['type'], (tool: string) => string>> = {
  steal: (tool) => `У тебя воруют ${tool}!`,
  break: (tool) => `У тебя ломают ${tool}!`,
  poach: () => 'У тебя переманивают клиента!',
  close: () => 'Тебе вешают «Закрыто»!',
  unplug: () => 'Тебе отключают камеру!',
  rats: () => 'Тебе подкидывают крыс!',
  loosen: () => 'кто-то крутится у твоей машины!',
  crack: () => 'Твой сейф вскрывают!',
  blackout: () => 'У твоего щитка кто-то возится!',
  spray: () => 'Машину твоего клиента красят!',
  plant: () => 'Кто-то лезет под капот твоего клиента!',
  glue: (tool) => `Твой ${tool} мажут клеем!`,
  skunk: () => 'Тебе подкидывают скунса!',
};

/** Правила раунда. Не знает о сети, поэтому проверяется обычными тестами. */
export class Round {
  private routes = new Map<string, Waypoint[]>();
  private holding = new Map<string, Hold>();
  /** Сервисы, чей хозяин сейчас под капотом и ничего не видит. */
  private blind = new Set<number>();
  /** Что хозяин узнает, когда вылезет. */
  private pending: { slot: number; text: string }[] = [];
  /** Время удачных подлянок по сервисам: по ним приезжает патруль. */
  private pranks = new Map<number, number[]>();
  /** Кого патруль уже предупредил: «сервис:игрок». */
  private warned = new Set<string>();
  private rideMotion = new Map<number, RideMotion & { strain: number; by: string; slick: number }>();
  private handbrakes = new Set<string>();
  private boosts = new Set<string>();
  /** Трос сначала длинный и подтягивается, чтобы лимузин не прыгал к машине. */
  private rope: number = TOW.rope;
  private limoMotion: RideMotion = { vx: 0, vz: 0, spin: 0 };
  /** Где были машины клиентов тик назад: по этому считается их скорость. */
  private traffic = new Map<string, Point>();
  /** Отбрасывает игрока. Скорости пешеходов хранит комната. */
  launch: (id: string, vx: number, vz: number) => void = () => {};
  /** Что игрок натворил за раунд: по этому раздаются звания. */
  private stats = new Map<string, Map<string, number>>();
  private readonly city = new City(this);
  readonly heists = new Heists(this);
  private nextId = 0;
  private spawnIn = 0;
  /** Лжеклиенты: машина и кто её заказал. */
  private fakes = new Map<string, number>();
  /** Сколько сервис заработал ремонтом. */
  private earned = new Map<number, number>();
  private decayIn = 0;
  readonly state: GameState;
  map: MapDef;
  readonly notify: Notify;
  readonly random: () => number;
  /** Для проверок: перебивает выбор хозяина лобби. */
  private readonly seconds: number | undefined;

  constructor(state: GameState, map: MapDef, notify: Notify = () => {}, random = Math.random, seconds?: number) {
    this.state = state;
    this.map = map;
    this.notify = notify;
    this.random = random;
    this.seconds = seconds;
  }

  private get playing() { return this.state.phase === 'playing'; }
  private cars() { return [...this.state.cars.values()]; }
  private items() { return [...this.state.items.values()]; }
  garage(slot: number) { return this.state.garages.get(String(slot)); }
  private slotName(slot: number) { return this.players().find((p) => p.slot === slot)?.name ?? 'соперник'; }
  player(id: string) { return this.state.players.get(id); }
  /** Идёт финальный разгон. В совсем коротком раунде его нет. */
  get rush() { const { last } = GAME.rush; return this.state.length > last * 2 && this.state.timeLeft <= last; }
  /** Платит игроку с учётом разгона. Возвращает, сколько вышло. */
  earn(p: Player, amount: number) { const paid = Math.round(amount * (this.rush ? GAME.rush.times : 1)); p.money += paid; return paid; }
  /** Считает дела игрока для заданий и званий. */
  did(p: Player, kind: string, count = 1) {
    const id = [...this.state.players].find(([, q]) => q === p)?.[0];
    if (id === undefined) return;
    const mine = this.stats.get(id) ?? new Map<string, number>();
    this.stats.set(id, mine.set(kind, (mine.get(kind) ?? 0) + count));
    this.city.progress(p, kind);
  }
  addCar(car: Car, route: Waypoint[]) {
    car.id = `c${this.nextId++}`;
    this.state.cars.set(car.id, car);
    this.routes.set(car.id, route);
  }
  players() { return [...this.state.players.values()]; }
  held(id: string) { return this.items().find((i) => i.place === 'held' && i.holder === id); }

  /** Меняет карту между раундами. Всё, что стояло на старой, убирается. */
  setMap(map: MapDef) {
    if (map === this.map) return;
    this.map = map;
    this.clear();
  }

  private clear() {
    this.state.cars.clear();
    this.state.items.clear();
    this.state.garages.clear();
    this.state.rides.clear();
    this.rideMotion.clear();
    this.boosts.clear();
    this.traffic.clear();
    this.state.hazards.clear();
    Object.assign(this.state.limo, { phase: 'wait', timer: GAME.limo.first, tow: -1, progress: 0, number: 0, pay: GAME.limo.pay[0] });
    this.state.machines.clear();
    for (const _ of this.map.machines) this.state.machines.push(new Machine());
    this.routes.clear();
    this.holding.clear();
    this.blind.clear();
    this.pending = [];
    this.pranks.clear();
    this.warned.clear();
    this.heists.clear();
    this.stats.clear();
    this.fakes.clear();
    this.earned.clear();
  }

  start() {
    this.clear();
    if (this.seconds) this.state.length = this.seconds;
    this.state.results.clear();
    for (const p of this.players()) {
      const { spawn } = this.map.garages[p.slot]!;
      Object.assign(p, { x: spawn.x, z: spawn.z, stun: 0, immunity: 0, money: 0, rating: GAME.rating.start, working: false, act: '', hold: 0, driving: false, fly: 0,
        bank: 0, heist: -1, haul: 0, arrest: 0, paint: 0, phoneGuard: 0, gate: -1, passed: 0, finish: 0, task: -1, taskDone: 0, taskTime: 8 });
      const ride = new Ride();
      Object.assign(ride, { slot: p.slot, ...parkingSpot(this.map, p.slot) });
      this.state.rides.set(String(p.slot), ride);
      this.rideMotion.set(p.slot, { vx: 0, vz: 0, spin: 0, strain: 0, by: '', slick: 0 });
      const garage = new Garage();
      garage.slot = p.slot;
      this.state.garages.set(String(p.slot), garage);
      JOBS.forEach((_, job) => {
        const item = this.addItem('tool', job, p.slot);
        Object.assign(item, rackSpot(this.map, p.slot, job));
      });
    }
    this.spawnIn = GAME.firstSpawn;
    this.decayIn = GAME.rating.decayEvery;
    this.state.timeLeft = this.state.length;
    this.city.start();
    this.state.phase = 'playing';
  }

  private addItem(kind: string, job: number, owner: number): Item {
    const item = new Item();
    Object.assign(item, { id: `i${this.nextId++}`, kind, job, owner });
    this.state.items.set(item.id, item);
    return item;
  }

  /** Стоящие машины непроходимы, едущие нет: иначе они запирали бы игроков. */
  obstacles(): Rect[] {
    return this.cars().filter((c) => c.parked).map(carRect);
  }

  use(id: string, key: ActionKey, down: boolean) {
    if (!down) {
      if (this.holding.get(id)?.key === key) this.holding.delete(id);
      return;
    }
    const player = this.state.players.get(id);
    if (!player || !this.playing || player.stun > 0 || player.heist >= 0) return;
    const hold: Hold = { key, target: '', time: 0, done: false };
    this.holding.set(id, hold);
    const action = this.action(key, id, player);
    if (action?.seconds !== 0) return;
    this.perform(id, player, action);
    hold.done = true;
  }

  release(id: string) { this.holding.delete(id); this.handbrakes.delete(id); this.boosts.delete(id); }

  nitro(id: string, down: boolean) { if (down) this.boosts.add(id); else this.boosts.delete(id); }

  handbrake(id: string, down: boolean) { if (down) this.handbrakes.add(id); else this.handbrakes.delete(id); }

  /** Выполняет завершённое действие. Ремонт машины завершается в work: у него свой прогресс. */
  private perform(id: string, player: Player, action: Action) {
    const item = action.item && this.state.items.get(action.item.id);
    const car = action.car && this.state.cars.get(action.car.id);
    const victim = action.victim ?? -1, tool = JOBS[item?.job ?? action.job ?? 0]!.toolName;
    switch (action.type) {
      case 'pick':
        Object.assign(item!, { place: 'held', holder: id, glued: false });
        // Поднятый с земли инструмент становится своим.
        if (item!.kind === 'tool') item!.owner = player.slot;
        break;
      case 'putBack':
        Object.assign(item!, { place: 'rack', holder: '', ...rackSpot(this.map, player.slot, item!.job) });
        break;
      case 'install':
        car!.premium = true;
        this.state.items.delete(item!.id);
        this.notify(player.slot, `Крутая деталь установлена. Почини: ${tool}`, true);
        break;
      case 'steal':
        Object.assign(item!, { place: 'held', holder: id, owner: player.slot, glued: false });
        this.unlock(victim);
        this.did(player, 'steal');
        this.pranked(victim, player);
        this.tell(victim, `${player.name} украл ${tool}. Догони и толкни или найди замену на свалке`);
        break;
      case 'break':
        Object.assign(item!, { broken: true, fix: 0 });
        this.notify(player.slot, `Готово: ${tool} сломан`, true);
        this.unlock(victim);
        this.did(player, 'break');
        this.pranked(victim, player);
        this.tell(victim, `${player.name} сломал ${tool}. Почини его на стойке`);
        break;
      case 'fix':
        Object.assign(item!, { broken: false, fix: 0 });
        this.notify(player.slot, `Инструмент починен: ${tool}`, true);
        break;
      case 'replace': {
        // Иначе свой же брошенный инструмент давал бы бесплатный дубль.
        for (const i of this.items())
          if (i.kind === 'tool' && i.job === action.job && i.owner === player.slot) this.state.items.delete(i.id);
        Object.assign(this.addItem('tool', action.job!, player.slot), { place: 'held', holder: id });
        break;
      }
      case 'poach': this.poach(car!, player); break;
      case 'close':
        this.garage(victim)!.closed = GAME.prank.closedFor;
        this.notify(player.slot, `${this.slotName(victim)}: сервис закрыт на ${GAME.prank.closedFor} с`, true);
        this.pranked(victim, player);
        this.tell(victim, 'Сервис закрыт, клиенты не едут. Переверни табличку у входа');
        break;
      case 'open': this.reopen(this.garage(player.slot)!); break;
      case 'mount':
        this.state.items.delete(item!.id);
        this.garage(player.slot)!.camera = 1;
        this.notify(player.slot, 'Камера работает: предупредит, даже когда чинишь', true);
        break;
      case 'plug':
        this.garage(player.slot)!.camera = 1;
        this.notify(player.slot, 'Камера снова работает', true);
        break;
      case 'enter': {
        const ride = this.state.rides.get(String(player.slot))!;
        ride.driver = id;
        player.driving = true;
        break;
      }
      case 'exit': this.exitRide(player); break;
      case 'loosen': {
        const ride = this.state.rides.get(String(victim))!;
        ride.loose = true;
        Object.assign(this.rideMotion.get(victim)!, { strain: 0, by: id });
        this.notify(player.slot, 'Болты откручены. Жди, пока разгонится', true);
        break;
      }
      case 'check': {
        const ride = this.state.rides.get(String(player.slot))!;
        this.notify(player.slot, ride.loose ? 'Болты были откручены! Затянул' : 'Болты затянуты, всё в порядке', true);
        if (ride.loose) Object.assign(ride, { loose: false, guard: RIDE.guard });
        break;
      }
      case 'rebolt':
        Object.assign(this.state.rides.get(String(player.slot))!, { broken: false, guard: RIDE.guard });
        this.notify(player.slot, 'Колесо на месте, можно ехать', true);
        break;
      case 'pour': {
        this.state.items.delete(item!.id);
        // Пеший льёт перед собой, водитель оставляет лужу позади.
        const at = onAxis(player, player.driving ? -3.2 : GAME.puddle.ahead);
        this.addHazard('puddle', player.slot, at, GAME.puddle.uses, GAME.puddle.limit);
        break;
      }
      case 'trap':
        this.state.items.delete(item!.id);
        this.addHazard('trap', player.slot, player, 1, GAME.trap.limit);
        this.notify(player.slot, 'Капкан взведён. Своих не трогает', true);
        break;
      case 'rats':
        this.state.items.delete(item!.id);
        this.addHazard('rats', victim, player, 1, 1);
        this.notify(player.slot, `${this.slotName(victim)}: в сервисе крысы, клиенты разбегаются`, true);
        this.pranked(victim, player);
        this.tell(victim, 'В сервисе крысы, клиенты едут реже. Прогони их');
        break;
      case 'lock':
        this.state.items.delete(item!.id);
        this.garage(player.slot)!.lock = true;
        this.notify(player.slot, `Замок на стойке: вору нужно на ${GAME.lock.delay} с больше`, true);
        break;
      case 'chase':
        this.garage(player.slot)!.ratsGuard = GAME.rats.guard;
        this.notify(player.slot, 'Крысы убежали', true);
        this.state.hazards.delete(action.hazard!.id);
        break;
      case 'clean': case 'disarm': this.state.hazards.delete(action.hazard!.id); break;
      case 'hook': {
        const { limo } = this.state, hitch = onAxis(this.state.rides.get(String(player.slot))!, -TOW.rear);
        const [end] = [1, -1].map((side) => { const p = onAxis(limo, TOW.nose * side); return { side, far: Math.hypot(p.x - hitch.x, p.z - hitch.z) }; }).sort((a, b) => a.far - b.far);
        this.rope = Math.max(TOW.rope, end!.far);
        Object.assign(limo, { tow: player.slot, end: end!.side });
        this.announce(`${player.name} тащит золотой лимузин! Тарань`, false, player.slot);
        this.notify(player.slot, 'Подцепил! Тащи к своему сервису', true);
        break;
      }
      case 'unhook':
        this.freeLimo();
        this.notify(player.slot, 'Трос отцеплен', true);
        break;
      case 'spin': this.spin(player, this.state.machines[action.machine!]!); break;
      case 'rig':
        this.state.machines[action.machine!]!.rig = player.slot;
        this.notify(player.slot, 'Автомат подкручен: следующая чужая ставка твоя', true);
        break;
      case 'stash': {
        const garage = this.garage(player.slot)!;
        garage.safe += player.money;
        this.notify(player.slot, `В сейфе $${garage.safe}. Карман пуст, терять нечего`, true);
        player.money = 0;
        break;
      }
      case 'unstash': {
        const garage = this.garage(player.slot)!;
        player.money += garage.safe;
        garage.safe = 0;
        break;
      }
      case 'bank': {
        const fee = Math.round(player.money * GAME.bank.fee);
        player.bank += player.money - fee;
        this.notify(player.slot, `В банке $${player.bank}. Комиссия $${fee}`, true);
        player.money = 0;
        break;
      }
      case 'crack':
        if (item) this.state.items.delete(item.id);
        this.heists.begin(id, player, victim, !!item);
        break;
      case 'call': this.fakeOrder(player); break;
      case 'blackout':
        Object.assign(this.garage(victim)!, { dark: GAME.blackout.lasts });
        this.notify(player.slot, `${this.slotName(victim)}: свет вырублен, ремонт вдвое медленнее`, true);
        this.pranked(victim, player);
        this.tell(victim, 'Тебе вырубили свет. Щиток на наружной стене, слева за стойкой');
        break;
      case 'relight':
        Object.assign(this.garage(player.slot)!, { dark: 0, fuseGuard: GAME.blackout.guard });
        this.notify(player.slot, 'Да будет свет', true);
        break;
      case 'spray':
        this.state.items.delete(item!.id);
        car!.painted = true;
        this.notify(player.slot, 'Шедевр! За такую машину заплатят вдвое меньше', true);
        this.pranked(victim, player);
        this.tell(victim, 'Машину клиента разрисовали. Отмой её в боксе: F');
        break;
      case 'wash': car!.painted = false; this.notify(player.slot, 'Машина снова чистая', true); break;
      case 'plant':
        this.state.items.delete(item!.id);
        car!.bomb = player.slot;
        this.notify(player.slot, 'Петарда под капотом. Жди, пока начнёт чинить', true);
        break;
      case 'inspect':
        if (car!.bomb >= 0) this.notify(player.slot, 'Под капотом была петарда! Обезврежена', true);
        else if (this.fakes.has(car!.id)) {
          this.notify(player.slot, 'Это розыгрыш! Лжеклиент выгнан', true);
          this.sendAway(car!);
        } else this.notify(player.slot, 'Всё чисто, можно чинить', true);
        car!.bomb = -1;
        break;
      case 'glue': {
        for (const i of this.items()) if (i.kind === 'glue' && i.place === 'held' && i.holder === id) this.state.items.delete(i.id);
        item!.glued = true;
        this.notify(player.slot, `Приклеено намертво: ${tool}`, true);
        this.pranked(victim, player);
        this.tell(victim, `${player.name} приклеил ${tool} к стойке. Отдирать ${GAME.glue.tear} с`);
        break;
      }
      case 'skunk':
        this.state.items.delete(item!.id);
        Object.assign(this.garage(victim)!, { skunk: GAME.skunk.lasts, skunkGuard: GAME.skunk.guard });
        for (const c of this.cars()) if (c.owner === victim && c.place === 'queue') this.sendAway(c);
        this.notify(player.slot, `${this.slotName(victim)}: очередь разбежалась от вони`, true);
        this.pranked(victim, player);
        this.tell(victim, `Скунс! Очередь разбежалась, ${GAME.skunk.lasts} с никто не приедет`);
        break;
      case 'invite': {
        const spot = this.freeSpots(player.slot, 'queue')[0];
        if (spot === undefined || car!.owner >= 0) break;
        this.routes.set(car!.id, vipAccept(this.map, car!, this.map.garages[player.slot]!, spot));
        Object.assign(car!, { owner: player.slot, place: 'queue', spot, parked: false, patience: GAME.patience });
        this.notify(player.slot, `VIP едет к тебе: заплатит ×${GAME.vip.times}`, true);
        this.announce(`VIP достался другому: ${player.name}`, false, player.slot);
        break;
      }
      case 'unplug':
        this.garage(victim)!.camera = 2;
        this.notify(player.slot, 'Камера отключена', true);
        // Последний сигнал камеры доходит всегда.
        this.notify(victim, 'Камера отключена! Включи её у задней стены', false);
        break;
    }
  }

  /** Ставка с ползунка. Приходит от игрока, поэтому проверяется целиком. */
  bet(id: string, raw: unknown) {
    const player = this.state.players.get(id), { min, max, step } = GAME.casino;
    if (player && typeof raw === 'number' && raw >= min && raw <= max && raw % step === 0) player.stake = raw;
  }

  private spin(player: Player, machine: Machine) {
    const { stake } = player, { prizes } = GAME.casino;
    if (player.money < stake) return this.notify(player.slot, `Не хватает наличных: ставка $${stake}`, false);
    player.money -= stake;
    this.did(player, 'spin');
    const cheat = machine.rig === player.slot ? undefined : this.players().find((p) => p.slot === machine.rig);
    let roll = cheat ? 1 : this.random();
    const face = prizes.findIndex((p) => (roll -= p.chance) < 0), pick = () => Math.floor(this.random() * prizes.length);
    const win = face < 0 ? 0 : stake * prizes[face]!.times;
    let reels = [face, face, face];
    if (face < 0) {
      const a = pick(), b = pick(), c = pick();
      reels = [a, b, a === b && b === c ? (c + 1) % prizes.length : c];
    }
    Object.assign(machine, { by: player.slot, reels: reels.join(''), win, spins: machine.spins + 1 });
    player.money += win;
    if (win) this.did(player, 'won');
    if (!cheat) return;
    machine.rig = -1;
    cheat.money += stake;
    this.notify(cheat.slot, `Подкрутка сработала! ${player.name} дарит тебе $${stake}`, true);
    this.notify(player.slot, `Автомат подкручен! $${stake} забирает ${cheat.name}`, false);
  }

  private exitRide(player: Player) {
    const ride = this.state.rides.get(String(player.slot));
    if (!ride) return;
    ride.driver = '';
    player.driving = false;
    if (this.state.limo.tow === player.slot) this.freeLimo();
    // Выходит на ту сторону, где свободнее.
    const spots = [1, -1].map((s) => {
      const want = { x: ride.x + Math.cos(ride.angle) * 1.5 * s, z: ride.z - Math.sin(ride.angle) * 1.5 * s }, got = { ...want };
      resolveMap(got, this.map);
      return { got, moved: Math.hypot(got.x - want.x, got.z - want.z) };
    });
    Object.assign(player, spots.sort((a, b) => a.moved - b.moved)[0]!.got);
  }

  /** Звонок от имени клиента. Розыгрыш достаётся самому богатому из соперников, у кого есть место. */
  private fakeOrder(player: Player) {
    const [target] = this.players().filter((p) => p !== player && p.connected && this.freeSpots(p.slot, 'queue').length)
      .sort((a, b) => wealth(b, this.garage(b.slot)) - wealth(a, this.garage(a.slot)));
    if (!target) return this.notify(player.slot, 'Занято: у всех соперников полная очередь', false);
    player.phoneGuard = GAME.phone.guard;
    const car = this.newClient(target.slot, this.freeSpots(target.slot, 'queue')[0]!, 2);
    this.fakes.set(car.id, player.slot);
    this.notify(player.slot, `К сопернику едет лжеклиент: ${target.name} будет чинить даром`, true);
    this.did(player, 'call');
  }

  /** Выстрел из навески на машине. */
  fire(id: string) {
    const player = this.state.players.get(id), ride = player && this.state.rides.get(String(player.slot));
    if (!player || !ride || !this.playing || !player.driving || !ride.weapon || ride.reload > 0) return;
    const { weapons } = GAME, weapon = ride.weapon as typeof WEAPONS[number];
    ride.reload = weapons.reload[weapon];
    ride.shots++;
    if (weapon === 'nails') return this.addHazard('nails', player.slot, onAxis(ride, -3), 2, weapons.limit);
    const range = weapon === 'paint' ? weapons.range : weapons.magnet;
    // ponytail: стены снаряд не останавливают, на улице они почти не мешают.
    const [target] = [...this.state.players].flatMap(([tid, p]) => {
      const dx = p.x - ride.x, dz = p.z - ride.z, far = Math.hypot(dx, dz) || 1;
      if (p === player || far > range || (dx * Math.sin(ride.angle) + dz * Math.cos(ride.angle)) / far < 0.86) return [];
      const loot = this.held(tid);
      return weapon === 'magnet' && (!loot || isSafeTool(loot)) ? [] : [{ tid, p, far }];
    }).sort((a, b) => a.far - b.far);
    if (!target) return this.notify(player.slot, weapon === 'paint' ? 'Мимо!' : 'Магниту нечего вырвать', false);
    if (weapon === 'paint') {
      target.p.paint = weapons.paint;
      this.notify(target.p.slot, `${player.name}: краска прямо в лоб!`, false);
      this.did(player, 'prank');
      return;
    }
    const loot = this.held(target.tid)!;
    this.drop(target.tid);
    if (this.held(id)) Object.assign(loot, { x: ride.x, z: ride.z });
    else Object.assign(loot, { place: 'held', holder: id, ...(loot.kind === 'tool' ? { owner: player.slot } : {}) });
    this.notify(player.slot, 'Магнит вырвал добычу!', true);
    this.notify(target.p.slot, `${player.name} вырвал магнитом то, что было у тебя в руках`, false);
    this.did(player, 'prank');
  }

  private unlock(slot: number) { const garage = this.garage(slot); if (garage) garage.lock = false; }

  private addHazard(kind: string, slot: number, at: Point, uses: number, limit: number) {
    const same = [...this.state.hazards.values()].filter((h) => h.kind === kind && h.slot === slot);
    // Самая старая ловушка уступает место новой, иначе карту можно залить маслом.
    if (same.length >= limit) this.state.hazards.delete(same[0]!.id);
    const hazard = new Hazard(), spot = { x: at.x, z: at.z };
    resolveMap(spot, this.map);
    Object.assign(hazard, { id: `h${this.nextId++}`, kind, slot, uses, ...spot });
    this.state.hazards.set(hazard.id, hazard);
  }

  private wear(hazard: Hazard) { if (--hazard.uses <= 0) this.state.hazards.delete(hazard.id); }

  /** Лужи и капканы под ногами и колёсами. */
  hazards() {
    if (!this.playing) return;
    const { puddle, trap } = GAME;
    for (const h of this.state.hazards.values()) {
      if (h.kind === 'rats') continue;
      if (h.kind === 'nails') {
        for (const ride of this.state.rides.values()) {
          if (h.uses <= 0) break;
          if (ride.tires || ride.flat > 0 || ride.slot === h.slot || Math.abs(ride.speed) < 2 || Math.hypot(ride.x - h.x, ride.z - h.z) > puddle.radius + 0.8) continue;
          ride.flat = GAME.weapons.nailed;
          this.notify(ride.slot, 'Гвозди! Колёса пробиты, едешь вдвое медленнее', false);
          this.notify(h.slot, 'Кто-то собрал твои гвозди', true);
          this.wear(h);
        }
        continue;
      }
      const near = (p: Point, radius: number) => Math.hypot(p.x - h.x, p.z - h.z) < radius;
      for (const [id, p] of this.state.players) {
        if (h.uses <= 0) break;
        if (p.driving || p.fly > 0 || p.stun > 0 || p.immunity > 0 || !near(p, h.kind === 'trap' ? trap.radius : puddle.radius)) continue;
        if (h.kind === 'trap') {
          if (p.slot === h.slot) continue;
          this.throwPlayer(id, p, 0, 0, trap.stun);
          p.fly = 0;
          this.notify(h.slot, `${p.name} в твоём капкане!`, true);
          this.notify(p.slot, 'Ты угодил в капкан', false);
        } else if (p.speed > 0) {
          this.throwPlayer(id, p, Math.sin(p.angle) * 12, Math.cos(p.angle) * 12, puddle.stun);
          p.fly = 0;
        } else continue;
        this.wear(h);
      }
      if (h.kind !== 'puddle') continue;
      for (const ride of this.state.rides.values()) {
        const m = this.rideMotion.get(ride.slot)!;
        if (h.uses <= 0) break;
        if (m.slick > 0 || Math.hypot(m.vx, m.vz) < 4 || !near(ride, puddle.radius + 0.9)) continue;
        m.slick = RIDE.slick;
        m.spin = (this.random() < 0.5 ? -1 : 1) * RIDE.slickSpin;
        this.wear(h);
      }
    }
  }

  announce(text: string, good: boolean, ...except: number[]) {
    for (const p of this.players()) if (!except.includes(p.slot)) this.notify(p.slot, text, good);
  }

  private freeLimo() { this.state.limo.tow = -1; }

  private moveLimo(dt: number, map: MapDef) {
    const { limo } = this.state, m = this.limoMotion;
    if (limo.phase !== 'live') return;
    const ride = limo.tow >= 0 ? this.state.rides.get(String(limo.tow)) : undefined;
    if (limo.tow >= 0 && !ride?.driver) this.freeLimo();
    const body = { x: limo.x, z: limo.z, angle: limo.angle, speed: 0, slip: 0, axle: TOW.axle };
    stepRide(body, m, { steer: 0, gas: 0, handbrake: false, broken: true }, map, dt);
    this.rope = Math.max(TOW.rope, this.rope - TOW.reel * dt);
    // За хвост тянет так же, просто лимузин едет задом наперёд.
    const flip = limo.end < 0 ? Math.PI : 0;
    body.angle += flip;
    const holds = !ride?.driver || tow(ride, this.rideMotion.get(ride.slot)!, body, m, this.rope);
    body.angle -= flip;
    if (ride && !holds) {
      this.freeLimo();
      this.notify(ride.slot, 'Трос лопнул! Подцепи ещё раз', false);
    }
    for (const r of this.state.rides.values()) if (r.slot !== limo.tow) collide(r, this.rideMotion.get(r.slot)!, body, m);
    Object.assign(limo, { x: body.x, z: body.z, angle: body.angle });
    // ponytail: машины клиентов проезжают сквозь лимузин, иначе очередь выталкивала бы его со двора.
    for (const p of this.players()) if (!p.driving && p.fly === 0 && touch(body, p, CONFIG.player.radius)) resolveMap(p, map);
  }

  /** Появление, отъезд и оплата лимузина. */
  private limoClock(dt: number) {
    const { limo } = this.state, rules = GAME.limo;
    if (limo.phase === 'wait') {
      // Пока идёт гонка, лимузин ждёт.
      if (this.state.race.phase !== 'wait') return;
      const before = limo.timer;
      // Под самый конец раунда лимузин уже не успеть дотащить.
      if (this.state.timeLeft < rules.last && before > rules.warn) return;
      limo.timer = Math.max(0, before - dt);
      if (before > rules.warn && limo.timer <= rules.warn) this.announce(`Через ${rules.warn} с у магазина заглохнет золотой лимузин: $${limo.pay}`, true);
      if (limo.timer > 0) return;
      // Севернее и южнее магазина по очереди, чтобы не выгадывала одна сторона.
      const side = limo.number % 2 ? 1 : -1;
      Object.assign(limo, { phase: 'live', timer: rules.stay, x: 0, z: side * 5.2, angle: Math.PI / 2, tow: -1, progress: 0, number: limo.number + 1 });
      Object.assign(this.limoMotion, { vx: 0, vz: 0, spin: 0 });
      this.announce(`Лимузин у магазина! Подцепи его машиной: $${limo.pay}`, true);
      return;
    }
    // Пока за него борются, он никуда не уезжает.
    if (limo.tow >= 0 || this.players().some((p) => inYard(limo, this.map, p.slot))) return;
    limo.timer = Math.max(0, limo.timer - dt);
    if (limo.timer > 0) return;
    this.announce('Лимузин уехал ни с чем', false);
    this.nextLimo();
  }

  private nextLimo() {
    const { limo } = this.state, { pay, pause } = GAME.limo;
    Object.assign(limo, { phase: 'wait', timer: pause, tow: -1, progress: 0, pay: pay[Math.min(limo.number, pay.length - 1)] });
  }

  private winLimo(player: Player) {
    const { limo } = this.state;
    const paid = this.earn(player, limo.pay);
    player.rating = Math.min(GAME.rating.max, player.rating + GAME.limo.rating);
    this.notify(player.slot, `Лимузин на ходу! +$${paid}, репутация +${GAME.limo.rating}`, true);
    this.announce(`${player.name} забирает $${paid} за лимузин`, false, player.slot);
    this.nextLimo();
  }

  /** Двигает личные машины и всё, что они задевают. */
  moveRides(dt: number, inputOf: (id: string) => Point, map: MapDef) {
    const rides = [...this.state.rides.values()];
    for (const ride of rides) {
      const m = this.rideMotion.get(ride.slot)!, input = ride.driver ? inputOf(ride.driver) : { x: 0, z: 0 };
      ride.guard = Math.max(0, ride.guard - dt);
      m.slick = Math.max(0, m.slick - dt);
      ride.reload = Math.max(0, ride.reload - dt);
      ride.flat = Math.max(0, ride.flat - dt);
      const towing = this.state.limo.phase === 'live' && this.state.limo.tow === ride.slot;
      // Начатый рывок идёт до пустого бака, новый требует хотя бы пятую часть.
      ride.boost = !!ride.driver && !ride.broken && !towing && this.boosts.has(ride.driver) && ride.nitro > (ride.boost ? 0 : 0.2);
      if (ride.nitro >= 0) ride.nitro = Math.max(0, Math.min(1, ride.nitro + (ride.boost ? -dt / RIDE.nitro.tank : dt / RIDE.nitro.refill)));
      stepRide(ride, m, { steer: Math.sign(input.x), gas: ride.boost ? 1 : -Math.sign(input.z), handbrake: this.handbrakes.has(ride.driver), broken: ride.broken, power: (towing ? TOW.power : ride.boost ? RIDE.nitro.power : 1) * (ride.motor ? RIDE.motor : 1) * (ride.flat > 0 ? 0.5 : 1), grip: this.state.weather === 'rain' && this.playing ? GAME.weather.rainGrip : 1, tires: ride.tires, slick: m.slick > 0 }, map, dt);
      if (!ride.loose || !ride.driver || Math.hypot(m.vx, m.vz) < RIDE.strainSpeed) continue;
      m.strain += dt;
      if (m.strain >= RIDE.strain) this.loseWheel(ride, m);
    }
    rides.forEach((a, i) => rides.slice(i + 1).forEach((b) => {
      const hit = collide(a, this.rideMotion.get(a.slot)!, b, this.rideMotion.get(b.slot)!);
      if (!hit || hit.a + hit.b < RIDE.crash) return;
      // Добычу роняет тот, кого протаранили.
      const rammed = hit.a > hit.b ? b : a;
      const rammer = this.players().find((p) => p.slot === (rammed === a ? b : a).slot && p.driving);
      if (rammed.driver && rammer) this.did(rammer, 'prank');
      // Броня держит удар: ничего не падает и трос цел.
      if (rammed.armor) return;
      if (rammed.driver) this.drop(rammed.driver);
      const { limo } = this.state;
      if (limo.tow !== rammed.slot) return;
      this.freeLimo();
      this.notify(rammed.slot, 'Тебя протаранили, трос сорвался!', false);
    }));
    for (const car of this.cars()) {
      const last = this.traffic.get(car.id) ?? car, vx = (car.x - last.x) / dt, vz = (car.z - last.z) / dt;
      this.traffic.set(car.id, { x: car.x, z: car.z });
      // Стоящие машины уже есть среди препятствий, а прыжок за край карты не удар.
      if (car.parked || Math.hypot(vx, vz) > GAME.car.speed * 2) continue;
      for (const ride of rides) collide(ride, this.rideMotion.get(ride.slot)!, { x: car.x, z: car.z, angle: car.angle, speed: 0, slip: 0 }, { vx, vz, spin: 0 }, true);
    }
    for (const id of this.traffic.keys()) if (!this.state.cars.has(id)) this.traffic.delete(id);
    this.moveLimo(dt, map);
    for (const [id, p] of this.state.players) {
      p.fly = Math.max(0, p.fly - dt);
      for (const ride of rides) {
        if (ride.driver === id) { Object.assign(p, { x: ride.x, z: ride.z, angle: ride.angle, speed: 0 }); continue; }
        if (p.driving || p.fly > 0) continue;
        const m = this.rideMotion.get(ride.slot)!, speed = Math.hypot(m.vx, m.vz), n = touch(ride, p, CONFIG.player.radius);
        if (!n) continue;
        resolveMap(p, map);
        // Свою машину, из которой выпрыгнул на ходу, игрок не ловит лбом.
        if (speed < RIDE.knock || p.slot === ride.slot || p.stun > 0 || p.immunity > 0) continue;
        this.throwPlayer(id, p, (m.vx / speed + n.x) / 2 * speed * 1.6, (m.vz / speed + n.z) / 2 * speed * 1.6, CONFIG.push.stun);
        const driver = this.state.players.get(ride.driver);
        if (driver) this.did(driver, 'knock');
      }
    }
  }

  private throwPlayer(id: string, player: Player, vx: number, vz: number, stun: number) {
    Object.assign(player, { stun, immunity: CONFIG.push.immunity, fly: Math.min(stun, RIDE.fly) });
    this.hit(id);
    this.launch(id, vx, vz);
  }

  private loseWheel(ride: Ride, m: RideMotion & { by: string }) {
    const id = ride.driver, driver = this.state.players.get(id), speed = Math.hypot(m.vx, m.vz);
    Object.assign(ride, { loose: false, broken: true, driver: '' });
    m.spin = 9;
    if (this.state.limo.tow === ride.slot) this.freeLimo();
    if (!driver) return;
    driver.driving = false;
    this.throwPlayer(id, driver, m.vx / speed * RIDE.launch, m.vz / speed * RIDE.launch, RIDE.stun);
    this.notify(driver.slot, 'Кто-то открутил болты! Вернись к машине и прикрути колесо', false);
    const by = this.state.players.get(m.by);
    if (by) this.notify(by.slot, `Сработало! ${driver.name}: полёт без машины`, true);
  }

  /** Плохая новость: без камеры хозяин под капотом узнает её, только когда вылезет. */
  tell(slot: number, text: string, good = false) {
    if (this.unaware(slot)) this.pending.push({ slot, text });
    else this.notify(slot, text, good);
  }

  private unaware(slot: number) { return this.blind.has(slot) && this.garage(slot)?.camera !== 1; }

  pranked(slot: number, thief?: Player) {
    const victim = this.players().find((p) => p.slot === slot);
    if (victim) this.did(victim, 'suffer');
    if (thief) this.did(thief, 'prank');
    if (thief && slot === this.state.leader) {
      const paid = this.earn(thief, GAME.bounty.pay);
      this.notify(thief.slot, `Награда города за лидера: +$${paid}`, true);
    }
    const { pranks, window, duty } = GAME.patrol, garage = this.garage(slot), now = this.state.timeLeft;
    // timeLeft идёт назад, поэтому прошлое больше настоящего.
    const recent = [...(this.pranks.get(slot) ?? []).filter((t) => t - now <= window), now];
    this.pranks.set(slot, recent);
    if (!garage || recent.length < (garage.siren ? GAME.garage.siren : pranks)) return;
    this.pranks.delete(slot);
    garage.patrol = duty;
    for (const key of this.warned) if (key.startsWith(`${slot}:`)) this.warned.delete(key);
    this.notify(slot, `Приехал патруль: ${duty} с сервис под охраной`, true);
  }

  /** Патруль выводит чужих за ворота. Ни денег, ни репутации, ни добычи не отнимает. */
  private guard(garage: Garage) {
    const home = this.map.garages[garage.slot]!;
    for (const p of this.players()) {
      if (p.slot === garage.slot || rectDistance(p, home.floor) > 0) continue;
      for (const [id, q] of this.state.players) if (q === p) this.heists.cancel(id);
      Object.assign(p, place(home, 0, 6.8));
      const key = `${garage.slot}:${p.slot}`;
      if (!this.warned.has(key)) this.notify(p.slot, 'Патруль вывел тебя за ворота', false);
      this.warned.add(key);
    }
  }

  private reopen(garage: Garage) {
    Object.assign(garage, { closed: 0, cooldown: GAME.prank.closeCooldown });
    this.notify(garage.slot, 'Сервис снова открыт', true);
  }

  private poach(car: Car, thief: Player) {
    const spot = this.freeSpots(thief.slot, 'queue')[0];
    if (spot === undefined) return;
    const victim = car.owner;
    const [entry, ...way] = arrive(this.map, this.map.garages[thief.slot]!, spot);
    // Машина уезжает с карты и въезжает уже к новому сервису.
    this.routes.set(car.id, [...this.exit(car), { ...entry!, jump: true }, ...way]);
    Object.assign(car, {
      owner: thief.slot, place: 'queue', spot, parked: false,
      patience: Math.max(car.patience, GAME.prank.poachedPatience),
    });
    this.notify(thief.slot, 'Клиент едет к тебе', true);
    this.did(thief, 'poach');
    this.pranked(victim, thief);
    this.tell(victim, `${thief.name} переманил клиента`);
  }

  buy(id: string, raw: unknown) {
    const player = this.state.players.get(id);
    if (!player || !this.playing || player.stun > 0 || typeof raw !== 'number') return;
    if (atDump(player, this.map)) {
      const gadget = GADGETS[raw];
      if (!gadget || player.driving) return;
      if (this.held(id)) return this.notify(player.slot, 'Руки заняты. G: бросить предмет', false);
      Object.assign(this.addItem(gadget.kind, 0, -1), { place: 'held', holder: id });
      return;
    }
    const { market } = this.state, stuff = MARKET[raw];
    if (market.open && Math.hypot(player.x - market.x, player.z - market.z) <= GAME.market.reach) {
      if (!stuff || player.driving) return;
      if (this.held(id)) return this.notify(player.slot, 'Руки заняты. G: бросить предмет', false);
      if (this.charge(player, stuff.price)) Object.assign(this.addItem(stuff.kind, 0, -1), { place: 'held', holder: id });
      return;
    }
    const job = GOODS[raw], camera = job?.id === 'camera';
    if (!job || !atShop(player, this.map)) return;
    const ride = this.state.rides.get(String(player.slot));
    if (job.id === 'nitro' || job.id === 'bolts') {
      if (!ride) return;
      if (job.id === 'nitro' ? ride.nitro >= 0 : ride.bolts) return this.notify(player.slot, 'Уже стоит на твоей машине', false);
      if (!this.charge(player, priceOf(raw, this.state.length))) return;
      if (job.id === 'nitro') ride.nitro = 1; else ride.bolts = true;
      this.notify(player.slot, job.id === 'nitro' ? 'Нитро стоит! Shift за рулём' : `Болты усилены: откручивать в ${RIDE.boltsFactor} раза дольше`, true);
      return;
    }
    if (job.id !== 'part' && !camera) return this.upgrade(player, raw);
    if (this.held(id)) return this.notify(player.slot, 'Руки заняты. G: бросить предмет', false);
    if (camera && this.garage(player.slot)?.camera) return this.notify(player.slot, 'Камера у тебя уже есть', false);
    if (!this.charge(player, job.price)) return;
    Object.assign(this.addItem(job.id, job.job, -1), { place: 'held', holder: id });
  }

  /** Платит из кармана, а чего не хватило, снимает с карты банка. */
  private charge(player: Player, price: number): boolean {
    if (player.money + player.bank < price) { this.notify(player.slot, `Не хватает денег: нужно $${price}`, false); return false; }
    const cash = Math.min(player.money, price);
    player.money -= cash;
    player.bank -= price - cash;
    return true;
  }

  /** Прокачка: инструмент, личная машина и сервис. */
  private upgrade(player: Player, index: number) {
    const good = GOODS[index]!, { length } = this.state, ride = this.state.rides.get(String(player.slot)), garage = this.garage(player.slot);
    if (!ride || !garage) return;
    const no = (text: string) => this.notify(player.slot, text, false), yes = (text: string) => this.notify(player.slot, text, true);
    if (good.id === 'tool') {
      const own = this.items().filter((i) => i.kind === 'tool' && i.job === good.job && i.owner === player.slot).sort((a, b) => b.level - a.level);
      const [tool] = own, name = JOBS[good.job]!.toolName;
      if (!tool || tool.level >= GAME.tools.max) return no(own.length ? `Лучше уже некуда: ${name}` : `Сначала верни себе ${name}`);
      if (!this.charge(player, priceOf(index, length, tool.level))) return;
      tool.level++;
      return yes(`Уровень ${tool.level}: ${name} чинит на ${(tool.level - 1) * GAME.tools.boost * 100}% быстрее`);
    }
    const weapon = WEAPONS.find((w) => w === good.id);
    if (weapon) {
      if (ride.weapon === weapon) return no('Уже стоит на твоей машине');
      if (!this.charge(player, priceOf(index, length))) return;
      Object.assign(ride, { weapon, reload: 0 });
      return yes(`На машине ${good.name}. За рулём: ЛКМ или R`);
    }
    const key = good.id as 'motor' | 'armor' | 'tires' | 'bays' | 'queue' | 'sign' | 'siren' | 'generator' | 'vault';
    const has = key === 'bays' || key === 'queue' ? garage[key] > GAME.garage[key] : key === 'motor' || key === 'armor' || key === 'tires' ? ride[key] : garage[key];
    if (has) return no('Это у тебя уже есть');
    if (!this.charge(player, priceOf(index, length))) return;
    if (key === 'bays' || key === 'queue') garage[key]++;
    else if (key === 'motor' || key === 'armor' || key === 'tires') ride[key] = true;
    else garage[key] = true;
    if (key === 'generator') garage.dark = 0;
    yes(`Куплено: ${good.name}`);
  }

  drop(id: string) {
    const item = this.held(id), player = this.state.players.get(id);
    if (item && player) Object.assign(item, { place: 'ground', holder: '', x: player.x, z: player.z });
  }

  /** Толчок: предмет падает там, где игрок стоял. */
  hit(id: string, spill = true) {
    this.holding.delete(id);
    this.heists.cancel(id);
    this.drop(id);
    const player = this.state.players.get(id), { drop, min } = GAME.purse;
    if (!player || !spill || !this.playing) return;
    const cash = Math.floor(player.money * drop);
    if (cash < min) return;
    player.money -= cash;
    Object.assign(this.addItem('cash', 0, -1), { place: 'ground', cash, x: player.x, z: player.z });
    this.notify(player.slot, `Из кармана высыпалось $${cash}. Подбери, пока не унесли!`, false);
  }

  /** Деньги с земли подбирает первый, кто на них наступит. */
  private gather() {
    for (const item of this.items()) {
      if (item.kind !== 'cash' || item.place !== 'ground') continue;
      const p = this.players().find((p) => !p.driving && p.stun === 0 && p.fly === 0 && Math.hypot(p.x - item.x, p.z - item.z) < GAME.purse.reach);
      if (!p) continue;
      p.money += item.cash;
      this.notify(p.slot, `Подобрал $${item.cash}`, true);
      this.state.items.delete(item.id);
    }
  }

  leave(id: string) {
    const player = this.state.players.get(id);
    if (!player) return;
    this.hit(id, false);
    if (this.state.leader === player.slot) this.state.leader = -1;
    this.state.garages.delete(String(player.slot));
    if (this.state.limo.tow === player.slot) this.freeLimo();
    for (const m of this.state.machines) if (m.rig === player.slot) m.rig = -1;
    for (const h of [...this.state.hazards.values()]) if (h.slot === player.slot) this.state.hazards.delete(h.id);
    this.state.rides.delete(String(player.slot));
    this.rideMotion.delete(player.slot);
    for (const item of this.items()) if (item.owner === player.slot) this.state.items.delete(item.id);
    for (const car of this.cars()) if (car.owner === player.slot) this.sendAway(car);
  }

  /** Что сделает клавиша прямо сейчас. */
  action(key: ActionKey, id: string, player: Player) {
    const world = { cars: this.cars(), items: this.items(), garages: [...this.state.garages.values()], rides: [...this.state.rides.values()], hazards: [...this.state.hazards.values()], limo: this.state.limo, machines: [...this.state.machines] };
    return findAction(key, player, this.held(id), world, this.map);
  }

  tick(dt: number) {
    // Машины доезжают и после конца раунда.
    for (const car of this.cars()) this.drive(car, dt);
    this.blind = new Set(this.players().filter(isBlind).map((p) => p.slot));
    for (const p of this.players()) Object.assign(p, { working: false, act: '', hold: 0 });
    if (!this.playing) return;

    this.pending = this.pending.filter(({ slot, text }) => {
      if (this.unaware(slot)) return true;
      this.notify(slot, text, false);
      return false;
    });
    this.signs(dt);
    this.city.tick(dt);
    this.limoClock(dt);
    this.heists.tick(dt);
    this.gather();
    const repaired = this.work(dt);
    this.wait(dt, repaired);
    this.fillBays();
    this.spawn(dt);
    this.decayIn -= dt;
    if (this.decayIn <= 0) {
      this.decayIn += GAME.rating.decayEvery;
      for (const p of this.players()) if (p.rating > GAME.rating.start) p.rating--;
    }
    this.state.timeLeft = Math.max(0, this.state.timeLeft - dt);
    if (this.state.timeLeft === 0) {
      for (const id of this.state.players.keys()) this.heists.cancel(id);
      this.state.phase = 'results';
      this.holding.clear();
      const sum = (p: Player) => wealth(p, this.garage(p.slot)), titles = this.titles();
      for (const [id, p] of [...this.state.players].sort(([, a], [, b]) => sum(b) - sum(a))) {
        const result = new Result();
        Object.assign(result, { id, name: p.name, slot: p.slot, money: sum(p), title: titles.get(id) ?? 'Честный труженик' });
        this.state.results.push(result);
      }
    }
  }

  /** Каждому не больше одного звания, каждое звание одному. */
  private titles() {
    const given = new Map<string, string>();
    for (const [kind, title] of TITLES) {
      const [best] = [...this.stats].map(([id, s]) => ({ id, count: s.get(kind) ?? 0 })).filter((s) => s.count > 0 && !given.has(s.id)).sort((a, b) => b.count - a.count);
      if (best) given.set(best.id, title);
    }
    return given;
  }

  private signs(dt: number) {
    for (const g of this.state.garages.values()) {
      for (const key of ['safeGuard', 'fuseGuard', 'skunk', 'skunkGuard'] as const) g[key] = Math.max(0, g[key] - dt);
      if (g.dark > 0 && (g.dark = Math.max(0, g.dark - dt)) === 0) g.fuseGuard = GAME.blackout.guard;
      g.alarm = Math.max(0, g.alarm - dt);
      g.cooldown = Math.max(0, g.cooldown - dt);
      g.ratsGuard = Math.max(0, g.ratsGuard - dt);
      if (g.patrol > 0) { g.patrol = Math.max(0, g.patrol - dt); this.guard(g); }
      if (g.closed > 0 && (g.closed = Math.max(0, g.closed - dt)) === 0) this.reopen(g);
    }
  }

  /** Продвигает всё, что игроки удерживают. Возвращает машины, которые сейчас чинят. */
  private work(dt: number): Set<string> {
    const repaired = new Set<string>();
    for (const [id, hold] of this.holding) {
      const player = this.state.players.get(id);
      if (!player || player.stun > 0 || hold.done || player.heist >= 0) continue;
      const action = this.action(hold.key, id, player);
      if (!action || action.seconds === 0) { hold.target = ''; continue; }
      const target = `${action.type}:${action.item?.id ?? ''}:${action.car?.id ?? ''}:${action.victim ?? ''}:${action.hazard?.id ?? ''}`;
      if (hold.target !== target) Object.assign(hold, { target, time: 0 });
      player.working = true;
      player.act = action.type;
      if (player.speed === 0 && !player.driving && action.at !== player) player.angle = Math.atan2(action.at.x - player.x, action.at.z - player.z);
      if (action.victim !== undefined) this.alarm(action);

      if (action.type === 'repair') {
        const car = this.state.cars.get(action.car!.id)!;
        repaired.add(car.id);
        if (car.bomb >= 0 && (hold.time += dt) >= GAME.cracker.fuse) { this.explode(id, player, car); continue; }
        car.progress = Math.min(1, car.progress + dt / action.seconds);
        if (car.progress === 1) this.finish(player, car);
        continue;
      }
      if (action.type === 'service') {
        const { limo } = this.state;
        limo.progress = Math.min(1, limo.progress + dt / action.seconds);
        if (limo.progress === 1) { this.winLimo(player); hold.done = true; }
        continue;
      }
      if (action.type === 'fix') {
        const item = this.state.items.get(action.item!.id)!;
        item.fix = Math.min(1, item.fix + dt / action.seconds);
        if (item.fix < 1) continue;
      } else {
        hold.time += dt;
        player.hold = Math.min(1, hold.time / action.seconds);
        if (player.hold < 1) continue;
      }
      this.perform(id, player, action);
      hold.done = true;
    }
    return repaired;
  }

  /** Петарда под капотом: ремонт с начала, механик на земле. */
  private explode(id: string, player: Player, car: Car) {
    const by = this.players().find((p) => p.slot === car.bomb), dx = player.x - car.x, dz = player.z - car.z, far = Math.hypot(dx, dz) || 1;
    Object.assign(car, { bomb: -1, progress: 0 });
    this.throwPlayer(id, player, dx / far * 14, dz / far * 14, GAME.cracker.stun);
    this.notify(player.slot, 'БАБАХ! Под капотом была петарда. Проверяй машины: F', false);
    if (!by) return;
    this.notify(by.slot, `БАБАХ! ${player.name} в саже`, true);
    this.pranked(player.slot, by);
  }

  /** Тревога от взлома: там действие идёт без удержания клавиши. */
  alarmFor(victim: number, type: Action['type']) { this.alarm({ type, victim, seconds: 1, at: this.map.garages[victim]!.safe }); }

  private alarm(action: Action) {
    const garage = this.garage(action.victim!);
    if (!garage || this.unaware(garage.slot)) return;
    // Болты откручивают тихо: выдаёт только камера, и только если машина стоит у сервиса.
    if (action.type === 'loosen' && (garage.camera !== 1 || rectDistance(action.at, this.map.garages[garage.slot]!.floor) > 10)) return;
    // Одно сообщение на попытку, а не на каждый тик.
    const source = this.blind.has(garage.slot) || action.type === 'loosen' ? 'Камера: ' : '';
    if (garage.alarm === 0) this.notify(garage.slot, source + ALARMS[action.type]!(JOBS[action.item?.job ?? 0]!.toolName), false);
    garage.alarm = 1.5;
  }

  private finish(player: Player, car: Car) {
    if (this.fakes.has(car.id)) {
      const by = this.players().find((p) => p.slot === this.fakes.get(car.id));
      this.notify(player.slot, 'Это был розыгрыш: платить некому', false);
      if (by) { this.notify(by.slot, `Розыгрыш удался: ${player.name} чинит даром`, true); this.pranked(player.slot, by); }
      return this.sendAway(car);
    }
    const night = isNight(this.state) ? GAME.day.pay : 1, garage = this.garage(player.slot)!;
    const gain = car.painted ? 0 : car.premium ? GAME.rating.premium : GAME.rating.repair;
    const paid = this.earn(player, JOBS[car.job]!.pay * night * (car.vip ? GAME.vip.times : 1) * (car.painted ? GAME.spray.pay : 1));
    player.rating = Math.min(GAME.rating.max, player.rating + gain);
    this.notify(player.slot, `+$${paid}${gain ? `, репутация +${gain}` : '. Клиент злится из-за граффити'}`, true);
    this.earned.set(player.slot, (this.earned.get(player.slot) ?? 0) + paid);
    garage.heat = Math.min(GAME.heat.max, Math.floor(this.earned.get(player.slot)! / (GAME.heat.every * this.state.length / GAME.roundSeconds)));
    this.did(player, 'repair');
    if (car.premium) this.did(player, 'premium');
    if (car.next >= 0) {
      // Первая поломка оплачена, но машина занимает бокс, пока не готова вторая.
      Object.assign(car, { job: car.next, next: -1, progress: 0, premium: false });
      this.notify(player.slot, `Нашлась вторая поломка. Нужен ${JOBS[car.job]!.toolName}`, false);
      return;
    }
    this.sendAway(car);
  }

  private wait(dt: number, repaired: Set<string>) {
    for (const car of this.cars()) {
      if (car.place === 'leaving' || !car.parked || repaired.has(car.id)) continue;
      car.patience = Math.max(0, car.patience - dt);
      if (car.patience > 0) continue;
      if (car.owner < 0) { this.sendAway(car); continue; }
      const owner = this.players().find((p) => p.slot === car.owner);
      if (this.fakes.has(car.id)) { this.sendAway(car); continue; }
      if (owner) owner.rating = Math.max(0, owner.rating - GAME.rating.lost);
      this.notify(car.owner, `Клиент не дождался, репутация −${GAME.rating.lost}`, false);
      this.sendAway(car);
    }
  }

  private sendAway(car: Car) {
    if (car.place === 'leaving') return;
    this.routes.set(car.id, this.exit(car));
    car.place = 'leaving';
    car.parked = false;
  }

  private exit(car: Car): Waypoint[] {
    if (car.owner < 0) return [...(this.routes.get(car.id) ?? []), ...this.city.vipExit(car)];
    const garage = this.map.garages[car.owner]!;
    const way = car.place === 'bay' ? leaveBay(this.map, garage, car.spot) : leaveQueue(this.map, garage, garage.queue[car.spot]!);
    // Ещё не доехавшая машина сначала доезжает до места, иначе срезала бы сквозь стены.
    return [...(this.routes.get(car.id) ?? []), ...way];
  }

  private freeSpots(owner: number, place: string) {
    const used = this.cars().filter((c) => c.owner === owner && c.place === place).map((c) => c.spot);
    const garage = this.garage(owner), size = place === 'bay' ? garage?.bays ?? GAME.garage.bays : garage?.queue ?? GAME.garage.queue;
    return Array.from({ length: size }, (_, i) => i).filter((s) => !used.includes(s));
  }

  private fillBays() {
    for (const p of this.players()) for (const spot of this.freeSpots(p.slot, 'bay')) {
      // Map хранит порядок появления, поэтому первым заезжает тот, кто раньше приехал.
      const car = this.cars().find((c) => c.owner === p.slot && c.place === 'queue' && c.parked);
      if (!car) break;
      Object.assign(car, { place: 'bay', spot, parked: false });
      this.routes.set(car.id, enterBay(this.map.garages[p.slot]!, spot));
    }
  }

  private spawn(dt: number) {
    this.spawnIn -= dt;
    if (this.spawnIn > 0) return;
    // В одиночку клиентов столько же, сколько вдвоём, иначе проверять игру скучно.
    this.spawnIn += GAME.spawnBase / Math.max(2, this.state.players.size);
    const options = this.players().filter((p) => p.connected && !this.garage(p.slot)?.closed && !this.garage(p.slot)?.skunk).flatMap((p) => {
      const free = this.freeSpots(p.slot, 'queue');
      return free.length ? [{ slot: p.slot, spot: free[0]!, weight: appeal(p.rating, (this.garage(p.slot)?.queue ?? GAME.garage.queue) - free.length, [...this.state.hazards.values()].some((h) => h.kind === 'rats' && h.slot === p.slot), this.garage(p.slot)?.sign) }] : [];
    });
    let roll = this.random() * options.reduce((sum, o) => sum + o.weight, 0);
    const pick = options.find((o) => (roll -= o.weight) < 0) ?? options.at(-1);
    if (!pick) return;
    const car = this.newClient(pick.slot, pick.spot, Math.floor(this.random() * JOBS.length));
    if (this.random() >= (this.garage(pick.slot)?.heat ?? 0) * GAME.heat.double) return;
    car.next = (car.job + 1 + Math.floor(this.random() * 2)) % JOBS.length;
  }

  private newClient(owner: number, spot: number, job: number) {
    const route = arrive(this.map, this.map.garages[owner]!, spot), from = route.shift()!;
    const car = new Car();
    Object.assign(car, {
      owner, spot, job, model: Math.floor(this.random() * 3),
      x: from.x, z: from.z, angle: Math.atan2(-from.x, -from.z), patience: GAME.patience - (this.garage(owner)?.heat ?? 0) * GAME.heat.patience,
    });
    this.addCar(car, route);
    return car;
  }

  private drive(car: Car, dt: number) {
    const route = this.routes.get(car.id);
    if (!route) return;
    let left = GAME.car.speed * dt;
    while (left > 0 && route[0]) {
      if (route[0].jump) { Object.assign(car, { x: route[0].x, z: route[0].z }); route.shift(); continue; }
      const next = route[0], dx = next.x - car.x, dz = next.z - car.z, dist = Math.hypot(dx, dz);
      if (dist > 0.01) car.angle = Math.atan2(dx, dz) + (next.reverse ? Math.PI : 0);
      const step = Math.min(left, dist);
      if (dist > 0) { car.x += (dx / dist) * step; car.z += (dz / dist) * step; }
      left -= step;
      if (step === dist) route.shift();
    }
    if (route.length) return;
    this.routes.delete(car.id);
    if (car.place === 'leaving') { this.state.cars.delete(car.id); this.fakes.delete(car.id); }
    else car.parked = true;
  }
}
