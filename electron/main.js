import { BrowserWindow, app, dialog, session } from 'electron';
import pack from '../package.json' with { type: 'json' };

// Игра открывается прямо с сервера, поэтому у всех всегда свежая версия и архив заново качать не нужно.
// Новый архив понадобится, только если изменится сам этот файл или версия Electron.
const url = process.env.GAME_URL ?? pack.gameUrl; // Адрес вписывает scripts/pack.mjs.
const origin = new URL(url).origin;
const count = Number(process.env.GAME_WINDOWS) || 1;

/** Сертификат у сервера свой, поэтому приложение верит только ему: подменить игру по дороге нельзя. */
function trustServer() {
  const { hostname } = new URL(url);
  session.defaultSession.setCertificateVerifyProc((request, done) =>
    done(request.hostname !== hostname ? -3 : request.certificate.fingerprint === pack.gameCert ? 0 : -2));
}

const ALLOWED = new Set(['fullscreen', 'keyboardLock', 'clipboard-sanitized-write']);

/** Ждёт сервер. false: игрок решил выйти. */
async function waitServer() {
  while (!await session.defaultSession.fetch(url, { signal: AbortSignal.timeout(8000) }).then((r) => r.ok, () => false)) {
    const { response } = await dialog.showMessageBox({
      type: 'warning', title: 'Garage Wars', message: 'Нет связи с сервером игры',
      detail: 'Проверь интернет. Если он работает, сервер, скорее всего, обновляется: попробуй через минуту.',
      buttons: ['Повторить', 'Выйти'], defaultId: 0, cancelId: 1,
    });
    if (response === 1) return false;
  }
  return true;
}

function openWindows() {
  // Странице из сети не нужны камера, микрофон и прочее.
  session.defaultSession.setPermissionRequestHandler((_page, permission, done) => done(ALLOWED.has(permission)));
  session.defaultSession.setPermissionCheckHandler((_page, permission) => ALLOWED.has(permission));
  for (let i = 0; i < count; i++) {
    const win = new BrowserWindow({
      width: 960, height: 680, x: 40 + i * 480, y: 60 + i * 40, backgroundColor: '#0c1416',
      // Второе окно без фокуса должно продолжать анимацию, а заставка звучит до первого клика.
      webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false, backgroundThrottling: false, autoplayPolicy: 'no-user-gesture-required' },
    });
    win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    win.webContents.on('will-navigate', (e, target) => { if (new URL(target).origin !== origin) e.preventDefault(); });
    win.loadURL(url);
  }
}

// Без await на верхнем уровне: Electron не станет готов, пока модуль не загрузится.
app.whenReady().then(trustServer).then(waitServer).then((ok) => ok ? openWindows() : app.quit()).catch((e) => {
  dialog.showErrorBox('Garage Wars', `Не удалось запустить игру: ${e.message}`);
  app.quit();
});
app.on('window-all-closed', () => app.quit());
