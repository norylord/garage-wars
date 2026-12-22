import type { GameState } from '../server/state.ts';
import { GAME, isBlind, isNight } from '../shared/game.ts';
import { mapFor } from '../shared/map.ts';
import type { Point } from '../shared/map-types.ts';
import { RIDE } from '../shared/ride.ts';
import type { Place, SoundName, createAudio } from './audio.ts';

/** Снимок того, по изменениям чего звучат события. */
const snapshot = (s: GameState) => ({
  phase: s.phase, second: Math.ceil(s.timeLeft),
  players: new Map([...s.players].map(([id, p]) => [id, { stun: p.stun, push: p.pushTime, fly: p.fly, money: p.money, stage: p.stage, heist: p.heist, arrest: p.arrest, passed: p.passed, gate: p.gate, paint: p.paint, task: p.task, taskDone: p.taskDone }])),
  items: new Map([...s.items].map(([id, i]) => [id, { place: i.place, broken: i.broken, glued: i.glued, level: i.level }])),
  cars: new Map([...s.cars].map(([id, c]) => [id, { premium: c.premium, progress: c.progress, painted: c.painted, bomb: c.bomb }])),
  race: s.race.phase, night: isNight(s), weather: s.weather, vip: [...s.cars.values()].some((c) => c.owner < 0),
  garages: new Map([...s.garages].map(([id, g]) => [id, { alarm: g.alarm, closed: g.closed, camera: g.camera, lock: g.lock, dark: g.dark, skunk: g.skunk, gear: `${g.bays}${g.queue}${g.sign}${g.siren}${g.generator}${g.vault}` }])),
  rides: new Map([...s.rides].map(([id, r]) => [id, { broken: r.broken, shots: r.shots, flat: r.flat, gear: `${r.weapon}${r.motor}${r.armor}${r.tires}${r.bolts}`, pace: Math.hypot(r.speed, r.slip) }])),
  hazards: new Map([...s.hazards].map(([id, h]) => [id, { kind: h.kind, uses: h.uses, x: h.x, z: h.z }])),
  spins: [...s.machines].map((m) => m.spins),
  limo: { phase: s.limo.phase, timer: s.limo.timer, tow: s.limo.tow, progress: s.limo.progress },
});

/** Озвучивает игру: сравнивает состояние с прошлым и ставит звуки туда, где что-то случилось. */
export function createSounds(audio: ReturnType<typeof createAudio>) {
  let old: ReturnType<typeof snapshot> | null = null, last = performance.now();
  const walked = new Map<string, number>();
  let honked = 0, clicked = 0;

  return {
    reset() { old = null; walked.clear(); },
    update(state: GameState, sessionId: string) {
      const now = performance.now(), dt = Math.min(0.2, (now - last) / 1000), me = state.players?.get(sessionId);
      last = now;
      if (!me) return;
      const before = old, next = snapshot(state);
      old = next;
      audio.loop('forest', next.night ? 'crickets' : 'forest', { volume: 0.5, pan: 0 });
      if (state.weather === 'rain' && state.phase === 'playing') audio.loop('rain', 'rain', { volume: 0.45, pan: 0 });
      if (!before) return;
      // Под капотом шумно: вора слышно, но слабо.
      const muffled = isBlind(me) ? 0.35 : 1;
      const at = (p: Point, range = 26, loud = 1): Place => {
        const d = Math.hypot(p.x - me.x, p.z - me.z);
        return { volume: loud * Math.max(0, 1 - d / range) ** 1.5, pan: Math.max(-0.8, Math.min(0.8, (p.x - me.x) / 18)) };
      };
      const play = (name: SoundName, p?: Point, range?: number, loud?: number) => audio.play(name, p ? at(p, range, loud) : undefined);

      if (before.phase !== next.phase) play(next.phase === 'playing' ? 'roundStart' : 'roundEnd');
      if (next.phase !== 'playing' || before.phase !== 'playing') return;
      if (next.second !== before.second && next.second <= 10 && next.second > 0) play('tick');

      state.players.forEach((p, id) => {
        const was = before.players.get(id), own = id === sessionId, loud = own ? 1 : muffled;
        if (!was) return;
        if (p.fly > was.fly) play('fly', p);
        if (p.stun > was.stun) play('fall', p, 20);
        if (p.pushTime > was.push) play('push', p, 18, loud);
        if (own && p.money > was.money) play('cash');
        if (p.arrest > was.arrest) play('cuffs', p, 40);
        if (own && p.heist >= 0) audio.loop('dial', 'dial', { volume: 0.7, pan: 0 });
        if (own && p.heist >= 0 && p.stage > was.stage) play('check');
        if (own && was.heist >= 0 && p.heist < 0) play(p.arrest > 0 ? 'checkFail' : 'safeOpen');
        if (own && (p.passed > was.passed || (p.gate >= 0 && was.gate < 0))) play('gate');
        if (own && p.paint > was.paint) play('paint');
        if (own && p.task !== was.task && (p.task >= 0 || was.taskDone > 0)) play('contract');
        if (p.driving || p.speed === 0) return;
        const way = (walked.get(id) ?? 0) + p.speed * dt;
        walked.set(id, way % 2.2);
        // Чужие шаги слышны чуть дальше, чем виден сам соперник.
        if (way >= 2.2) play('step', p, 13, own ? 0.35 : loud);
      });
      state.items.forEach((item, id) => {
        const was = before.items.get(id), holder = state.players.get(item.holder), where = item.place === 'held' && holder ? holder : item;
        if (!was && item.kind === 'cash') { play('coins', item, 20); return; }
        if (was && item.glued && !was.glued) play('glue', item, 16, muffled);
        if (was && item.level > was.level && item.owner === me.slot) play('upgrade');
        if (!was) { if (item.place === 'held') play('pick', where, 14); return; }
        const loud = item.holder === sessionId ? 1 : muffled;
        if (item.broken && !was.broken) play('break', item, 18, muffled);
        if (item.place === was.place) return;
        play(item.place === 'held' ? 'pick' : item.place === 'rack' ? 'putBack' : 'drop', where, 14, loud);
      });
      state.cars.forEach((car, id) => {
        const was = before.cars.get(id);
        if (!was) return;
        if (car.premium && !was.premium) play('install', car);
        if (car.painted && !was.painted) play('spray', car, 18, muffled);
        if (was.bomb >= 0 && car.bomb < 0 && was.progress > 0 && car.progress === 0) play('boom', car, 40);
        if (car.progress > was.progress) audio.loop(`repair${id}`, 'repair', at(car, 20, 0.7));
        if (!car.parked && now - honked > 2500) state.rides.forEach((r) => {
          if (Math.hypot(r.x - car.x, r.z - car.z) > 3.6 || now - honked < 2500) return;
          honked = now;
          play('horn', car);
        });
      });
      state.garages.forEach((g, id) => {
        const was = before.garages.get(id), { floor, entrance } = mapFor(state.size).garages[g.slot]!;
        if (!was) return;
        if (g.slot === me.slot && g.alarm > 0 && was.alarm === 0) play('alarm');
        if ((g.closed > 0) !== (was.closed > 0)) play('sign', entrance, 18, muffled);
        if (g.camera !== was.camera) play('camera', floor, 18);
        if (g.lock !== was.lock) play('lock', floor, 18, muffled);
        if ((g.dark > 0) !== (was.dark > 0)) play(g.dark > 0 ? 'powerOff' : 'powerOn', floor, 24, muffled);
        if (g.skunk > was.skunk) play('skunk', floor, 30);
        if (g.slot === me.slot && `${g.bays}${g.queue}${g.sign}${g.siren}${g.generator}${g.vault}` !== was.gear) play('upgrade');
        // Сирена только при подъезде: тридцать секунд подряд она бы надоела.
        if (g.patrol > GAME.patrol.duty - 5) audio.loop(`siren${id}`, 'siren', at(entrance, 45, 0.6));
      });
      state.rides.forEach((r, id) => {
        const was = before.rides.get(id), pace = Math.hypot(r.speed, r.slip), own = r.driver === sessionId;
        if (r.driver) audio.loop(`engine${id}`, 'engine', own ? { volume: 0.5, pan: 0 } : at(r, 38, 0.8), Math.min(1, pace / RIDE.max));
        if (r.slip > 2.5) audio.loop(`skid${id}`, 'skid', at(r, 30, 0.6), Math.min(1, r.slip / 10));
        if (r.boost) audio.loop(`nitro${id}`, 'nitro', at(r, 38, 0.8));
        if (!was) return;
        if (r.shots > was.shots) play(r.weapon === 'magnet' ? 'magnet' : r.weapon === 'nails' ? 'nails' : 'paint', r, 34);
        if (r.flat > was.flat) play('nails', r, 26);
        if (r.slot === me.slot && `${r.weapon}${r.motor}${r.armor}${r.tires}${r.bolts}` !== was.gear) play('upgrade');
        if (r.broken && !was.broken) play('wheelOff', r, 40);
        else if (was.pace - pace > 4.5) play('crash', r, 34);
      });
      state.hazards.forEach((h, id) => {
        const was = before.hazards.get(id);
        if (h.kind === 'rats') audio.loop(`rats${id}`, 'rats', at(h, 14, 0.6));
        if (h.kind === 'puddle' && (!was || h.uses < was.uses)) play('splat', h, 20);
      });
      for (const [id, h] of before.hazards) if (!next.hazards.has(id) && h.kind !== 'rats') {
        const caught = [...state.players.values()].some((p) => p.stun > 0 && Math.hypot(p.x - h.x, p.z - h.z) < 3);
        if (caught) play(h.kind === 'trap' ? 'trap' : 'splat', h, 24);
      }
      // Барабаны щёлкают, пока их крутят.
      if (now - clicked > 110) state.players.forEach((p) => { if (p.act === 'spin') { clicked = now; play('tick', p, 14); } });
      state.machines.forEach((m, i) => { if (m.by === me.slot && m.spins !== before.spins[i]) play(m.win ? m.reels === '222' ? 'win' : 'cash' : 'fail'); });
      if (next.race !== before.race && next.race !== 'wait') play(next.race === 'soon' ? 'raceSoon' : 'roundStart');
      if (next.night && !before.night) play('owl');
      if (next.weather === 'rain' && before.weather !== 'rain') play('thunder');
      if (next.vip && !before.vip) play('vip');
      const { limo } = state, was = before.limo;
      if (limo.phase === 'wait' && was.phase === 'wait' && was.timer > GAME.limo.warn && limo.timer <= GAME.limo.warn) play('limoSoon');
      if (limo.phase === 'live' && was.phase === 'wait') play('limoLive');
      if (limo.phase === 'live' && was.phase === 'live' && limo.tow !== was.tow) play(limo.tow >= 0 ? 'hook' : 'unhook', limo, 40);
      if (limo.phase === 'wait' && was.phase === 'live' && was.progress > 0.9) play('win');
      if (limo.phase === 'live' && limo.progress > was.progress) audio.loop('limo', 'repair', at(limo, 26, 0.8));
    },
  };
}
