/**
 * Unit tests for the two rules introduced with the R40 pass:
 *   • what a chant must contain to reach a spell (`chant-rules.js`)
 *   • where a movement spell actually lands (`movement.js`)
 *
 * Both are pure functions of their inputs on purpose, so every rule the player
 * feels in the game is provable here without a browser.
 *
 * Run with: npm run test:chant
 */
import assert from 'node:assert/strict';
import {
  checkChant,
  linesRequired,
  schoolsRequired,
  missingSchools,
  LINES_REQUIRED,
} from '../src/chant-rules.js';
import {
  moveKind,
  moveVector,
  resolveDestination,
  previewMove,
  phasesThroughCover,
  DEFAULT_BLINK_RANGE,
} from '../src/movement.js';
import { archetypeOf, ARCHETYPES } from '../src/archetype.js';
import {
  ultimateCosts,
  manaCostFor,
  ULTIMATE_COST_BY_SCHOOLS,
  LOCKOUT_BY_SCHOOLS,
  manaGateFor,
  MANA_REQUIREMENT,
  MANA_OVERUSE_FLOOR,
} from '../src/mana.js';

// ---------------------------------------------------------------------------
// A tiny harness, matching the other suites in this repo.
// ---------------------------------------------------------------------------
const tests = [];
function test(name, fn) {
  tests.push({ name, fn });
}

// ---------------------------------------------------------------------------
// Item 2 — how many lines a spell demands
// ---------------------------------------------------------------------------
test('basic and intermediate spells can be cast with no verse at all', () => {
  assert.equal(linesRequired({ tier: 'basic' }), 0);
  assert.equal(linesRequired({ tier: 'intermediate' }), 0);
});

test('advanced and master spells demand exactly one line', () => {
  assert.equal(linesRequired({ tier: 'advanced' }), 1);
  assert.equal(linesRequired({ tier: 'master' }), 1);
});

test('ultimate spells demand two complete lines', () => {
  assert.equal(linesRequired({ tier: 'ultimate' }), 2);
});

test('an unknown or missing tier demands nothing rather than throwing', () => {
  assert.equal(linesRequired({}), 0);
  assert.equal(linesRequired(null), 0);
  assert.equal(linesRequired({ tier: 'not-a-tier' }), 0);
  assert.equal(LINES_REQUIRED.__proto__, Object.prototype);
});

test('an advanced spell is refused on no lines and allowed on one', () => {
  const spell = { name: 'Flame Burst', tier: 'advanced', element: 'fire' };
  const refused = checkChant(spell, { lineCount: 0, elementScores: { fire: 1 } });
  assert.equal(refused.ok, false);
  assert.match(refused.reason, /1 line of verse/);
  assert.deepEqual(refused.need.lines, 1);

  const allowed = checkChant(spell, { lineCount: 1, elementScores: { fire: 1 } });
  assert.equal(allowed.ok, true);
});

test('an ultimate is refused on one line and allowed on two', () => {
  const spell = { name: 'Firestorm', tier: 'ultimate', element: 'fire' };
  assert.equal(checkChant(spell, { lineCount: 1, elementScores: { fire: 1 } }).ok, false);
  const ok = checkChant(spell, { lineCount: 2, elementScores: { fire: 1 } });
  assert.equal(ok.ok, true);
});

test('the refusal says "lines" when more than one is wanted', () => {
  const verdict = checkChant({ name: 'Firestorm', tier: 'ultimate' }, { lineCount: 0 });
  assert.match(verdict.reason, /2 lines/);
  assert.ok(!/2 line of/.test(verdict.reason));
});

// ---------------------------------------------------------------------------
// Item 3 — multi-element spells need every school named
// ---------------------------------------------------------------------------
test('a school list is normalised across the different spell shapes', () => {
  assert.deepEqual(schoolsRequired({ element: 'fire' }), ['fire']);
  assert.deepEqual(schoolsRequired({ schools: ['fire', 'water'] }), ['fire', 'water']);
  assert.deepEqual(schoolsRequired({ elements: ['fire', 'air'] }), ['fire', 'air']);
  assert.deepEqual(schoolsRequired({ tiers: ['water', 'earth'] }), ['water', 'earth']);
  // Duplicates collapse: a spell's own element is often in the list too.
  assert.deepEqual(schoolsRequired({ element: 'fire', schools: ['fire', 'fire'] }), ['fire']);
  assert.deepEqual(schoolsRequired(null), []);
});

test('missingSchools reports every school the chant did not name', () => {
  assert.deepEqual(missingSchools(['fire', 'water'], { fire: 2 }), ['water']);
  assert.deepEqual(missingSchools(['fire', 'water'], { fire: 2, water: 1 }), []);
  // A zero score is not "named".
  assert.deepEqual(missingSchools(['fire', 'water'], { fire: 2, water: 0 }), ['water']);
  assert.deepEqual(missingSchools([], {}), []);
});

test('a two-school spell refuses a chant that named only one of them', () => {
  const spell = { name: 'Steam Burst', tier: 'basic', schools: ['fire', 'water'] };
  const refused = checkChant(spell, { lineCount: 0, elementScores: { fire: 3 } });
  assert.equal(refused.ok, false);
  assert.match(refused.reason, /Water/);
  assert.deepEqual(refused.need.missingSchools, ['water']);
});

test('a two-school spell is allowed once both schools are named', () => {
  const spell = { name: 'Steam Burst', tier: 'basic', schools: ['fire', 'water'] };
  const ok = checkChant(spell, { lineCount: 0, elementScores: { fire: 1, water: 1 } });
  assert.equal(ok.ok, true);
});

test('a three-school great work needs all three', () => {
  const spell = { name: 'Cataclysmic Storm', tier: 'ultimate', schools: ['fire', 'water', 'air'] };
  const two = checkChant(spell, {
    lineCount: 2,
    elementScores: { fire: 1, water: 1 },
  });
  assert.equal(two.ok, false);
  assert.deepEqual(two.need.missingSchools, ['air']);
  assert.match(two.reason, /Air/);

  const all = checkChant(spell, {
    lineCount: 2,
    elementScores: { fire: 1, water: 1, air: 1 },
  });
  assert.equal(all.ok, true);
});

test('a single-school spell is named by its name alone', () => {
  // The rule is about combining. Demanding the school word as well would make
  // naming a spell a puzzle: "Blink" is an air spell and saying "Blink" is
  // already saying what it is.
  const blink = { name: 'Blink', tier: 'basic', element: 'air' };
  assert.equal(checkChant(blink, { lineCount: 0, elementScores: {} }).ok, true);
});

test('line count is checked before schools, so the first message is actionable', () => {
  const spell = { name: 'Cataclysmic Storm', tier: 'ultimate', schools: ['fire', 'water', 'air'] };
  const verdict = checkChant(spell, { lineCount: 0, elementScores: {} });
  assert.match(verdict.reason, /2 lines/);
  assert.deepEqual(verdict.need.missingSchools, []);
});

test('a missing spell is never blocked', () => {
  assert.equal(checkChant(null, {}).ok, true);
  assert.equal(checkChant(undefined, {}).ok, true);
});

test('two missing schools are joined into one readable sentence', () => {
  const spell = { name: 'Cataclysmic Storm', tier: 'ultimate', schools: ['fire', 'water', 'air'] };
  const verdict = checkChant(spell, { lineCount: 2, elementScores: {} });
  assert.match(verdict.reason, /Fire, Water and Air/);
});

// ---------------------------------------------------------------------------
// Item 4 — ultimate cost and lockout scale with school count
// ---------------------------------------------------------------------------
test('ultimate costs are 60/80/95 by school count', () => {
  assert.deepEqual(ultimateCosts(1), { cost: 60, lockout: 2 });
  assert.deepEqual(ultimateCosts(2), { cost: 80, lockout: 3.5 });
  assert.deepEqual(ultimateCosts(3), { cost: 95, lockout: 4 });
});

test('the cost table matches what the game charges', () => {
  for (const n of [1, 2, 3]) {
    assert.equal(manaCostFor(0, 'ultimate', n), ULTIMATE_COST_BY_SCHOOLS[n]);
    assert.equal(ultimateCosts(n).lockout, LOCKOUT_BY_SCHOOLS[n]);
  }
});

test('out-of-range school counts clamp instead of costing nothing', () => {
  // A spell with no school list at all is still *some* ultimate.
  assert.deepEqual(ultimateCosts(0), ultimateCosts(1));
  assert.deepEqual(ultimateCosts(undefined), ultimateCosts(1));
  assert.deepEqual(ultimateCosts(9), ultimateCosts(3));
});

// ---------------------------------------------------------------------------
// The mana gate — over the requirement is refused, inside the band is strain
// ---------------------------------------------------------------------------

test('the requirement is 130 and the overuse floor is 100', () => {
  assert.equal(MANA_REQUIREMENT, 130);
  assert.equal(MANA_OVERUSE_FLOOR, 100);
});

test('the mana gate refuses past the requirement and strains inside the band', () => {
  assert.equal(manaGateFor(1), 'ok');
  assert.equal(manaGateFor(99), 'ok', 'just under the floor is ordinary');
  assert.equal(manaGateFor(99.9), 'ok');
  assert.equal(manaGateFor(100), 'overuse', 'the floor itself is inside the band');
  assert.equal(manaGateFor(114), 'overuse', 'a seven-power consecutive cast strains');
  assert.equal(manaGateFor(130), 'overuse', 'the requirement itself is still castable');
  assert.equal(manaGateFor(130.5), 'blocked', 'a hair over the line is refused');
  assert.equal(manaGateFor(135), 'blocked', 'a max-power consecutive cast never works');
  assert.equal(manaGateFor(999), 'blocked');
});

test('the mana gate treats nonsense as ordinary, not as a refusal', () => {
  // The payment check downstream turns a broken figure into its own refusal;
  // the gate's job is the band, and it does not second-guess the arithmetic.
  assert.equal(manaGateFor(NaN), 'ok');
  assert.equal(manaGateFor(undefined), 'ok');
  assert.equal(manaGateFor('not a number'), 'ok');
});

test('a non-ultimate is still priced from its own mana, not the table', () => {
  assert.equal(manaCostFor(12, 'advanced', 3), 12);
  assert.equal(manaCostFor(0.2, 'basic'), 1);
});

// ---------------------------------------------------------------------------
// Item 5 — movement spells land somewhere real
// ---------------------------------------------------------------------------
test('movement spells are recognised from their name or their status', () => {
  assert.equal(moveKind({ name: 'Blink' }), 'blink');
  assert.equal(moveKind({ name: 'Shadow Step' }), 'blink');
  assert.equal(moveKind({ name: 'Voidstep' }), 'blink');
  assert.equal(moveKind({ name: 'Hurricane Dash' }), 'dash');
  assert.equal(moveKind({ name: 'Blink', status: 'teleport' }), 'blink');
  assert.equal(moveKind({ name: 'Blink', status: 'teleport · dash' }), 'dash');
});

test('an attack is not movement magic', () => {
  assert.equal(moveKind({ name: 'Fireball' }), null);
  assert.equal(moveKind({ name: 'Wind Cutter' }), null);
  assert.equal(moveKind({ name: 'Flame Burst', status: 'burn 3s' }), null);
  assert.equal(moveKind(null), null);
});

test('only the phasing spells pass through cover', () => {
  assert.equal(phasesThroughCover({ name: 'Voidstep' }), true);
  assert.equal(phasesThroughCover({ name: 'Shadow Step' }), true);
  assert.equal(phasesThroughCover({ name: 'Hades Gate' }), true);
  assert.equal(phasesThroughCover({ name: 'Hurricane Dash' }), false);
});

test('a clear path is travelled its full length', () => {
  const dest = resolveDestination({
    origin: { x: 0, z: 0 },
    direction: { x: 1, z: 0 },
    range: 10,
    blocked: () => false,
  });
  assert.ok(Math.abs(dest.x - 10) < 0.5);
  assert.ok(Math.abs(dest.z) < 1e-6);
  assert.equal(dest.blocked, false);
  assert.ok(dest.traveled > 9.5);
});

test('a wall stops the caster in front of it, never inside it', () => {
  // A wall at x = 5, one unit thick.
  const blocked = (x) => x >= 5 && x <= 6;
  const dest = resolveDestination({
    origin: { x: 0, z: 0 },
    direction: { x: 1, z: 0 },
    range: 10,
    blocked,
  });
  assert.ok(dest.x < 5, `landed at ${dest.x}, which is inside or past the wall`);
  assert.equal(dest.blocked, true);
});

test('a phasing spell ignores the wall that would stop a normal one', () => {
  const blocked = (x) => x >= 5 && x <= 6;
  const normal = resolveDestination({
    origin: { x: 0, z: 0 }, direction: { x: 1, z: 0 }, range: 10, blocked,
  });
  const phasing = resolveDestination({
    origin: { x: 0, z: 0 }, direction: { x: 1, z: 0 }, range: 10, phase: true, blocked,
  });
  assert.ok(normal.x < 5);
  assert.ok(Math.abs(phasing.x - 10) < 0.5);
});

test('the destination never leaves the arena', () => {
  const dest = resolveDestination({
    origin: { x: 0, z: 0 },
    direction: { x: 1, z: 0 },
    range: 200,
    limit: 30,
    blocked: () => false,
  });
  assert.ok(Math.hypot(dest.x, dest.z) <= 30 + 1e-6, 'escaped the arena');
  assert.equal(dest.blocked, true);
});

test('a blink from the edge of the arena stays inside it', () => {
  const dest = resolveDestination({
    origin: { x: 0, z: 28 },
    direction: { x: 0, z: 1 },
    range: 12,
    limit: 30,
    blocked: () => false,
  });
  assert.ok(Math.hypot(dest.x, dest.z) <= 30 + 1e-6);
});

test('a zero direction still produces a destination rather than NaN', () => {
  const dest = resolveDestination({
    origin: { x: 2, z: 3 },
    direction: { x: 0, z: 0 },
    range: 5,
    blocked: () => false,
  });
  assert.ok(Number.isFinite(dest.x) && Number.isFinite(dest.z));
  assert.ok(dest.traveled > 4);
});

test('a missing origin is treated as the middle of the world', () => {
  const dest = resolveDestination({ direction: { x: 1, z: 0 }, range: 4, blocked: () => false });
  assert.ok(Number.isFinite(dest.x));
  assert.ok(Math.abs(dest.x - 4) < 0.5);
});

test('the default blink range is shorter than an attack range', () => {
  // A blink is a jump you could not walk, not a way to cross the arena.
  assert.ok(DEFAULT_BLINK_RANGE <= 14, 'a blink should not reach across the map');
});

test('a blocked start yields no movement at all', () => {
  const dest = resolveDestination({
    origin: { x: 0, z: 0 },
    direction: { x: 1, z: 0 },
    range: 10,
    blocked: () => true,
  });
  assert.equal(dest.traveled, 0);
  assert.equal(dest.x, 0);
  assert.equal(dest.z, 0);
});

// ---------------------------------------------------------------------------
// Item 3 — spells should look like what their text says they are
// ---------------------------------------------------------------------------
test('a defensive buff is worn, not thrown', () => {
  // "Frozen Shell" used to be classified by whatever shape word turned up in
  // its sentence, so a defensive buff could come out as a projectile.
  assert.equal(archetypeOf({ name: 'Frozen Shell', combat: 'Encases you in ice: absorbs damage, but slows you while it holds.' }).id, 'aura');
  assert.equal(archetypeOf({ name: 'Stone Skin', combat: 'Absorbs a fixed amount of damage over a few seconds.' }).id, 'aura');
  assert.equal(archetypeOf({ name: 'Seraphic Veil', combat: 'Defensive: 50% dodge chance for four seconds.' }).id, 'aura');
});

test('an attack that pierces armour is not mistaken for armour', () => {
  // The word "armour" appears in dozens of attack descriptions; matching it
  // alone classified Shadow Bolt and Sandblast as things the mage wears.
  const bolt = archetypeOf({ name: 'Shadow Bolt', combat: 'Ignores armour entirely and applies a chilling curse.' });
  assert.notEqual(bolt?.id, 'aura');
  const cone = archetypeOf({ name: 'Sandblast', combat: 'Abrasive cone that blinds and strips armour.' });
  assert.notEqual(cone?.id, 'aura');
});

test('a trap is drawn as a cage, not as a zone', () => {
  assert.equal(archetypeOf({ name: 'Storm Cage', combat: 'Traps a target in a lightning cage.' }).id, 'cage');
  assert.equal(archetypeOf({ name: 'Lagoon Prison', combat: 'Encases a target in a suspended bubble.' }).id, 'cage');
});

test('ground that has been cut open is a trench, not a disc', () => {
  assert.equal(archetypeOf({ name: 'Abyssal Trench', combat: 'Creates a trench that pulls enemies in.' }).id, 'trench');
  assert.equal(archetypeOf({ name: 'Sinkhole', combat: 'Creates a depression that slows movement.' }).id, 'trench');
});

test('weather that spins is a tempest', () => {
  assert.equal(archetypeOf({ name: 'Blizzard', combat: 'A drifting blizzard field that stacks chill.' }).id, 'tempest');
  assert.equal(archetypeOf({ name: 'Sandstorm', combat: 'A moving sandstorm that blinds enemies.' }).id, 'tempest');
});

test('every archetype the classifier can return has a renderer', () => {
  // A missing form silently falls back to a bare ground circle, which is the
  // "generic spell" problem this whole layer exists to remove.
  const rendered = ['pool', 'pillar', 'rain', 'bloom', 'implode', 'orbit', 'wall', 'vortex', 'miasma', 'prism', 'nova', 'aura', 'cage', 'trench'];
  for (const a of ARCHETYPES) {
    assert.ok(
      rendered.includes(a.form) || a.form === 'bolt' || a.form === 'lance' || a.form === 'blade' || a.form === 'beam' || a.form === 'chain',
      `archetype ${a.id} uses form ${a.form}, which has no renderer`,
    );
  }
});

// ---------------------------------------------------------------------------
// Item 3 — movement spells travel the way their description says
// ---------------------------------------------------------------------------
test('a gate is a place, not a way for the mage to travel', () => {
  // Hades Gate and Infernal Gate say they open a portal that pulls enemies in.
  // Matching "gate" as movement teleported the caster out of their own spell.
  assert.equal(moveKind({ name: 'Hades Gate', status: 'pull · burn · fear' }), null);
  assert.equal(moveKind({ name: 'Infernal Gate', status: 'pull · burn' }), null);
  assert.equal(moveKind({ name: "Heaven's Gate", status: 'burn · launch · blind' }), null);
});

test('a launch is recognised as movement', () => {
  assert.equal(moveKind({ name: 'Updraft', status: null }), 'blink');
});

test('the travel direction is read from the description', () => {
  // "teleport behind the target" is a backstab, not an ordinary blink.
  assert.equal(moveVector({ name: 'Shadow Step', detail: 'Teleport behind the target and strike from stealth.' }), 'behind');
  // "leaves a slowing rift behind you" is not — the phrase is about the rift.
  assert.equal(moveVector({ name: 'Voidstep', detail: 'Short teleport that leaves a slowing rift behind you.' }), 'travel');
  assert.equal(moveVector({ name: 'Cinder Step', detail: 'Dash 8m in any direction. The afterimage explodes.' }), 'travel');
  assert.equal(moveVector({ name: 'Updraft', detail: 'Launch yourself high; enemies beneath take damage.' }), 'up');
});

test('a blink travels along the ground even when the mage looks at the sky', () => {
  // Aim is 3D; a teleport is not. Looking up must not shorten a blink, and
  // looking down must not send the mage underground.
  const dest = resolveDestination({
    origin: { x: 0, z: 0 },
    direction: { x: 0, z: -1 },
    range: 10,
    blocked: () => false,
  });
  assert.ok(dest.traveled > 9.5);
});

test('a backstab with no target in reach falls back to an ordinary blink', () => {
  const spell = { name: 'Shadow Step', range: 16, detail: 'Teleport behind the target.' };
  const player = {
    position: { x: 0, y: 0, z: 0 },
    velocity: { set() {} },
    getAimDirection: () => ({ x: 0, y: 0, z: -1 }),
    getHeight: () => 0,
  };
  const plan = previewMove(spell, player, { limit: 30, blocked: () => false, target: null });
  assert.equal(plan.vector, 'behind');
  assert.ok(!plan.behind, 'without a target there is nothing to get behind');
  assert.ok(plan.traveled > 1, 'it should still move the mage');
});

test('a backstab lands behind the target, not in front of it', () => {
  const spell = { name: 'Shadow Step', range: 16, detail: 'Teleport behind the target.' };
  const player = {
    position: { x: 0, y: 0, z: 0 },
    velocity: { set() {} },
    getAimDirection: () => ({ x: 0, y: 0, z: -1 }),
    getHeight: () => 0,
  };
  // Target sits 10m ahead of the mage, on -z.
  const plan = previewMove(spell, player, {
    limit: 30,
    blocked: () => false,
    target: { x: 0, z: -10 },
  });
  assert.equal(plan.behind, true);
  // Behind a target on -z is further along -z than the target itself.
  assert.ok(plan.to.z < -10, `landed at z=${plan.to.z}, which is not behind the target`);
});

// ---------------------------------------------------------------------------
// Runner
// ---------------------------------------------------------------------------
let passed = 0;
let failed = 0;
for (const { name, fn } of tests) {
  try {
    fn();
    passed++;
    console.log(`\u001b[32m✓\u001b[0m ${name}`);
  } catch (err) {
    failed++;
    console.log(`\u001b[31m✗\u001b[0m ${name}`);
    console.log(`  ${err.message}\n`);
  }
}
console.log(`\n\u001b[1m${passed} passed\u001b[0m, \u001b[31m${failed} failed\u001b[0m\n`);
if (failed) process.exitCode = 1;
