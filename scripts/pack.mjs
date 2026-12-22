// npm run pack -- --server   только игра и сервер, без приложений
// npm run pack   собирает установщики для друзей: release/installers
import { execFileSync, spawn } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { build } from 'vite';

const root = resolve(import.meta.dirname, '..'), out = resolve(root, 'release'), app = resolve(out, 'app');
const electron = createRequire(import.meta.url)('electron');
const { version } = JSON.parse(readFileSync(resolve(root, 'node_modules/electron/package.json'), 'utf8'));
const game = JSON.parse(readFileSync(resolve(root, 'package.json'), 'utf8'));
// Одна метка в игре и на сервере: по ней открытая игра узнаёт об обновлении.
const define = { 'process.env.BUILD': JSON.stringify(`${game.version}-${Date.now().toString(36)}`) };
const serverOnly = process.argv.includes('--server');
const env = resolve(root, '.env');
if (existsSync(env)) process.loadEnvFile(env);
const { GAME_URL: gameUrl, GAME_CERT: gameCert } = process.env;
if (!serverOnly && !URL.canParse(gameUrl ?? '')) throw new Error('Нужен адрес сервера: GAME_URL в .env, образец в .env.example');
if (!serverOnly && gameUrl.startsWith('https://') && !/^sha256\/.{43}=$/.test(gameCert ?? '')) throw new Error('Нужен отпечаток сертификата: GAME_CERT, его печатает npm run deploy');
const run = (cmd, ...args) => execFileSync(cmd, args, { stdio: ['ignore', 'ignore', 'inherit'] });

// Готовые установщики не трогаем, если собираем только сервер.
rmSync(serverOnly ? app : out, { recursive: true, force: true });
mkdirSync(app, { recursive: true });
await build({ configFile: false, define, root: resolve(root, 'client'), logLevel: 'warn', build: { outDir: resolve(app, 'client'), emptyOutDir: true, chunkSizeWarningLimit: 2000 } });
await build({
  configFile: false, define, root, logLevel: 'warn', ssr: { noExternal: true },
  build: { ssr: 'server/index.ts', outDir: resolve(app, 'server'), rolldownOptions: { output: { entryFileNames: 'index.mjs' } } },
});
writeFileSync(resolve(app, 'package.json'), JSON.stringify({ name: 'garage-wars', version: game.version, type: 'module' }));
// В приложении только окно: саму игру оно открывает с сервера.
const shell = resolve(out, 'shell');
cpSync(resolve(root, 'electron'), resolve(shell, 'electron'), { recursive: true });
writeFileSync(resolve(shell, 'package.json'), JSON.stringify({ name: 'garage-wars', productName: 'Garage Wars', version: game.version, type: 'module', main: 'electron/main.js', gameUrl, gameCert }));

// Вне проекта рядом нет node_modules, как и у друзей: сервер обязан запуститься и создать комнату.
const alone = mkdtempSync(join(tmpdir(), 'garage-wars-')), port = 2597;
cpSync(app, alone, { recursive: true });
const server = spawn(process.execPath, ['server/index.mjs'], { cwd: alone, env: { ...process.env, PORT: String(port), CLIENT_DIR: join(alone, 'client') }, stdio: ['ignore', 'ignore', 'inherit'] });
try {
  let ok = false;
  for (let i = 0; i < 40 && !ok && server.exitCode === null; i++) {
    await new Promise((done) => setTimeout(done, 250));
    const answer = await fetch(`http://localhost:${port}/matchmake/create/garage`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' }).catch(() => null);
    ok = !!answer?.ok && !!(await answer.json()).roomId && (await fetch(`http://localhost:${port}/`)).ok;
  }
  if (!ok) throw new Error('Собранный сервер не запускается отдельно от проекта');
} finally {
  server.kill();
  rmSync(alone, { recursive: true, force: true });
}

if (!serverOnly) {
  // Установщики: .dmg для macOS (Apple Silicon) и .exe для Windows. Собирает их electron-builder, оба на этом Mac.
  const icon = resolve(shell, 'icon.png');
  run(electron, resolve(root, 'scripts/icon.mjs'), resolve(root, 'electron/icon.svg'), icon);
  const { build: pack, Platform, Arch } = await import('electron-builder');
  await pack({
    targets: new Map([
      [Platform.MAC, new Map([[Arch.arm64, ['dmg']]])],
      [Platform.WINDOWS, new Map([[Arch.x64, ['nsis']]])],
    ]),
    publish: 'never',
    config: {
      appId: 'local.garage-wars', productName: 'Garage Wars', electronVersion: version, npmRebuild: false, asar: true,
      directories: { app: shell, output: resolve(out, 'installers') }, files: ['electron/**', 'package.json', '!**/node_modules/**'], // Библиотеки сервера приложению не нужны.
      // Из языков самого Chromium нужны только два: установщик заметно легче.
      electronLanguages: ['ru', 'en', 'en-US'],
      // Без подписи Apple Silicon не запустит приложение. «-» это локальная подпись, не сертификат Apple.
      mac: { icon, category: 'public.app-category.games', identity: '-', hardenedRuntime: false, gatekeeperAssess: false },
      dmg: { title: 'Garage Wars', artifactName: 'Garage-Wars-macOS.dmg', contents: [{ x: 150, y: 190 }, { x: 390, y: 190, type: 'link', path: '/Applications' }] },
      win: { icon },
      // Как у Discord: двойной клик, установка в профиль без прав администратора, ярлыки и сразу запуск.
      nsis: { oneClick: true, perMachine: false, createDesktopShortcut: 'always', shortcutName: 'Garage Wars', artifactName: 'Garage-Wars-Windows-Setup.exe', uninstallDisplayName: 'Garage Wars', language: '1049', installerLanguages: ['ru_RU'], differentialPackage: false },
    },
  });
  const { listPackage } = createRequire(import.meta.url)('@electron/asar');
  const extra = listPackage(resolve(out, 'installers/win-unpacked/resources/app.asar')).filter((f) => !/^[\\/](electron|package\.json)/.test(f));
  if (extra.length) throw new Error(`Лишнее в приложении: ${extra.slice(0, 5)}`);
  for (const name of ['Garage-Wars-macOS.dmg', 'Garage-Wars-Windows-Setup.exe']) {
    if (!existsSync(resolve(out, 'installers', name))) throw new Error(`Не собрался ${name}`);
    console.log(`Готово: release/installers/${name}`);
  }
}
