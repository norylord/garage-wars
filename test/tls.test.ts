import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { createServer } from 'node:http';
import { get } from 'node:https';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { serveTls } from '../server/tls.ts';

test('через TLS приходит тот же ответ, а обрыв снаружи закрывает соединение внутри', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'garage-tls-')), key = join(dir, 'key.pem'), cert = join(dir, 'cert.pem');
  execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '1', '-subj', '/CN=test', '-keyout', key, '-out', cert], { stdio: 'ignore' });
  const body = 'x'.repeat(300_000), inner = createServer((req, res) => { if (req.url === '/big') res.end(body); });
  await new Promise<void>((done) => { inner.listen(0, '127.0.0.1', done); });
  const outer = serveTls(readFileSync(key), readFileSync(cert), 0, (inner.address() as AddressInfo).port);
  await new Promise((done) => { outer.once('listening', done); });
  const options = { port: (outer.address() as AddressInfo).port, rejectUnauthorized: false, agent: false } as const;
  const text = await new Promise<string>((done, fail) => { get({ ...options, path: '/big' }, (res) => { let s = ''; res.on('data', (d) => { s += d; }).on('end', () => done(s)); }).on('error', fail); });
  assert.equal(text, body);
  const closed = new Promise<void>((done) => { inner.once('request', (req) => { req.socket.once('close', () => done()); hanging.destroy(); }); });
  const hanging = get({ ...options, path: '/hang' }).on('error', () => {});
  await closed;
  outer.close(); inner.close();
  rmSync(dir, { recursive: true, force: true });
});
