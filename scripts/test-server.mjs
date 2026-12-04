/**
 * End-to-end arena test against a live room server.
 *
 * Run with: npm run test:server
 *
 * Exercises prep, elimination, scores, late arrivals, restarts, departures,
 * combat, guarding and relays against a real server clock.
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
  PREP_SECONDS,
  ROUND_END_SECONDS,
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
  env: { ...process.env, HONOR_FILE: ':memory:', PORT: String(port) },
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
    'the welcome carries the protocol version and shared room id',
    ja.welcome?.version === PROTOCOL_VERSION && ja.welcome?.room === 'ARENA',
    `got ${JSON.stringify(ja.welcome)}`,
  );
  check('a solo mage waits for a second player', ja.room?.round?.phase === 'waiting');

  const jb = await joinArena(b, 'Bertrand');
  const two = await until(a, (e) => e.t === 'room' && e.members?.length === 2);
  check('a second mage lands in the same arena', Boolean(two), 'they got separate rooms');
  check(
    'both see the same room id',
    two?.id === 'ARENA' && jb.room?.id === 'ARENA',
  );

  send(a, { t: 'public', name: 'Amelia' });
  await wait(120);
  const repeated = latestRoom(a);
  check('repeated join is idempotent and does not reset preparation', repeated?.you === ja.welcome.you && repeated?.members.length === 2 && repeated?.round.number === two.round.number && repeated.round.endsAt === two.round.endsAt);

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

  check('prep lasts ten seconds', two.round.phase === 'prep' && Math.abs(two.round.endsAt - two.round.serverTime - PREP_SECONDS) < 0.3);
  send(a, { t: 'hit', target: bId, amount: 18 });
  await wait(200);
  check('damage is blocked during preparation', !b.events.some((e) => e.t === 'damage'));
  check('unaccepted prep hits are never confirmed to the attacker', !a.events.some((e) => e.t === 'hit-confirmed'));
  const live = await until(a, (e) => e.t === 'room' && e.round?.phase === 'live', (PREP_SECONDS + 2) * 1000);
  check('combat starts after the full prep deadline', Boolean(live) && live.round.serverTime >= two.round.endsAt);
  const c = client(url); await new Promise((res) => c.once('open', res));
  const jc = await joinArena(c, 'Circe');
  const late = jc.room.members.find((m) => m.name === 'Circe');
  check('late arrival sits out live combat', !late.alive && !late.participating);
  send(c, { t: 'hit', target: bId, amount: 400 });
  await wait(150);
  check('late spectator cannot deal damage', !b.events.some((e) => e.t === 'damage'));
  send(a, { t: 'hit', target: bId, amount: 18, element: 'fire' });
  const dmg = await until(b, (e) => e.t === 'damage', 3000);
  check('a hit claim lands during combat', Boolean(dmg), 'no damage message arrived');
  check(
    'the damage names its source and the health it left',
    dmg?.from === aId && dmg?.amount === 18 && dmg?.hp === STARTING_HP - 18,
    `got ${JSON.stringify(dmg)}`,
  );
  check(
    'the shooter is not told they hurt themselves',
    !a.events.some((e) => e.t === 'damage'),
  );
  const confirmed = await until(a, (e) => e.t === 'hit-confirmed');
  check('attacker sees the same server-confirmed damage and health as victim', confirmed?.target === bId && confirmed.amount === dmg?.amount && confirmed.hp === dmg?.hp);
  const hpSnapshot = await until(b, (e) => e.t === 'snapshot' && e.players?.[bId]?.hp === STARTING_HP - 18);
  check('position snapshots carry authoritative health to the victim', Boolean(hpSnapshot));

  // Overlapping ticks and several targets are legitimate: no per-hit cooldown.
  const previousCount = b.events.filter((e) => e.t === 'damage').length;
  for (let i = 0; i < 4; i++) send(a, { t: 'hit', target: bId, amount: 2 });
  await until(b, () => b.events.filter((e) => e.t === 'damage').length >= previousCount + 4, 3000);
  check('rapid multi-hit claims all apply', b.events.filter((e) => e.t === 'damage').length === previousCount + 4);
  check('rapid hits leave the expected authoritative health', b.events.filter((e) => e.t === 'damage').at(-1)?.hp === STARTING_HP - 26);
  check('every accepted rapid hit is confirmed', a.events.filter((e) => e.t === 'hit-confirmed').length === 5);

  send(a, { t: 'hit', target: bId, amount: 'banana' });
  const dmg2 = await until(b, (e) => e.t === 'damage' && e.hp === STARTING_HP - 44, 3000);
  check('a non-numeric claim amount falls back to 18', dmg2?.amount === 18, `got ${JSON.stringify(dmg2)}`);

  // 4. Hits on yourself, on the dead, and on nobody are all ignored.
  await wait(400);
  const ackBeforeInvalid = a.events.filter((e) => e.t === 'hit-confirmed').length;
  send(a, { t: 'hit', target: aId, amount: 18 });
  send(a, { t: 'hit', target: 'no-such-mage', amount: 18 });
  await wait(300);
  check(
    'self-hits and hits on nobody change nothing',
    !a.events.some((e) => e.t === 'damage') && a.events.filter((e) => e.t === 'hit-confirmed').length === ackBeforeInvalid,
  );

  // 5. The killing blow: clamped damage, a kill broadcast worth 40, and the
  //    victim marked down — with no "win" anywhere, because there is no round.
  await wait(400);
  send(a, { t: 'hit', target: bId, amount: 999 });
  const kill = await until(a, (e) => e.t === 'kill', 3000);
  check('the killing blow produces a kill', Boolean(kill));
  const finishedStats = await until(a, (e) => e.t === 'room' && e.round?.phase === 'finished');
  check('round summary counts server-confirmed damage without overkill', finishedStats?.members.find((m) => m.id === aId)?.roundStats?.damageDealt === STARTING_HP && finishedStats?.members.find((m) => m.id === bId)?.roundStats?.damageTaken === STARTING_HP);
  const killConfirm = [...a.events].reverse().find((e) => e.t === 'hit-confirmed');
  const killDamage = [...b.events].reverse().find((e) => e.t === 'damage');
  check('overkill confirmation reports the health actually removed', killConfirm?.amount === STARTING_HP - 44 && killConfirm?.hp === 0 && killDamage?.amount === killConfirm?.amount);
  check(
    `the kill pays exactly ${FRAGMENTS_PER_KILL} fragments`,
    kill?.fragments === FRAGMENTS_PER_KILL,
    `got ${kill?.fragments}`,
  );
  check('the kill reward remains separate from round wins', kill?.win === undefined);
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

  const finished = await until(a, (e) => e.t === 'room' && e.round?.phase === 'finished');
  check('last mage wins and score is recorded', finished?.round?.winner?.id === aId && finished.members.find((m) => m.id === aId).wins === 1 && finished.members.find((m) => m.id === aId).kills === 1);
  const next = await until(b, (e) => e.t === 'room' && e.round?.phase === 'prep' && e.round.number === two.round.number + 1, (ROUND_END_SECONDS + 2) * 1000);
  check('next round starts automatically with a fresh ten second prep', Boolean(next) && Math.abs(next.round.endsAt - next.round.serverTime - PREP_SECONDS) < .3);
  check('eliminated and late mages return with full health', next?.members.filter((m) => m.alive && m.participating && m.hp === STARTING_HP).length === 3);
  check('new round clears round damage statistics', next?.members.every((m) => m.roundStats?.damageDealt === 0 && m.roundStats?.damageTaken === 0 && m.roundStats?.hits === 0));
  c.close();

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
  check('losing a participant cancels prep', after?.round?.phase === 'waiting');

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

  await until(a, (e) => e.t === 'room' && e.round?.phase === 'live', (PREP_SECONDS + 2) * 1000);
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

// Guarding uses the defender's facing and only charges for an actual block.
{
  const attacker = client(url);
  const defender = client(url);
  await wait(300);
  await joinArena(attacker, 'Front attacker');
  await joinArena(defender, 'Defender');
  const room = await until(attacker, (e) => e.t === 'room' && e.members?.length === 2);
  const target = room.members.find((m) => m.name === 'Defender').id;
  const secondTarget = client(url); await new Promise((res) => secondTarget.once('open', res));
  const third = await joinArena(secondTarget, 'Third mage');
  const secondId = third.welcome.you;
  await until(attacker, (e) => e.t === 'room' && e.round?.phase === 'live', (PREP_SECONDS + 2) * 1000);
  send(attacker, { t: 'state', x: 0, y: 0, z: -5, yaw: 0 });
  send(defender, { t: 'state', x: 0, y: 0, z: 0, yaw: 0, guarding: true });
  await wait(120);
  send(attacker, { t: 'hit', target, amount: 40 });
  const front = await until(defender, (e) => e.t === 'damage');
  check('front guard halves damage and reports blocked damage', front?.amount === 20 && front?.blocked === 20, JSON.stringify(front));
  const guardAck = await until(attacker, (e) => e.t === 'hit-confirmed');
  check('attacker confirmation reflects guarded damage', guardAck?.amount === 20 && guardAck.blocked === 20 && guardAck.hp === front?.hp);
  await wait(400);
  send(defender, { t: 'state', x: 0, y: 0, z: 0, yaw: Math.PI, guarding: true });
  await wait(120);
  send(attacker, { t: 'hit', target, amount: 40 });
  const back = await until(defender, (e) => e.t === 'damage' && e !== front);
  check('rear attacks bypass a raised guard', back?.amount === 40 && back?.blocked === 0, JSON.stringify(back));
  // A projectile can approach from the front even after its caster has moved.
  await wait(400);
  send(attacker, { t: 'hit', target, amount: 40, dx: 0, dz: -1 });
  const incoming = await until(defender, (e) => e.t === 'damage' && e !== front && e !== back);
  check('guard follows the projectile path instead of the caster position', incoming?.amount === 20 && incoming?.blocked === 20, JSON.stringify(incoming));
  const beforeFirst = defender.events.filter((e) => e.t === 'damage').length;
  const beforeSecond = secondTarget.events.filter((e) => e.t === 'damage').length;
  for (let i = 0; i < 4; i++) {
    send(attacker, { t: 'hit', target, amount: 1 });
    send(attacker, { t: 'hit', target: secondId, amount: 1 });
  }
  await until(secondTarget, () => secondTarget.events.filter((e) => e.t === 'damage').length >= beforeSecond + 4, 3000);
  await wait(100);
  check('simultaneous claims damage multiple players independently', defender.events.filter((e) => e.t === 'damage').length === beforeFirst + 4 && secondTarget.events.filter((e) => e.t === 'damage').length === beforeSecond + 4);
  const spamBefore = defender.events.filter((e) => e.t === 'damage').length;
  const spamAcks = attacker.events.filter((e) => e.t === 'hit-confirmed').length;
  for (let i = 0; i < 100; i++) send(attacker, { t: 'hit', target, amount: 1 });
  await wait(400);
  const accepted = defender.events.filter((e) => e.t === 'damage').length - spamBefore;
  check('spam remains bounded and only accepted claims are confirmed', accepted > 0 && accepted < 75 && attacker.events.filter((e) => e.t === 'hit-confirmed').length - spamAcks === accepted, `accepted ${accepted}`);
  secondTarget.close();
  await until(defender, (e) => e.t === 'peerleft' && e.id === secondId);
  attacker.close();
  const departureWin = await until(defender, (e) => e.t === 'room' && e.round?.phase === 'finished');
  check('last survivor wins when an opponent leaves', departureWin?.round?.winner?.name === 'Defender' && departureWin.members.find((m) => m.name === 'Defender').wins === 1);
  check('a departure win awards Honor once', departureWin?.members.find((m) => m.name === 'Defender')?.honor === 50);
  defender.close();
}

cleanup();
console.log(
  failures.length === 0
    ? `arena behaviour ok (${passed})`
    : `arena behaviour FAILED (${failures.length})`,
);
for (const f of failures) console.error('  · ' + f);
process.exit(failures.length === 0 ? 0 : 1);