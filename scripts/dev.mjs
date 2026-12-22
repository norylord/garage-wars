// npm run dev                  сервер + 2 окна игры
// npm run dev -- --windows 1   сервер + 1 окно
// npm run dev -- --windows 0   только сервер, игра откроется в браузере по адресу из консоли
import { spawn } from 'node:child_process';
import { parseArgs } from 'node:util';
import { createServer } from 'vite';

const { values } = parseArgs({ options: { windows: { type: 'string', default: '2' } } });
const windows = Number(values.windows);
if (!Number.isInteger(windows) || windows < 0 || windows > 4) {
  console.error('--windows: целое число от 0 до 4');
  process.exit(1);
}

const children = [];
let vite;
let stopping = false;
async function stop(code = 0) {
  if (stopping) return;
  stopping = true;
  for (const child of children) child.kill();
  await vite?.close();
  process.exit(code);
}
process.on('SIGINT', () => stop());
process.on('SIGTERM', () => stop());

const game = spawn(process.execPath, ['--import', 'tsx', 'server/index.ts'], { stdio: 'inherit' });
children.push(game);
game.on('exit', (code) => stop(code ?? 1));

vite = await createServer({ root: 'client', server: { fs: { allow: ['..'] } } });
await vite.listen();
const url = vite.resolvedUrls.local[0];
console.log(`Игра: ${url}`);

if (windows > 0) {
  const { default: electron } = await import('electron');
  const app = spawn(electron, ['.'], {
    stdio: 'inherit',
    env: { ...process.env, GAME_URL: url, GAME_WINDOWS: String(windows) },
  });
  children.push(app);
  app.on('exit', (code) => stop(code ?? 0));
}
