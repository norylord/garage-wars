import type { Room } from '@colyseus/sdk';
import type { GameState } from '../server/state.ts';
import type { Point } from '../shared/map-types.ts';
import { mapFor, raceGates } from '../shared/map.ts';
import { SIGHT, canSee, isBlind } from '../shared/game.ts';
import { cssColor } from './hud.ts';

/** Сторона холста: карта любого размера вписана в него целиком. */
const SIZE = 520;

export function createMinimap(canvas: HTMLCanvasElement, background: () => HTMLCanvasElement) {
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  canvas.width = canvas.height = SIZE;
  let SCALE = 1;
  const ctx = canvas.getContext('2d')!;
  const at = (p: Point) => [SIZE / 2 + p.x * SCALE, SIZE / 2 + p.z * SCALE] as const;

  function dot(p: Point, radius: number, color: string, stroke = '#1f2933') {
    ctx.beginPath();
    ctx.arc(...at(p), radius, 0, Math.PI * 2);
    ctx.fillStyle = color;
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = stroke;
    ctx.stroke();
  }
  function sign(p: Point, text: string, color: string) {
    const [x, y] = at(p);
    ctx.font = '800 24px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 6;
    ctx.strokeStyle = '#1f2933';
    ctx.strokeText(text, x, y);
    ctx.fillStyle = color;
    ctx.fillText(text, x, y);
  }

  return ({ state, sessionId }: Room<any, GameState>) => {
    const me = state?.players?.get(sessionId);
    if (!me) return;
    const map = mapFor(state.size);
    SCALE = SIZE / 2 / map.radius;
    ctx.clearRect(0, 0, SIZE, SIZE);
    ctx.drawImage(background(), 0, 0, canvas.width, canvas.height);

    const owners = new Map([...state.players.values()].map((p) => [p.slot, p]));
    map.garages.forEach((g, slot) => {
      const x = 0, y = 0, w = g.floor.w * SCALE, h = g.floor.d * SCALE;
      ctx.save();
      ctx.translate(...at(g.floor));
      ctx.rotate(-g.floor.turn);
      ctx.globalAlpha = owners.has(slot) ? 0.75 : 0.25;
      ctx.fillStyle = cssColor(slot);
      ctx.fillRect(x - w / 2, y - h / 2, w, h);
      ctx.globalAlpha = 1;
      ctx.lineWidth = slot === me.slot ? 5 : 2;
      ctx.strokeStyle = slot === me.slot ? '#fff' : '#1f2933';
      ctx.strokeRect(x - w / 2, y - h / 2, w, h);
      if ((state.garages.get(String(slot))?.patrol ?? 0) > 0) {
        ctx.lineWidth = 7;
        ctx.strokeStyle = '#4f8fee';
        ctx.strokeRect(x - w / 2, y - h / 2, w, h);
      }
      if ((state.garages.get(String(slot))?.alarm ?? 0) > 0) {
        ctx.lineWidth = 6;
        ctx.strokeStyle = reducedMotion.matches || Math.floor(performance.now() / 650) % 2 ? '#ffca45' : '#ef6039';
        ctx.strokeRect(x - w / 2, y - h / 2, w, h);
      }
      ctx.restore();
      if ((state.garages.get(String(slot))?.alarm ?? 0) > 0) sign(g.floor, '!', '#ffdc72');
    });
    for (const m of map.machines) dot(m, 7, '#ff5fa8', '#fff');
    dot(map.bank, 6, '#58ef93', '#1f2933');
    dot(map.phone, 6, '#e0402f', '#fff');
    sign(map.shop.building, 'Магазин', '#ffd166');
    if (state.phase === 'playing' && state.race.phase !== 'wait' && !me.finish) raceGates(map).forEach((g, i) => {
      const next = me.gate < 0 || me.gate === i;
      dot(g, next ? 9 : 5, next ? '#ffd23f' : '#8d8f7d', next ? '#fff' : '#1f2933');
    });
    if (state.market.open) sign(state.market, 'Рынок', '#d9a4ff');
    state.hazards.forEach((h) => {
      // Свои ловушки помнит карта, чужие ищи глазами. Крысы у тебя дома видны сразу.
      if (h.slot === me.slot) dot(h, 5, h.kind === 'rats' ? '#c79bd8' : '#3a3550', '#fff');
    });

    state.cars.forEach((c) => {
      if (c.place === 'leaving') return;
      if (c.owner < 0) { dot(c, 11, '#ffd23f', '#fff'); return; }
      const mine = c.owner === me.slot, hurry = mine && c.patience < 15;
      // Мигает клиент, который вот-вот уедет.
      if (hurry && !reducedMotion.matches && Math.floor(performance.now() / 250) % 2) return;
      dot(c, mine ? 8 : 6, hurry ? '#ef4444' : mine ? '#4ade80' : '#cbd5e1');
    });
    state.items.forEach((item) => {
      if (item.place === 'ground' && (item.owner === me.slot || Math.hypot(item.x - me.x, item.z - me.z) < SIGHT)) dot(item, 6, '#ffd166');
    });
    const boxed = new Set([...state.items.values()].filter((i) => i.kind === 'box' && i.place === 'held').map((i) => i.holder));
    state.players.forEach((p, id) => {
      if (id === sessionId || p.driving || (state.phase === 'playing' && (isBlind(me) || (boxed.has(id) && p.speed === 0) || !canSee(state, me, p, map)))) return;
      dot(p, 10, cssColor(p.slot));
    });

    // Едущую машину слышно всем, стоящую чужую видно только рядом.
    state.rides.forEach((r) => {
      if (r.slot !== me.slot && !r.driver && Math.hypot(r.x - me.x, r.z - me.z) > SIGHT) return;
      ctx.save();
      ctx.translate(...at(r));
      ctx.rotate(-r.angle);
      ctx.fillStyle = cssColor(r.slot);
      ctx.fillRect(-7, -13, 14, 26);
      ctx.lineWidth = 3;
      ctx.strokeStyle = r.broken ? '#ef4444' : r.slot === me.slot ? '#fff' : '#1f2933';
      ctx.strokeRect(-7, -13, 14, 26);
      ctx.restore();
    });
    if (state.limo.phase === 'live') {
      const pulse = reducedMotion.matches ? 0 : Math.sin(performance.now() / 180) * 4, [x, y] = at(state.limo);
      dot(state.limo, 17 + pulse, '#ffcf3f', state.limo.tow >= 0 ? cssColor(state.limo.tow) : '#fff');
      ctx.fillStyle = '#5a3a00';
      ctx.font = '900 24px system-ui, sans-serif';
      ctx.fillText('$', x, y + 1);
    }
    // Свой игрок: стрелка по направлению взгляда.
    ctx.save();
    ctx.translate(...at(me));
    ctx.rotate(-me.angle);
    ctx.beginPath();
    ctx.moveTo(0, 17);
    ctx.lineTo(11, -11);
    ctx.lineTo(0, -5);
    ctx.lineTo(-11, -11);
    ctx.closePath();
    ctx.fillStyle = '#fff';
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = '#1f2933';
    ctx.stroke();
    ctx.restore();
  };
}
