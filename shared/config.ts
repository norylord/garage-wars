/** Все числа баланса. Метры, секунды. */
export const CONFIG = {
  maxPlayers: 8,
  /** Больше комнат на сервере сразу не создать: полная занимает около 9% ядра, а игре отдано 60%. */
  maxRooms: 5,
  roomsFull: 'Все комнаты на сервере заняты. Попробуй чуть позже.',
  tickRate: 30,
  reconnectSeconds: 30,
  player: { speed: 6, radius: 0.45 },
  push: {
    range: 1.8,
    /** Косинус половины угла: 0.4 ≈ ±66°. */
    minDot: 0.4,
    cooldown: 0.8,
    animation: 0.25,
    /** Начальная скорость отлёта и её затухание: пролёт около speed / damping. */
    speed: 18,
    damping: 6,
    stun: 1,
    /** Неуязвимость после окончания оглушения. */
    immunity: 3,
  },
} as const;
