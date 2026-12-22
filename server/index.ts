import { readFileSync } from 'node:fs';
import { defineRoom, defineServer } from 'colyseus';
import { WebSocketTransport } from '@colyseus/ws-transport';
import { GarageRoom } from './GarageRoom.ts';
import { serveTls } from './tls.ts';

const port = Number(process.env.PORT) || 2567;
// В собранном приложении сервер сам отдаёт файлы игры, в разработке это делает Vite.
const clientDir = process.env.CLIENT_DIR;
const server = defineServer({
  // Явно: иначе Colyseus ищет этот пакет по имени при запуске, а в собранном приложении node_modules нет.
  transport: new WebSocketTransport(),
  rooms: { garage: defineRoom(GarageRoom) },
  express: (app) => {
    // По метке сборки открытая игра узнаёт, что пора обновиться.
    app.get('/version', (_req: unknown, res: { type(t: string): { send(body: string): void } }) => res.type('text/plain').send(process.env.BUILD ?? ''));
    if (clientDir) app.get(/^\/(?:index\.html|assets\/[\w.-]+)?$/, (req: { path: string }, res: { sendFile(path: string, options: { root: string }): void }) => {
      res.sendFile(req.path === '/' ? 'index.html' : req.path.slice(1), { root: clientDir });
    });
  },
});
await server.listen(port, process.env.HOST);
const { TLS_DIR, TLS_PORT } = process.env;
if (TLS_DIR) serveTls(readFileSync(`${TLS_DIR}/key.pem`), readFileSync(`${TLS_DIR}/cert.pem`), Number(TLS_PORT) || 8080, port);
console.log(`Сервер готов: порт ${port}`);
