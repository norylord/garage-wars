// Ссылка на игру для браузера: сайт с обычным сертификатом пересылает всё на игровой сервер, где сертификат свой.
// GAME_URL=… GAME_CERT=… PORT=… pm2 start deploy/proxy.mjs --name garage-wars   (GAME_URL и GAME_CERT как в .env)
import { createServer } from 'node:net';
import { connect } from 'node:tls';

const { GAME_URL, GAME_CERT, HOST = '0.0.0.0', PORT } = process.env;
const { hostname, port } = new URL(GAME_URL);
if (!GAME_CERT || !PORT) throw new Error('Нужны GAME_CERT и PORT');

createServer((player) => {
  // Сертификат у игры свой: вместо обычной проверки сверяем отпечаток и до этого ничего не передаём.
  const game = connect({ host: hostname, port: Number(port) || 443, rejectUnauthorized: false }, () => {
    if (`sha256/${Buffer.from(game.getPeerCertificate().fingerprint256.replaceAll(':', ''), 'hex').toString('base64')}` !== GAME_CERT) return game.destroy(new Error('Чужой сертификат'));
    player.pipe(game).pipe(player);
  });
  player.setNoDelay(true);
  game.setNoDelay(true);
  player.on('error', () => game.destroy()).on('close', () => game.destroy());
  game.on('error', (e) => { console.error(e.message); player.destroy(); }).on('close', () => player.destroy());
}).listen(Number(PORT), HOST);
