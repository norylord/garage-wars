import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { Client, type Room } from '@colyseus/sdk';
import { defineRoom, defineServer } from 'colyseus';
import { CONFIG } from '../shared/config.ts';
import { mapFor } from '../shared/map.ts';
import { GarageRoom } from '../server/GarageRoom.ts';
import type { GameState } from '../server/state.ts';

process.env.ROUND_SECONDS = '3';
const PORT = 25670;
const server = defineServer({ rooms: { garage: defineRoom(GarageRoom) } });
await server.listen(PORT);
after(() => server.gracefullyShutdown(false));

const client = () => new Client(`http://localhost:${PORT}`);
async function until(check: () => boolean, what: string) {
  const end = Date.now() + 5000;
  while (!check()) {
    if (Date.now() > end) assert.fail(`не дождались: ${what}`);
    await new Promise((r) => setTimeout(r, 20));
  }
}
const me = (view: Room<any, GameState>, who = view) => view.state?.players?.get(who.sessionId);

test('двое в комнате видят движение друг друга, лишние не входят', async () => {
  const a = await client().create<GameState>('garage', { name: '  Аня  ' });
  assert.match(a.roomId, /^[A-Z]{4}$/);
  const b = await client().joinById<GameState>(a.roomId, { name: 'x'.repeat(50) });
  await until(() => a.state?.players?.size === 2 && b.state?.players?.size === 2, 'оба игрока');
  assert.equal(me(b, a)?.name, 'Аня');
  assert.equal(me(a, b)?.name.length, 16);
  assert.notEqual(me(a)?.slot, me(a, b)?.slot);
  assert.equal(me(a)?.x, mapFor(2).garages[0].spawn.x);

  const z = me(b, a)!.z, x = me(b, a)!.x;
  a.send('move', { x: 'взлом', z: null });
  a.send('move', { x: 1, z: 0 });
  await until(() => Math.hypot(me(b, a)!.x - x, me(b, a)!.z - z) > 0.5, 'движение видно второму');
  a.send('move', { x: 0, z: 0 });
  a.send('push');
  await until(() => me(b, a)!.pushTime > 0, 'толчок виден второму');

  const extra = await Promise.all([3, 4, 5, 6, 7, 8].map(() => client().joinById<GameState>(a.roomId, {})));
  await assert.rejects(client().joinById(a.roomId, {}), 'девятый не входит');
  await until(() => a.state.players.size === CONFIG.maxPlayers, 'восьмеро');
  assert.equal(a.state.size, 8, 'карта выросла');
  await b.leave();
  await until(() => a.state.players.size === 7 && a.state.size === 7, 'ушедший удалён, карта сжалась');
  assert.deepEqual([...a.state.players.values()].map((p) => p.slot).sort(), [0, 1, 2, 3, 4, 5, 6], 'без пустых сервисов');
  await Promise.all([a, ...extra].map((r) => r.leave()));
});

test('после обрыва место сохраняется и игрок возвращается', async () => {
  const a = await client().create<GameState>('garage', {});
  const b = await client().joinById<GameState>(a.roomId, {});
  await until(() => a.state?.players?.size === 2, 'оба игрока');
  b.reconnection.enabled = false;
  const token = b.reconnectionToken, id = b.sessionId;
  b.connection.close();
  await until(() => a.state.players.get(id)?.connected === false, 'обрыв виден');
  const back = await client().reconnect<GameState>(token);
  await until(() => a.state.players.get(id)?.connected === true, 'вернулся');
  assert.equal(back.sessionId, id);
  await Promise.all([a, back].map((r) => r.leave()));
});

test('раунд: начинает только хозяин, войти посреди нельзя, после результатов можно', async () => {
  const a = await client().create<GameState>('garage', {});
  const b = await client().joinById<GameState>(a.roomId, {});
  b.onMessage('toast', () => {});
  a.onMessage('toast', () => {});
  await until(() => a.state?.players?.size === 2 && b.state?.players?.size === 2, 'оба игрока');
  assert.equal(a.state.host, a.sessionId);
  b.send('start');
  b.send('e', { взлом: 1 });
  b.send('f', 'true');
  b.send('buy', 'constructor');
  await new Promise((r) => setTimeout(r, 200));
  assert.equal(a.state.phase, 'lobby');
  a.send('start');
  await until(() => b.state.phase === 'playing' && b.state.items.size === 6, 'раунд начался');
  await assert.rejects(client().joinById(a.roomId, {}), 'вход закрыт');
  await until(() => b.state.cars.size > 0, 'клиент едет');
  await until(() => b.state.phase === 'results', 'результаты');
  await new Promise((r) => setTimeout(r, 100));
  const c = await client().joinById<GameState>(a.roomId, {});
  await a.leave();
  await until(() => b.state.host === b.sessionId, 'новый хозяин');
  b.send('start');
  await until(() => c.state?.phase === 'playing', 'второй раунд');
  await Promise.all([b, c].map((r) => r.leave()));
});

test('лишнюю комнату сервер не создаёт, а после выхода место освобождается', async () => {
  const rooms: Room[] = [];
  let refused = '';
  for (let i = 0; i <= CONFIG.maxRooms && !refused; i++)
    await client().create('garage', { name: 'x' }).then((r) => { rooms.push(r); }, (e: Error) => { refused = e.message; });
  assert.ok(refused.includes(CONFIG.roomsFull), refused);
  assert.ok(rooms.length > 0 && rooms.length <= CONFIG.maxRooms);
  await rooms.pop()!.leave();
  await new Promise((r) => setTimeout(r, 300));
  rooms.push(await client().create('garage', { name: 'x' }));
  for (const r of rooms) await r.leave();
});

test('хозяин настраивает длительность и ботов, живой игрок вытесняет бота', async () => {
  const a = await client().create<GameState>('garage', { name: 'Аня' });
  await until(() => a.state?.players?.size === 1, 'вошла');
  for (const bad of [7, '10', null, 1e9]) a.send('length', bad);
  a.send('length', 60);
  for (let i = 0; i < 9; i++) a.send('bot', true);
  await until(() => a.state.players.size === CONFIG.maxPlayers && a.state.length === 3600, 'семь ботов и час');
  assert.equal(a.state.host, a.sessionId);
  const b = await client().joinById<GameState>(a.roomId, { name: 'Боря' });
  await until(() => [...a.state.players.values()].some((p) => p.name === 'Боря'), 'место нашлось');
  b.send('length', 10);
  b.send('bot', false);
  await new Promise((r) => setTimeout(r, 150));
  assert.deepEqual([a.state.length, a.state.players.size], [3600, CONFIG.maxPlayers], 'гость ничего не меняет');
  assert.equal(new Set([...a.state.players.values()].map((p) => p.slot)).size, CONFIG.maxPlayers);
  await a.leave();
  await until(() => b.state.host === b.sessionId, 'хозяин человек, а не бот');
  await b.leave();
});
