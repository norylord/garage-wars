/** Метры. X вправо, Z к камере (юг), Y вверх. Центр карты в (0, 0). */
export interface Point { x: number; z: number }

/** Прямоугольник на земле. x/z задают центр, w и d стороны, turn поворот вокруг центра (как rotation.y в Three.js). */
export interface Rect extends Point { w: number; d: number; turn?: number }

/** Все места внутри и вокруг сервиса задаются относительно floor: см. place() в map.ts. */
export interface GarageDef {
  /** Внутренняя площадь сервиса. Её turn задаёт поворот всего сервиса. */
  floor: Rect & { turn: number };
  /** Место появления владельца, внутри floor. */
  spawn: Point;
  /** Проём шириной не меньше 4 м, через который входят с улицы. */
  entrance: Point;
  /** Места для ремонта, внутри floor. Третье открывает прокачка. */
  bays: [Point, Point, Point];
  /** Места в очереди снаружи, на улице. Четвёртое открывает прокачка. */
  queue: [Point, Point, Point, Point];
  /** Сейф в углу сервиса. */
  safe: Rect;
  /** Электрощиток на наружной стене: здесь соперники рубят свет. */
  fuse: Rect;
}

export interface MapDef {
  /** Сколько сервисов на кольце. */
  size: number;
  /** Расстояние от центра карты до сервисов, до середины кольцевой дороги и до края карты. */
  ring: number;
  road: number;
  radius: number;
  garages: [GarageDef, ...GarageDef[]];
  /** Кучи свалки у магазина: предметы для подлянок и защиты. От пяти игроков их четыре. */
  dumps: [Rect, ...Rect[]];
  /** Магазин крутых деталей в центре карты. counters: точки, где игрок стоит при покупке. */
  shop: { building: Rect; counters: [Point, Point] };
  /** Игровые автоматы у боковых стен магазина. */
  machines: [Rect, Rect];
  /** Банкомат и телефонная будка у южной стены магазина. */
  bank: Rect;
  phone: Rect;
  /** Фонари и костры: рядом с ними ночью видно как днём. */
  lights: Point[];
  /** Лесные поляны, где ночью встаёт чёрный рынок. */
  clearings: Point[];
  /** Всё, сквозь что нельзя пройти: стены, стойки, заборы, хлам, деревья. */
  colliders: Rect[];
}
