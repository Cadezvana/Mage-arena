import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { once } from 'node:events';
import WebSocket from 'ws';

const probe = createServer();
probe.listen(0, '127.0.0.1');
await once(probe, 'listening');
const port = probe.address().port;
await new Promise((resolve) => probe.close(resolve));
const server = spawn(process.execPath, ['server/room-server.mjs'], { env: { ...process.env, HONOR_FILE: ':memory:', HOST: '127.0.0.1', PORT: String(port) }, stdio: ['ignore', 'pipe', 'pipe'] });
let log = '';
server.stdout.on('data', (d) => { log += d; });
server.stderr.on('data', (d) => { log += d; });
const sockets = [];
try {
  await Promise.race([
    new Promise((resolve, reject) => {
      server.stdout.on('data', () => { if (log.includes('one shared arena')) resolve(); });
      server.once('exit', () => reject(new Error(`Server exited: ${log}`)));
    }),
    new Promise((_, reject) => { const timer = setTimeout(() => reject(new Error('Server startup timed out')), 5000); timer.unref(); }),
  ]);
  const open = async () => { const ws = new WebSocket(`ws://127.0.0.1:${port}/ws`); sockets.push(ws); await once(ws, 'open'); return ws; };
  const bad = await open();
  bad.on('error', () => {});
  const closed = once(bad, 'close');
  bad.send('x'.repeat(17000));
  const [code] = await closed;
  assert.equal(code, 1009, 'oversized frames are closed');
  const good = await open();
  const pong = new Promise((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error('No pong after oversized peer')), 3000);
    good.on('message', (raw) => { const msg = JSON.parse(raw); if (msg.t === 'pong') { clearTimeout(timeout); resolve(msg); } });
  });
  good.send(JSON.stringify({ t: 'ping', at: 42 }));
  assert.equal((await pong).at, 42);
  assert.equal(server.exitCode, null, 'server remains alive after oversized frame');
  console.log('Live traffic limits passed.');
} finally {
  for (const ws of sockets) ws.terminate();
  server.kill('SIGTERM');
}
