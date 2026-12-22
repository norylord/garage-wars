import { BrowserWindow, Menu, app, ipcMain, screen, session } from 'electron';
import { readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import pack from '../package.json' with { type: 'json' };

// Игра открывается прямо с сервера, поэтому у всех всегда свежая версия и установщик заново качать не нужно.
// Новый установщик понадобится, только если изменится папка electron или версия Electron.
const url = process.env.GAME_URL ?? pack.gameUrl; // Адрес вписывает scripts/pack.mjs.
const origin = new URL(url).origin, dev = !!process.env.GAME_URL;
const count = Number(process.env.GAME_WINDOWS) || 1;
const mac = process.platform === 'darwin', BAR = 32;
app.setName('Garage Wars');
if (process.env.GAME_DATA) app.setPath('userData', process.env.GAME_DATA);

// Имя, громкость и размер окна лежат обычным файлом рядом с данными приложения:
// хранилище страницы привязано к адресу сервера и пропало бы при его смене.
const file = join(app.getPath('userData'), 'garage-wars.json');
const saved = (() => {
  try {
    const data = JSON.parse(readFileSync(file, 'utf8'));
    return { page: { ...data.page }, window: { ...data.window } };
  } catch { return { page: {}, window: {} }; }
})();
function save() {
  try {
    // Через временный файл: выключенный посреди записи компьютер не испортит настройки.
    writeFileSync(`${file}.tmp`, JSON.stringify(saved));
    renameSync(`${file}.tmp`, file);
  } catch (e) { console.warn('Настройки не сохранились:', e.message); }
}

/** Сертификат у сервера свой, поэтому приложение верит только ему: подменить игру по дороге нельзя. */
function trustServer() {
  const { hostname } = new URL(url);
  session.defaultSession.setCertificateVerifyProc((request, done) =>
    done(request.hostname !== hostname ? -3 : request.certificate.fingerprint === pack.gameCert ? 0 : -2));
}

const ALLOWED = new Set(['fullscreen', 'keyboardLock', 'clipboard-sanitized-write']);
const KEYS = new Set(['settings', 'name']);
/** Командовать окном может только страница игры. */
const trusted = (e) => { try { return new URL(e.senderFrame.url).origin === origin; } catch { return false; } };
ipcMain.on('load', (e) => { e.returnValue = trusted(e) ? { page: saved.page, full: !!BrowserWindow.fromWebContents(e.sender)?.isFullScreen() } : null; });
ipcMain.on('save', (e, key, value) => {
  if (!trusted(e) || !KEYS.has(key) || typeof value !== 'string' || value.length > 4000) return;
  saved.page[key] = value;
  save();
});
ipcMain.on('fullscreen', (e, on) => { if (trusted(e)) BrowserWindow.fromWebContents(e.sender)?.setFullScreen(on === true); });

/** Прошлое место окна, если тот монитор ещё подключён. */
function place(i) {
  const { x, y, width = 1280, height = 800 } = saved.window, size = { width: Math.max(960, width), height: Math.max(640, height) };
  if (count > 1) return { width: 960, height: 680, x: 40 + i * 480, y: 60 + i * 40 };
  const seen = Number.isFinite(x) && Number.isFinite(y) && screen.getAllDisplays().some(({ workArea: a }) =>
    x + size.width > a.x + 100 && x < a.x + a.width - 100 && y >= a.y - 10 && y < a.y + a.height - 60);
  return seen ? { x, y, ...size } : size;
}

/** Показывает заставку загрузки, пока сервер не ответит, и открывает игру. */
async function play(win) {
  const page = win.webContents, run = (code) => page.executeJavaScript(code).catch(() => {});
  await win.loadFile(join(import.meta.dirname, 'splash.html'));
  while (!win.isDestroyed()) {
    const answer = await session.defaultSession.fetch(url, { signal: AbortSignal.timeout(8000) }).then((r) => r.ok, () => false);
    // Заставка остаётся видна: страница игры сменяет её, только когда загрузится.
    if (answer && await win.loadURL(url).then(() => true, () => false)) return;
    if (win.isDestroyed()) return;
    if (!page.getURL().startsWith('file:')) await win.loadFile(join(import.meta.dirname, 'splash.html')).catch(() => {});
    await run(`new Promise((again) => {
      const status = document.getElementById('status'), retry = document.getElementById('retry');
      status.textContent = 'Нет связи с сервером. Проверь интернет или подожди минуту: возможно, он обновляется.';
      retry.hidden = false;
      const go = () => { status.textContent = 'Заводим мотор…'; retry.hidden = true; again(); };
      retry.onclick = go;
      setTimeout(go, 15000);
    })`);
  }
}

function openWindow(i) {
  const win = new BrowserWindow({
    ...place(i), minWidth: 960, minHeight: 640, title: 'Garage Wars', backgroundColor: '#0c1416', fullscreen: count === 1 && !!saved.window.full,
    // Рамку рисует сама игра, кнопки окна остаются системными.
    titleBarStyle: 'hidden', trafficLightPosition: { x: 11, y: 9 },
    ...(mac ? {} : { titleBarOverlay: { color: '#172a2c', symbolColor: '#fff3d4', height: BAR } }),
    webPreferences: {
      preload: join(import.meta.dirname, 'preload.cjs'), sandbox: true, contextIsolation: true, nodeIntegration: false, devTools: dev,
      // Окно без фокуса должно продолжать анимацию, а заставка звучит до первого клика.
      backgroundThrottling: false, autoplayPolicy: 'no-user-gesture-required',
    },
  });
  if (saved.window.max && count === 1 && !saved.window.full) win.maximize();
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', (e, target) => { if (new URL(target).origin !== origin) e.preventDefault(); });
  for (const [event, on] of [['enter-full-screen', true], ['leave-full-screen', false]]) win.on(event, () => win.webContents.send('full', on));
  win.on('close', () => {
    if (count > 1) return;
    saved.window = { ...win.getNormalBounds(), max: win.isMaximized(), full: win.isFullScreen() };
    save();
  });
  play(win).catch((e) => { if (!win.isDestroyed()) console.error('Игра не открылась:', e.message); });
}

// Второй запуск показывает уже открытую игру. При разработке окон несколько.
if (!dev && !app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', () => {
    const [win] = BrowserWindow.getAllWindows();
    if (win?.isMinimized()) win.restore();
    win?.focus();
  });
  // Без меню браузера: случайный Ctrl+R посреди раунда перезагрузил бы игру.
  Menu.setApplicationMenu(mac ? Menu.buildFromTemplate([{ role: 'appMenu' }, { role: 'editMenu' }, { role: 'windowMenu' }]) : null);
  app.setAppUserModelId('local.garage-wars');
  // Без await на верхнем уровне: Electron не станет готов, пока модуль не загрузится.
  app.whenReady().then(() => {
    trustServer();
    // Странице из сети не нужны камера, микрофон и прочее.
    session.defaultSession.setPermissionRequestHandler((_page, permission, done) => done(ALLOWED.has(permission)));
    session.defaultSession.setPermissionCheckHandler((_page, permission) => ALLOWED.has(permission));
    for (let i = 0; i < count; i++) openWindow(i);
  });
  app.on('window-all-closed', () => app.quit());
}
