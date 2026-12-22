// npm run pack -- --server   только игра и сервер, без приложений
// npm run pack   собирает приложение для друзей: release/*.zip для macOS (Apple Silicon) и Windows (x64)
import { execFileSync, spawn } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { build } from 'vite';

const root = resolve(import.meta.dirname, '..'), out = resolve(root, 'release'), app = resolve(out, 'app');
// @electron/get ставится вместе с electron, отдельная зависимость не нужна.
const { downloadArtifact } = await import(createRequire(resolve(root, 'node_modules/electron/install.js')).resolve('@electron/get'));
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

// Готовые архивы не трогаем, если собираем только сервер.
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

for (const [platform, arch] of serverOnly ? [] : [['darwin', 'arm64'], ['win32', 'x64']]) {
  const zip = await downloadArtifact({ version, platform, arch, artifactName: 'electron' });
  const dir = resolve(out, `Garage Wars ${platform === 'darwin' ? 'macOS' : 'Windows'}`);
  run('ditto', '-x', '-k', zip, dir);
  if (platform === 'darwin') {
    const bundle = resolve(dir, 'Garage Wars.app');
    renameSync(resolve(dir, 'Electron.app'), bundle);
    const plist = resolve(bundle, 'Contents/Info.plist');
    for (const key of ['CFBundleName', 'CFBundleDisplayName']) run('plutil', '-replace', key, '-string', 'Garage Wars', plist);
    run('plutil', '-replace', 'CFBundleIdentifier', '-string', 'local.garage-wars', plist);
    cpSync(shell, resolve(bundle, 'Contents/Resources/app'), { recursive: true });
    // Без подписи Apple Silicon не запустит изменённое приложение. Это локальная подпись, не сертификат Apple.
    run('codesign', '--force', '--deep', '--sign', '-', bundle);
  } else {
    renameSync(resolve(dir, 'electron.exe'), resolve(dir, 'Garage Wars.exe'));
    cpSync(shell, resolve(dir, 'resources/app'), { recursive: true });
  }
  run('ditto', '-c', '-k', '--keepParent', dir, `${dir}.zip`);
  console.log(`Готово: ${dir}.zip`);
}
