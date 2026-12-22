import { CONFIG } from '../shared/config.ts';
import { Client, type Room } from '@colyseus/sdk';
import type { GameState } from '../server/state.ts';
import { justUpdated, update } from './update.ts';
import { goodAt, toast, turnPage, updateHud } from './hud.ts';
import { pressDial } from './city-hud.ts';
import { GAME } from '../shared/game.ts';
import { createMinimap } from './minimap.ts';
import { createView } from './view.ts';
import { createAudio } from './audio.ts';
import { createSounds } from './sounds.ts';
import { createMenu } from './menu.ts';
import { change, onSettings, settings } from './settings.ts';
import { clearShow } from './show.ts';
import { load, store } from './shell.ts';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const menu = $('menu'), hud = $('hud'), error = $('error'), status = $('status');
const nameInput = $<HTMLInputElement>('name');
const codeInput = $<HTMLInputElement>('code');
// Игру отдаёт тот же сервер, где живут комнаты. При разработке он запущен рядом. ?server=http://… подключает к другому.
const server = new URLSearchParams(location.search).get('server') ?? (import.meta.env.DEV ? `http://${location.hostname}:2567` : location.origin);
const buttons = [...menu.querySelectorAll('button')];

nameInput.value = load('name') ?? '';
nameInput.addEventListener('change', () => store('name', nameInput.value));

const audio = createAudio(), sounds = createSounds(audio);
const view = createView($<HTMLCanvasElement>('view'), $('labels'), audio);
const drawMinimap = createMinimap($<HTMLCanvasElement>('minimap'), view.mapImage);
let room: Room<any, GameState> | null = null;
onSettings((s) => {
  audio.muted = s.muted;
  audio.volume = s.volume;
  $('mute').classList.toggle('off', s.muted);
});
const toggleMute = () => change({ muted: !settings.muted });

// Физические коды клавиш: управление работает и в русской раскладке.
const ACTIONS: Record<string, 'e' | 'f'> = { KeyE: 'e', KeyF: 'f' };
const held = new Set<string>();
const axis = (plus: string[], minus: string[]) =>
  Number(plus.some((k) => held.has(k))) - Number(minus.some((k) => held.has(k)));
let sent = '0,0';
function sendMove() {
  const x = axis(['KeyD', 'ArrowRight'], ['KeyA', 'ArrowLeft']);
  const z = axis(['KeyS', 'ArrowDown'], ['KeyW', 'ArrowUp']);
  const key = `${x},${z}`;
  if (!room || key === sent) return;
  sent = key;
  room.send('move', { x, z });
}
const release = () => { held.clear(); sendMove(); room?.send('e', false); room?.send('f', false); room?.send('brake', false); room?.send('nitro', false); };

addEventListener('keydown', (e) => {
  if (!room || screens.open || e.repeat || e.metaKey || e.ctrlKey) return;
  if ((e.code === 'Space' || e.code === 'KeyE') && pressDial()) { e.preventDefault(); return; }
  if (e.code === 'KeyQ') { turnPage(); return; }
  if (e.code === 'KeyR') { room.send('fire'); return; }
  if (e.code === 'Space') { e.preventDefault(); room.send('push'); room.send('brake', true); return; }
  if (e.code.startsWith('Shift')) { room.send('nitro', true); return; }
  if (e.code === 'KeyM') { toggleMute(); return; }
  const action = ACTIONS[e.code];
  if (action) { room.send(action, true); return; }
  if (e.code === 'KeyG') { room.send('drop'); return; }
  const digit = /^Digit([1-9])$/.exec(e.code)?.[1];
  if (digit) { const good = goodAt(Number(digit) - 1); if (good !== undefined) room.send('buy', good); return; }
  held.add(e.code);
  sendMove();
});
addEventListener('keyup', (e) => { const action = ACTIONS[e.code]; if (action) room?.send(action, false); if (e.code === 'Space') room?.send('brake', false); if (e.code.startsWith('Shift')) room?.send('nitro', false); held.delete(e.code); sendMove(); });
addEventListener('blur', release);
$('view').addEventListener('pointerdown', (e) => { if (e.button !== 0 || pressDial()) return; room?.send('push'); room?.send('fire'); });

function leaveRoom() {
  const current = room;
  showMenu();
  void current?.leave();
}
const screens = createMenu(view.stage, { leave: leaveRoom, freeze: release });
// В приложении заставка звучит сразу, в браузере звук ждёт первого клика.
audio.unlock();
if (justUpdated) error.textContent = 'Игра обновилась. Можно играть!';
// Обновление ставится, пока игрок в меню, и никогда посреди раунда.
setInterval(() => { if (!room && !connecting) void update(server); }, 60_000);

function showMenu(message = '') {
  room = null;
  held.clear();
  view.setRoom(null);
  sounds.reset();
  hud.hidden = true;
  clearShow();
  screens.exit(!!message);
  error.textContent = message;
}

let connecting = false;
async function connect(open: (client: Client, name: string) => Promise<Room<any, GameState>>) {
  connecting = true;
  error.textContent = '';
  buttons.forEach((b) => { b.disabled = true; });
  try {
    store('name', nameInput.value);
    if (await update(server)) return;
    const joined = await open(new Client(server), nameInput.value);
    room = joined;
    // По умолчанию SDK не переподключается, если связь пропала в первые 5 секунд.
    joined.reconnection.minUptime = 0;
    sent = '0,0';
    joined.onDrop(() => { status.textContent = 'Связь потеряна, переподключаемся…'; });
    joined.onReconnect(() => {
      status.textContent = '';
      // Сервер сбросил ввод при обрыве, отправляем его заново.
      sent = '';
      sendMove();
    });
    joined.onLeave(() => { if (room === joined) showMenu('Соединение с комнатой закрыто'); });
    joined.onMessage('toast', (message: { text: string; good: boolean }) => { toast(message); if (!message.good) audio.play('fail', { volume: 0.4, pan: 0 }); });
    joined.onError((_code, message) => { console.error('Ошибка комнаты:', message); });
    $('room').textContent = joined.roomId;
    status.textContent = '';
    screens.enter();
    hud.hidden = false;
    view.setRoom(joined);
  } catch (e) {
    console.error(e);
    error.textContent = e instanceof Error && e.message.includes(CONFIG.roomsFull) ? CONFIG.roomsFull : 'Не удалось войти. Проверь код и интернет. Если раунд уже идёт, дождись его конца.';
  } finally {
    connecting = false;
    buttons.forEach((b) => { b.disabled = false; });
  }
}

$('create').addEventListener('click', () => connect((c, name) => c.create<GameState>('garage', { name })));
$('join').addEventListener('submit', (e) => {
  e.preventDefault();
  connect((c, name) => c.joinById<GameState>(codeInput.value.trim().toUpperCase(), { name }));
});
$('leave').addEventListener('click', leaveRoom);
$('lengths').append(...GAME.lengths.map((minutes) => {
  const b = Object.assign(document.createElement('button'), { textContent: String(minutes) });
  b.addEventListener('click', () => { b.blur(); room?.send('length', minutes); });
  return b;
}));
for (const [id, add] of [['bot-add', true], ['bot-drop', false]] as const) $(id).addEventListener('click', (e) => { (e.currentTarget as HTMLElement).blur(); room?.send('bot', add); });
$('stake').addEventListener('input', (e) => room?.send('stake', (e.currentTarget as HTMLInputElement).valueAsNumber));
// Иначе ползунок оставил бы себе стрелки, которыми ходит игрок.
for (const type of ['change', 'pointerup']) $('stake').addEventListener(type, (e) => (e.currentTarget as HTMLElement).blur());
$('start').addEventListener('click', (e) => {
  (e.currentTarget as HTMLElement).blur();
  room?.send('start');
});
setInterval(() => { if (!room) { audio.loop('forest', 'forest', { volume: 0.5, pan: 0 }); return; } updateHud(room); drawMinimap(room); sounds.update(room.state, room.sessionId); }, 66);
$('mute').addEventListener('click', (e) => { (e.currentTarget as HTMLElement).blur(); toggleMute(); });
// Браузер разрешает звук только после первого клика или клавиши.
for (const type of ['pointerdown', 'keydown']) addEventListener(type, () => audio.unlock());
addEventListener('click', (e) => { if ((e.target as Element).closest?.('button')) audio.play('click'); });
$('copy').addEventListener('click', async (e) => {
  (e.currentTarget as HTMLElement).blur();
  if (!room) return;
  await navigator.clipboard.writeText(room.roomId);
  status.textContent = 'Код скопирован';
  setTimeout(() => { if (status.textContent === 'Код скопирован') status.textContent = ''; }, 1500);
});
