import { GAME, rectDistance } from '../shared/game.ts';
import type { Round } from './round.ts';
import type { Player } from './state.ts';

/** Взлом сейфа: стрелка раз за разом проходит шкалу, жать нужно в зоне. Каждая ступень труднее и дороже. */
export class Heists {
  /** Сколько было в сейфе и сколько секунд идёт текущая проверка. Меньше нуля: пауза перед стрелкой. */
  private runs = new Map<string, { base: number; time: number; ease: number }>();
  private readonly round: Round;
  constructor(round: Round) { this.round = round; }

  /** Секунды текущей проверки, для ботов. */
  time(id: string) { return this.runs.get(id)?.time ?? 0; }
  clear() { this.runs.clear(); }

  begin(id: string, player: Player, victim: number, pick: boolean) {
    const garage = this.round.garage(victim)!;
    this.runs.set(id, { base: garage.safe, time: 0, ease: (pick ? GAME.heist.pick : 1) * (garage.vault ? GAME.heist.vault : 1) });
    Object.assign(player, { heist: victim, stage: 0, haul: 0 });
    this.next(id, player);
  }

  private next(id: string, player: Player) {
    const run = this.runs.get(id)!, { width, sweep, pause } = GAME.heist, w = Math.min(0.4, width[player.stage]! * run.ease);
    run.time = -pause;
    Object.assign(player, { width: w, sweep: sweep[player.stage]!, zone: 0.3 + this.round.random() * (0.66 - w), check: player.check + 1 });
  }

  /** Нажатие. Клиент присылает, где видел стрелку: сеть задерживает и картинку, и клавишу. */
  press(id: string, raw: unknown) {
    const player = this.round.player(id), run = this.runs.get(id);
    if (!player || !run || typeof raw !== 'number' || !Number.isFinite(raw) || run.time < 0) return;
    const now = run.time / player.sweep, at = Math.max(now - GAME.heist.lag / player.sweep, Math.min(now + 0.05, raw));
    if (at < player.zone || at > player.zone + player.width) return this.bust(id, player);
    const garage = this.round.garage(player.heist)!, part = Math.min(garage.safe, Math.round(run.base * GAME.heist.share[player.stage]!));
    garage.safe -= part;
    player.haul += part;
    player.stage++;
    if (player.stage === GAME.heist.share.length) { player.haul += garage.safe; garage.safe = 0; this.finish(id, player); } else this.next(id, player);
  }

  tick(dt: number) {
    for (const [id, run] of this.runs) {
      const player = this.round.player(id), garage = player && this.round.garage(player.heist);
      if (!player) { this.runs.delete(id); continue; }
      // Хозяин вышел из игры посреди взлома: набранное остаётся у взломщика.
      if (!garage) { player.money += player.haul; player.haul = 0; this.end(id, player); continue; }
      player.act = 'crack';
      player.working = true;
      this.round.alarmFor(player.heist, 'crack');
      // Отошёл сам: унёс, что успел.
      if (rectDistance(player, this.round.map.garages[player.heist]!.safe) > GAME.safe.reach + 0.5) { this.finish(id, player); continue; }
      run.time += dt;
      if (run.time > player.sweep + GAME.heist.lag) this.bust(id, player);
    }
  }

  private end(id: string, player: Player) {
    const garage = this.round.garage(player.heist);
    if (garage) garage.safeGuard = GAME.heist.guard;
    this.runs.delete(id);
    player.heist = -1;
  }

  private finish(id: string, player: Player) {
    const victim = player.heist, { haul } = player;
    this.end(id, player);
    if (!haul) return;
    player.money += haul;
    this.round.notify(player.slot, `Сейф обчищен: +$${haul}. Уноси ноги!`, true);
    this.round.tell(victim, `${player.name} унёс из твоего сейфа $${haul}. Сбей с ног, часть высыплется`);
    this.round.did(player, 'robbed', haul);
    this.round.did(player, 'rob');
    this.round.pranked(victim, player);
  }

  /** Взлом сорван: добыча возвращается в сейф. */
  cancel(id: string) {
    const player = this.round.player(id);
    if (!player || !this.runs.has(id)) return;
    const garage = this.round.garage(player.heist);
    if (garage) garage.safe += player.haul;
    player.haul = 0;
    this.end(id, player);
  }

  private bust(id: string, player: Player) {
    const victim = player.heist, { arrest } = GAME.heist;
    this.cancel(id);
    Object.assign(player, { arrest, stun: arrest });
    this.round.hit(id, false);
    this.round.did(player, 'busted');
    this.round.notify(player.slot, `Сигнализация! Тебя повязали на ${arrest} с`, false);
    this.round.tell(victim, `${player.name} попался у твоего сейфа. Деньги на месте`, true);
    this.round.announce(`Полиция вяжет: ${player.name} у чужого сейфа`, true, player.slot, victim);
  }
}
