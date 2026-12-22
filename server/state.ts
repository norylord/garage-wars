import { schema, t, type SchemaType } from '@colyseus/schema';
import { GAME } from '../shared/game.ts';

export const Player = schema({
  name: t.string().default(''),
  /** Номер сервиса на карте, 0–3. */
  slot: t.number().default(0),
  connected: t.boolean().default(true),
  x: t.number().default(0),
  z: t.number().default(0),
  angle: t.number().default(0),
  speed: t.number().default(0),
  stun: t.number().default(0),
  immunity: t.number().default(0),
  pushTime: t.number().default(0),
  /** Наличные в кармане: часть высыпается при падении. */
  money: t.number().default(0),
  bank: t.number().default(0),
  bot: t.boolean().default(false),
  /** Ставка в казино, выбранная ползунком. */
  stake: t.number().default(GAME.casino.stake),
  rating: t.number().default(0),
  working: t.boolean().default(false),
  /** Что игрок сейчас удерживает и насколько это готово, 0–1. */
  act: t.string().default(''),
  hold: t.number().default(0),
  driving: t.boolean().default(false),
  /** Сколько секунд ещё летит после аварии. */
  fly: t.number().default(0),
  /** Чей сейф вскрывает, -1: ничей. Ступень, номер проверки, зона на шкале 0–1, секунды прохода стрелки, добыча. */
  heist: t.number().default(-1),
  stage: t.number().default(0),
  check: t.number().default(0),
  zone: t.number().default(0),
  width: t.number().default(0),
  sweep: t.number().default(1),
  haul: t.number().default(0),
  /** Секунды в наручниках и с краской на лице. */
  arrest: t.number().default(0),
  paint: t.number().default(0),
  phoneGuard: t.number().default(0),
  /** Гонка: следующие ворота (-1: ещё не начал), сколько пройдено, занятое место. */
  gate: t.number().default(-1),
  passed: t.number().default(0),
  finish: t.number().default(0),
  /** Тайное задание: номер в CONTRACTS или -1, сколько сделано, награда. */
  task: t.number().default(-1),
  taskDone: t.number().default(0),
  taskTime: t.number().default(0),
}, 'Player');
export type Player = SchemaType<typeof Player>;

export const Car = schema({
  id: t.string().default(''),
  owner: t.number().default(0),
  model: t.number().default(0),
  job: t.number().default(0),
  /** 'queue', 'bay' или 'leaving'. */
  place: t.string().default('queue'),
  spot: t.number().default(0),
  parked: t.boolean().default(false),
  x: t.number().default(0),
  z: t.number().default(0),
  angle: t.number().default(0),
  patience: t.number().default(0),
  progress: t.number().default(0),
  premium: t.boolean().default(false),
  /** Вторая поломка, -1: нет. */
  next: t.number().default(-1),
  vip: t.boolean().default(false),
  painted: t.boolean().default(false),
  /** Кто подложил петарду, -1: никто. */
  bomb: t.number().default(-1),
}, 'Car');
export type Car = SchemaType<typeof Car>;

export const Item = schema({
  id: t.string().default(''),
  kind: t.string().default('tool'),
  job: t.number().default(0),
  owner: t.number().default(-1),
  place: t.string().default('rack'),
  holder: t.string().default(''),
  x: t.number().default(0),
  z: t.number().default(0),
  broken: t.boolean().default(false),
  fix: t.number().default(0),
  glued: t.boolean().default(false),
  /** Уровень инструмента, 1–3. */
  level: t.number().default(1),
  /** Сколько денег в пачке. */
  cash: t.number().default(0),
}, 'Item');
export type Item = SchemaType<typeof Item>;

export const Garage = schema({
  slot: t.number().default(0),
  /** Сколько секунд ещё висит «Закрыто». */
  closed: t.number().default(0),
  /** Через сколько секунд табличку снова можно перевернуть. */
  cooldown: t.number().default(0),
  /** Больше нуля, пока в сервисе вредят. */
  alarm: t.number().default(0),
  /** 0 нет, 1 работает, 2 отключена. */
  camera: t.number().default(0),
  /** Сколько секунд ещё дежурит патруль. */
  patrol: t.number().default(0),
  /** Замок на стойке с инструментами. */
  lock: t.boolean().default(false),
  /** Через сколько секунд сюда снова можно выпустить крыс. */
  ratsGuard: t.number().default(0),
  safe: t.number().default(0),
  safeGuard: t.number().default(0),
  /** Сколько секунд ещё нет света и когда его снова можно вырубить. */
  dark: t.number().default(0),
  fuseGuard: t.number().default(0),
  /** Сколько секунд ещё воняет скунсом. */
  skunk: t.number().default(0),
  skunkGuard: t.number().default(0),
  /** Прокачка. heat: сложность заказов. */
  bays: t.number().default(GAME.garage.bays),
  queue: t.number().default(GAME.garage.queue),
  sign: t.boolean().default(false),
  siren: t.boolean().default(false),
  generator: t.boolean().default(false),
  vault: t.boolean().default(false),
  heat: t.number().default(0),
}, 'Garage');
export type Garage = SchemaType<typeof Garage>;

export const Ride = schema({
  slot: t.number().default(0),
  x: t.number().default(0),
  z: t.number().default(0),
  angle: t.number().default(0),
  speed: t.number().default(0),
  /** Боковая скорость: по ней рисуются следы и дым. */
  slip: t.number().default(0),
  driver: t.string().default(''),
  loose: t.boolean().default(false),
  broken: t.boolean().default(false),
  guard: t.number().default(0),
  bolts: t.boolean().default(false),
  /** Бак нитро 0–1, -1: не куплено. */
  nitro: t.number().default(-1),
  boost: t.boolean().default(false),
  motor: t.boolean().default(false),
  armor: t.boolean().default(false),
  tires: t.boolean().default(false),
  /** '', 'paint', 'magnet' или 'nails'. */
  weapon: t.string().default(''),
  /** Секунды до следующего выстрела и сколько выстрелов сделано. */
  reload: t.number().default(0),
  shots: t.number().default(0),
  /** Секунды на пробитых колёсах. */
  flat: t.number().default(0),
}, 'Ride');
export type Ride = SchemaType<typeof Ride>;

export const Hazard = schema({
  id: t.string().default(''),
  /** 'puddle', 'trap', 'rats' или 'nails'. */
  kind: t.string().default('puddle'),
  slot: t.number().default(0),
  x: t.number().default(0),
  z: t.number().default(0),
  uses: t.number().default(1),
}, 'Hazard');
export type Hazard = SchemaType<typeof Hazard>;

/** Золотой лимузин: общая цель раунда. */
export const Limo = schema({
  phase: t.string().default('wait'),
  /** Сколько секунд до появления или до отъезда. */
  timer: t.number().default(0),
  x: t.number().default(0),
  z: t.number().default(0),
  angle: t.number().default(0),
  tow: t.number().default(-1),
  /** За какой конец зацеплен: 1 нос, -1 хвост. */
  end: t.number().default(1),
  progress: t.number().default(0),
  pay: t.number().default(0),
  /** Который по счёту. */
  number: t.number().default(0),
}, 'Limo');
export type Limo = SchemaType<typeof Limo>;

/** Игровой автомат. */
export const Machine = schema({
  /** Кто подкрутил, -1: никто. */
  rig: t.number().default(-1),
  /** Последняя игра: чья, что выпало на барабанах (0–2, 2: лимузин), выигрыш и какая по счёту. */
  by: t.number().default(-1),
  reels: t.string().default('012'),
  win: t.number().default(0),
  spins: t.number().default(0),
}, 'Machine');
export type Machine = SchemaType<typeof Machine>;

/** Гонка по кольцу. */
export const Race = schema({
  /** 'wait', 'soon' или 'live'. */
  phase: t.string().default('wait'),
  timer: t.number().default(0),
  /** Сколько ворот нужно пройти и сколько игроков уже финишировало. */
  goal: t.number().default(0),
  finished: t.number().default(0),
}, 'Race');
export type Race = SchemaType<typeof Race>;

export const Market = schema({
  open: t.boolean().default(false),
  x: t.number().default(0),
  z: t.number().default(0),
}, 'Market');
export type Market = SchemaType<typeof Market>;

export const Result = schema({
  id: t.string().default(''),
  name: t.string().default(''),
  slot: t.number().default(0),
  money: t.number().default(0),
  title: t.string().default(''),
}, 'Result');
export type Result = SchemaType<typeof Result>;

export const GameState = schema({
  /** 'lobby', 'playing' или 'results'. */
  phase: t.string().default('lobby'),
  timeLeft: t.number().default(0),
  /** Длина раунда в секундах. */
  length: t.number().default(GAME.roundSeconds),
  /** 'clear', 'rain' или 'fog'. */
  weather: t.string().default('clear'),
  /** За чью голову город платит, -1: ни за чью. */
  leader: t.number().default(-1),
  /** На сколько сервисов сейчас карта. */
  size: t.number().default(2),
  /** Кто может начать раунд. */
  host: t.string().default(''),
  players: t.map(Player),
  cars: t.map(Car),
  items: t.map(Item),
  /** Ключ: номер сервиса строкой. Есть только у играющих. */
  garages: t.map(Garage),
  /** Личные машины. Ключ: номер сервиса строкой. */
  rides: t.map(Ride),
  hazards: t.map(Hazard),
  limo: t.ref(Limo),
  machines: t.array(Machine),
  race: t.ref(Race),
  market: t.ref(Market),
  /** Итог раунда по убыванию денег. Не меняется, если кто-то вышел или вошёл. */
  results: t.array(Result),
}, 'GameState');
export type GameState = SchemaType<typeof GameState>;
