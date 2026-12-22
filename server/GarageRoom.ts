import { Room, ServerError, type Client } from 'colyseus';
import { CONFIG } from '../shared/config.ts';
import { mapFor } from '../shared/map.ts';
import { createMotion, parseInput, push, separate, stepBody, type Motion } from '../shared/sim.ts';
import { Round } from './round.ts';
import { GameState, Player } from './state.ts';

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
  private motions = new Map<string, Motion>();
  private round = new Round(this.state, mapFor(this.state.size), (slot, text, good) => {
    for (const client of this.clients)
      if (this.state.players.get(client.sessionId)?.slot === slot) client.send('toast', { text, good });
  }, Math.random, Number(process.env.ROUND_SECONDS) || undefined);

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
    this.onMessage('push', (client: Client) => {
      const self = this.state.players.get(client.sessionId);
      const motion = this.motions.get(client.sessionId);
      if (!self || !motion || self.driving) return;
      const hit = new Set(push(self, motion, this.walkers(), this.solidMap()));
      this.state.players.forEach((p, id) => { if (hit.has(p)) this.round.hit(id); });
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
      if (client.sessionId !== this.state.host || this.state.phase === 'playing') return;
      this.layout(true);
      this.round.start();
      for (const motion of this.motions.values()) Object.assign(motion, { kx: 0, kz: 0, cooldown: 0 });
      // Посреди раунда войти нельзя, вернуться после обрыва можно.
      await this.lock();
    });
    // Длинная пауза сервера не должна превращаться в прыжок игрока.
    this.setTimestep((ms) => this.tick(Math.min(ms / 1000, 0.1)), 1000 / CONFIG.tickRate);
  }

  private bodies(): [Player, Motion][] {
    return [...this.motions].flatMap(([id, motion]) => {
      const player = this.state.players.get(id);
      return player ? [[player, motion] as [Player, Motion]] : [];
    });
  }

  /** Кто за рулём, того нельзя толкнуть и он ни в кого не упирается. */
  private walkers() { return this.bodies().filter(([p]) => !p.driving); }

  private solidMap() {
    const { map } = this.round;
    return { ...map, colliders: [...map.colliders, ...this.round.obstacles()] };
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
    const bodies = this.walkers(), map = this.solidMap();
    for (const [player, motion] of bodies) stepBody(player, motion, map, dt);
    this.round.hazards();
    separate(bodies.map(([player]) => player), map);
    this.round.moveRides(dt, (id) => this.motions.get(id)?.input ?? { x: 0, z: 0 }, map);
    const { phase } = this.state;
    this.round.tick(dt);
    if (phase === 'playing' && this.state.phase === 'results') void this.unlock();
  }

  /** Раунд начинает первый подключённый игрок. */
  private pickHost() {
    if (this.state.players.get(this.state.host)?.connected) return;
    this.state.host = [...this.state.players].find(([, p]) => p.connected)?.[0] ?? '';
  }

  override onJoin(client: Client, options?: { name?: unknown }) {
    // Гость мог получить место за миг до блокировки комнаты.
    if (this.state.phase === 'playing') throw new Error('Раунд уже идёт');
    const taken = new Set([...this.state.players.values()].map((p) => p.slot));
    const slot = Array.from({ length: CONFIG.maxPlayers }, (_, i) => i).find((i) => !taken.has(i));
    if (slot === undefined) throw new Error('Комната заполнена');
    const player = new Player();
    player.name = cleanName(options?.name);
    player.slot = slot;
    this.motions.set(client.sessionId, createMotion());
    this.state.players.set(client.sessionId, player);
    this.layout(false);
    Object.assign(player, this.round.map.garages[slot]!.spawn);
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
    this.round.leave(client.sessionId);
    this.motions.delete(client.sessionId);
    this.state.players.delete(client.sessionId);
    if (this.state.phase === 'lobby') this.layout(true);
    this.pickHost();
  }

  override async onDispose() {
    await this.presence.srem(CODES, this.roomId);
  }
}
