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
  money: t.number().default(0),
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
}, 'Ride');
export type Ride = SchemaType<typeof Ride>;

export const Hazard = schema({
  id: t.string().default(''),
  /** 'puddle', 'trap' или 'rats'. */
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

export const Result = schema({
  id: t.string().default(''),
  name: t.string().default(''),
  slot: t.number().default(0),
  money: t.number().default(0),
}, 'Result');
export type Result = SchemaType<typeof Result>;

export const GameState = schema({
  /** 'lobby', 'playing' или 'results'. */
  phase: t.string().default('lobby'),
  timeLeft: t.number().default(0),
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
  /** Итог раунда по убыванию денег. Не меняется, если кто-то вышел или вошёл. */
  results: t.array(Result),
}, 'GameState');
export type GameState = SchemaType<typeof GameState>;
