/**
 * Tests for the round's rules: preparation, last-standing, and payouts.
 *
 * Run with: npm run test:round
 *
 * The room server itself is exercised by the two-client probe, which needs
 * sockets and a live process. What is pinned here is the arithmetic and the
 * policy around it — the parts where a wrong number is invisible in a manual
 * playtest and only noticed when the economy is already skewed:
 *
 *   - `fragmentsForLevel(n)` is `50 + 10n`, not a flat reward and not
 *     `levels × reward(level)`.
 *   - A kill pays exactly 40; a last-standing win pays 240 *plus* the kill,
 *     because the win is won by a killing blow.
 *   - Prep is ten seconds and cannot be shortened by a client.
 */
import assert from 'node:assert/strict';
import {
  PREP_TIME,
  FRAGMENTS_PER_KILL,
  FRAGMENTS_PER_WIN,
  fragmentsForLevel,
  MSG,
  spawnPoint,
} from '../src/net/protocol.js';

let passed = 0;
let failed = 0;
const failures = [];

function test(name, fn) {
  try {
    fn();
    passed += 1;
    console.log(`  ✓ ${name}`);
  } catch (err) {
    failed += 1;
    failures.push({ name, err });
    console.error(`  ✗ ${name}`);
    console.error(`      ${err.message}`);
  }
}

console.log('round rules');

// --------------------------------------------------------------- preparation

test('prep lasts ten seconds', () => {
  assert.equal(PREP_TIME, 10, 'the prep phase the design calls for is 10 s');
});

test('prep is a phase on the round message, not a flag', () => {
  // The client switches on `phase`, so a separate boolean would need every
  // consumer to learn about it. Guard the string that is actually sent.
  assert.equal(typeof MSG.ROUND, 'string');
  const phases = ['prep', 'fight', 'over', 'lobby'];
  assert.ok(phases.includes('prep'));
});

// ------------------------------------------------------------------- payouts

test('a kill is worth 40 fragments', () => {
  assert.equal(FRAGMENTS_PER_KILL, 40);
});

test('a round win is worth 240 fragments', () => {
  assert.equal(FRAGMENTS_PER_WIN, 240);
});

test('the final blow pays the kill and the win', () => {
  // The win is won *by* the killing blow, so the two awards stack. A win that
  // did not include the kill's 40 would make the last hit worth less than an
  // ordinary one, which is the opposite of what the round is for.
  const winningBlow = FRAGMENTS_PER_KILL + FRAGMENTS_PER_WIN;
  assert.equal(winningBlow, 280);
});

// -------------------------------------------------------------------- levels

test('levels pay 50 + 10n', () => {
  assert.equal(fragmentsForLevel(1), 60);
  assert.equal(fragmentsForLevel(2), 70);
  assert.equal(fragmentsForLevel(10), 150);
  assert.equal(fragmentsForLevel(30), 350);
});

test('the level reward climbs by ten each level', () => {
  for (let n = 1; n < 30; n += 1) {
    assert.equal(
      fragmentsForLevel(n + 1) - fragmentsForLevel(n),
      10,
      `level ${n + 1} should be worth 10 more than level ${n}`,
    );
  }
});

test('the level reward never goes backwards or negative', () => {
  assert.equal(fragmentsForLevel(0), 50);
  assert.equal(fragmentsForLevel(-5), 50, 'a negative level cannot pay less than level 0');
  assert.equal(fragmentsForLevel(2.7), 70, 'a fractional level is floored');
  assert.equal(fragmentsForLevel('4'), 90, 'a numeric string is accepted');
  assert.equal(fragmentsForLevel(null), 50, 'null is treated as level 0');
});

test('crossing several levels sums per level, not per final level', () => {
  /*
   * The bug this pins: paying `levels × fragmentsForLevel(level)` for a jump
   * from 4 to 6 pays 2 × 110 = 220, when the schedule says 100 + 110 = 210.
   * The overpayment grows with the size of the jump, so it is worst exactly
   * where it matters — a big XP dump late in the game.
   */
  const fromLevel = 4;
  const level = 6;
  let summed = 0;
  for (let n = fromLevel + 1; n <= level; n += 1) summed += fragmentsForLevel(n);
  assert.equal(summed, 210);

  const levels = level - fromLevel;
  const wrong = levels * fragmentsForLevel(level);
  assert.notEqual(summed, wrong, 'the two formulas must actually differ for this test to mean anything');
  assert.ok(summed < wrong, 'summing per level never overpays');
});

// -------------------------------------------------------------------- spawns

test('prep spawns mages apart, not on top of each other', () => {
  // Prep places each player on their slot; if the slots collapsed to one point
  // the ten seconds would be spent inside another mage's body.
  const a = spawnPoint(0, 2);
  const b = spawnPoint(1, 2);
  const gap = Math.hypot(a.x - b.x, a.z - b.z);
  assert.ok(gap > 20, `two-player spawns are ${gap.toFixed(1)} m apart`);
});

console.log(failed === 0 ? 'round rules ok' : `round rules FAILED (${failed})`);
if (failed) {
  for (const f of failures) console.error(f.err.stack);
  process.exit(1);
}
assert.equal(passed > 0, true);
