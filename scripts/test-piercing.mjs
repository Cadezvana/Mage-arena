import assert from 'node:assert/strict';
import * as THREE from 'three';
import { useWalls } from '../src/cover.js';
import { basicById } from '../src/basics.js';
import { HOMING_TURN, HOMING_TTL } from '../src/homing.js';
import { consecutiveDamage } from '../src/consecutive.js';

globalThis.document = { createElement: () => ({ getContext: () => ({
  createRadialGradient: () => ({ addColorStop() {} }), fillRect() {}, translate() {}, fillText() {},
}) }) };
const { createSpellSystem } = await import('../src/spells.js');
const origin = new THREE.Vector3(0, 10, 0), direction = new THREE.Vector3(0, 0, 1);
const dummy = (x, z) => ({ position: new THREE.Vector3(x, 8.8, z), radius: .5, height: 1.75, alive: true, hp: 100 });
const mage = (id, x, z) => ({ ...dummy(x, z), id });
const run = (system, step = .025, total = 2) => {
  for (let t = 0; t < total; t += step) system.update(step, t + step);
};
useWalls([]);
assert.match(basicById('windcutter').detail, /pierc/i);

// The basic Wind Cutter actually flies onward through several bodies, including
// targets at the edge of its visible blade, and records each hit once.
{
  const targets = [dummy(0, 5), dummy(0, 10), dummy(1.7, 15)];
  const system = createSpellSystem(new THREE.Scene(), { getTargets: () => targets });
  const shot = system.cast({ element: 'air', spellId: 'windcutter', power: 1, damage: 22, origin, direction, speed: 25,
    homing: { target: targets[0], turn: HOMING_TURN, ttl: HOMING_TTL } });
  run(system, .025, .45);
  assert.equal(shot.homing, null, 'a penetrating shot stops steering back at a struck lock');
  assert.ok(system.projectiles.includes(shot), 'Wind Cutter keeps flying after impact');
  run(system, .025, 3);
  assert.deepEqual(targets.map(t => t.hp), [78, 78, 78], 'wide blade hits every dummy exactly once');
  assert.equal(system.drainEvents().flatMap(e => e.hits || []).length, 3, 'no second hit on expiration');
}

// The same wide, once-per-body hit works for real player proxies, even across
// a large frame, in any roster order, and never hits its owner.
{
  const players = [mage('far', 1.5, 15), mage('caster', 0, 1), mage('near', 0, 5), mage('middle', 0, 10)];
  const hits = [];
  const system = createSpellSystem(new THREE.Scene(), { getTargets: () => [], getPlayers: () => players,
    onPlayerContact: (p, shot) => hits.push([p.id, shot.damage]) });
  system.cast({ element: 'air', spellId: 'windcutter', power: 1, damage: 22, origin, direction, speed: 25, ownerId: 'caster' });
  system.update(.8, .8); run(system, .025, .5);
  assert.deepEqual(hits, [['near', 22], ['middle', 22], ['far', 22]]);
}

// Existing skill bolts, spear volleys and travelling slashes also pierce, each
// spending its intended per-target damage budget, with no repeated hits.
for (const delivery of ['bolt', 'spear', 'slash']) {
  const targets = [dummy(0, 5), dummy(0, 12)];
  const system = createSpellSystem(new THREE.Scene(), { getTargets: () => targets });
  system.strike({ element: 'water', delivery, damage: 21, origin, direction, range: 30, speed: 25 });
  run(system);
  assert.deepEqual(targets.map(t => t.hp), [79, 79], `${delivery} pierces without repeat damage`);
}

// Consecutive basic projectiles use the reduced main damage for both solo
// targets and multiplayer contact claims, without weakening normal casts or
// the echo budget (which still uses the original spell damage).
for (const id of ['fireball', 'windcutter']) {
  const basic = basicById(id);
  const budgets = consecutiveDamage(basic.damage, 7);
  assert.equal(budgets.main, Math.round(basic.damage * .9));
  assert.deepEqual(budgets.echoes, Array(7).fill(Math.round(basic.damage * .4)));
  const dealt = [];
  for (const damage of [basic.damage, budgets.main]) {
    const target = dummy(0, 5);
    const solo = createSpellSystem(new THREE.Scene(), { getTargets: () => [target] });
    const shot = solo.cast({ element: basic.element, spellId: id, power: basic.power, damage,
      origin, direction, speed: basic.speed, ownerId: 'caster' });
    assert.equal(shot.damage, damage, `${id}: projectile carries the intended budget`);
    run(solo);
    dealt.push(100 - target.hp);
    const player = mage('target', 0, 5), claims = [];
    const multi = createSpellSystem(new THREE.Scene(), { getTargets: () => [], getPlayers: () => [player],
      onPlayerContact: (p, projectile) => claims.push([p.id, projectile.damage]) });
    multi.cast({ element: basic.element, spellId: id, power: basic.power, damage,
      origin, direction, speed: basic.speed, ownerId: 'caster' });
    run(multi);
    assert.equal(claims.reduce((sum, [, amount]) => sum + amount, 0), damage,
      `${id}: multiplayer contact reports the intended main damage`);
  }
  assert.ok(dealt[1] < dealt[0], `${id}: reduced main hit does less damage in solo`);
}

// Stone stops every travelling piercer, even if a whole target and wall are
// crossed in one frame. Victims in front are hit; those behind remain safe.
for (const kind of ['windcutter', 'bolt', 'spear', 'slash']) {
  useWalls([{ x: 0, z: 10, w: 8, d: 1, h: 5, bottom: 8, top: 13, rot: 0 }]);
  const behind = dummy(0, 15), before = dummy(0, 5);
  const players = [mage('behind', 0, 15), mage('before', 0, 5)];
  const claims = [];
  const system = createSpellSystem(new THREE.Scene(), { getTargets: () => [behind, before], getPlayers: () => players,
    onPlayerContact: (p, shot) => claims.push([p.id, shot.damage]) });
  if (kind === 'windcutter') system.cast({ element: 'air', spellId: kind, power: 1, damage: 21, origin, direction, speed: 25, ownerId: 'caster' });
  else system.strike({ element: 'water', delivery: kind, damage: 21, origin, direction, range: 30, speed: 25, ownerId: 'caster' });
  system.update(.8, .8);
  assert.equal(before.hp, 79, `${kind}: dummy before cover is hit`);
  assert.equal(behind.hp, 100, `${kind}: dummy behind cover is protected`);
  assert.equal(claims.filter(([id]) => id === 'behind').length, 0, `${kind}: no damage claim through cover`);
  assert.equal(claims.filter(([id]) => id === 'before').reduce((sum, [, damage]) => sum + damage, 0), 21,
    `${kind}: front player receives the intended budget`);
}
useWalls([]);

// Non-piercing basic projectiles stop at the nearest target even when the list
// is reversed. The distant target lies beyond the normal impact splash.
{
  const far = dummy(0, 16), near = dummy(0, 5);
  const system = createSpellSystem(new THREE.Scene(), { getTargets: () => [far, near] });
  const shot = system.cast({ element: 'fire', spellId: 'fireball', power: 1, damage: 20, origin, direction, speed: 25 });
  system.update(.8, .8);
  assert.equal(shot.piercing, false);
  assert.ok(near.hp < 100); assert.equal(far.hp, 100);
  assert.equal(system.projectiles.includes(shot), false);
}
console.log('Piercing attacks, swept contacts, cover and multiplayer claims passed.');
