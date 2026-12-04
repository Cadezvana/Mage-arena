/**
 * Unit tests for MANA ZONE — the Ancient spell.
 *
 * The spec is a list of promises, so each one gets a test that would fail if the
 * promise stopped being kept: the chant gate, the colour, the 30% reduction, the
 * 1.2x power, the passive burn, and the five-second grant.
 *
 * Run with: npm run test:ancients
 */
import assert from 'node:assert/strict';

import {
  judgeZoneChant,
  zoneShape,
  zoneEffectAt,
  dueGrants,
  tierAllowed,
  zoneColor,
  ZONE_SPHERE_LIFT,
  MANA_ZONE,
  MANA_ZONE_CHANT,
} from '../src/skills/ancients.js';
import { TREE, treeStats } from '../src/skills/index.js';

const results = [];
let failed = 0;

function test(name, fn) {
  try {
    fn();
    results.push({ name, ok: true });
    console.log(`\u001b[32m✓\u001b[0m ${name}`);
  } catch (err) {
    failed++;
    results.push({ name, ok: false, err });
    console.log(`\u001b[31m✗\u001b[0m ${name}`);
    console.log(`      ${err.message}`);
  }
}

// A chant that satisfies every rule: five keywords, five lines, two elements.
const FULL = {
  keywordCount: 5,
  lineCount: 5,
  elementScores: { fire: 3, water: 0.4, air: 0, earth: 0, light: 1, dark: 0 },
};

// ---------------------------------------------------------------------------
// The chant gate
// ---------------------------------------------------------------------------

test('five keywords and five lines earn a zone', () => {
  const v = judgeZoneChant(FULL);
  assert.equal(v.ok, true, v.reason);
  assert.equal(v.reason, null);
  // Strongest first: fire scored 3, light scored 1, water 0.4.
  assert.deepEqual(v.elements, ['fire', 'light', 'water']);
});

test('one element is enough, and it sets the colour', () => {
  const v = judgeZoneChant({ keywordCount: 5, lineCount: 5, elementScores: { dark: 2 } });
  assert.equal(v.ok, true);
  assert.deepEqual(v.elements, ['dark']);
});

test('a chant with no element at all is refused with a reason naming the problem', () => {
  const v = judgeZoneChant({ keywordCount: 9, lineCount: 9, elementScores: {} });
  assert.equal(v.ok, false);
  assert.match(v.reason, /element/i);
});

test('four keywords are refused, and the message counts what is missing', () => {
  const v = judgeZoneChant({ ...FULL, keywordCount: 4 });
  assert.equal(v.ok, false);
  assert.match(v.reason, /4 of 5 keywords/);
  assert.equal(v.need.keywords.have, 4);
  assert.equal(v.need.keywords.want, 5);
});

test('four lines are refused, and it is a different complaint from missing keywords', () => {
  const v = judgeZoneChant({ ...FULL, lineCount: 4 });
  assert.equal(v.ok, false);
  assert.match(v.reason, /4 of 5 lines/);
  // The two refusals must not be the same sentence: they are different edits.
  const kw = judgeZoneChant({ ...FULL, keywordCount: 2 });
  assert.notEqual(v.reason, kw.reason);
});

test('keywords alone or lines alone are never enough', () => {
  assert.equal(judgeZoneChant({ ...FULL, lineCount: 0 }).ok, false);
  assert.equal(judgeZoneChant({ ...FULL, keywordCount: 0 }).ok, false);
});

test('the zone never claims more elements than it is allowed', () => {
  const all = { fire: 1, water: 1, air: 1, earth: 1, light: 1, dark: 1 };
  const v = judgeZoneChant({ keywordCount: 5, lineCount: 5, elementScores: all });
  assert.equal(v.elements.length, MANA_ZONE_CHANT.maxElements);
});

test('ties keep a fixed order rather than the order keys happen to be in', () => {
  const a = judgeZoneChant({ keywordCount: 5, lineCount: 5, elementScores: { light: 2, fire: 2 } });
  const b = judgeZoneChant({ keywordCount: 5, lineCount: 5, elementScores: { fire: 2, light: 2 } });
  assert.deepEqual(a.elements, b.elements, 'the same chant must raise the same zone');
});

test('garbage input is refused rather than throwing', () => {
  for (const bad of [null, undefined, {}, { keywordCount: 'x', lineCount: 'y' }]) {
    const v = judgeZoneChant(bad);
    assert.equal(v.ok, false, `should refuse ${JSON.stringify(bad)}`);
    assert.ok(typeof v.reason === 'string' && v.reason.length);
  }
});

// ---------------------------------------------------------------------------
// The numbers
// ---------------------------------------------------------------------------

test('a zone of one element has the base radius; more elements make it wider', () => {
  const one = zoneShape(['fire']);
  const three = zoneShape(['fire', 'water', 'air']);
  assert.equal(one.radius, MANA_ZONE.radius.base);
  assert.equal(one.radius, 33);
  assert.equal(three.radius, 48);
  assert.ok(three.radius > one.radius, 'three elements should make a wider zone');
  assert.ok(three.radius <= MANA_ZONE.radius.max, 'radius is capped');
});

test('30% less damage taken is a scale of 0.7, inside only', () => {
  const shape = zoneShape(['fire']);
  const inside = zoneEffectAt(shape, shape.radius - 0.01);
  const outside = zoneEffectAt(shape, shape.radius + 0.01);
  assert.equal(inside.inside, true);
  assert.ok(Math.abs(inside.damageScale - 0.7) < 1e-9, `expected 0.7, got ${inside.damageScale}`);
  assert.equal(outside.damageScale, 1);
});

test('1.2x magic power applies inside only', () => {
  const shape = zoneShape(['fire']);
  assert.equal(zoneEffectAt(shape, 1).powerScale, 1.2);
  assert.equal(zoneEffectAt(shape, 1e6).powerScale, 1);
  assert.equal(MANA_ZONE.powerScale, 1.2);
});

test('standing exactly on the edge counts as inside', () => {
  const shape = zoneShape(['fire']);
  assert.equal(zoneEffectAt(shape, shape.radius).inside, true);
});

test('a fire zone burns, and a broader zone spreads the same identity rather than stacking it', () => {
  const fire = zoneShape(['fire']);
  assert.ok(fire.passiveDps > 0, 'a fire zone must hurt');
  assert.equal(fire.passives[0].element, 'fire');
  assert.match(fire.passives[0].status, /burn/);

  const both = zoneShape(['fire', 'water']);
  // The mean of the parts, so it sits between fire's and water's own numbers.
  assert.ok(both.passiveDps < fire.passiveDps);
  assert.ok(both.passiveDps > zoneShape(['water']).passiveDps);
  assert.equal(both.passives.length, 2, 'one passive per element');
});

test('a zone with no elements has no passive at all', () => {
  const none = zoneShape([]);
  assert.equal(none.passiveDps, 0);
  assert.equal(zoneEffectAt(none, 0).passiveDps, 0);
});

// ---------------------------------------------------------------------------
// The five-second grant
// ---------------------------------------------------------------------------

const POOL = [
  { name: 'Ember', tier: 'basic', schools: ['fire'] },
  { name: 'Cinder Lance', tier: 'advanced', schools: ['fire'] },
  { name: 'Sunfall', tier: 'ultimate', schools: ['fire'] },
  { name: 'Umbra', tier: 'basic', schools: ['dark'] },
];

test('nothing is granted before five seconds, one thing at five', () => {
  const shape = zoneShape(['fire']);
  assert.deepEqual(dueGrants(shape, 4.9, 0, POOL), []);
  assert.equal(dueGrants(shape, 5, 0, POOL).length, 1);
  assert.equal(dueGrants(shape, 10, 0, POOL).length, 2);
});

test('grants already handed out are not handed out again', () => {
  const shape = zoneShape(['fire']);
  assert.deepEqual(dueGrants(shape, 10, 2, POOL), []);
  assert.equal(dueGrants(shape, 15, 2, POOL).length, 1);
});

test('a grant is always advanced or lower, and always of the zone’s element', () => {
  const shape = zoneShape(['fire']);
  for (let t = 5; t <= 60; t += 5) {
    for (const spell of dueGrants(shape, t, 0, POOL)) {
      assert.notEqual(spell.name, 'Sunfall', 'an ultimate must never be granted');
      assert.notEqual(spell.name, 'Umbra', 'a dark spell in a fire zone is a different spell');
      assert.ok(['basic', 'intermediate', 'advanced'].includes(spell.tier));
    }
  }
});

test('the tier ceiling is enforced by rank, not by a hardcoded list', () => {
  assert.equal(tierAllowed('basic', 'advanced'), true);
  assert.equal(tierAllowed('advanced', 'advanced'), true);
  assert.equal(tierAllowed('master', 'advanced'), false);
  assert.equal(tierAllowed('ultimate', 'advanced'), false);
  assert.equal(tierAllowed('ancient', 'advanced'), false);
  assert.equal(tierAllowed('nonsense', 'advanced'), false);
});

test('a pool with nothing eligible grants nothing rather than crashing', () => {
  const shape = zoneShape(['earth']);
  assert.deepEqual(dueGrants(shape, 30, 0, POOL), []);
  assert.deepEqual(dueGrants(shape, 30, 0, []), []);
  assert.deepEqual(dueGrants(null, 30, 0, POOL), []);
});

// ---------------------------------------------------------------------------
// The domain
// ---------------------------------------------------------------------------

test('a broader chant raises more element signatures, not a bigger one', () => {
  /*
   * The domain's *structure* is fixed; what the chant changes is which elements
   * manifest at the rim. A three-element domain should have three signatures
   * running, not one signature three times as strong.
   */
  const one = zoneShape(['fire']);
  const three = zoneShape(['fire', 'water', 'air']);
  assert.equal(one.passives.length, 1);
  assert.equal(three.passives.length, 3);
  // And the signatures are distinct elements, so the visual is not three copies
  // of the same shape.
  assert.equal(new Set(three.passives.map((p) => p.element)).size, 3);
});

test('the zone still pays out on the same beat after becoming a domain', () => {
  /*
   * A domain looks like machinery, and machinery that does not do anything is
   * worse than a plain disc. The grant arithmetic must be untouched by any of
   * the visual work.
   */
  const shape = zoneShape(['fire']);
  assert.equal(shape.grantInterval, 5);
  const pool = [{ name: 'Ember', tier: 'basic', schools: ['fire'] }];
  assert.equal(dueGrants(shape, 5, 0, pool).length, 1);
  assert.equal(dueGrants(shape, 10, 0, pool).length, 2);
  // And the rules inside it are the same rules.
  const fx = zoneEffectAt(shape, 2);
  assert.equal(fx.damageScale, 0.7);
  assert.equal(fx.powerScale, 1.2);
});

// ---------------------------------------------------------------------------
// Colour
// ---------------------------------------------------------------------------

test('a zone takes the colour of what was named', () => {
  const fire = zoneColor(['fire']);
  const water = zoneColor(['water']);
  assert.notEqual(fire, water, 'fire and water zones must not look alike');
  // A two-element zone lands between its parts rather than on either.
  const mixed = zoneColor(['fire', 'water']);
  assert.notEqual(mixed, fire);
  assert.notEqual(mixed, water);
  // And it is stable: the same chant always raises the same colour.
  assert.equal(mixed, zoneColor(['fire', 'water']));
});

test('an empty element list still has a colour to draw', () => {
  const c = zoneColor([]);
  assert.equal(typeof c, 'number');
  assert.ok(c >= 0);
});

// ---------------------------------------------------------------------------
// Where it sits in the tree
// ---------------------------------------------------------------------------

test('Mana Zone is an Ancient, above every other tier, and no school owns it', () => {
  const stats = treeStats();
  const node = TREE.__index.nodes.get('ancient-mana-zone');
  assert.ok(node, 'the Ancient is indexed');
  assert.equal(node.tier, 'ancient');
  assert.equal(node.kind, 'ancient');
  assert.equal(node.ancient, true);
  // It is not counted as a school ability, a fusion or a great work. The school
  // total is whatever the five schools author — 155 since every school gained a
  // protective spell — and the point of the assertion is that the Ancient is
  // *not* in it, so the number is read from the same place the tree is.
  assert.equal(stats.school, stats.perSchool.fire + stats.perSchool.water
    + stats.perSchool.earth + stats.perSchool.air
    + stats.perSchool.light + stats.perSchool.dark);
  assert.equal(stats.hybrids, 90);
  assert.equal(stats.triples, 21);
  // Nor does it hang off a school's branch, which would say one owned it.
  assert.equal(node.element, null);
  assert.equal(node.elements.length, 0);
});

test('the Ancient is the most expensive thing on the ladder', () => {
  const node = TREE.__index.nodes.get('ancient-mana-zone');
  const costs = [...TREE.__index.nodes.values()].map((n) => n.cost || 0);
  assert.equal(node.cost, Math.max(...costs), 'nothing should cost more than an Ancient');
  assert.ok(node.requiredLevel >= 20, 'an Ancient is late-game');
  assert.ok(node.requiredMastery >= 8);
});

test('the spec’s constants are the ones the rules read', () => {
  // If someone changes one of these, this test is the place it gets noticed.
  assert.equal(MANA_ZONE.damageReduction, 0.3);
  assert.equal(MANA_ZONE.powerScale, 1.2);
  assert.equal(MANA_ZONE.grantInterval, 5);
  assert.equal(MANA_ZONE.grantMaxTier, 'advanced');
  assert.equal(MANA_ZONE_CHANT.keywords, 5);
  assert.equal(MANA_ZONE_CHANT.lines, 5);
  assert.equal(MANA_ZONE.bareNameIsFull, true);
  assert.equal(MANA_ZONE.autoCast, true);
  assert.equal(MANA_ZONE.grantCard, true);
});

test('the zone is a sphere: on the floor it meets the ground inside the radius', () => {
  const shape = zoneShape(['fire']);
  const r = shape.radius;
  // The shell is clipped where it crosses the floor, at sqrt(1-lift²)·r out.
  const contact = Math.sqrt(1 - ZONE_SPHERE_LIFT * ZONE_SPHERE_LIFT) * r;
  assert.equal(zoneEffectAt(shape, contact - 0.05, 0).inside, true);
  assert.equal(zoneEffectAt(shape, contact + 0.05, 0).inside, false);
});

test('the sphere reaches its full radius at its equator height', () => {
  const shape = zoneShape(['fire']);
  const r = shape.radius;
  const lift = ZONE_SPHERE_LIFT * r;
  assert.equal(zoneEffectAt(shape, r - 0.05, lift).inside, true);
  assert.equal(zoneEffectAt(shape, r + 0.05, lift).inside, false);
  // ...and nothing is inside however close to the axis, above the crest.
  assert.equal(zoneEffectAt(shape, 0, 1.5 * r).inside, false);
});

test('a target on a hill above the zone can stand inside the sphere', () => {
  const shape = zoneShape(['fire', 'water', 'air']);
  const r = shape.radius;
  // 0.95 radii out: past where the sphere meets the floor, so standing on the
  // floor at that distance is outside...
  assert.equal(zoneEffectAt(shape, r * 0.95, 0).inside, false);
  // ...but lifted to the equator's height, the same column is inside — the
  // sphere reaches up and out where the flat disc had stopped.
  assert.equal(zoneEffectAt(shape, r * 0.95, ZONE_SPHERE_LIFT * r).inside, true);
  // And a target out at the stations' ring on the floor is inside.
  assert.equal(zoneEffectAt(shape, r * 0.86, 0).inside, true);
});

test('without a height the zone is still the flat disc every old caller measured', () => {
  const shape = zoneShape(['fire']);
  assert.equal(zoneEffectAt(shape, shape.radius).inside, true);
  assert.equal(zoneEffectAt(shape, shape.radius + 0.01).inside, false);
  assert.equal(zoneEffectAt(null, 0).inside, false);
  assert.equal(zoneEffectAt(null, 0, 5).inside, false);
});

console.log(`\n\u001b[1m${results.length - failed} passed\u001b[0m${failed ? `, \u001b[31m${failed} failed\u001b[0m` : ''}`);
process.exit(failed ? 1 : 0);
