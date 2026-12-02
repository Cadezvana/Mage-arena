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
import {
  MSG,
  PROTOCOL_VERSION,
  STARTING_HP,
  ARENA_LIMIT,
  sanitizeName,
  sanitizeState,
  hitAllowed,
  makeRoomCode,
  isRoomCode,
  spawnPoint,
} from '../src/net/protocol.js';
import {
  COVER,
  PILLARS,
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

test('a room code is five characters and never contains a look-alike', () => {
  for (let i = 0; i < 500; i++) {
    const code = makeRoomCode();
    assert.equal(code.length, 5);
    assert.ok(isRoomCode(code), `${code} should be a valid code`);
    assert.ok(!/[IO01]/.test(code), `${code} contains an ambiguous character`);
  }
});

test('codes that are the wrong shape are rejected', () => {
  assert.equal(isRoomCode('ABC'), false, 'too short');
  assert.equal(isRoomCode('ABCDEF'), false, 'too long');
  assert.equal(isRoomCode('AB1DE'), false, 'contains a 1');
  assert.equal(isRoomCode('abcde'), false, 'lower case');
  assert.equal(isRoomCode(null), false);
  assert.equal(isRoomCode(42), false);
});

test('names are stripped of anything that could fake the interface', () => {
  assert.equal(sanitizeName('Bryn'), 'Bryn');
  assert.equal(sanitizeName('  Bryn  '), 'Bryn');
  assert.equal(sanitizeName('<script>x</script>'), 'scriptx/script');
  assert.equal(sanitizeName('{admin}'), 'admin');
  assert.equal(sanitizeName(''), 'Mage', 'an empty name falls back');
  assert.equal(sanitizeName(null), 'Mage');
  assert.equal(sanitizeName('x'.repeat(80)).length, 16, 'names are clamped');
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

test('a hit may only be claimed once per cooldown', () => {
  // The first hit from a player who has never hit anything is always allowed.
  assert.equal(hitAllowed(-Infinity, 100), true);
  // A second hit 100ms later is not.
  assert.equal(hitAllowed(100, 100.1), false);
  // One 400ms later is.
  assert.equal(hitAllowed(100, 100.4), true);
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

test('every pillar has a sane collider', () => {
  assert.equal(PILLARS.length, 12);
  for (const p of PILLARS) {
    assert.ok(p.radius > 0.5 && p.radius < 1.6, `pillar radius ${p.radius}`);
    assert.ok(p.height > 1.5 && p.height < 6, `pillar height ${p.height}`);
    // The cap only exists on a pillar that is standing.
    if (p.broken) assert.equal(p.capRadius, 0);
    else assert.ok(p.capRadius > 0);
  }
});

// ---------------------------------------------------------------------------
// Cover: swept collision
// ---------------------------------------------------------------------------

/** The long low wall at (22, 7), used as a known target below. */
const WALL = COVER.find((w) => w.x === 22 && w.z === 7);
const NX = Math.cos(WALL.rot);
const NZ = Math.sin(WALL.rot);

test('a fast step into a wall stops at the wall, not at the far side', () => {
  const startX = WALL.x - NX * 8;
  const startZ = WALL.z - NZ * 8;
  const hit = circleCast(startX, startZ, NX * 8, NZ * 8, 0.42);
  assert.ok(hit, 'the cast should hit the wall');
  assert.ok(hit.t > 0 && hit.t < 1, 'contact happens inside the step');
  const stopX = startX + NX * 8 * hit.t;
  const stopZ = startZ + NZ * 8 * hit.t;
  // The stop point must be *outside* the wall by roughly the body radius.
  const local = distanceIntoWall(stopX, stopZ, WALL);
  assert.ok(local > -0.5, `stopped ${local.toFixed(2)} inside the wall`);
});

test('a step that never reaches a wall reports nothing', () => {
  assert.equal(circleCast(0, 0, 1, 0, 0.42), null);
});

test('the normal points back the way you came', () => {
  const startX = WALL.x - NX * 8;
  const startZ = WALL.z - NZ * 8;
  const hit = circleCast(startX, startZ, NX * 8, NZ * 8, 0.42);
  assert.ok(hit);
  // Moving along +N, the face normal must oppose it.
  const dot = hit.nx * NX + hit.nz * NZ;
  assert.ok(dot < -0.9, `normal dot movement was ${dot.toFixed(2)}`);
});

test('depenetration lifts a body out of the middle of a wall', () => {
  const out = depenetrate(WALL.x, WALL.z, 0.42);
  assert.ok(!blockedAt(out.x, out.z, 0.3), 'the body should end up in open air');
  const moved = Math.hypot(out.x - WALL.x, out.z - WALL.z);
  assert.ok(moved > 0.3, 'it should have actually moved');
});

test('depenetration leaves an unobstructed body alone', () => {
  const out = depenetrate(0, 0, 0.42);
  assert.equal(out.x, 0);
  assert.equal(out.z, 0);
});

test('a pillar stops movement and can be pushed out of', () => {
  const p = PILLARS[0];
  // Walk straight at the pillar's centre from 6 units away.
  const dx = -p.x;
  const dz = -p.z;
  const len = Math.hypot(dx, dz);
  const startX = p.x + (dx / len) * 6;
  const startZ = p.z + (dz / len) * 6;
  const hit = circleCast(startX, startZ, -dx * 2, -dz * 2, 0.42);
  assert.ok(hit, 'a pillar should be solid');

  const out = depenetrate(p.x, p.z, 0.42);
  const cleared = Math.hypot(out.x - p.x, out.z - p.z);
  assert.ok(cleared >= Math.max(p.radius, p.capRadius), 'pushed clear of the shaft');
});

// ---------------------------------------------------------------------------
// Cover: shooting
// ---------------------------------------------------------------------------

test('a low wall stops a bolt fired at its height', () => {
  const low = COVER.find((c) => c.h <= 1.4);
  assert.ok(blockedAtHeight(low.x, 0.4, low.z));
});

test('the same wall is shootable over', () => {
  const low = COVER.find((c) => c.h <= 1.4);
  assert.equal(blockedAtHeight(low.x, 3.0, low.z), null);
});

test('a tall pillar is not shootable over', () => {
  const p = PILLARS[0];
  assert.ok(blockedAtHeight(p.x, 3.0, p.z), 'a standing pillar blocks at 3m');
  assert.equal(blockedAtHeight(p.x, 7.0, p.z), null, 'but not above its top');
});

test('a segment through a wall reports a hit, and one beside it does not', () => {
  const low = COVER.find((c) => c.h <= 1.4);
  const c = Math.cos(low.rot);
  const s = Math.sin(low.rot);
  // Straight through the middle.
  const through = segmentHit(
    { x: low.x - c * 6, z: low.z - s * 6 },
    { x: low.x + c * 6, z: low.z + s * 6 },
  );
  assert.ok(through, 'a shot through the wall should be stopped');
  // Parallel, six metres to one side.
  const beside = segmentHit(
    { x: low.x - c * 6 - s * 8, z: low.z - s * 6 + c * 8 },
    { x: low.x + c * 6 - s * 8, z: low.z + s * 6 + c * 8 },
  );
  assert.equal(beside, null, 'a shot clear of the wall should pass');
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
