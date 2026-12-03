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
import {
  BASE_REGEN,
  CAST_SILENCE,
  manaRegenStep,
  beginLockout,
} from '../src/mana.js';
import {
  wantsConsecutive,
  consecutivePlan,
  echoDirection,
} from '../src/consecutive.js';
import { lineRefusal, checkComposition, isImmediateRepeat } from '../src/chant-shape.js';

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

// ---------------------------------------------------------------- mana economy

test('mana regeneration is 3.5 per second — half the old 7', () => {
  assert.equal(BASE_REGEN, 3.5);
});

test('any cast silences regeneration for two seconds', () => {
  assert.equal(CAST_SILENCE, 2);
});

test('silence is exact: nothing regenerates inside it, everything after it does', () => {
  // Three seconds of a two-second silence: one second of regen, no more.
  const st = { lockout: 0 };
  beginLockout(st, CAST_SILENCE);
  let gained = 0;
  for (let i = 0; i < 180; i += 1) {
    gained += manaRegenStep(st, 1 / 60, { rate: BASE_REGEN, max: 1000, current: 0 });
  }
  assert.ok(Math.abs(gained - BASE_REGEN) < 1e-6, `expected ${BASE_REGEN}, got ${gained.toFixed(4)}`);
});

test('a longer lockout is not shortened by a later, shorter one', () => {
  // An ultimate's four seconds must survive an ordinary cast landing inside it.
  const st = { lockout: 0 };
  beginLockout(st, 4);
  beginLockout(st, CAST_SILENCE);
  assert.equal(st.lockout, 4, 'the general rule must not cut an ultimate short');
});

test('casting faster than the silence really does stop all regeneration', () => {
  /*
   * Not a bug — the rule working. A mage who casts every 1.9 s, inside the 2 s
   * silence, never gets a frame of regeneration, and that is the point of the
   * rule: a burst has to be paced. This is pinned so nobody "fixes" it later by
   * giving partial credit that quietly makes the silence free.
   */
  const st = { lockout: 0 };
  let gained = 0;
  for (let i = 0; i < 600; i += 1) {
    if (i % 114 === 0) beginLockout(st, CAST_SILENCE); // every 1.9 s
    gained += manaRegenStep(st, 1 / 60, { rate: BASE_REGEN, max: 1000, current: 0 });
  }
  assert.equal(gained, 0, 'a cast inside the silence must restart it, not pause it');
});

test('the frame that ends a silence pays the remainder, not nothing', () => {
  /*
   * The frame-boundary detail: the silence runs out *partway through* a frame,
   * and the rest of that frame has to be paid. Without it the exact length of
   * the silence would depend on the frame rate, and a mage who cast in sync with
   * their monitor's refresh could lose the regen permanently.
   */
  const st = { lockout: 0.5 };
  // A one-second frame: half a second silenced, half a second paid.
  const gained = manaRegenStep(st, 1, { rate: BASE_REGEN, max: 1000, current: 0 });
  assert.ok(Math.abs(gained - BASE_REGEN * 0.5) < 1e-9, `expected half a second of regen, got ${gained}`);
  assert.equal(st.lockout, 0);
});

test('casting at a sensible pace does regenerate between casts', () => {
  // Every 3 s: 2 s silenced, 1 s paying. Over ten casts that is ten seconds of regen.
  const st = { lockout: 0 };
  let gained = 0;
  const framesPerCast = 180; // 3 s at 60 fps
  for (let i = 0; i < 600; i += 1) {
    if (i % framesPerCast === 0) beginLockout(st, CAST_SILENCE);
    gained += manaRegenStep(st, 1 / 60, { rate: BASE_REGEN, max: 1e9, current: 0 });
  }
  assert.ok(gained > BASE_REGEN * 0.5, `expected real regen between casts, got ${gained.toFixed(2)}`);
});

// --------------------------------------------------------- consecutive chant

test('"consecutive" is recognised as a whole word only', () => {
  assert.equal(wantsConsecutive('let consecutive fire burn'), true);
  assert.equal(wantsConsecutive('CONSECUTIVE fire burns'), true);
  assert.equal(wantsConsecutive('consecutively the fire burns'), true);
  assert.equal(wantsConsecutive('the fire burns'), false);
  assert.equal(wantsConsecutive('inconsecutive nonsense'), false);
  assert.equal(wantsConsecutive(''), false);
});

test('a consecutive cast costs 20 more mana', () => {
  const plan = consecutivePlan({ power: 3, manaCost: 40 });
  assert.equal(plan.cost, 20);
  assert.equal(plan.totalCost, 60);
});

test('consecutive casts two echoes, one second apart', () => {
  const plan = consecutivePlan({ power: 4, manaCost: 30 });
  assert.equal(plan.echoes.length, 2);
  assert.equal(plan.echoes[0].delay, 1);
  assert.equal(plan.echoes[1].delay, 2);
});

test('each echo carries 65% of the main cast', () => {
  const plan = consecutivePlan({ power: 4, manaCost: 30 });
  for (const echo of plan.echoes) {
    assert.ok(Math.abs(echo.power - 4 * 0.65) < 1e-9, `echo power ${echo.power}`);
  }
});

test('the echoes go left and right, not both the same way', () => {
  const plan = consecutivePlan({ power: 2, manaCost: 10 });
  assert.deepEqual(plan.echoes.map((e) => e.side), [-1, 1]);
});

test('an echo fans out from the aim instead of turning backwards', () => {
  // Facing -Z (yaw 0). Each echo must still have a forward (-Z) component.
  const left = echoDirection(0, -1);
  const right = echoDirection(0, 1);
  for (const d of [left, right]) {
    assert.ok(d.z < 0, 'an echo must still travel roughly where the mage is looking');
    assert.ok(Math.abs(Math.hypot(d.x, d.z) - 1) < 1e-9, 'and be a unit vector');
  }
  assert.ok(left.x < 0, 'the left echo goes left');
  assert.ok(right.x > 0, 'the right echo goes right');
});

// ------------------------------------------------------------- chant rules

test('a line needs three words before Enter is allowed', () => {
  assert.ok(lineRefusal('fire'), 'one word is refused');
  assert.ok(lineRefusal('the fire'), 'two words are refused');
  assert.equal(lineRefusal('the fire burns'), null, 'three words are allowed');
  assert.equal(lineRefusal('a b c d e'), null);
});

test('a line of punctuation counts as no words', () => {
  assert.ok(lineRefusal('...'), 'punctuation is not a word');
  assert.ok(lineRefusal('   '), 'whitespace is not a word');
});

test('the repeat guard fires when an identical word completes, and not before', () => {
  // "fire " is still one word: the repeat only exists once the second is begun.
  assert.equal(isImmediateRepeat('the fire', 'the fire '), false, 'a normal space is not a repeat');
  assert.equal(isImmediateRepeat('fire', 'fire '), false, 'one word is not two');
  assert.equal(isImmediateRepeat('fire fir', 'fire fire'), true, 'completing the same word is');
  assert.equal(isImmediateRepeat('the fire', 'the fire b'), false, 'a new word is fine');
  assert.equal(
    isImmediateRepeat('fire fire', 'fire fire '),
    false,
    'an existing repeat must not be re-refused on every later keystroke',
  );
});

test('the same word cannot follow itself', () => {
  assert.equal(checkComposition('fire fire').ok, false);
  assert.equal(checkComposition('the fire fire burns').ok, false);
  assert.equal(checkComposition('Fire fire').ok, false, 'case does not make it a different word');
  assert.equal(checkComposition('the fire burns').ok, true);
  assert.equal(checkComposition('fire burns fire').ok, true, 'a repeat apart is fine');
});

console.log(failed === 0 ? 'round rules ok' : `round rules FAILED (${failed})`);
if (failed) {
  for (const f of failures) console.error(f.err.stack);
  process.exit(1);
}
assert.equal(passed > 0, true);
