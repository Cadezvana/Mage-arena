/**
 * End-to-end arena test against a live room server.
 *
 * Run with: npm run test:server
 *
 * The unit tests decide the arithmetic; this decides the *behaviour*, which is
 * the part that cannot be checked from a pure function: that anyone who asks
 * lands in the same always-open arena, that a hit claim filed the instant a
 * projectile touches a body is accepted without any round ceremony, that the
 * server referees rate, aliveness and clamping, that a kill pays its fragments
 * and nothing else, and that the fallen are back on their feet a couple of
 * seconds later — in a field that never ends.
 *
 * The server is started by this script on a free port so the test does not
 * depend on (or disturb) a server the developer already has running.
 */
import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import WebSocket from 'ws';
import {
  PROTOCOL_VERSION,
  STARTING_HP,
  RESPAWN_DELAY,
  FRAGMENTS_PER_KILL,
} from '../src/net/protocol.js';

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

/** The most recent room snapshot a client has been given. */
const latestRoom = (ws, pred = () => true) =>
  [...ws.events].reverse().find((e) => e.t === 'room' && pred(e));

const send = (ws, obj) => ws.send(JSON.stringify(obj));

/** Join the public arena and wait until the room list names us. */
async function joinArena(ws, name) {
  send(ws, { t: 'public', name });
  const welcome = await until(ws, (e) => e.t === 'welcome' && e.room);
  const room = await until(ws, (e) => e.t === 'room' && e.you);
  return { welcome, room };
}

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

console.log('arena behaviour (live server)');

// ---------------------------------------------------------------------------
// One shared arena: anyone who asks lands in the same field, no ceremony.
// ---------------------------------------------------------------------------
{
  const a = client(url);
  const b = client(url);
  await wait(300);

  const ja = await joinArena(a, 'Amelia');
  check('asking for the arena puts you in it', Boolean(ja.room), 'no room message arrived');
  check(
    'the welcome carries protocol version 2 and the shared room id',
    ja.welcome?.version === PROTOCOL_VERSION && ja.welcome?.room === 'ARENA',
    `got ${JSON.stringify(ja.welcome)}`,
  );
  check('there are no rounds to wait for', !a.events.some((e) => e.t === 'round'));

  const jb = await joinArena(b, 'Bertrand');
  const two = await until(a, (e) => e.t === 'room' && e.members?.length === 2);
  check('a second mage lands in the same arena', Boolean(two), 'they got separate rooms');
  check(
    'both see the same room id',
    two?.id === 'ARENA' && jb.room?.id === 'ARENA',
  );

  const slots = two.members.map((m) => m.slot);
  check(
    'every mage is given a distinct spawn slot',
    new Set(slots).size === slots.length,
    `slots ${slots.join(',')}`,
  );

  a.close();
  b.close();
}

// ---------------------------------------------------------------------------
// Combat: a claim is accepted the instant it arrives, and the server referees.
// ---------------------------------------------------------------------------
{
  const a = client(url);
  const b = client(url);
  await wait(300);
  await joinArena(a, 'Amelia');
  await joinArena(b, 'Bertrand');
  const two = await until(a, (e) => e.t === 'room' && e.members?.length === 2);
  const aId = two.members.find((m) => m.name === 'Amelia').id;
  const bId = two.members.find((m) => m.name === 'Bertrand').id;

  // 1. An ordinary claim lands, server-side, immediately — no prep, no round.
  send(a, { t: 'hit', target: bId, amount: 18, element: 'fire' });
  const dmg = await until(b, (e) => e.t === 'damage', 3000);
  check('a hit claim lands without any round gate', Boolean(dmg), 'no damage message arrived');
  check(
    'the damage names its source and the health it left',
    dmg?.from === aId && dmg?.amount === 18 && dmg?.hp === STARTING_HP - 18,
    `got ${JSON.stringify(dmg)}`,
  );
  check(
    'the shooter is not told they hurt themselves',
    !a.events.some((e) => e.t === 'damage'),
  );

  // 2. The rate limit: faster than the fastest spell could physically land.
  send(a, { t: 'hit', target: bId, amount: 18 });
  await wait(150);
  check(
    'a claim faster than the rate limit is refused',
    b.events.filter((e) => e.t === 'damage').length === 1,
    'the server must not machine-gun damage',
  );

  // 3. After the gap, the next claim is fine again — and a nonsense amount
  //    falls back to the default rather than to zero or NaN.
  await wait(400);
  send(a, { t: 'hit', target: bId, amount: 'banana' });
  const dmg2 = await until(b, (e) => e.t === 'damage' && e !== dmg, 3000);
  check(
    'a non-numeric claim amount falls back to 18',
    dmg2?.amount === 18 && dmg2?.hp === STARTING_HP - 36,
    `got ${JSON.stringify(dmg2)}`,
  );

  // 4. Hits on yourself, on the dead, and on nobody are all ignored.
  await wait(400);
  send(a, { t: 'hit', target: aId, amount: 18 });
  send(a, { t: 'hit', target: 'no-such-mage', amount: 18 });
  await wait(300);
  check(
    'self-hits and hits on nobody change nothing',
    !a.events.some((e) => e.t === 'damage'),
  );

  // 5. The killing blow: clamped damage, a kill broadcast worth 40, and the
  //    victim marked down — with no "win" anywhere, because there is no round.
  await wait(400);
  send(a, { t: 'hit', target: bId, amount: 999 });
  const kill = await until(a, (e) => e.t === 'kill', 3000);
  check('the killing blow produces a kill', Boolean(kill));
  check(
    `the kill pays exactly ${FRAGMENTS_PER_KILL} fragments`,
    kill?.fragments === FRAGMENTS_PER_KILL,
    `got ${kill?.fragments}`,
  );
  check('the kill carries no win bonus — there are no rounds', kill?.win === undefined);
  check(
    'the kill names both mages',
    kill?.killerName === 'Amelia' && kill?.victimName === 'Bertrand',
  );
  const downed = await until(a, (e) => e.t === 'room' && e.members?.find((m) => m.id === bId)?.alive === false, 3000);
  check('the fallen are marked down in the room list', Boolean(downed));

  // 6. You cannot hit someone who is already down. (Counted, not scanned: the
  //    killing blow's own damage frame legitimately carries hp 0.)
  await wait(400);
  const dmgBefore = b.events.filter((e) => e.t === 'damage').length;
  send(a, { t: 'hit', target: bId, amount: 50 });
  await wait(300);
  check(
    'a hit on a downed mage is refused',
    b.events.filter((e) => e.t === 'damage').length === dmgBefore,
    'the server dealt damage to a mage who was already down',
  );

  // 7. Respawn: a pause, not an elimination.
  await wait(RESPAWN_DELAY * 1000 + 900);
  const back = latestRoom(b, (e) => e.members?.find((m) => m.id === bId)?.alive === true);
  const me = back?.members.find((m) => m.id === bId);
  check(
    'the fallen respawn with full health',
    Boolean(back) && me?.hp === STARTING_HP,
    `got ${JSON.stringify(me)}`,
  );

  a.close();
  b.close();
}

// ---------------------------------------------------------------------------
// Casts are relayed to everyone else — and never echoed back to the shooter.
// ---------------------------------------------------------------------------
{
  const a = client(url);
  const b = client(url);
  await wait(300);
  await joinArena(a, 'Amelia');
  await joinArena(b, 'Bertrand');
  await until(a, (e) => e.t === 'room' && e.members?.length === 2);

  send(a, {
    t: 'cast',
    element: 'fire',
    title: 'Firebolt',
    kind: 'bolt',
    power: 2,
    damage: 30,
    x: 1, y: 2, z: 3,
    dx: 0, dy: 0, dz: 1,
  });
  const relayed = await until(b, (e) => e.t === 'cast', 3000);
  check('a cast is relayed to the other mage', Boolean(relayed));
  check(
    'the relay carries who fired it, so contact claims can be attributed',
    relayed?.element === 'fire' && typeof relayed?.from === 'string' && relayed.from.length > 0,
    `got ${JSON.stringify(relayed)}`,
  );
  await wait(300);
  check(
    'the shooter does not receive their own cast back',
    !a.events.some((e) => e.t === 'cast'),
  );

  a.close();
  b.close();
}

// ---------------------------------------------------------------------------
// The arena outlives everyone who is in it.
// ---------------------------------------------------------------------------
{
  const a = client(url);
  const b = client(url);
  await wait(300);
  await joinArena(a, 'Amelia');
  await joinArena(b, 'Bertrand');
  await until(a, (e) => e.t === 'room' && e.members?.length === 2);

  const aId = latestRoom(a).members.find((m) => m.name === 'Amelia').id;
  a.close();
  const left = await until(b, (e) => e.t === 'peerleft' && e.id === aId, 3000);
  check('a departure is announced', Boolean(left));
  const after = await until(b, (e) => e.t === 'room' && e.members?.length === 1, 3000);
  check('the room list shrinks instead of ending', Boolean(after));

  // And a stranger can walk into the same field afterwards.
  const c = client(url);
  await wait(300);
  const jc = await joinArena(c, 'Circe');
  check(
    'the arena is still there for the next mage',
    Boolean(jc.room) && jc.room.id === 'ARENA',
    'the room vanished with its last occupant',
  );

  b.close();
  c.close();
}

// ---------------------------------------------------------------------------
{
  const a = client(url);
  const b = client(url);
  await wait(300);
  await joinArena(a, 'Dalla');
  await joinArena(b, 'Ewan');
  const two = await until(a, (e) => e.t === 'room' && e.members?.length === 2);
  const aId = two.members.find((m) => m.name === 'Dalla').id;
  const bId = two.members.find((m) => m.name === 'Ewan').id;

  // Dalla declares the strain through her pose stream, exactly the way the
  // game does: the flag rides along with the state message.
  send(a, { t: 'state', x: 0, y: 0, z: 0, yaw: 0, anim: 'idle', hp: STARTING_HP, overuse: true });
  await wait(120);

  // Ewan hits her for 40: overuse means she actually loses 48, and the
  // message she is told carries the multiplied figure and the health it left.
  send(b, { t: 'hit', target: aId, amount: 40, element: 'fire' });
  const dmg = await until(a, (e) => e.t === 'damage', 3000);
  check(
    'a mage in mana overuse takes 20% more from every hit',
    dmg?.amount === 48 && dmg?.hp === STARTING_HP - 48,
    `got ${JSON.stringify(dmg)}`,
  );

  // Drop the flag and the next hit lands clean: the strain is a state, not
  // a scar.
  await wait(400);
  send(a, { t: 'state', x: 0, y: 0, z: 0, yaw: 0, anim: 'idle', hp: STARTING_HP - 48, overuse: false });
  await wait(120);
  send(b, { t: 'hit', target: aId, amount: 40, element: 'water' });
  const dmg2 = await until(a, (e) => e.t === 'damage' && e !== dmg, 3000);
  check(
    'the strain lifts with the flag: the next hit lands at face value',
    dmg2?.amount === 40 && dmg2?.hp === STARTING_HP - 88,
    `got ${JSON.stringify(dmg2)}`,
  );

  a.close();
  b.close();
}

cleanup();
console.log(
  failures.length === 0
    ? `arena behaviour ok (${passed})`
    : `arena behaviour FAILED (${failures.length})`,
);
for (const f of failures) console.error('  · ' + f);
process.exit(failures.length === 0 ? 0 : 1);