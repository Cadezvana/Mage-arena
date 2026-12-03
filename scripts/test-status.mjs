/**
 * Status effects, self-buffs, and height-aware wall collision.
 *
 * These are the three things this round added, and all three are the kind of
 * thing that is easy to get subtly wrong in a way nobody notices for weeks: a
 * damage-over-time that never pays out because it is rounded to zero, a buff
 * whose stacking multiplies instead of adds, a wall you can walk through while
 * airborne. Every test here is written against the bug it would catch.
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  EFFECTS,
  BUFFS,
  EFFECT_IDS,
  BUFF_IDS,
  createStatus,
  createBuffs,
  effectsFor,
  buffsFor,
} from '../src/status.js';

import { indexTree, TREE } from '../src/skills/index.js';

import {
  COVER,
  PILLARS,
  circleCast,
  circleCastAt,
  depenetrate,
  depenetrateAt,
  blockedAt,
} from '../src/cover.js';

// ---------------------------------------------------------------------------
// Status effects
// ---------------------------------------------------------------------------

test('an effect expires and reports that it did', () => {
  const st = createStatus();
  st.apply('burn');
  const first = st.tick(0.1);
  assert.equal(first.expired.length, 0, 'nothing expires after 0.1s');
  const later = st.tick(EFFECTS.burn.duration + 0.1);
  assert.deepEqual(later.expired, ['burn'], 'reported once, on the frame it ends');
  assert.equal(st.has('burn'), false, 'and it is gone');
});

test('a damage-over-time always pays out, even when it is tiny', () => {
  /*
   * Burn at one stack is about 4 damage over 4 seconds, which is 0.06 per frame.
   * An earlier version banked fractional damage and only subtracted whole
   * points, so a single burn never landed a single point of damage — the bar sat
   * still while the fire ate you, which is indistinguishable from a broken spell.
   */
  const st = createStatus();
  st.apply('burn');
  let total = 0;
  for (let i = 0; i < 600; i++) total += st.tick(1 / 60).damage;
  assert.ok(total > 3, `expected a few points of damage, got ${total}`);
});

test('re-applying an effect stacks up to its cap, then stops', () => {
  const st = createStatus();
  for (let i = 0; i < 20; i++) st.apply('burn');
  assert.equal(st.stacks('burn'), EFFECTS.burn.maxStacks, 'capped');
  assert.ok(st.stacks('burn') > 1, 'and it did stack at all');
});

test('re-applying an effect refreshes its timer rather than adding a second', () => {
  const st = createStatus();
  st.apply('bleed');
  st.tick(3);
  const before = st.list()[0].remaining;
  st.apply('bleed');
  const after = st.list()[0].remaining;
  assert.ok(after > before, 'the clock went back up');
  assert.equal(st.list().length, 1, 'and there is still only one entry');
});

test('a status never deals more than half a basic spell on its own', () => {
  /*
   * The brief was explicitly "don't make it too powerful". The reference points
   * are the starting spells: Fireball 34, Water Ball 28, Wind Cutter 22. Even at
   * full stacks, a damage-over-time must stay a bonus to casting rather than a
   * replacement for it.
   */
  const reference = { burn: 34, bleed: 22, wither: 28 };
  for (const [id, basic] of Object.entries(reference)) {
    const st = createStatus();
    for (let i = 0; i < 20; i++) st.apply(id);
    let total = 0;
    // Well past the duration, to catch any effect that fails to expire.
    for (let i = 0; i < 1200; i++) total += st.tick(1 / 60).damage;
    assert.ok(
      total < basic * 0.5,
      `${id} at full stacks did ${total.toFixed(1)}, over half of ${basic}`,
    );
  }
});

test('a whole effect set cannot out-damage one cast between them', () => {
  // Three small effects that each pass the test above must not add up to a
  // fireball-sized hit just by being applied together.
  const st = createStatus();
  st.apply('burn');
  st.apply('bleed');
  st.apply('wither');
  let total = 0;
  for (let i = 0; i < 1200; i++) total += st.tick(1 / 60).damage;
  assert.ok(total < 34, `the whole set did ${total.toFixed(1)}, more than a Fireball`);
});

test('chill slows you, and more stacks slow you more but never to a standstill', () => {
  const st = createStatus();
  assert.equal(st.speedScale(), 1, 'nothing on, full speed');
  st.apply('chill');
  const one = st.speedScale();
  assert.ok(one < 1, 'chilled is slower');
  assert.ok(one > 0.4, 'and still able to move');
  st.apply('chill');
  const two = st.speedScale();
  assert.ok(two < one, 'a second stack is worse');
  assert.ok(two >= 0.35, 'but the floor holds');
});

test('mire slows and pulls, and they are separate modifiers', () => {
  const st = createStatus();
  st.apply('drag');
  assert.ok(st.speedScale() < 1, 'slower');
  assert.ok(st.gravityScale() > 1, 'and heavier');
  assert.equal(st.vulnerability(), 0, 'but not more fragile');
});

test('sear makes everything hit harder, whatever the source', () => {
  const st = createStatus();
  assert.equal(st.vulnerability(), 0);
  st.apply('sear');
  assert.ok(st.vulnerability() > 0.1, 'a real increase');
  assert.ok(st.vulnerability() < 0.5, 'not a one-shot button');
});

test('shock taxes your next cast instead of hurting you', () => {
  const st = createStatus();
  st.apply('shock');
  assert.equal(st.manaTax(), EFFECTS.shock.manaTax, 'the cost is paid in mana');
  let total = 0;
  for (let i = 0; i < 300; i++) total += st.tick(1 / 60).damage;
  assert.equal(total, 0, 'and it does no damage at all');
});

test('wither cuts healing, and never below a tenth', () => {
  const st = createStatus();
  assert.equal(st.healingScale(), 1);
  st.apply('wither');
  const scale = st.healingScale();
  assert.ok(scale < 1 && scale >= 0.1, `got ${scale}`);
});

test('clear removes one effect or all of them', () => {
  const st = createStatus();
  st.apply('burn');
  st.apply('bleed');
  st.clear('burn');
  assert.equal(st.has('burn'), false);
  assert.equal(st.has('bleed'), true);
  st.clear();
  assert.equal(st.busy, false);
});

test('every declared effect is reachable and well formed', () => {
  for (const id of EFFECT_IDS) {
    const def = EFFECTS[id];
    assert.equal(def.id, id, `${id} knows its own id`);
    assert.ok(def.name && def.glyph && def.color, `${id} can be drawn`);
    assert.ok(def.duration > 0, `${id} expires`);
    assert.ok(def.maxStacks >= 1, `${id} can be applied at all`);
    assert.ok(
      def.tick || def.slow || def.gravity || def.vulnerability || def.manaTax || def.healingCut,
      `${id} does something`,
    );
    // No effect may be applied and then do nothing at all.
    const st = createStatus();
    st.apply(id);
    assert.equal(st.has(id), true, `${id} can be applied`);
  }
});

// ---------------------------------------------------------------------------
// Which spells inflict what
// ---------------------------------------------------------------------------

test('Wind Cutter bleeds', () => {
  // The brief named this one specifically.
  const ids = effectsFor({ spellId: 'windcutter', title: 'Wind Cutter', element: 'air', delivery: 'bolt' });
  assert.ok(ids.includes('bleed'), `expected bleed, got ${ids.join(',')}`);
});

test('Fireball burns', () => {
  const ids = effectsFor({ spellId: 'fireball', title: 'Fireball', element: 'fire', delivery: 'bolt' });
  assert.ok(ids.includes('burn'));
});

test('a spell whose name says what it does, does it', () => {
  assert.ok(effectsFor({ title: 'Frost Lance', element: 'water' }).includes('chill'));
  assert.ok(effectsFor({ title: 'Ember Strike', element: 'fire' }).includes('burn'));
  assert.ok(effectsFor({ title: 'Shadow Bite', element: 'dark' }).includes('wither'));
});

test('the school is the floor: a nameless bolt still leaves its element behind', () => {
  /*
   * This reverses an earlier rule.
   *
   * The old design said effects follow the *spell*, never the element, on the
   * theory that otherwise every fire spell is the same spell. In practice it
   * meant 192 of the 261 abilities in the tree inflicted nothing at all — the
   * codex promises burn, chill and bleed on nearly every entry and most could not
   * deliver it. The element is now the floor: a spell that names nothing still
   * leaves its school's signature, and a spell that names something specific gets
   * that instead (see the next tests).
   */
  assert.deepEqual(effectsFor({ title: 'Blast', element: 'fire', delivery: 'bolt' }), ['burn']);
  assert.deepEqual(effectsFor({ title: 'Splash', element: 'water', delivery: 'bolt' }), ['chill']);
  assert.deepEqual(effectsFor({ title: 'Boulder', element: 'earth', delivery: 'bolt' }), ['drag']);
});

test('a word that names an effect adds to the school, and wins when they differ', () => {
  // "Spark" names shock, so a fire spell called Spark carries both its element
  // and the word — the title is additive, not a replacement.
  assert.deepEqual(effectsFor({ title: 'Spark', element: 'fire' }).sort(), ['burn', 'shock']);
});

test('a fusion takes the signature of its first school, not all of them', () => {
  // Three elements applied at once would make a hybrid meaningless.
  assert.deepEqual(effectsFor({ pair: 'fire+water' }), ['burn']);
  assert.deepEqual(effectsFor({ tiers: ['earth', 'dark'] }), ['drag']);
});

test('every ability in the tree inflicts something', () => {
  /*
   * The regression this whole change exists to prevent: an ability that lands as
   * pure damage with no status is an ability whose card lies about it.
   */
  for (const node of [...indexTree(TREE).nodes.values()]) {
    const fx = effectsFor({
      spellId: node.id,
      title: node.name,
      element: node.element,
      elements: node.elements,
      pair: node.pair,
      tiers: node.tiers,
    });
    assert.ok(fx.length > 0, `${node.id} (${node.name}) inflicts no status`);
  }
});

test('a cutting delivery wounds even when the name is silent', () => {
  assert.ok(effectsFor({ title: 'Rend', element: 'air', delivery: 'slash' }).includes('bleed'));
});

test('Heal is the one exception: it has no school signature', () => {
  assert.deepEqual(effectsFor({ spellId: 'heal', title: 'Heal', element: 'light' }), []);
});

// ---------------------------------------------------------------------------
// Self-buffs
// ---------------------------------------------------------------------------

test('tailwind, hover, focus and ward are all castable by name', () => {
  for (const [word, id] of [['tailwind', 'tailwind'], ['hover', 'hover'], ['focus', 'focus'], ['ward', 'ward']]) {
    const got = buffsFor({ title: word });
    assert.deepEqual(got, [id], `"${word}" should grant ${id}`);
  }
});

test('the four buffs are case insensitive and survive padding', () => {
  assert.deepEqual(buffsFor({ title: '  TailWind ' }), ['tailwind']);
  assert.deepEqual(buffsFor({ title: 'FOCUS' }), ['focus']);
});

test('every protective spell is castable, and resolves to the right mechanic', () => {
  /*
   * Item 8: "make more shield and barrier spells, some that reduce damage taken
   * and others that tank damage for you". Two mechanics, and which one a name
   * resolves to is not cosmetic — an absorb spends a pool, a reduction scales the
   * blow, and a spell that promises one and delivers the other is a lie in the
   * tooltip.
   */
  const absorb = ['aegis', 'obsidian ward', 'ember veil'];
  for (const name of absorb) {
    const [id] = buffsFor({ title: name });
    assert.ok(id, `${name} granted nothing`);
    assert.ok(BUFFS[id].absorb > 0, `${name} should be an absorb pool, got ${id}`);
  }
  const reduction = ['bulwark', 'granite hide', 'frozen hide', 'wind screen', 'golden canopy'];
  for (const name of reduction) {
    const [id] = buffsFor({ title: name });
    assert.ok(id, `${name} granted nothing`);
    assert.ok(BUFFS[id].damageTaken > 0, `${name} should be a reduction, got ${id}`);
    assert.ok(!(BUFFS[id].absorb > 0), `${name} must not also be an absorb`);
  }
});

test('an absorb pool is spent before health, and only the overflow hurts', () => {
  /*
   * This is the mechanic that makes "tanks damage for you" true. A 45-point
   * Aegis against a 30-point hit takes all 30 and the mage takes nothing; a
   * 70-point hit takes all 45 and the mage takes 25. A percentage reduction can
   * never produce the first case.
   */
  const b = createBuffs();
  b.apply('aegis');
  assert.equal(b.absorbRemaining(), 45);

  const small = b.absorbDamage(30);
  assert.equal(small.absorbed, 30);
  assert.equal(small.overflow, 0, 'a hit smaller than the pool reaches nothing');
  assert.equal(b.absorbRemaining(), 15);

  const big = b.absorbDamage(70);
  assert.equal(big.absorbed, 15, 'only what is left can be spent');
  assert.equal(big.overflow, 55, 'everything past the pool reaches the mage');
  assert.deepEqual(big.broken, ['aegis'], 'the pool is gone, and says so');
  assert.equal(b.absorbRemaining(), 0);
  assert.equal(b.has('aegis'), false, 'a spent pool is removed, not left at zero');
});

test('with no absorb standing, every point of damage is overflow', () => {
  const b = createBuffs();
  const r = b.absorbDamage(50);
  assert.equal(r.absorbed, 0);
  assert.equal(r.overflow, 50);
  assert.deepEqual(r.broken, []);
});

test('two absorbs are two pools, spent oldest first', () => {
  const b = createBuffs();
  b.apply('emberveil'); // 40
  b.apply('obsidianward'); // 60
  assert.equal(b.absorbRemaining(), 100);
  // A hit that empties the first pool spills into the second.
  const r = b.absorbDamage(55);
  assert.equal(r.absorbed, 55);
  assert.equal(r.overflow, 0);
  assert.deepEqual(r.broken, ['emberveil']);
  assert.equal(b.absorbRemaining(), 45, 'the remaining 45 belongs to the ward');
  assert.equal(b.has('obsidianward'), true);
});

test('recasting an absorb restores the whole pool', () => {
  const b = createBuffs();
  b.apply('aegis');
  b.absorbDamage(30);
  assert.equal(b.absorbRemaining(), 15);
  b.apply('aegis');
  assert.equal(b.absorbRemaining(), 45, 'a new shield is a new shield');
});

test('reductions multiply, and never reach immunity', () => {
  const b = createBuffs();
  assert.equal(b.damageTakenScale(), 1);
  b.apply('bulwark'); // 0.35
  b.apply('stoneskin'); // 0.30
  const scale = b.damageTakenScale();
  assert.ok(Math.abs(scale - 0.65 * 0.7) < 1e-9, `expected multiplicative stacking, got ${scale}`);
  // A pile of every reduction still floors well above zero.
  for (const id of Object.keys(BUFFS)) if (BUFFS[id].damageTaken) b.apply(id);
  assert.ok(b.damageTakenScale() >= 0.25, 'no combination is allowed to reach immunity');
});

test('an unrelated chant grants nothing', () => {
  assert.deepEqual(buffsFor({ title: 'fire storm' }), []);
  assert.deepEqual(buffsFor({ title: '' }), []);
});

test('tailwind is a speed buff, and a modest one', () => {
  const b = createBuffs();
  assert.equal(b.speedScale(), 1);
  b.apply('tailwind');
  const scale = b.speedScale();
  assert.ok(scale > 1.15, `expected a noticeable speed-up, got ${scale}`);
  assert.ok(scale <= 1.5, `but not a sprint, got ${scale}`);
});

test('focus raises casting power without doubling it', () => {
  const b = createBuffs();
  b.apply('focus');
  const scale = b.powerScale();
  assert.ok(scale > 1.1, `expected a real bonus, got ${scale}`);
  assert.ok(scale <= 1.4, `but not a free win, got ${scale}`);
});

test('ward reduces damage taken and does not stack with itself', () => {
  const b = createBuffs();
  b.apply('ward');
  const once = b.damageTakenScale();
  b.apply('ward');
  assert.equal(b.damageTakenScale(), once, 're-casting refreshes, it does not stack');
  assert.ok(once < 1 && once > 0.5, `got ${once}`);
});

test('hover softens a fall rather than granting flight', () => {
  const b = createBuffs();
  b.apply('hover');
  const fall = b.fallScale();
  assert.ok(fall < 1, 'the fall is slower');
  assert.ok(fall > 0.1, 'but you still come down');
  assert.ok(b.lift() > 0 && b.lift() < 2, 'a small lift, not a jetpack');
});

test('buffs expire', () => {
  const b = createBuffs();
  b.apply('tailwind');
  const out = b.tick(BUFFS.tailwind.duration + 0.1);
  assert.deepEqual(out.expired, ['tailwind']);
  assert.equal(b.speedScale(), 1, 'and speed goes back to normal');
});

test('every declared buff is reachable and well formed', () => {
  for (const id of BUFF_IDS) {
    const def = BUFFS[id];
    assert.equal(def.id, id);
    assert.ok(def.name && def.glyph && def.color, `${id} can be drawn`);
    assert.ok(def.duration > 0, `${id} expires`);
    /*
     * An absorb *is* a payload, and a different one from every other field here:
     * the rest are multipliers applied to a hit, while `absorb` is a pool that
     * is spent. A buff with only an absorb therefore does something very real
     * and must not be reported as inert.
     */
    assert.ok(
      def.speed || def.power || def.damageTaken || def.fallScale || def.absorb > 0,
      `${id} does something`,
    );
  }
});

test('a debuff and a buff of the same shape compose rather than cancel', () => {
  // Being chilled while under tailwind should still leave you faster than
  // chilled with no tailwind — the two live in separate bags and multiply.
  const status = createStatus();
  const buffs = createBuffs();
  status.apply('chill');
  const chilled = status.speedScale() * buffs.speedScale();
  buffs.apply('tailwind');
  const both = status.speedScale() * buffs.speedScale();
  assert.ok(both > chilled, 'tailwind helps even while chilled');
  assert.ok(both < 1, 'and chill still costs you against a clean run');
});

// ---------------------------------------------------------------------------
// Height-aware wall collision
// ---------------------------------------------------------------------------

/** Where a wall's outward face normal points, in world space. */
const normalOf = (wall) => [-Math.sin(wall.rot), Math.cos(wall.rot)];

/*
 * The shipped arena has no cover walls any more, so these tests supply their own.
 *
 * They are testing the *solver*, not the map: swept collision, height-aware
 * blocking, and depenetration all still have to work, because a map with walls in
 * it is one line away. Every cast below takes an explicit wall list, which is the
 * same argument a real map would pass.
 */
const TEST_WALL = { x: 0, z: 0, w: 6, h: 1.4, d: 0.7, rot: 0 };
const TEST_TALL = { x: 0, z: 0, w: 2.6, h: 2.6, d: 1.1, rot: 0 };

test('a wall stops you at ground level', () => {
  const wall = TEST_WALL;
  const [nx, nz] = normalOf(wall);
  const start = { x: wall.x + nx * (wall.d / 2 + 3), z: wall.z + nz * (wall.d / 2 + 3) };
  const hit = circleCastAt(start.x, start.z, -nx * 6, -nz * 6, 0.42, 0, 1.7, [wall]);
  assert.ok(hit, 'a 6 m walk into a wall must hit it');
  assert.ok(hit.t > 0 && hit.t < 1, 'and hit it partway along');
});

test('the same wall can be jumped over, because it is only 1.4 m tall', () => {
  /*
   * A height-blind cast blocked a move the player could physically make, so the
   * arena's low cover looked solid from above. The cast has to know how tall the
   * wall is and how high the feet are.
   */
  const wall = TEST_WALL;
  const [nx, nz] = normalOf(wall);
  const start = { x: wall.x + nx * (wall.d / 2 + 0.6), z: wall.z + nz * (wall.d / 2 + 0.6) };
  const end = { x: wall.x - nx * 0.6, z: wall.z - nz * 0.6 };
  const ground = circleCastAt(start.x, start.z, end.x - start.x, end.z - start.z, 0.42, 0, 1.7, [wall]);
  assert.ok(ground, 'walking into it is blocked');
  const airborne = circleCastAt(start.x, start.z, end.x - start.x, end.z - start.z, 0.42, 1.5, 1.7, [wall]);
  assert.equal(airborne, null, 'clearing its top means passing over it');
});

test('the arena is open ground — the default cast hits no stone at all', () => {
  // The stone circle came down with the walls. A cast with no explicit table
  // must sail across the whole field, at foot or jump height, or a mage is
  // bumping into scenery that is not drawn.
  const start = { x: 24, z: 0 };
  assert.equal(circleCastAt(start.x, start.z, -8, 0, 0.42, 0, 1.7), null, 'ground level');
  assert.equal(circleCastAt(start.x, start.z, -8, 0, 0.42, 1.4, 1.7), null, 'jump height');
  // And where a pillar used to stand, the field is walkable.
  assert.equal(PILLARS.length, 0, 'the pillar table is not empty');
});

test('a jump does not let you through a 2.6 m stub', () => {
  const wall = TEST_TALL;
  const [nx, nz] = normalOf(wall);
  const start = { x: wall.x + nx * (wall.d / 2 + 3), z: wall.z + nz * (wall.d / 2 + 3) };
  const hit = circleCastAt(start.x, start.z, -nx * 6, -nz * 6, 0.42, 1.4, 1.7, [wall]);
  assert.ok(hit, `a ${wall.h} m wall must block an airborne body`);
});

test('nothing in the cover layout can be tunnelled at sprint speed', () => {
  /*
   * A frame at 60 fps and 6.4 m/s of sprint is ~0.11 m, but a frame hitch can
   * make it far larger. Swept collision is the whole defence, so this drives a
   * deliberately absurd 1.2 m step straight at every wall and expects a hit.
   */
  for (const wall of [TEST_WALL, TEST_TALL]) {
    const [nx, nz] = normalOf(wall);
    const start = { x: wall.x + nx * (wall.d / 2 + 1.2), z: wall.z + nz * (wall.d / 2 + 1.2) };
    const hit = circleCastAt(start.x, start.z, -nx * 1.2, -nz * 1.2, 0.42, 0, 1.7, [wall]);
    assert.ok(hit, `a ${wall.w}×${wall.d} wall was tunnelled`);
  }
});

test('the height-aware cast agrees with the ground-plane cast at floor level', () => {
  // Guards against the two drifting apart: standing still, they must give the
  // same answer for every wall, or the visual and the physics disagree.
  for (const wall of [TEST_WALL, TEST_TALL]) {
    const [nx, nz] = normalOf(wall);
    const start = { x: wall.x + nx * (wall.d / 2 + 2.5), z: wall.z + nz * (wall.d / 2 + 2.5) };
    const dx = -nx * 5;
    const dz = -nz * 5;
    const plain = circleCast(start.x, start.z, dx, dz, 0.42, [wall]);
    const at = circleCastAt(start.x, start.z, dx, dz, 0.42, 0, 1.7, [wall]);
    assert.equal(Boolean(at), Boolean(plain), `disagreement on ${wall.w}×${wall.d}`);
  }
});

test('you cannot be pushed out of a wall you are standing above', () => {
  /*
   * `depenetrate` used to shove a player sideways for overlapping a 1.2 m wall,
   * even when their feet were at jumping height and they were legitimately over
   * it. The height-aware version must leave them alone.
   */
  const wall = TEST_WALL;
  const inside = { x: wall.x, z: wall.z };
  const onGround = depenetrateAt(inside.x, inside.z, 0.42, 0, 1.7, [wall]);
  assert.ok(
    Math.hypot(onGround.x - inside.x, onGround.z - inside.z) > 0.1,
    'standing in the wall gets you pushed out',
  );
  const above = depenetrateAt(inside.x, inside.z, 0.42, 1.6, 1.7, [wall]);
  assert.deepEqual(above, inside, 'but flying over it does not');
});

// ---------------------------------------------------------------------------
// Mana Overuse — the strain of casting past the safe line
// ---------------------------------------------------------------------------

test('mana overuse is ten seconds, one stack, and deals no damage of its own', () => {
  const def = EFFECTS.overuse;
  assert.ok(def, 'the effect exists');
  assert.equal(def.duration, 10, 'ten seconds of strain');
  assert.equal(def.maxStacks, 1, 'one mistake at a time');
  assert.equal(def.tick, 0, 'it hurts nothing by itself');
});

test('overuse runs at 0.7x speed, +20% damage taken, half regen, half vision', () => {
  const st = createStatus();
  assert.equal(st.speedScale(), 1, 'nothing on, full speed');
  assert.equal(st.vulnerability(), 0);
  assert.equal(st.regenScale(), 1);
  assert.equal(st.visionScale(), 1);
  st.apply('overuse');
  assert.ok(Math.abs(st.speedScale() - 0.7) < 1e-9, '0.7x speed');
  assert.ok(Math.abs(st.vulnerability() - 0.2) < 1e-9, '+20% damage taken');
  assert.ok(Math.abs(st.regenScale() - 0.5) < 1e-9, '0.5x mana regen');
  assert.ok(Math.abs(st.visionScale() - 0.5) < 1e-9, '0.5x vision');
});

test('overuse expires after ten seconds and lifts every multiplier', () => {
  const st = createStatus();
  st.apply('overuse');
  const first = st.tick(9.9);
  assert.equal(first.expired.length, 0, 'still on at 9.9 seconds');
  const second = st.tick(0.2);
  assert.ok(second.expired.includes('overuse'), 'gone past ten seconds');
  assert.equal(st.speedScale(), 1, 'speed is whole again');
  assert.equal(st.vulnerability(), 0, 'the guard is back');
  assert.equal(st.regenScale(), 1, 'the well runs free again');
  assert.equal(st.visionScale(), 1, 'and the fog lifts');
});

test('a second overuse cast refreshes the ten seconds, it does not stack', () => {
  const st = createStatus();
  st.apply('overuse');
  st.tick(5);
  st.apply('overuse');
  assert.equal(st.stacks('overuse'), 1, 'still one stack — the cap holds');
  st.tick(9);
  assert.ok(st.has('overuse'), 'the refresh bought the full duration again');
  st.tick(1.5);
  assert.ok(!st.has('overuse'), 'and then it lapses');
});

test('the old ground-plane helpers still exist and still work', () => {
  // Other callers (spawns, shots) use these, so the new pair is additive.
  const wall = TEST_WALL;
  assert.ok(blockedAt(wall.x, wall.z, 0, [wall]), 'a wall is still solid at its centre');
  const fixed = depenetrate(wall.x, wall.z, 0.42, [wall]);
  assert.ok(Math.hypot(fixed.x - wall.x, fixed.z - wall.z) > 0.1, 'and pushes out');
});
