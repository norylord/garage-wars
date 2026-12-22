import type { Room } from '@colyseus/sdk';
import type { GameState, Player } from '../server/state.ts';
import { CONTRACTS, GAME, isNight } from '../shared/game.ts';
import { icon, type IconName } from './icons.ts';

const $ = (id: string) => document.getElementById(id)!;
const text = (el: Element, value: string) => { if (el.textContent !== value) el.textContent = value; };
const hide = (el: HTMLElement, hidden: boolean) => { if (el.hidden !== hidden) el.hidden = hidden; };

let room: Room<any, GameState> | null = null, shown = -1, started = 0, drawn = 0;
/** Где сейчас стрелка сейфа, 0–1. Меньше нуля: пауза перед проходом. */
const phase = (p: Player) => ((performance.now() - started) / 1000 - GAME.heist.pause) / p.sweep;

/** Нажатие при взломе: сервер судит по тому, что видел игрок. Возвращает false, если взлома нет. */
export function pressDial(): boolean {
  const me = room?.state?.players?.get(room.sessionId);
  if (!room || !me || me.heist < 0) return false;
  // Судим по нарисованной стрелке: её игрок и видел, когда жал.
  const at = shown === me.check ? drawn : 0;
  if (at > 0) room.send('crack', at);
  return true;
}

function spin() {
  requestAnimationFrame(spin);
  const me = room?.state?.players?.get(room.sessionId);
  if (!me || me.heist < 0 || room!.state.phase !== 'playing') return;
  if (shown !== me.check) { shown = me.check; started = performance.now(); }
  drawn = phase(me);
  $('needle').style.setProperty('--at', String(Math.max(0, Math.min(1, drawn))));
}
requestAnimationFrame(spin);

/** Взлом, наручники, краска, задание, деньги, погода и гонка. */
export function cityHud(current: Room<any, GameState>, me: Player | undefined) {
  room = current;
  const { state } = room;
  if (!me) return;
  const garage = state.garages.get(String(me.slot));

  const heist = me.heist >= 0;
  hide($('heist'), !heist);
  if (heist) {
    const { style } = $('dial');
    style.setProperty('--zone', String(me.zone));
    style.setProperty('--width', String(me.width));
    text($('heist-loot'), '$' + me.haul);
    text($('heist-stage'), `${me.stage + 1} / ${GAME.heist.share.length}`);
  } else shown = -1;

  hide($('arrest'), me.arrest <= 0);
  text($('arrest-time'), `${Math.ceil(me.arrest)} с`);
  $('splat').style.opacity = String(Math.min(1, me.paint / 1.2));

  const task = CONTRACTS[me.task];
  hide($('task'), !task);
  if (task) {
    text($('task-text'), task.text);
    text($('task-done'), `${me.taskDone} / ${task.goal}`);
    text($('task-pay'), `$${task.pay} · ${Math.ceil(me.taskTime)} с`);
  }
  text($('cash-value'), '$' + me.money);
  text($('safe-value'), '$' + (garage?.safe ?? 0));
  text($('bank-value'), '$' + me.bank);

  const sky: IconName = state.weather === 'rain' ? 'rain' : state.weather === 'fog' ? 'fog' : isNight(state) ? 'moon' : 'sun';
  const box = $('weather');
  if (box.dataset.sky !== sky) { box.dataset.sky = sky; box.replaceChildren(icon(sky, { rain: 'Дождь', fog: 'Туман', moon: 'Ночь', sun: 'День' }[sky as 'sun'])); }

  const { race, length, timeLeft } = state, racing = race.phase !== 'wait';
  hide($('race'), !racing);
  if (racing) text($('race-text'), race.phase === 'soon' ? `Гонка через ${Math.ceil(race.timer)} с: садись в машину`
    : me.finish ? `Финиш! Место ${me.finish}` : me.gate < 0 ? `Гонка: проедь любые ворота · ${Math.ceil(race.timer)} с` : `Ворота ${me.passed} из ${race.goal} · ${Math.ceil(race.timer)} с`);
  const rush = length > GAME.rush.last * 2 && timeLeft <= GAME.rush.last;
  hide($('rush'), !rush);
  const dark = Math.ceil(garage?.dark ?? 0);
  hide($('dark'), dark <= 0);
  text($('dark-time'), `${dark} с`);
}
