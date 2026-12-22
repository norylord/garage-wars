import type { GameState } from '../server/state.ts';
import { GADGETS, GAME, JOBS, MARKET, findAction, type Action, type ActionKey } from '../shared/game.ts';
import type { Point } from '../shared/map-types.ts';
import { mapFor } from '../shared/map.ts';

export interface PromptRow {
  key: string;
  text: string;
  /** 0–1, null у мгновенных действий. */
  progress: number | null;
  /** Подлянка: показывается другим цветом. */
  danger: boolean;
}
export interface Prompt { rows: PromptRow[]; at: Point; height: number; type: Action['type'] }

function describe(a: Action, stake: number): string {
  const job = JOBS[a.item?.job ?? a.job ?? 0]!;
  const gadget = GADGETS.find((g) => g.kind === a.item?.kind);
  const goods = MARKET.find((g) => g.kind === a.item?.kind);
  const name = goods ? goods.name : gadget ? gadget.name : a.item?.kind === 'camera' ? 'камеру' : a.item?.kind === 'part' ? job.partName : job.toolName;
  switch (a.type) {
    case 'pick': return a.item?.glued ? `Отодрать ${name}` : `Взять ${name}`;
    case 'putBack': return `Вернуть ${name}`;
    case 'install': return `Поставить ${name}`;
    case 'repair': return 'Чинить';
    case 'fix': return `Починить ${name}`;
    case 'replace': return `Найти ${job.toolName}`;
    case 'steal': return `Украсть ${name}`;
    case 'break': return `Сломать ${name}`;
    case 'poach': return 'Переманить клиента';
    case 'close': return 'Повесить «Закрыто»';
    case 'open': return 'Открыть сервис';
    case 'mount': return 'Поставить камеру';
    case 'unplug': return 'Отключить камеру';
    case 'plug': return 'Включить камеру';
    case 'enter': return 'Сесть в машину';
    case 'exit': return 'Выйти';
    case 'loosen': return 'Открутить болты';
    case 'check': return 'Проверить болты';
    case 'rebolt': return 'Прикрутить колесо';
    case 'pour': return 'Разлить масло';
    case 'rats': return 'Выпустить крыс';
    case 'lock': return 'Повесить замок';
    case 'trap': return 'Поставить капкан';
    case 'clean': return 'Убрать лужу';
    case 'disarm': return 'Убрать капкан';
    case 'chase': return 'Прогнать крыс';
    case 'hook': return 'Подцепить лимузин';
    case 'unhook': return 'Отцепить трос';
    case 'service': return 'Чинить лимузин';
    case 'spin': return `Крутить за $${stake}`;
    case 'rig': return 'Подкрутить автомат';
    case 'stash': return 'Убрать деньги в сейф';
    case 'unstash': return 'Забрать из сейфа';
    case 'bank': return `Положить в банк, комиссия ${GAME.bank.fee * 100}%`;
    case 'crack': return 'Вскрыть сейф';
    case 'call': return 'Заказать сопернику лжеклиента';
    case 'blackout': return 'Вырубить свет';
    case 'relight': return 'Включить свет';
    case 'spray': return 'Разрисовать машину';
    case 'wash': return 'Отмыть краску';
    case 'plant': return 'Подложить петарду';
    case 'inspect': return 'Проверить машину';
    case 'glue': return `Приклеить ${job.toolName}`;
    case 'skunk': return 'Выпустить скунса';
    case 'invite': return 'Позвать VIP к себе';
  }
}
const HEIGHT: Partial<Record<Action['type'], number>> = { repair: 3.9, install: 3.9, poach: 3.9, close: 2.8, open: 2.8, enter: 2.2, loosen: 2.2, check: 2.2, rebolt: 2.2, hook: 3.4, unhook: 3.4, service: 3.4, stash: 2, unstash: 2, crack: 2, bank: 3.2, call: 3.2, blackout: 2.2, relight: 2.2, spray: 3.9, wash: 3.9, plant: 3.9, inspect: 3.9, invite: 3.9, skunk: 2.6, spin: 3.6, rig: 3.6, pour: 2.6, trap: 2.6, rats: 2.6, clean: 1, disarm: 1, chase: 1.2, mount: 1.5, unplug: 2.8, plug: 2.8, replace: 1.8, pick: 1.2 };

/** Подсказка над предметом, с которым можно что-то сделать. */
export function buildPrompt(state: GameState, id: string): Prompt | null {
  const me = state.players.get(id);
  if (!me || state.phase !== 'playing' || me.stun > 0) return null;
  const items = [...state.items.values()];
  const world = { items, cars: [...state.cars.values()], garages: [...state.garages.values()], rides: [...state.rides.values()], hazards: [...state.hazards.values()], limo: state.limo, machines: [...state.machines] };
  const held = items.find((i) => i.place === 'held' && i.holder === id);
  const actions = (['e', 'f'] as ActionKey[]).flatMap((key) => {
    const action = findAction(key, me, held, world, mapFor(state.size));
    // Как выйти из машины, написано на панели скорости.
    return action && action.type !== 'exit' ? [{ key, action }] : [];
  });
  const first = actions[0]?.action;
  if (!first) return null;
  return {
    type: first.type,
    at: first.at,
    height: HEIGHT[first.type] === undefined || first.item?.place === 'rack' ? 2 : HEIGHT[first.type]!,
    rows: actions.map(({ key, action }) => ({
      key: key.toUpperCase(),
      text: describe(action, me.stake),
      danger: action.victim !== undefined || action.type === 'rig' || action.type === 'call',
      progress: action.seconds === 0 ? null
        : action.type === 'repair' ? action.car!.progress
        : action.type === 'service' ? state.limo.progress
        : action.type === 'fix' ? action.item!.fix
        : me.act === action.type ? me.hold : 0,
    })),
  };
}
