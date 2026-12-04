/**
 * Tests for the multiplayer protocol and the cover collision.
 *
 * Run with: npm run test:net
 *
 * These are pure-function tests: no socket, no browser, no game. The room
 * server's *behaviour* is covered separately by the two-client probe, but the
 * parts that are easy to get subtly wrong — spawn maths, name cleaning, state
 * clamping, hit rate limiting, swept wall collision — are all decided here,
 * where a failure names the exact rule that broke.
 */
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createMultiplayer } from '../src/net/client.js';
import {
  MSG,
  PROTOCOL_VERSION,
  STARTING_HP,
  ARENA_LIMIT,
  MAX_NAME_LENGTH,
  sanitizeName,
  sanitizeState,
  takeHitToken, HIT_BURST, HIT_REFILL_PER_SECOND,
  spawnPoint,
} from '../src/net/protocol.js';
import {
  COVER,
  PILLARS,
  activeWalls,
  blockedAt,
  blockedAtHeight,
  circleCast,
  depenetrate,
  segmentHit,
} from '../src/cover.js';

let passed = 0;
let failed = 0;
const failures = [];

function test(name, fn) {
  try {
    fn();
    passed++;
    console.log(`\u001b[32m✓\u001b[0m ${name}`);
  } catch (err) {
    failed++;
    failures.push({ name, err });
    console.log(`\u001b[31m✗\u001b[0m ${name}`);
  }
}

// ---------------------------------------------------------------------------
// Protocol
// ---------------------------------------------------------------------------

test('names are stripped of anything that could fake the interface', () => {
  assert.equal(sanitizeName('Bryn'), 'Bryn');
  assert.equal(sanitizeName('  Bryn  '), 'Bryn');
  assert.equal(sanitizeName('<script>x</script>'), 'scriptx/script');
  assert.equal(sanitizeName('{admin}'), 'admin');
  assert.equal(sanitizeName(''), 'Mage', 'an empty name falls back');
  assert.equal(sanitizeName(null), 'Mage');
  /*
   * The cap exists so a name can render on a line, but it must not truncate: a
   * silently shortened name is how the owner ended up as a 16-character
   * stranger and lost /ban. Over-long names are refused at the join boundary
   * instead, so sanitizeName keeps the whole string.
   */
  assert.equal(sanitizeName('x'.repeat(80)).length, 80, 'names are not silently shortened');
  // The owner name has to fit: it is longer than the old 16-character cap.
  assert.ok(MAX_NAME_LENGTH >= 19);
  assert.equal(sanitizeName('MonochromeButterfly'), 'MonochromeButterfly');
  // Control characters would let a name overwrite the line it is drawn on.
  assert.equal(sanitizeName('a\u0000b\u001fc'), 'abc');
});

test('a state message is clamped into the arena', () => {
  const s = sanitizeState({ x: 9999, y: -400, z: -9999, yaw: 1, anim: 'walk', hp: 50 });
  assert.ok(s, 'a wild but numeric state should still be usable');
  assert.equal(s.x, ARENA_LIMIT);
  assert.equal(s.z, -ARENA_LIMIT);
  assert.equal(s.y, -10);
  assert.equal(s.hp, 50);
});

test('a state with no position is refused outright', () => {
  assert.equal(sanitizeState(null), null);
  assert.equal(sanitizeState({ y: 1 }), null);
  assert.equal(sanitizeState({ x: 'nope', z: 1 }), null);
  assert.equal(sanitizeState({ x: NaN, z: 1 }), null);
});

test('an unknown animation is replaced, never passed to the renderer', () => {
  const s = sanitizeState({ x: 0, z: 0, anim: 'explode-everything' });
  assert.equal(s.anim, 'idle');
});

test('the overuse flag survives sanitising, and only as a strict true', () => {
  assert.equal(sanitizeState({ x: 0, z: 0, overuse: true }).overuse, true);
  // The server trusts this flag as a *nerf* — anything ambiguous is false,
  // so a buggy or lying client cannot buy itself an advantage or a free pass.
  assert.equal(sanitizeState({ x: 0, z: 0, overuse: 'yes' }).overuse, false);
  assert.equal(sanitizeState({ x: 0, z: 0, overuse: 1 }).overuse, false);
  assert.equal(sanitizeState({ x: 0, z: 0 }).overuse, false);
});

test('hit rate limiting permits bursts but bounds sustained floods', () => {
  const bucket = { hitTokens: HIT_BURST, hitTokenAt: 100 };
  for (let i = 0; i < HIT_BURST; i++) assert.equal(takeHitToken(bucket, 100), true);
  assert.equal(takeHitToken(bucket, 100), false);
  assert.equal(takeHitToken(bucket, 100 + 1 / HIT_REFILL_PER_SECOND + 0.0001), true);
  assert.equal(takeHitToken(bucket, 100 + 1 / HIT_REFILL_PER_SECOND + 0.0001), false);
});

// ---------------------------------------------------------------------------
// Spawns
// ---------------------------------------------------------------------------

test('two mages spawn apart and facing each other', () => {
  const a = spawnPoint(0, 2);
  const b = spawnPoint(1, 2);
  const gap = Math.hypot(a.x - b.x, a.z - b.z);
  assert.ok(gap > 20, `spawns are only ${gap.toFixed(1)} apart`);

  // The camera looks down -Z at yaw 0, so forward is (-sin, -cos).
  const forward = (s) => ({ x: -Math.sin(s.yaw), z: -Math.cos(s.yaw) });
  const fa = forward(a);
  const toB = { x: b.x - a.x, z: b.z - a.z };
  const len = Math.hypot(toB.x, toB.z);
  const dot = (fa.x * toB.x + fa.z * toB.z) / len;
  assert.ok(dot > 0.95, `the first mage faces ${dot.toFixed(2)} toward the second`);
});

test('every spawn slot faces the middle of the arena', () => {
  for (const count of [2, 3, 4, 8]) {
    for (let slot = 0; slot < count; slot++) {
      const s = spawnPoint(slot, count);
      const fx = -Math.sin(s.yaw);
      const fz = -Math.cos(s.yaw);
      const tx = -s.x;
      const tz = -s.z;
      const dot = (fx * tx + fz * tz) / (Math.hypot(fx, fz) * Math.hypot(tx, tz));
      assert.ok(dot > 0.9, `slot ${slot} of ${count} faces ${dot.toFixed(2)}`);
    }
  }
});

test('spawn slots do not stack on top of one another', () => {
  for (const count of [2, 3, 4]) {
    const seen = [];
    for (let slot = 0; slot < count; slot++) {
      const s = spawnPoint(slot, count);
      for (const prev of seen) {
        const d = Math.hypot(s.x - prev.x, s.z - prev.z);
        assert.ok(d > 4, `slot ${slot} of ${count} is ${d.toFixed(1)} from another`);
      }
      seen.push(s);
    }
  }
});

// ---------------------------------------------------------------------------
// Cover: the table
// ---------------------------------------------------------------------------

test('no wall is authored on top of a spawn point', () => {
  for (const count of [2, 3, 4]) {
    for (let slot = 0; slot < count; slot++) {
      const s = spawnPoint(slot, count);
      assert.equal(blockedAt(s.x, s.z, 0.6), null, `spawn ${slot} of ${count} is inside stone`);
    }
  }
});

test('the stone circle is gone — no pillars, and no walls by default', () => {
  // The arena is open ground in every mode: both stone tables export empty,
  // and the live collision table starts with nothing in it. A regression here
  // would put invisible (or visible) cover back into a fight that is meant to
  // happen across clear sight-lines.
  assert.equal(PILLARS.length, 0, 'the pillar table is not empty');
  assert.equal(activeWalls().length, 0, 'the active wall table is not empty');
  // Sample the ground where the old rim of columns used to stand.
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    assert.equal(blockedAt(Math.cos(a) * 28.8, Math.sin(a) * 28.8, 0.42), null);
  }
});

// ---------------------------------------------------------------------------
// Cover: swept collision
// ---------------------------------------------------------------------------

/*
 * The arena ships with an empty cover table, so these tests bring their own wall.
 *
 * They exist to prove the swept-cast solver behaves — that a fast step stops at
 * the surface instead of the far side, that the contact normal opposes movement,
 * that depenetration lifts a body out. None of that is about *where* a wall is,
 * so a synthetic wall is a better fixture than a map: the numbers are round and
 * the test cannot break because someone moved a wall.
 */
const WALL = { x: 0, z: 0, w: 9, h: 1.2, d: 0.8, rot: 0 };
const WALLS = [WALL];
const LOW = { x: 0, z: 0, w: 9, h: 1.2, d: 0.8, rot: 0 };
const TALL = { x: 0, z: 0, w: 2.6, h: 2.6, d: 1.1, rot: 0 };
/** Approach the wall from one face, along its outward normal. */
const NX = Math.cos(WALL.rot);
const NZ = Math.sin(WALL.rot);

test('a fast step into a wall stops at the wall, not at the far side', () => {
  const startX = WALL.x - NX * 8;
  const startZ = WALL.z - NZ * 8;
  const hit = circleCast(startX, startZ, NX * 8, NZ * 8, 0.42, WALLS);
  assert.ok(hit, 'the cast should hit the wall');
  assert.ok(hit.t > 0 && hit.t < 1, 'contact happens inside the step');
  const stopX = startX + NX * 8 * hit.t;
  const stopZ = startZ + NZ * 8 * hit.t;
  // The stop point must be *outside* the wall by roughly the body radius.
  const local = distanceIntoWall(stopX, stopZ, WALL);
  assert.ok(local < 0, `stopped ${local.toFixed(2)} inside the wall`);
});

test('a step that never reaches a wall reports nothing', () => {
  // Starts 20 m clear of the wall and takes a 1 m step away from it.
  assert.equal(circleCast(0, 20, 0, 1, 0.42, WALLS), null);
});

test('the normal points back the way you came', () => {
  const startX = WALL.x - NX * 8;
  const startZ = WALL.z - NZ * 8;
  const hit = circleCast(startX, startZ, NX * 8, NZ * 8, 0.42, WALLS);
  assert.ok(hit);
  // Moving along +N, the face normal must oppose it.
  const dot = hit.nx * NX + hit.nz * NZ;
  assert.ok(dot < -0.9, `normal dot movement was ${dot.toFixed(2)}`);
});

test('depenetration lifts a body out of the middle of a wall', () => {
  const out = depenetrate(WALL.x, WALL.z, 0.42, WALLS);
  assert.ok(!blockedAt(out.x, out.z, 0.3, WALLS), 'the body should end up in open air');
  const moved = Math.hypot(out.x - WALL.x, out.z - WALL.z);
  assert.ok(moved > 0.3, 'it should have actually moved');
});

test('depenetration leaves an unobstructed body alone', () => {
  const out = depenetrate(0, 40, 0.42, WALLS);
  assert.equal(out.x, 0);
  assert.equal(out.z, 40);
});

/** Signed depth inside a rotated box: positive means inside. */
function distanceIntoWall(x, z, wall) {
  const c = Math.cos(-wall.rot);
  const s = Math.sin(-wall.rot);
  const lx = (x - wall.x) * c - (z - wall.z) * s;
  const lz = (x - wall.x) * s + (z - wall.z) * c;
  return Math.min(wall.w / 2 - Math.abs(lx), wall.d / 2 - Math.abs(lz));
}

// ---------------------------------------------------------------------------
// Message names
// ---------------------------------------------------------------------------

test('every message type is a non-empty distinct string', () => {
  const values = Object.values(MSG);
  assert.equal(new Set(values).size, values.length, 'two message types collide');
  for (const v of values) assert.ok(typeof v === 'string' && v.length > 0);
});

test('the network client forwards authoritative confirmations, damage and self-health', () => {
  const saved = { WebSocket: globalThis.WebSocket, location: globalThis.location, localStorage: globalThis.localStorage };
  class FakeSocket {
    static latest;
    constructor() { this.readyState = 0; this.sent = []; FakeSocket.latest = this; }
    send(raw) { this.sent.push(JSON.parse(raw)); }
    close() { this.readyState = 3; this.onclose?.(); }
    receive(msg) { this.onmessage({ data: JSON.stringify(msg) }); }
  }
  try {
    globalThis.WebSocket = FakeSocket;
    globalThis.location = { protocol: 'http:', host: 'example.test' };
    globalThis.localStorage = { getItem: () => null };
    const events = [], damage = [], health = [];
    const net = createMultiplayer({ scene: new THREE.Scene(), getLocalPose: () => null,
      onCast() {}, onDamage: (msg) => damage.push(msg), onHealth: (hp) => health.push(hp), onEvent: (e) => events.push(e) });
    net.enterPublic('Amelia');
    const ws = FakeSocket.latest;
    ws.readyState = 1; ws.onopen();
    assert.equal(ws.sent.filter((m) => m.t === MSG.PUBLIC).length, 1);
    ws.receive({ t: MSG.WELCOME, version: PROTOCOL_VERSION, you: 'me', room: 'ARENA' });
    ws.receive({ t: MSG.ROOM, id: 'ARENA', you: 'me', members: [{ id: 'me', name: 'Amelia', hp: STARTING_HP, alive: true }], round: { phase: 'live', number: 1 } });
    net.sendHit('other', 18, 'fire', new THREE.Vector3(0, 0, 1));
    assert.ok(ws.sent.some((m) => m.t === MSG.HIT && m.amount === 18 && m.target === 'other'));
    assert.equal(events.filter((e) => e.t === 'hit-confirmed').length, 0, 'a claim alone is not a confirmation');
    ws.receive({ t: MSG.HIT_CONFIRMED, target: 'other', amount: 9, hp: 211 });
    ws.receive({ t: MSG.DAMAGE, amount: 9, hp: 211 });
    ws.receive({ t: MSG.SNAPSHOT, serverTime: 5, players: { me: { hp: 211, alive: true } } });
    assert.equal(events.filter((e) => e.t === 'hit-confirmed')[0].msg.amount, 9);
    assert.equal(damage[0].hp, 211);
    assert.deepEqual(health, [211]);
    const old = createMultiplayer({ scene: new THREE.Scene(), getLocalPose: () => null,
      onCast() {}, onDamage() {} });
    old.enterPublic('Amelia');
    const staleSocket = FakeSocket.latest;
    staleSocket.readyState = 1; staleSocket.onopen();
    staleSocket.receive({ t: MSG.WELCOME, version: PROTOCOL_VERSION - 1, you: 'old', room: 'ARENA' });
    staleSocket.receive({ t: MSG.ROOM, id: 'ARENA', members: [] });
    assert.equal(old.getState().status, 'error', 'incompatible servers cannot enter a room');
    assert.equal(old.getState().room, null);
    assert.equal(staleSocket.readyState, 3);
  } finally {
    for (const [key, value] of Object.entries(saved)) {
      if (value === undefined) delete globalThis[key]; else globalThis[key] = value;
    }
  }
});

test('the protocol version is a positive integer', () => {
  assert.ok(Number.isInteger(PROTOCOL_VERSION) && PROTOCOL_VERSION > 0);
});

test('the starting health is a usable number', () => {
  assert.ok(STARTING_HP > 0);
  assert.ok(sanitizeState({ x: 0, z: 0, hp: STARTING_HP * 99 }).hp === STARTING_HP);
});

// ---------------------------------------------------------------------------
console.log('');
if (failed) {
  console.log(`\u001b[1m${passed} passed\u001b[0m, \u001b[31m${failed} failed\u001b[0m\n`);
  for (const f of failures) console.log(`${f.name}\n  ${f.err.stack.split('\n').slice(0, 4).join('\n  ')}`);
  process.exit(1);
} else {
  console.log(`\u001b[1m${passed} passed\u001b[0m\n`);
}
