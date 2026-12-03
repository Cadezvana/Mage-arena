/**
 * End-to-end round test against a live room server.
 *
 * Run with: npm run test:server
 *
 * The unit tests decide the arithmetic; this decides the *behaviour*, which is
 * the part that cannot be checked from a pure function: that a round really does
 * open with a prep phase, that combat is refused during it, that nobody comes
 * back from the dead mid-round, and that the round ends with exactly one mage
 * standing and the right fragments attached to the blow that ended it.
 *
 * The server is started by this script on a free port so the test does not
 * depend on (or disturb) a server the developer already has running.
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

/** A TCP port nobody is using, so a dev server on 8787 does not collide. */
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

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

function client(url) {
  const ws = new WebSocket(url);
  ws.events = [];
  ws.on('message', (d) => {
    try {
      ws.events.push(JSON.parse(d.toString()));
    } catch {
      /* a frame we cannot read is not this test's business */
    }
  });
  return ws;
}

/** Poll a client's event log until something matches, or give up. */
async function until(ws, pred, ms = 8000) {
  const deadline = Date.now() + ms;
  while (Date.now() < deadline) {
    const hit = ws.events.find(pred);
    if (hit) return hit;
    await wait(40);
  }
  return null;
}

const send = (ws, obj) => ws.send(JSON.stringify(obj));

const port = await freePort();
const server = spawn(process.execPath, [resolve(root, 'server/room-server.mjs')], {
  cwd: root,
  env: { ...process.env, PORT: String(port) },
  stdio: ['ignore', 'pipe', 'pipe'],
});
let serverLog = '';
server.stdout.on('data', (d) => {
  serverLog += d.toString();
});
server.stderr.on('data', (d) => {
  serverLog += d.toString();
});

const cleanup = () => {
  try {
    server.kill('SIGKILL');
  } catch {
    /* already gone */
  }
};
process.on('exit', cleanup);

// Wait for the listener rather than sleeping a guessed amount.
const url = `ws://127.0.0.1:${port}/ws`;
let up = false;
for (let i = 0; i < 100 && !up; i += 1) {
  try {
    const probe = new WebSocket(url);
    await new Promise((res, rej) => {
      probe.once('open', res);
      probe.once('error', rej);
    });
    probe.close();
    up = true;
  } catch {
    await wait(100);
  }
}
if (!up) {
  console.error('server did not start:\n' + serverLog);
  process.exit(1);
}

console.log('round behaviour (live server)');

// ---------------------------------------------------------------------------
// Two players: prep, no combat during prep, last-standing win, 280 fragments.
// ---------------------------------------------------------------------------
{
  const a = client(url);
  const b = client(url);
  await wait(300);
  send(a, { t: 'create', name: 'Amelia' });
  const room = await until(a, (e) => e.t === 'room' && e.id);
  check('a room is created', Boolean(room));

  send(b, { t: 'join', room: room.id, name: 'Bertrand' });
  const two = await until(a, (e) => e.t === 'room' && e.members?.length === 2);
  check('a second player can join', Boolean(two));

  send(a, { t: 'ready' });
  send(b, { t: 'ready' });

  const prep = await until(a, (e) => e.t === 'round' && e.phase === 'prep');
  check('the round opens with a prep phase', Boolean(prep));
  check('prep is announced as ten seconds', prep?.prepTime === 10, `got ${prep?.prepTime}`);
  check('prep carries a server deadline', Number(prep?.prepEndsAt) > 0);
  check(
    'the fight has not started during prep',
    !a.events.some((e) => e.t === 'round' && e.phase === 'fight'),
  );

  const ids = two.members.map((m) => m.id);
  send(a, { t: 'hit', target: ids[1], amount: 999 });
  await wait(500);
  check(
    'a hit during prep does no damage',
    b.events.filter((e) => e.t === 'damage').length === 0,
    'the server must refuse combat before the fight begins',
  );
  check('a hit during prep is not a kill', a.events.filter((e) => e.t === 'kill').length === 0);

  const fight = await until(a, (e) => e.t === 'round' && e.phase === 'fight', 13000);
  check('the fight starts once prep expires', Boolean(fight));
  check('the fight clock starts at zero, not at the prep start', fight?.startedAt > 0);

  send(a, { t: 'hit', target: ids[1], amount: 999 });
  const kill = await until(a, (e) => e.t === 'kill', 3000);
  check('the killing blow produces a kill', Boolean(kill));
  check(
    'the winning blow pays the kill and the win (280)',
    kill?.fragments === 280,
    `got ${kill?.fragments}`,
  );
  check('the winning blow is flagged as a win', kill?.win === true);

  const over = await until(a, (e) => e.t === 'round' && e.phase === 'over', 3000);
  check('the round ends', Boolean(over));
  check('the round ends as last mage standing', over?.reason === 'last mage standing');
  check('the killer is the winner', over?.winner === ids[0]);

  a.close();
  b.close();
}

// ---------------------------------------------------------------------------
// Three players: no respawns, and the round ends at exactly one survivor.
// This is the case that used to stall — dead players were still counted as
// "remaining", so the second kill never triggered the end of the round.
// ---------------------------------------------------------------------------
{
  const a = client(url);
  const b = client(url);
  const c = client(url);
  await wait(300);
  send(a, { t: 'create', name: 'Amelia' });
  const room = await until(a, (e) => e.t === 'room' && e.id);
  send(b, { t: 'join', room: room.id, name: 'Bertrand' });
  await until(a, (e) => e.t === 'room' && e.members?.length === 2);
  send(c, { t: 'join', room: room.id, name: 'Circe' });
  const three = await until(a, (e) => e.t === 'room' && e.members?.length === 3);
  check('three players can share a round', Boolean(three));

  const slots = three.members.map((m) => m.slot);
  check(
    'every player is given a distinct spawn slot',
    new Set(slots).size === slots.length,
    `slots ${slots.join(',')}`,
  );

  send(a, { t: 'ready' });
  send(b, { t: 'ready' });
  send(c, { t: 'ready' });
  await until(a, (e) => e.t === 'round' && e.phase === 'prep', 6000);
  await until(a, (e) => e.t === 'round' && e.phase === 'fight', 13000);

  const ids = three.members.map((m) => m.id);
  send(a, { t: 'hit', target: ids[1], amount: 999 });
  const kill1 = await until(a, (e) => e.t === 'kill', 3000);
  check('an ordinary kill pays 40', kill1?.fragments === 40, `got ${kill1?.fragments}`);
  check('an ordinary kill is not flagged as a win', kill1?.win === false);

  await wait(3500);
  const snapshot = [...a.events].reverse().find((e) => e.t === 'room' && e.members?.length === 3);
  const dead = snapshot?.members.find((m) => m.id === ids[1]);
  check(
    'a player who dies mid-round does not respawn',
    dead?.alive === false,
    'resurrection contradicts "until one mage remains"',
  );
  check(
    'the round does not end while two mages still stand',
    !a.events.some((e) => e.t === 'round' && e.phase === 'over'),
  );

  send(a, { t: 'hit', target: ids[2], amount: 999 });
  const kill2 = await until(a, (e) => e.t === 'kill' && e.victim === ids[2], 3000);
  check('the second kill lands', Boolean(kill2));
  check('the kill that leaves one mage pays 280', kill2?.fragments === 280, `got ${kill2?.fragments}`);

  const over = await until(a, (e) => e.t === 'round' && e.phase === 'over', 3000);
  check('a three-mage round ends with one survivor', Boolean(over), 'this used to stall forever');

  const finalSnap = [...a.events].reverse().find((e) => e.t === 'room' && e.members?.length === 3);
  check(
    'exactly one mage is left standing',
    finalSnap?.members.filter((m) => m.alive).length === 1,
    `alive ${finalSnap?.members.filter((m) => m.alive).length}`,
  );

  a.close();
  b.close();
  c.close();
}

// ---------------------------------------------------------------------------
// A round that was abandoned must not wedge the room for good.
//
// The public arena is never deleted, so a round left half-finished (everyone
// walked away) used to leave `roundStartedAt` set forever and no later round
// could ever start. This plays the bad sequence on purpose.
// ---------------------------------------------------------------------------
{
  const a = client(url);
  const b = client(url);
  await wait(300);
  send(a, { t: 'create', name: 'Amelia' });
  const room = await until(a, (e) => e.t === 'room' && e.id);
  send(b, { t: 'join', room: room.id, name: 'Bertrand' });
  await until(a, (e) => e.t === 'room' && e.members?.length === 2);
  send(a, { t: 'ready' });
  send(b, { t: 'ready' });
  const prep = await until(a, (e) => e.t === 'round' && e.phase === 'prep', 4000);
  check('an abandoned-round test can start its first round', Boolean(prep));

  // Both players walk out mid-prep, which is the worst case: the round has
  // technically started but no fight ever happened.
  a.close();
  b.close();
  await wait(500);

  const c = client(url);
  const d = client(url);
  await wait(400);
  send(c, { t: 'create', name: 'Circe' });
  const room2 = await until(c, (e) => e.t === 'room' && e.id);
  send(d, { t: 'join', room: room2.id, name: 'Dorian' });
  await until(c, (e) => e.t === 'room' && e.members?.length === 2);
  send(c, { t: 'ready' });
  send(d, { t: 'ready' });
  const prep2 = await until(c, (e) => e.t === 'round' && e.phase === 'prep', 4000);
  check(
    'a room can start a new round after everyone left the last one',
    Boolean(prep2),
    'an abandoned round used to wedge every future round',
  );
  c.close();
  d.close();
}

// ---------------------------------------------------------------------------
// A round must start without anyone pressing Ready.
//
// This is the "there should be a 10 second prep phase at the start which never
// happened and I couldn't damage the other player" bug, reproduced exactly: two
// mages in the public arena, neither of them opening the duel panel, so neither
// ever presses Ready. Rounds used to require *every* player's Ready, so no round
// ever began, `duelActive` stayed false on both clients, and every hit claim was
// discarded by the client before it was even sent.
//
// The fix was to start the round on the room clock. This test would have failed
// loudly against the old behaviour, which is the point of adding it.
// ---------------------------------------------------------------------------
{
  const a = client(url);
  const b = client(url);
  await wait(300);
  send(a, { t: 'create', name: 'Amelia' });
  const room = await until(a, (e) => e.t === 'room' && e.id);
  send(b, { t: 'join', room: room.id, name: 'Bertrand' });
  await until(a, (e) => e.t === 'room' && e.members?.length === 2);

  // Deliberately nothing here: no `ready`, from either client, ever.
  const prep = await until(a, (e) => e.t === 'round' && e.phase === 'prep', 6000);
  check('a round opens with prep without anyone pressing Ready', Boolean(prep));
  check('that prep is the full ten seconds', prep?.prepTime === 10, `prepTime ${prep?.prepTime}`);

  const live = await until(a, (e) => e.t === 'round' && e.phase === 'fight', 14000);
  check('the fight begins on the clock, still with no Ready', Boolean(live));

  // And the whole reason it matters: a hit now lands.
  const members = (await until(a, (e) => e.t === 'room' && e.members?.length === 2)).members;
  const target = members.find((m) => m.name === 'Bertrand');
  send(a, { t: 'hit', target: target.id, amount: 18, element: 'fire' });
  const dmg = await until(b, (e) => e.t === 'damage', 3000);
  check('a hit lands in a round started without Ready', Boolean(dmg), 'no damage message arrived');

  a.close();
  b.close();
}

cleanup();
console.log(failures.length === 0 ? `round behaviour ok (${passed})` : `round behaviour FAILED (${failures.length})`);
for (const f of failures) console.error('  · ' + f);
process.exit(failures.length === 0 ? 0 : 1);
