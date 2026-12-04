import assert from 'node:assert/strict';
import * as THREE from 'three';
import { buildCharacter } from '../src/character.js';
import { COSMETICS, resolveLook } from '../src/cosmetics.js';
import { SUBSTANCES } from '../src/substance.js';

// Texture construction only needs these canvas drawing methods, not a GPU.
globalThis.document = { createElement: () => ({
  getContext: () => ({ createRadialGradient: () => ({ addColorStop() {} }),
    fillRect() {}, translate() {}, fillText() {} }),
}) };
const { boltBodyFor, createSpellSystem } = await import('../src/spells.js');
const sub = SUBSTANCES[0];
for (const title of ['Solar Lance', 'Second Sun', 'Meteor', 'Crystal Sword', 'Lotus Blossom', 'Perfect Storm', "Heaven's Gate", 'War Hammer', 'Leviathan', 'Gravity Well']) {
  const visual = boltBodyFor({ name: title, substance: sub });
  assert.ok(visual.group.children.length >= 2, title);
  visual.update(1);
  if (/Lance|Sword|Meteor|Blossom|Gate/.test(title)) assert.equal(visual.group.userData.faceVelocity, true, title);
}

const scene = new THREE.Scene();
const target = { position: new THREE.Vector3(0, 0, 8), alive: true, hp: 100 };
const spells = createSpellSystem(scene, { getTargets: () => [target] });
spells.strike({ element: 'fire', delivery: 'bolt', title: 'Second Sun', damage: 20,
  origin: new THREE.Vector3(0, 1.3, 0), direction: new THREE.Vector3(0, 0, 1),
  range: 20, analysis: { substance: sub } });
assert.ok(target.hp < 100, 'visual-only projectile preserves the original hit');
const shot = spells.abilities.find((a) => a.kind === 'named-projectile');
assert.ok(shot, 'ability bolt has a named projectile model');
const initial = shot.group.position.z;
let disposed = 0;
shot.group.traverse((part) => part.geometry?.addEventListener('dispose', () => { disposed++; }));
spells.update(0.1, 0.1);
assert.ok(shot.group.position.z > initial, 'projectile model travels along the ray');
spells.update(0.5, 0.6);
assert.ok(!spells.abilities.includes(shot), 'projectile expires');
assert.equal(shot.group.parent, null, 'projectile is removed from scene');
assert.ok(disposed > 0, 'expired projectile geometry is disposed');

// Exercise all hat and aura rebuilds repeatedly; every object remains parented.
const character = buildCharacter();
for (const hat of COSMETICS.hat) {
  character.applyLook({ ...resolveLook({}), ...hat });
  character.group.traverse((o) => o.children.forEach((c) => assert.equal(c.parent, o)));
}
for (const aura of COSMETICS.aura) {
  character.applyLook({ ...resolveLook({}), ...aura });
  character.group.traverse((o) => o.children.forEach((c) => assert.equal(c.parent, o)));
}
console.log('Projectile and character visual structure passed.');

// Beams hold visibly and split exactly the original integer damage over ticks.
const beamTarget = { position: new THREE.Vector3(0, 0, 8), alive: true, hp: 100 };
const beamSystem = createSpellSystem(new THREE.Scene(), { getTargets: () => [beamTarget] });
beamSystem.strike({ element: 'water', delivery: 'beam', title: 'Pressurised Jet', damage: 23,
  origin: new THREE.Vector3(0, 1.2, 0), direction: new THREE.Vector3(0, 0, 1), range: 20 });
assert.equal(beamTarget.hp, 94);
const beam = beamSystem.abilities.find((a) => a.kind === 'beam');
assert.ok(beam.maxLife > 0.5);
assert.equal(beam.rings.length, 6, 'beams have animated energy rings');
const ringY = beam.rings[0].position.y;
beamSystem.update(0.4, 0.4);
assert.notEqual(beam.rings[0].position.y, ringY, 'energy rings travel along the beam');
assert.equal(beamTarget.hp, 88);
beamSystem.update(1.2, 1.6);
assert.equal(beamTarget.hp, 77, 'all four ticks total exactly 23 damage');

const { activeWalls, blockedAt, useWalls } = await import('../src/cover.js');
useWalls([]);
const constructScene = new THREE.Scene();
const constructSystem = createSpellSystem(constructScene, { getTargets: () => [] });
constructSystem.strike({ element: 'earth', delivery: 'zone', spellId: 'earth-stone-wall',
  origin: new THREE.Vector3(0, 1.2, 0), direction: new THREE.Vector3(0, 0, 1), constructDuration: 2, damage: 0 });
assert.ok(blockedAt(0, 5), 'stone wall is physically solid');
assert.equal(activeWalls().length, 1);
const blockedEnemy = { position: new THREE.Vector3(0, 0, 10), alive: true, hp: 100 };
const shooter = createSpellSystem(constructScene, { getTargets: () => [blockedEnemy] });
shooter.cast({ element: 'fire', power: 1, damage: 20, title: 'Fireball', speed: 34,
  origin: new THREE.Vector3(0, 1.5, 0), direction: new THREE.Vector3(0, 0, 1) });
shooter.update(0.3, 0.3);
assert.equal(blockedEnemy.hp, 100, 'a fast projectile cannot tunnel through a wall');
constructSystem.update(2.1, 2.1);
assert.equal(activeWalls().length, 0, 'wall collision expires with the visual');
assert.equal(blockedAt(0, 5), null);

const enemy = { position: new THREE.Vector3(0, 0, 3), alive: true, hp: 100 };
const minionSystem = createSpellSystem(new THREE.Scene(), { getTargets: () => [enemy] });
minionSystem.strike({ element: 'dark', delivery: 'zone', spellId: 'dark-raise-skeleton', damage: 9,
  origin: new THREE.Vector3(0, 1.2, 0), direction: new THREE.Vector3(0, 0, 1), constructDuration: 10 });
const skeleton = minionSystem.abilities.find((a) => a.kind === 'summoned-minion');
assert.ok(skeleton && skeleton.hp === 24, 'summon has low health');
minionSystem.update(0.6, 0.6);
assert.ok(enemy.hp < 100, 'summon attacks a nearby enemy');
skeleton.takeDamage(12);
assert.equal(skeleton.hp, 12, 'summons can be damaged');
minionSystem.update(10, 10.6);
assert.ok(!minionSystem.abilities.includes(skeleton), 'summon expires');

const { consecutiveEligible } = await import('../src/consecutive.js');
for (const delivery of ['beam', 'slash', 'cone', 'nova', 'chain', 'spear', 'zone', 'bolt']) {
  assert.equal(consecutiveEligible({ delivery, name: 'Spell' }), true, delivery);
}
assert.equal(consecutiveEligible({ id: 'earth-stone-wall', delivery: 'zone' }), false);
assert.equal(consecutiveEligible({ delivery: 'self', name: 'Heal' }), false);

const { groundHeight } = await import('../src/world.js');
assert.ok(groundHeight(0, 0) > 0);
assert.notEqual(groundHeight(4, 0), groundHeight(0, 0));
assert.ok(groundHeight(4, 0) < 1, 'arena hills remain gentle');
console.log('Beam, construct, summon, consecutive and terrain tests passed.');

// A training dummy attacks a nearby servant rather than the distant player.
const { createDummies } = await import('../src/dummies.js');
const yard = createDummies(new THREE.Scene());
const dummy = yard.list[0];
const victim = { alive: true, hp: 24, position: dummy.position.clone().add(new THREE.Vector3(1, 0, 0)),
  takeDamage(amount) { this.hp -= amount; if (this.hp <= 0) this.alive = false; } };
dummy.attackCd = 0.01;
yard.update(0.1, new THREE.Vector3(100, 0, 100), 0.1, [victim]);
assert.equal(victim.hp, 12);
assert.equal(yard.drainHits().length, 0, 'attacks on minions are not charged to the player');

const yardBeam = createSpellSystem(new THREE.Scene(), { getTargets: () => yard.list });
const aim = dummy.position.clone().sub(new THREE.Vector3(0, 0, 0)).setY(0).normalize();
yardBeam.strike({ element: 'water', delivery: 'beam', damage: 20, title: 'Jet',
  origin: new THREE.Vector3(0, 1.4, 0), direction: aim, range: 60 });
assert.equal(yard.drainHits().length, 0, 'damage to dummies is not mistaken for attacks on the player');
assert.ok(yard.drainDamage().length > 0);

const claims = [];
const remoteMage = { id: 'other', alive: true, position: new THREE.Vector3(0, 0, 8), radius: 0.45, height: 1.7 };
const onlineBeam = createSpellSystem(new THREE.Scene(), { getTargets: () => [], getPlayers: () => [remoteMage],
  onPlayerContact: (target, hit) => claims.push({ target: target.id, damage: hit.damage }) });
onlineBeam.strike({ element: 'water', delivery: 'beam', damage: 23, ownerId: 'caster',
  origin: new THREE.Vector3(0, 1.2, 0), direction: new THREE.Vector3(0, 0, 1), range: 20 });
onlineBeam.update(0.4, 0.4);
onlineBeam.update(0.4, 0.8);
onlineBeam.update(0.4, 1.2);
assert.equal(claims.length, 4);
assert.equal(claims.reduce((sum, hit) => sum + hit.damage, 0), 23);
assert.ok(claims.every((hit) => hit.target === 'other'));

// Direct damage is one budget per target, even for odd totals and slow frames.
for (const delivery of ['beam', 'spear', 'zone']) {
  for (const damage of [1, 7, 23, 100]) {
    const victim = { position: new THREE.Vector3(0, 0, 8), alive: true, hp: 1000 };
    const system = createSpellSystem(new THREE.Scene(), { getTargets: () => [victim] });
    system.strike({ element: 'water', delivery, title: 'Test', damage,
      origin: new THREE.Vector3(0, 1.2, 0), direction: new THREE.Vector3(0, 0, 1), range: 20, radius: 4 });
    system.update(4, 4);
    assert.equal(1000 - victim.hp, damage, `${delivery} total for ${damage}`);
  }
}

const { consecutiveDamage } = await import('../src/consecutive.js');
for (const delivery of ['beam', 'spear', 'zone', 'bolt']) {
  const victim = { position: new THREE.Vector3(0, 0, 8), alive: true, hp: 1000 };
  const system = createSpellSystem(new THREE.Scene(), { getTargets: () => [victim] });
  const parts = consecutiveDamage(37, 7);
  for (const damage of [parts.main, ...parts.echoes]) {
    system.strike({ element: 'water', delivery, title: 'Test', damage,
      origin: new THREE.Vector3(0, 1.2, 0), direction: new THREE.Vector3(0, 0, 1), range: 20, radius: 4 });
  }
  system.update(4, 4);
  assert.equal(1000 - victim.hp, 37, `${delivery} consecutive is one budget, including nested hits`);
}

// Servants of one cast share the budget, independently for each target.
for (const id of ['dark-raise-skeleton', 'dark-skeleton-pair', 'earth-stone-golem']) {
  const target = { position: new THREE.Vector3(0, 0, 3), alive: true, hp: 1000 };
  const system = createSpellSystem(new THREE.Scene(), { getTargets: () => [target] });
  system.strike({ element: 'dark', delivery: 'zone', spellId: id, damage: 23,
    origin: new THREE.Vector3(0, 1.2, 0), direction: new THREE.Vector3(0, 0, 1), constructDuration: 16 });
  for (let t = 0; t < 16; t += 0.1) system.update(0.1, t + 0.1);
  assert.ok(1000 - target.hp <= 23, `${id} never exceeds its cast budget`);
  assert.ok(1000 - target.hp >= 20, `${id} can spend nearly its full budget`);
}

// A target receiving a zero share must not be called with a zero-damage hit.
const calls = [];
const zeroTarget = { position: new THREE.Vector3(0, 0, 8), alive: true, hp: 1000,
  damage(amount) { calls.push(amount); this.hp -= amount; } };
const zeroSystem = createSpellSystem(new THREE.Scene(), { getTargets: () => [zeroTarget] });
zeroSystem.strike({ element: 'water', delivery: 'spear', damage: 1,
  origin: new THREE.Vector3(0, 1.2, 0), direction: new THREE.Vector3(0, 0, 1), range: 20 });
assert.deepEqual(calls, [1]);

// Field pulses must not depend on the frame rate, and each target has its own budget.
for (const step of [0.05, 0.5, 4]) {
  const targets = [-1, 1].map((x) => ({ position: new THREE.Vector3(x, 0, 8), alive: true, hp: 1000 }));
  const system = createSpellSystem(new THREE.Scene(), { getTargets: () => targets });
  system.strike({ element: 'water', delivery: 'zone', damage: 23, radius: 4,
    origin: new THREE.Vector3(0, 1.2, 0), direction: new THREE.Vector3(0, 0, 1), range: 20 });
  for (let elapsed = 0; elapsed < 3.3; elapsed += step) system.update(step, elapsed + step);
  assert.deepEqual(targets.map((target) => 1000 - target.hp), [23, 23], `zone at ${step}s frames`);
}

const burstTarget = { position: new THREE.Vector3(0, 0, 8), alive: true, hp: 100 };
const burstSystem = createSpellSystem(new THREE.Scene(), { getTargets: () => [burstTarget] });
burstSystem.strike({ element: 'fire', delivery: 'zone', spellId: 'fire-flame-burst', title: 'Flame Burst', damage: 30,
  origin: new THREE.Vector3(0, 1.2, 0), direction: new THREE.Vector3(0, 0, 1), radius: 3, range: 20 });
assert.equal(burstTarget.hp, 70, 'eruption lands at the aimed enemy immediately');
burstSystem.update(4, 4);
assert.equal(burstTarget.hp, 70, 'eruption does not leave an undocumented damaging field');

const lastingTarget = { position: new THREE.Vector3(0, 0, 8), alive: true, hp: 100 };
const lastingSystem = createSpellSystem(new THREE.Scene(), { getTargets: () => [lastingTarget] });
lastingSystem.strike({ element: 'fire', delivery: 'zone', damage: 26, duration: 6,
  origin: new THREE.Vector3(0, 1.2, 0), direction: new THREE.Vector3(0, 0, 1), radius: 4, range: 20 });
lastingSystem.update(3.2, 3.2);
assert.ok(lastingSystem.abilities.some((a) => a.kind === 'zone'), 'authored field duration is respected');
assert.ok(lastingTarget.hp > 74, 'some of the budget is reserved for later pulses');
lastingSystem.update(3, 6.2);
assert.equal(lastingTarget.hp, 74, 'all pulses together conserve the cast damage');

const fireballTargets = [
  { position: new THREE.Vector3(0, 0, 8), alive: true, hp: 100 },
  { position: new THREE.Vector3(2, 0, 8), alive: true, hp: 100 },
  { position: new THREE.Vector3(0, 0, 15), alive: true, hp: 100 },
];
const fireballSystem = createSpellSystem(new THREE.Scene(), { getTargets: () => fireballTargets });
fireballSystem.strike({ element: 'fire', delivery: 'bolt', spellId: 'fire-fireball', title: 'Fireball', damage: 30, radius: 2.4,
  origin: new THREE.Vector3(0, 1.2, 0), direction: new THREE.Vector3(0, 0, 1), range: 20 });
assert.equal(fireballTargets[0].hp, 70, 'first target takes the full hit');
assert.ok(fireballTargets[1].hp < 100 && fireballTargets[1].hp > 70, 'nearby target takes splash');
assert.equal(fireballTargets[2].hp, 100, 'fireball does not pierce through the first target');

// The same spherical membership drives the nighttime sky and combat rules.
const roundSystem = createSpellSystem(new THREE.Scene(), { getTargets: () => [] });
const domain = roundSystem.raiseZone({ elements: ['fire'], position: new THREE.Vector3(0, 0, 0) });
assert.equal(roundSystem.zoneAt(new THREE.Vector3(0, 1, 0)).inside, true);
assert.equal(roundSystem.zoneAt(new THREE.Vector3(0, domain.shape.radius * 3, 0)).inside, false);
roundSystem.clearRound();
assert.equal(roundSystem.zoneAt(new THREE.Vector3(0, 1, 0)).inside, false);
assert.equal(roundSystem.zones.length, 0);
