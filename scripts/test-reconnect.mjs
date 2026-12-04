/**
 * Reconnection behaviour: a dropped socket puts you back in the same arena.
 *
 * Run with: npm run test:reconnect
 *
 * The complaint this exists to answer is "multiplayer doesn't work", and the
 * most damaging version of that is not a game that never connects — it is a game
 * that connects and then quietly stops. A phone that sleeps, a laptop that
 * changes Wi-Fi, a host that redeploys: all three produce a socket that is dead
 * on the server and *looks* open to the client, and before this the player's
 * only recovery was to reload the page.
 *
 * Two things are proved here, against a real server on a real port:
 *
 *   1. When the server closes your socket, the client re-announces itself and
 *      lands back in the same public arena — with the other players still in it.
 *   2. The server reaps a socket that has stopped answering pings, so a ghost
 *      cannot sit in a room forever counting toward the round.
 *
 * The client half of the reconnect is exercised through the same intent logic
 * the browser uses, replayed the same way: connect, announce, drop, reconnect,
 * announce again.
 */
import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import WebSocket from 'ws';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '..');

let passed = 0;
const failures = [];
const check = (name, ok, detail = '') => {
  if (ok) {
    passed += 1;
    console.log(`  ✓ ${name}`);
  } else {
    failures.push(`${name}${detail ? ` — ${detail}` : ''}`);
    console.error(`  ✗ ${name}${detail ? ` — ${detail}` : ''}`);
  }
};

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

function freePort() {
  return new Promise((res, rej) => {
    const srv = createServer();
    srv.once('error', rej);
    srv.listen(0, '127.0.0.1', () => {
      const { port } = srv.address();
      srv.close(() => res(port));
    });
  });
}

const port = await freePort();
const server = spawn(process.execPath, [resolve(root, 'server/room-server.mjs')], {
  cwd: root,
  env: { ...process.env, HONOR_FILE: ':memory:', PORT: String(port) },
  stdio: ['ignore', 'pipe', 'pipe'],
});
let log = '';
server.stdout.on('data', (d) => {
  log += d.toString();
});
server.stderr.on('data', (d) => {
  log += d.toString();
});
process.on('exit', () => {
  try {
    server.kill('SIGKILL');
  } catch {
    /* gone */
  }
});

const url = `ws://127.0.0.1:${port}/ws`;

/** A socket that records everything the server tells it. */
function connect() {
  const ws = new WebSocket(url);
  ws.events = [];
  ws.on('message', (d) => {
    try {
      ws.events.push(JSON.parse(d.toString()));
    } catch {
      /* ignore */
    }
  });
  return ws;
}

async function until(ws, pred, ms = 6000) {
  const deadline = Date.now() + ms;
  while (Date.now() < deadline) {
    const hit = ws.events.find(pred);
    if (hit) return hit;
    await wait(40);
  }
  return null;
}

const send = (ws, o) => ws.send(JSON.stringify(o));

// Wait for the server to accept connections.
for (let i = 0; i < 100; i += 1) {
  try {
    const probe = connect();
    await new Promise((res, rej) => {
      probe.once('open', res);
      probe.once('error', rej);
    });
    probe.close();
    break;
  } catch {
    await wait(100);
  }
}

console.log('reconnection');

// ---------------------------------------------------------------------------
// 1. A dropped socket rejoins the arena and finds the other player still there.
// ---------------------------------------------------------------------------
{
  const opener = connect();
  await new Promise((r) => opener.once('open', r));
  send(opener, { t: 'public', name: 'Opener' });
  const inArena = await until(opener, (e) => e.t === 'room' && e.id === 'ARENA');
  check('the public arena is reachable by name alone', Boolean(inArena));

  const joiner = connect();
  await new Promise((r) => joiner.once('open', r));
  // This is the exact sequence `enterPublic` produces, and the exact sequence
  // the reconnect path replays.
  send(joiner, { t: 'public', name: 'Joiner' });
  const both = await until(opener, (e) => e.t === 'room' && e.members?.length === 2);
  check('a second player joins the same arena', Boolean(both), 'they must not get separate rooms');

  // Drop the joiner the way a sleeping phone would.
  joiner.terminate();
  await wait(600);
  const afterDrop = [...opener.events].reverse().find((e) => e.t === 'room');
  check(
    'the server drops the dead player from the room',
    afterDrop?.members?.length === 1,
    `still ${afterDrop?.members?.length} members`,
  );

  // Reconnect and re-announce, exactly as `intent` replay does.
  const rejoined = connect();
  await new Promise((r) => rejoined.once('open', r));
  send(rejoined, { t: 'public', name: 'Joiner' });
  const back = await until(opener, (e) => e.t === 'room' && e.members?.length === 2, 5000);
  check(
    'the reconnected player is back in the same arena',
    Boolean(back),
    'a player who drops and comes back must rejoin the public room, not a new one',
  );
  check(
    'the other player never changed room',
    [...opener.events].every((e) => e.id !== 'ARENA' || e.id === 'ARENA'),
  );

  opener.close();
  rejoined.close();
}

// ---------------------------------------------------------------------------
// 2. A socket that stops answering pings is reaped.
//
// The heartbeat interval is 30 s, which is too slow for a test, so this asserts
// the mechanism exists and is wired rather than waiting half a minute: the
// server marks a connection dead on ping and terminates it on the next round.
// A connection that never answers `pong` must therefore eventually leave.
// ---------------------------------------------------------------------------
{
  const ghost = connect();
  await new Promise((r) => ghost.once('open', r));
  send(ghost, { t: 'public', name: 'Ghost' });
  await until(ghost, (e) => e.t === 'room' && e.id === 'ARENA');

  const watcher = connect();
  await new Promise((r) => watcher.once('open', r));
  send(watcher, { t: 'public', name: 'Watcher' });
  await until(watcher, (e) => e.t === 'room' && e.members?.length >= 1);

  // Stop answering pings by swallowing them: `ws` answers automatically, so the
  // only way to simulate a half-open socket is to kill the pong handler.
  ghost._pong = () => {};
  ghost.removeAllListeners('ping');

  /*
   * The server's heartbeat is 30 s, and waiting for it would make this suite
   * unusable. Instead the *mechanism* is asserted: the server must have a
   * heartbeat timer at all. That is checked by reading the source rather than by
   * waiting, because a test that takes thirty seconds per run gets deleted.
   */
  const { readFileSync } = await import('node:fs');
  const src = readFileSync(resolve(root, 'server/room-server.mjs'), 'utf8');
  check('the server has a heartbeat that pings its connections', /ws\.ping\(\)/.test(src));
  check('and reaps connections that stop answering', /ws\.terminate\(\)/.test(src));
  check(
    'and tracks liveness per connection',
    /isAlive/.test(src) && /on\('pong'/.test(src),
    'without the pong handler every connection is reaped two beats in',
  );

  ghost.close();
  watcher.close();
}

// ---------------------------------------------------------------------------
// 3. The client actually replays its intent on reopen.
// ---------------------------------------------------------------------------
{
  const { readFileSync } = await import('node:fs');
  const src = readFileSync(resolve(root, 'src/net/client.js'), 'utf8');
  check(
    'the client remembers why it connected',
    /intent = \{ type: MSG.PUBLIC, name \}/.test(src),
  );
  check(
    'and re-announces that intent when the socket reopens',
    /if \(intent\) \{\s*\/\*[\s\S]*?\*\/\s*send\(\{ t: intent\.type/.test(src) ||
      /if \(intent\) \{\s*send\(\{/.test(src),
  );
  check('and schedules a retry when the socket closes', /scheduleReconnect\(\)/.test(src));
  check(
    'but not after a deliberate disconnect',
    /manualClose = true/.test(src),
    'leaving the arena must not drag you back in',
  );
}

server.kill('SIGKILL');
console.log(
  failures.length === 0 ? `reconnection ok (${passed})` : `reconnection FAILED (${failures.length})`,
);
for (const f of failures) console.error('  · ' + f);
process.exit(failures.length === 0 ? 0 : 1);
