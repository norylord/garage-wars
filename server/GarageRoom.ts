import { Room, ServerError, type Client } from 'colyseus';
import { CONFIG } from '../shared/config.ts';
import { mapFor } from '../shared/map.ts';
import { GAME } from '../shared/game.ts';
import { createMotion, parseInput } from '../shared/sim.ts';
import { Bots } from './bots.ts';
import { Round } from './round.ts';
import { GameState, Player } from './state.ts';
import { Sim } from './step.ts';

const CODES = 'room-codes';
// Без похожих друг на друга букв.
const LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ';
const randomCode = () =>
  Array.from({ length: 4 }, () => LETTERS[Math.floor(Math.random() * LETTERS.length)]).join('');

const cleanName = (raw: unknown) =>
  (typeof raw === 'string' ? raw.trim().slice(0, 16) : '') || 'Механик';

export class GarageRoom extends Room {
  override maxClients = CONFIG.maxPlayers;
  override patchRate = 1000 / CONFIG.tickRate;
  override state = new GameState();
  private round = new Round(this.state, mapFor(this.state.size), (slot, text, good) => {
    for (const client of this.clients)
      if (this.state.players.get(client.sessionId)?.slot === slot) client.send('toast', { text, good });
  }, Math.random, Number(process.env.ROUND_SECONDS) || undefined);
  private sim = new Sim(this.round);
  private motions = this.sim.motions;
  private bots = new Bots(this.round, this.sim);

  override async onCreate() {
    const used = await this.presence.smembers(CODES);
    if (used.length >= CONFIG.maxRooms) throw new ServerError(503, CONFIG.roomsFull);
    let code = randomCode();
    while (used.includes(code)) code = randomCode();
    await this.presence.sadd(CODES, code);
    this.roomId = code;

    this.onMessage('move', (client: Client, raw: unknown) => {
      const input = parseInput(raw);
      const motion = this.motions.get(client.sessionId);
      if (input && motion) motion.input = input;
    });
    this.onMessage('push', (client: Client) => this.sim.push(client.sessionId));
    this.onMessage('fire', (client: Client) => this.round.fire(client.sessionId));
    this.onMessage('crack', (client: Client, at: unknown) => this.round.heists.press(client.sessionId, at));
    this.onMessage('length', (client: Client, minutes: unknown) => {
      if (this.canSet(client) && (GAME.lengths as readonly unknown[]).includes(minutes)) this.state.length = Number(minutes) * 60;
    });
    this.onMessage('bot', (client: Client, add: unknown) => {
      if (!this.canSet(client) || this.state.phase !== 'lobby') return;
      if (add === true) this.addBot(); else this.removeBot();
    });
    for (const key of ['e', 'f'] as const)
      this.onMessage(key, (client: Client, down: unknown) => this.round.use(client.sessionId, key, down === true));
    this.onMessage('brake', (client: Client, down: unknown) => this.round.handbrake(client.sessionId, down === true));
    this.onMessage('nitro', (client: Client, down: unknown) => this.round.nitro(client.sessionId, down === true));
    this.round.launch = (id, vx, vz) => { const motion = this.motions.get(id); if (motion) Object.assign(motion, { kx: vx, kz: vz }); };
    this.onMessage('buy', (client: Client, job: unknown) => this.round.buy(client.sessionId, job));
    this.onMessage('stake', (client: Client, stake: unknown) => this.round.bet(client.sessionId, stake));
    this.onMessage('drop', (client: Client) => this.round.drop(client.sessionId));
    this.onMessage('start', async (client: Client) => {
      if (!this.canSet(client)) return;
      this.layout(true);
      this.round.start();
      for (const motion of this.motions.values()) Object.assign(motion, { kx: 0, kz: 0, cooldown: 0 });
      // Посреди раунда войти нельзя, вернуться после обрыва можно.
      await this.lock();
    });
    // Длинная пауза сервера не должна превращаться в прыжок игрока.
    this.setTimestep((ms) => this.tick(Math.min(ms / 1000, 0.1)), 1000 / CONFIG.tickRate);
  }

  /** Настраивать комнату может только хозяин и только между раундами. */
  private canSet(client: Client) { return client.sessionId === this.state.host && this.state.phase !== 'playing'; }

  private freeSlot() {
    const taken = new Set([...this.state.players.values()].map((p) => p.slot));
    return Array.from({ length: CONFIG.maxPlayers }, (_, i) => i).find((i) => !taken.has(i));
  }

  private seat(id: string, name: string, slot: number, bot = false) {
    const player = new Player();
    Object.assign(player, { name, slot, bot });
    this.motions.set(id, createMotion());
    this.state.players.set(id, player);
    this.layout(false);
    Object.assign(player, this.round.map.garages[slot]!.spawn);
  }

  private addBot() {
    const slot = this.freeSlot();
    if (slot === undefined) return;
    this.seat(this.bots.newId(), this.bots.newName(), slot, true);
  }

  /** Убирает последнего бота. Живой игрок всегда важнее. */
  private removeBot() {
    const id = [...this.state.players].filter(([, p]) => p.bot).at(-1)?.[0];
    if (id === undefined) return false;
    this.remove(id);
    return true;
  }

  private remove(id: string) {
    this.round.leave(id);
    this.motions.delete(id);
    this.state.players.delete(id);
    if (this.state.phase === 'lobby') this.layout(true);
  }

  /** Сервисов столько, сколько игроков. compact: игроки пересаживаются без пропусков. Во время раунда карта не меняется. */
  private layout(compact: boolean) {
    const players = [...this.state.players.values()].sort((a, b) => a.slot - b.slot);
    if (compact) players.forEach((p, i) => { p.slot = i; });
    const map = mapFor(Math.max(...players.map((p) => p.slot + 1), 0));
    if (!compact && map.size <= this.state.size) return;
    this.state.size = map.size;
    this.round.setMap(map);
    for (const p of players) Object.assign(p, map.garages[p.slot]!.spawn, { driving: false });
  }

  private tick(dt: number) {
    const { phase } = this.state;
    this.bots.tick(dt);
    this.sim.tick(dt);
    if (phase === 'playing' && this.state.phase === 'results') void this.unlock();
  }

  /** Раунд начинает первый подключённый игрок. */
  private pickHost() {
    if (this.state.players.get(this.state.host)?.connected) return;
    this.state.host = [...this.state.players].find(([, p]) => p.connected && !p.bot)?.[0] ?? '';
  }

  override onJoin(client: Client, options?: { name?: unknown }) {
    // Гость мог получить место за миг до блокировки комнаты.
    if (this.state.phase === 'playing') throw new Error('Раунд уже идёт');
    if (this.freeSlot() === undefined) this.removeBot();
    const slot = this.freeSlot();
    if (slot === undefined) throw new Error('Комната заполнена');
    this.seat(client.sessionId, cleanName(options?.name), slot);
    this.pickHost();
  }

  override onDrop(client: Client) {
    const motion = this.motions.get(client.sessionId);
    if (motion) motion.input = { x: 0, z: 0 };
    const player = this.state.players.get(client.sessionId);
    if (player) player.connected = false;
    this.round.release(client.sessionId);
    this.pickHost();
    this.allowReconnection(client, CONFIG.reconnectSeconds);
  }

  override onReconnect(client: Client) {
    const player = this.state.players.get(client.sessionId);
    if (player) player.connected = true;
    this.pickHost();
  }

  override onLeave(client: Client) {
    this.remove(client.sessionId);
    this.pickHost();
  }

  override async onDispose() {
    await this.presence.srem(CODES, this.roomId);
  }
}
