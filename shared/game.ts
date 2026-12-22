import type { MapDef, Point, Rect } from './map-types.ts';
import { place, toLocal } from './map.ts';
import { RIDE, gapTo } from './ride.ts';

/** Баланс: доллары, секунды, метры. */
export const GAME = {
  roundSeconds: 600,
  /** Клиент появляется каждые spawnBase / число игроков секунд. */
  spawnBase: 32,
  firstSpawn: 2,
  patience: 60,
  rating: { start: 50, max: 100, repair: 4, premium: 15, lost: 10, decayEvery: 6 },
  /** Штраф к привлекательности за каждую машину в очереди. */
  queuePenalty: 10,
  reach: { car: 1.3, tool: 1.9, ground: 1.6, shop: 2.5, sign: 1.6, dump: 1.5, camera: 1.7 },
  /** Секунды удержания и длительность подлянок. */
  prank: {
    steal: 1, break: 3, fix: 10, poach: 3, close: 2, open: 1, replace: 1.5,
    closedFor: 30, closeCooldown: 45,
    /** Переманенный клиент готов ждать хотя бы столько. */
    poachedPatience: 40,
  },
  /** state: 0 не куплена, 1 работает, 2 отключена соперником. */
  camera: { price: 40, mount: 2, unplug: 2, plug: 1 },
  /** Столько удачных подлянок за window секунд вызывают патруль на duty секунд. */
  patrol: { pranks: 3, window: 90, duty: 30 },
  /** Крысы отнимают привлекательность, замок добавляет секунды к краже и поломке. */
  rats: { appeal: 20, guard: 45 },
  lock: { delay: 5 },
  puddle: { radius: 1.1, uses: 3, limit: 3, ahead: 2, stun: 2 },
  trap: { radius: 0.7, limit: 2, stun: 2, sight: 4 },
  gadget: { puddle: 1, rats: 1, lock: 2, trap: 2, clean: 3, disarm: 2, chase: 5 },
  upgrades: { nitro: 100, bolts: 60 },
  /** Золотой лимузин: секунды до появления, сколько ждёт, награда за каждый следующий. */
  limo: {
    first: 75, pause: 85, warn: 15, stay: 90, last: 45,
    pay: [300, 400, 500, 600], rating: 10,
    hook: 0.8, unhook: 1.5, repair: 10, reach: 1.6, hookReach: 2.6,
    /** Насколько близко к сервису его нужно притащить. */
    yard: 7.5,
  },
  /**
   * Автомат: 70% ставок проигрывают, в среднем возвращается 94%. Проверяет test/casino.test.ts.
   * Самый большой выигрыш, 50 × 5 = $250, меньше цены всего магазина: одним спином игру не решить.
   */
  casino: {
    min: 10, max: 50, step: 5, stake: 20, spin: 2, rig: 2, reach: 1.3,
    /** По номерам барабанов: ключ, колесо, лимузин. */
    prizes: [{ times: 2, chance: 0.12 }, { times: 3, chance: 0.1 }, { times: 5, chance: 0.08 }],
  },
  /** Во столько раз быстрее ремонт, когда на стойке лежит второй такой же инструмент. */
  spareBoost: 1.25,
  car: { speed: 9, w: 1.7, d: 3.8 },
} as const;

/** Дальше этого расстояния пешего соперника не видно ни на экране, ни на миникарте. */
export const SIGHT = 9;

export const JOBS = [
  { name: 'Масло', tool: 'wrench', toolName: 'ключ', part: 'oil', partName: 'золотое масло', seconds: 5, pay: 80, price: 20 },
  { name: 'Колесо', tool: 'jack', toolName: 'домкрат', part: 'wheel', partName: 'спортивное колесо', seconds: 8, pay: 120, price: 30 },
  { name: 'Двигатель', tool: 'scanner', toolName: 'сканер', part: 'engine', partName: 'форсированный мотор', seconds: 14, pay: 220, price: 50 },
] as const;

/** Свалка: предметы для подлянок и защиты, бесплатно. */
export const GADGETS = [
  { kind: 'puddle', name: 'канистра масла' },
  { kind: 'rats', name: 'крысы' },
  { kind: 'lock', name: 'замок' },
  { kind: 'trap', name: 'капкан' },
] as const;
/** Магазин: детали, затем камера и улучшения машины. Порядок совпадает с клавишами 1–6. */
export const GOODS = [
  ...JOBS.map((job, i) => ({ id: 'part', job: i, name: job.partName as string, price: job.price as number })),
  { id: 'camera', job: 0, name: 'камера', price: GAME.camera.price },
  { id: 'nitro', job: 0, name: 'нитро', price: GAME.upgrades.nitro },
  { id: 'bolts', job: 0, name: 'усиленные болты', price: GAME.upgrades.bolts },
] as const;

export interface CarView {
  id: string; owner: number; job: number; place: string; spot: number; parked: boolean;
  x: number; z: number; angle: number; patience: number; progress: number; premium: boolean;
}
export interface ItemView {
  id: string;
  /** 'tool', 'part', 'camera' или предмет со свалки. */
  kind: string;
  job: number;
  /** Номер сервиса владельца, у деталей -1. */
  owner: number;
  /** 'rack', 'held' или 'ground'. */
  place: string;
  holder: string;
  x: number; z: number;
  broken: boolean;
  /** Починка сломанного инструмента, 0–1. */
  fix: number;
}
export interface GarageView { slot: number; closed: number; cooldown: number; camera: number; patrol: number; lock: boolean; ratsGuard: number }
/** Лужа, капкан или крысы. slot: автор лужи и капкана, у крыс пострадавший сервис. */
export interface HazardView { id: string; kind: string; slot: number; x: number; z: number; uses: number }
export interface LimoView {
  /** 'wait' или 'live'. */
  phase: string;
  x: number; z: number; angle: number;
  /** Чей сервис тащит, -1: никто. */
  tow: number;
  progress: number;
}
export interface RideView {
  slot: number; x: number; z: number; angle: number;
  /** Кто за рулём: sessionId или пусто. */
  driver: string;
  /** Болты откручены: на скорости колесо отвалится. */
  loose: boolean;
  broken: boolean;
  /** Усиленные болты. */
  bolts: boolean;
  /** Через сколько секунд болты снова можно открутить. */
  guard: number;
}
export interface MachineView {
  /** Кто подкрутил автомат, -1: никто. */
  rig: number;
}
export interface Actor extends Point { slot: number; driving: boolean; money: number; stake: number }
export interface World { cars: CarView[]; items: ItemView[]; garages: GarageView[]; rides: RideView[]; hazards: HazardView[]; limo: LimoView; machines: MachineView[] }
/** E: основное действие. F: сломать чужой инструмент. */
export type ActionKey = 'e' | 'f';

export interface Action {
  type: 'pick' | 'putBack' | 'install' | 'repair' | 'fix' | 'replace' | 'steal' | 'break' | 'poach' | 'close' | 'open' | 'mount' | 'unplug' | 'plug'
    | 'enter' | 'exit' | 'loosen' | 'check' | 'rebolt'
    | 'pour' | 'rats' | 'lock' | 'trap' | 'clean' | 'disarm' | 'chase' | 'hook' | 'unhook' | 'service' | 'spin' | 'rig';
  /** Сколько удерживать клавишу. 0: срабатывает сразу. */
  seconds: number;
  /** Над чем рисовать подсказку. */
  at: Point;
  /** Чей сервис страдает. Есть только у подлянок. */
  victim?: number;
  item?: ItemView; car?: CarView; job?: number; ride?: RideView; hazard?: HazardView;
  /** Номер автомата в казино. */
  machine?: number;
}

/** Ключ нельзя украсть или сломать, чтобы заработать можно было всегда. */
export const isSafeTool = (i: ItemView) => i.kind === 'tool' && i.job === 0;

export const rectDistance = (p: Point, r: Rect) => {
  const { x, z } = toLocal(p, r);
  return Math.hypot(Math.max(0, Math.abs(x) - r.w / 2), Math.max(0, Math.abs(z) - r.d / 2));
};
export const carRect = (c: Point & { angle: number }): Rect => ({ x: c.x, z: c.z, w: GAME.car.w, d: GAME.car.d, turn: c.angle });
export const rackSpot = (map: MapDef, owner: number, job: number): Point => place(map.garages[owner]!, -7, job - 2);
export const atShop = (p: Point, map: MapDef) => rectDistance(p, map.shop.building) <= GAME.reach.shop;

export const atDump = (p: Point, map: MapDef) => map.dumps.some((d) => rectDistance(p, d) <= GAME.reach.dump);
/** Лимузин стоит у этого сервиса. */
export const inYard = (limo: Point, map: MapDef, slot: number) => rectDistance(limo, map.garages[slot]!.floor) <= GAME.limo.yard;
export const limoShape = (l: LimoView) => ({ x: l.x, z: l.z, angle: l.angle, axle: 1.9 });

/** Табличка «Открыто/Закрыто» на стене у входа. */
export const signPoint = (map: MapDef, slot: number): Point => place(map.garages[slot]!, 3.6, 5.5);
/** Место камеры у задней стены сервиса. */
export const cameraPoint = (map: MapDef, slot: number): Point => place(map.garages[slot]!, 0, -4.3);
/** Кто чинит машину или играет в казино, тот не видит соперников. */
export const isBlind = (p: { act: string }) => p.act === 'repair' || p.act === 'spin';
/** Автомат, у которого стоит игрок, или -1. */
export const atMachine = (p: Point, map: MapDef) => map.machines.findIndex((m) => rectDistance(p, m) <= GAME.casino.reach);
const away = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z);

/** Что сделает клавиша прямо сейчас. Сервер выполняет, клиент по ней же рисует подсказку. */
export function findAction(key: ActionKey, p: Actor, held: ItemView | undefined, { cars, items, garages, rides, hazards, limo, machines }: World, map: MapDef): Action | null {
  const { reach, prank, camera, gadget } = GAME;
  // Расстояние делится на дальность, чтобы честно сравнивать машину, предмет и табличку.
  const found: { score: number; action: Action }[] = [];
  const add = (distance: number, limit: number, action: Action) => {
    if (distance <= limit) found.push({ score: distance / limit, action });
  };
  const live = limo.phase === 'live', limoGap = live ? gapTo(p, limoShape(limo)) : Infinity;
  if (p.driving) {
    if (key === 'f') return held?.kind === 'puddle' ? { type: 'pour', seconds: 0, at: p, item: held } : null;
    // Свой лимузин уже дома: E высаживает, чтобы его чинить, а не цепляет снова.
    if (limo.tow < 0 && limoGap <= GAME.limo.hookReach && !inYard(limo, map, p.slot)) return { type: 'hook', seconds: GAME.limo.hook, at: limo };
    return { type: 'exit', seconds: 0, at: p };
  }
  if (key === 'e' && live && limo.tow >= 0 && limo.tow !== p.slot) add(limoGap, GAME.limo.reach, { type: 'unhook', seconds: GAME.limo.unhook, at: limo });
  if (key === 'e' && live && limo.tow < 0 && inYard(limo, map, p.slot)) add(limoGap, GAME.limo.reach, { type: 'service', seconds: GAME.limo.repair, at: limo });
  const machine = atMachine(p, map);
  if (machine >= 0 && machines[machine]) {
    const at = map.machines[machine]!, gap = rectDistance(p, at), { casino } = GAME;
    // Без денег клавиша срабатывает сразу: сервер ответит, сколько не хватает.
    if (key === 'e') add(gap, casino.reach, { type: 'spin', seconds: p.money < p.stake ? 0 : casino.spin, at, machine });
    // Чужую подкрутку можно перебить своей. Иначе пропавшая подсказка выдавала бы подкрученный автомат.
    else if (!held && machines[machine].rig !== p.slot) add(gap, casino.reach, { type: 'rig', seconds: casino.rig, at, machine });
  }
  const toCar = (c: CarView) => rectDistance(p, carRect(c));

  for (const ride of rides) {
    if (ride.driver) continue;
    const d = gapTo(p, ride);
    const mine = ride.slot === p.slot, near = (a: Action) => add(d, RIDE.enter, a);
    if (mine && key === 'e') near(ride.broken ? { type: 'rebolt', seconds: RIDE.rebolt, at: ride, ride } : { type: 'enter', seconds: 0, at: ride, ride });
    if (key !== 'f' || held || ride.broken) continue;
    if (mine) near({ type: 'check', seconds: RIDE.check, at: ride, ride });
    else if (!ride.loose && ride.guard === 0) near({ type: 'loosen', seconds: RIDE.loosen * (ride.bolts ? RIDE.boltsFactor : 1), at: ride, ride, victim: ride.slot });
  }
  if (held && key === 'e') {
    if (held.kind === 'camera') {
      const at = cameraPoint(map, p.slot);
      if (garages.find((g) => g.slot === p.slot)?.camera === 0) add(away(p, at), reach.camera, { type: 'mount', seconds: camera.mount, at, item: held });
    }
    const inside = garages.find((g) => rectDistance(p, map.garages[g.slot]!.floor) === 0);
    if (held.kind === 'rats' && inside && inside.slot !== p.slot && inside.ratsGuard === 0 && !hazards.some((h) => h.kind === 'rats' && h.slot === inside.slot))
      add(0, 1, { type: 'rats', seconds: gadget.rats, at: p, item: held, victim: inside.slot });
    if (held.kind === 'lock' && !garages.find((g) => g.slot === p.slot)?.lock) {
      const at = rackSpot(map, p.slot, 1);
      add(away(p, at), reach.tool + 1, { type: 'lock', seconds: gadget.lock, at, item: held });
    }
    if (held.kind === 'puddle') add(0.9, 1, { type: 'pour', seconds: gadget.puddle, at: p, item: held });
    if (held.kind === 'trap') add(0.9, 1, { type: 'trap', seconds: gadget.trap, at: p, item: held });
    for (const car of cars) {
      if (car.owner !== p.slot || car.place !== 'bay' || !car.parked || car.job !== held.job) continue;
      if (held.kind === 'tool') {
        const spare = items.some((i) => i.id !== held.id && i.kind === 'tool' && i.job === held.job
          && i.owner === p.slot && i.place === 'rack' && !i.broken);
        add(toCar(car), reach.car, { type: 'repair', seconds: JOBS[car.job]!.seconds / (spare ? GAME.spareBoost : 1), at: car, item: held, car });
      } else if (held.kind === 'part' && !car.premium && car.progress === 0) add(toCar(car), reach.car, { type: 'install', seconds: 0, at: car, item: held, car });
    }
    if (!found.length && held.kind === 'tool') {
      const spot = rackSpot(map, p.slot, held.job);
      add(away(p, spot), reach.tool + 1, { type: 'putBack', seconds: 0, at: spot, item: held });
    }
  } else if (!held) {
    for (const item of items) {
      if (item.place === 'held') continue;
      const d = away(p, item), foreign = item.kind === 'tool' && item.owner !== p.slot;
      if (item.place === 'rack' && foreign) {
        if (item.broken || isSafeTool(item)) continue;
        add(d, reach.tool, { type: key === 'e' ? 'steal' : 'break', seconds: (key === 'e' ? prank.steal : prank.break) + (garages.find((g) => g.slot === item.owner)?.lock ? GAME.lock.delay : 0), at: item, item, victim: item.owner });
      } else if (key === 'e') {
        if (item.broken) add(d, reach.tool, { type: 'fix', seconds: prank.fix, at: item, item });
        // На земле инструмент ничей: кто поднял, тот и забрал.
        else if (!foreign || !isSafeTool(item)) add(d, item.place === 'rack' ? reach.tool : reach.ground, { type: 'pick', seconds: 0, at: item, item });
      }
    }
    if (key === 'e') for (const h of hazards) {
      const act = h.kind === 'puddle' ? 'clean' : h.kind === 'rats' ? 'chase' : 'disarm';
      // Чужих крыс прогонять незачем, свой капкан снимать тоже.
      if ((act === 'chase') !== (h.slot === p.slot) && act !== 'clean') continue;
      add(away(p, h), 2, { type: act, seconds: gadget[act], at: h, hazard: h });
    }
    if (key === 'e') {
      const room = cars.filter((c) => c.owner === p.slot && c.place === 'queue').length < 3;
      if (room) for (const car of cars) {
        if (car.owner === p.slot || car.place === 'leaving' || !car.parked || car.progress > 0 || car.premium) continue;
        add(toCar(car), reach.car, { type: 'poach', seconds: prank.poach, at: car, car, victim: car.owner });
      }
      for (const g of garages) {
        const spot = cameraPoint(map, g.slot);
        if (g.slot === p.slot && g.camera === 2) add(away(p, spot), reach.camera, { type: 'plug', seconds: camera.plug, at: spot });
        if (g.slot !== p.slot && g.camera === 1) add(away(p, spot), reach.camera, { type: 'unplug', seconds: camera.unplug, at: spot, victim: g.slot });
        const at = signPoint(map, g.slot), mine = g.slot === p.slot;
        if (mine && g.closed > 0) add(away(p, at), reach.sign, { type: 'open', seconds: prank.open, at });
        if (!mine && g.closed === 0 && g.cooldown === 0) add(away(p, at), reach.sign, { type: 'close', seconds: prank.close, at, victim: g.slot });
      }
      const lost = JOBS.findIndex((_, job) => !items.some((i) => i.kind === 'tool' && i.job === job && i.owner === p.slot && i.place !== 'ground'));
      if (lost >= 0) for (const dump of map.dumps) add(rectDistance(p, dump), reach.dump, { type: 'replace', seconds: prank.replace, at: dump, job: lost });
    }
  }
  // Пока у сервиса дежурит патруль, вредить там нельзя.
  const guarded = (a: Action) => a.victim !== undefined && garages.some((g) => g.slot === a.victim && g.patrol > 0);
  return found.filter((f) => !guarded(f.action)).sort((a, b) => a.score - b.score)[0]?.action ?? null;
}

/** Больше значение, чаще едут клиенты. */
export const appeal = (rating: number, queued: number, rats = false) => Math.max(1, rating - GAME.queuePenalty * queued - (rats ? GAME.rats.appeal : 0));
