import { connect } from 'node:net';
import { createServer } from 'node:tls';

/** Зашифрованный вход в ту же игру: снимает TLS и передаёт байты обычному порту. Без шифрования часть провайдеров режет запросы на нестандартных портах. */
export function serveTls(key: Buffer, cert: Buffer, port: number, inner: number) {
  return createServer({ key, cert, handshakeTimeout: 10_000 }, (outside) => {
    const inside = connect(inner, '127.0.0.1');
    outside.setNoDelay(true);
    inside.setNoDelay(true);
    outside.pipe(inside).pipe(outside);
    outside.on('error', () => inside.destroy()).on('close', () => inside.destroy());
    inside.on('error', () => outside.destroy()).on('close', () => outside.destroy());
  }).listen(port);
}
