import assert from 'node:assert/strict';
import * as THREE from 'three';
import { selectHomingTarget, HOMING_TURN, HOMING_TTL, HOMING_STRAIGHT_TIME, HOMING_MAX_DEVIATION, HOMING_MAX_SCALE, advanceGuided } from '../src/homing.js';
import { naturalStatValue } from '../src/player-profile.js';
import { createSettings, DEFAULTS, QUALITY_PRESETS } from '../src/settings.js';
import { useWalls } from '../src/cover.js';

globalThis.document = { createElement: () => ({ getContext: () => ({ createRadialGradient: () => ({ addColorStop() {} }), fillRect() {}, translate() {}, fillText() {} }) }) };
const { createSpellSystem } = await import('../src/spells.js');

globalThis.localStorage = { data: null, getItem() { return this.data; }, setItem(k, v) { this.data = v; } };
assert.equal(DEFAULTS.quality, 'performance');
assert.equal(createSettings().get('quality'), 'performance');
localStorage.data = JSON.stringify({ quality: 'high', volume: .3 });
assert.equal(createSettings().get('quality'), 'high', 'explicit saved preferences survive');
assert.ok(QUALITY_PRESETS.performance.grassCount < QUALITY_PRESETS.high.grassCount);
assert.ok(QUALITY_PRESETS.performance.trailInterval > QUALITY_PRESETS.high.trailInterval);
assert.equal(QUALITY_PRESETS.performance.bloomStrength, 0);

useWalls([]);
const origin = new THREE.Vector3(0, 1.2, 0);
const direction = new THREE.Vector3(0, 0, 1);
const target = { id: 'opponent', position: new THREE.Vector3(3, 0, 35), alive: true, hp: 100 };
assert.equal(selectHomingTarget(origin, direction, [target]), target);
assert.equal(selectHomingTarget(origin, direction, [{ ...target, position: new THREE.Vector3(20, 0, 35) }]), null);
assert.equal(selectHomingTarget(origin, direction, [{ ...target, alive: false }]), null);
assert.equal(selectHomingTarget(origin, direction, [{ ...target, position: new THREE.Vector3(0, 0, -20) }]), null);
const system = createSpellSystem(new THREE.Scene(), { getTargets: () => [] });
system.setQuality(QUALITY_PRESETS.performance);
system.cast({ element: 'fire', power: 1, damage: 1, origin, direction, speed: 20,
  homing: { target, turn: HOMING_TURN, ttl: HOMING_TTL } });
const shot = system.projectiles[0];
for (let i = 0; i < 10; i++) system.update(.01, i * .01);
assert.ok(shot.mesh.position.x === 0 && shot.velocity.x === 0, 'locked shots start straight for the initial flight');
for (let i = 10; i < 40; i++) system.update(.01, i * .01);
assert.ok(shot.velocity.x > .2, 'locked projectile visibly curves toward an off-centre target');
assert.ok(Math.abs(shot.velocity.length() - 20) < 1e-6, 'homing does not change projectile speed');
target.position.x = -8;
for (let i = 0; i < 40; i++) system.update(.01, .4 + i * .01);
assert.ok(shot.velocity.x < 0, 'bolt changes course as its target moves');
target.alive = false;
system.update(.01, .81);
assert.equal(shot.homing, null, 'dead or departed target breaks lock');

// Every elemental projectile has the exact initial aim, and absent a lock it
// continues on that straight line rather than wobbling or falling.
for (const element of ['fire', 'water', 'air', 'earth']) {
  const flight = createSpellSystem(new THREE.Scene(), { getTargets: () => [] });
  const highOrigin = new THREE.Vector3(0, 20, 0);
  const straight = flight.cast({ element, power: 1, damage: 1, origin: highOrigin, direction, speed: 20 });
  for (let i = 0; i < 80; i++) flight.update(.01, i * .01);
  assert.ok(Math.abs(straight.mesh.position.x) < 1e-8 && Math.abs(straight.mesh.position.y - 20) < 1e-8, `${element} flies straight without homing`);
  assert.ok(Math.abs(straight.velocity.length() - 20) < 1e-8, `${element} keeps launch speed`);
}
assert.ok(HOMING_TURN < 1, 'guidance curves gently');
assert.ok(HOMING_STRAIGHT_TIME > 0);
const launchPosition = origin.clone(), launchVelocity = direction.clone().multiplyScalar(20);
const launchLock = { target, turn: HOMING_TURN, ttl: HOMING_TTL, t: 0 };
target.alive = true; target.position.set(3, 0, 35);
advanceGuided(launchLock, launchPosition, launchVelocity, .1);
assert.equal(launchPosition.x, 0, 'straight launch also holds across coarse frames');
advanceGuided(launchLock, launchPosition, launchVelocity, .05);
assert.ok(launchPosition.x > 0 && launchPosition.x < .1, 'the frame crossing the launch delay only turns after the straight segment');
function guided(turn, dt) {
  const flight = createSpellSystem(new THREE.Scene(), { getTargets: () => [] });
  const locked = { position: new THREE.Vector3(6, 0, 35), alive: true };
  const bolt = flight.cast({ element: 'water', power: 1, damage: 0, origin, direction, speed: 20,
    homing: { target: locked, turn, ttl: HOMING_TTL } });
  for (let t = 0; t < .6 - 1e-8; t += dt) flight.update(dt, t);
  return bolt;
}
const lowTurn = HOMING_TURN * (1 + naturalStatValue('manaControl', 0) * .8);
const highTurn = HOMING_TURN * (1 + naturalStatValue('manaControl', 7) * .8);
const low = guided(lowTurn, .01), high = guided(highTurn, .01);
assert.ok(high.velocity.x > low.velocity.x && high.mesh.position.x > low.mesh.position.x,
  'higher Mana Control produces a stronger curve, not an instant snap');
// A target moving across and behind a shot cannot make it loop around.
const capPos = origin.clone(), capVel = direction.clone().multiplyScalar(20);
const capTarget = { position: new THREE.Vector3(10, 0, 20), alive: true };
const capLock = { target: capTarget, turn: highTurn, ttl: HOMING_TTL, t: 0 };
for (let i = 0; i < 180; i++) {
  if (i === 80) capTarget.position.set(-30, 0, -20);
  advanceGuided(capLock, capPos, capVel, .01);
  assert.ok(direction.angleTo(capVel.clone().normalize()) <= HOMING_MAX_DEVIATION * HOMING_MAX_SCALE + 1e-6);
}
const coarse = guided(highTurn, .02);
assert.ok(coarse.mesh.position.distanceTo(high.mesh.position) < .06, 'guided path is similar at different frame rates');

// A skill-tree bolt and crescent use the same guidance rather than pre-aiming.
for (const delivery of ['bolt', 'slash', 'spear']) {
  const flight = createSpellSystem(new THREE.Scene(), { getTargets: () => [] });
  const locked = { position: new THREE.Vector3(5, 0, 35), alive: true };
  flight.strike({ element: 'water', delivery, damage: 5, origin, direction, speed: 20, range: 48,
    homing: { target: locked, turn: HOMING_TURN, ttl: HOMING_TTL } });
  const projectile = delivery !== 'slash' ? flight.projectiles[0] : flight.abilities.find(a => a.kind === 'slash');
  const mesh = projectile.mesh || projectile.group;
  const startX = mesh.position.x;
  for (let i = 0; i < 10; i++) flight.update(.01, i * .01);
  assert.ok(Math.abs(mesh.position.x - startX) < 1e-9, `${delivery} starts straight`);
  for (let i = 10; i < 35; i++) flight.update(.01, i * .01);
  assert.ok(mesh.position.x > startX + .05, `${delivery} curves toward its target`);
}

// The same flight can claim a real multiplayer contact; it is not just cosmetic.
const enemy = { id: 'enemy', position: new THREE.Vector3(1.1, 0, 24), alive: true, radius: .5, height: 1.75 };
let contact = 0;
const multiplayer = createSpellSystem(new THREE.Scene(), { getTargets: () => [], getPlayers: () => [enemy], onPlayerContact: (p) => { if (p.id === enemy.id) contact++; } });
multiplayer.cast({ element: 'fire', power: 1, damage: 10, origin, direction, speed: 20, ownerId: 'caster',
  homing: { target: enemy, turn: HOMING_TURN, ttl: HOMING_TTL } });
for (let i = 0; i < 180 && !contact; i++) multiplayer.update(.01, i * .01);
assert.equal(contact, 1, 'a guided bolt contacts an enemy player');
// Skill projectiles claim damage only when their real curved flight reaches a mage.
for (const delivery of ['bolt', 'spear', 'slash']) {
  const victim = { id: 'victim', position: new THREE.Vector3(0.9, 0, 20), alive: true, radius: .5, height: 1.75 };
  const hits = [];
  const flight = createSpellSystem(new THREE.Scene(), { getTargets: () => [], getPlayers: () => [victim],
    onPlayerContact: (p, shot) => hits.push({ id: p.id, damage: shot.damage }) });
  flight.strike({ element: 'water', delivery, damage: 21, origin, direction, speed: 20, range: 35, ownerId: 'caster',
    homing: { target: victim, turn: HOMING_TURN, ttl: HOMING_TTL } });
  assert.equal(hits.length, 0, `${delivery} cannot hit before it flies`);
  for (let i = 0; i < 180; i++) flight.update(.01, i * .01);
  assert.equal(hits.reduce((sum, hit) => sum + hit.damage, 0), 21, `${delivery} follows the visible path and preserves damage`);
  assert.ok(hits.every(hit => hit.id === 'victim'));
}

// Piercing skill bolts and spear shards retain their multi-target damage budget,
// even when a slow frame crosses several bodies at once.
for (const delivery of ['bolt', 'spear']) {
  const targets = [8, 12].map(z => ({ position: new THREE.Vector3(0, 0, z), alive: true, hp: 100 }));
  const flight = createSpellSystem(new THREE.Scene(), { getTargets: () => targets });
  flight.strike({ element: 'water', delivery, damage: 21, origin, direction, speed: 20, range: 25 });
  flight.update(.8, .8);
  assert.deepEqual(targets.map(t => t.hp), [79, 79], `${delivery} pierces both targets without double hits`);
}

// Skill-tree fireball splash remains real multiplayer damage, not just a visual.
const nearby = [
  { id: 'primary', position: new THREE.Vector3(0, 0, 14), alive: true, radius: .45, height: 1.75 },
  { id: 'splash', position: new THREE.Vector3(1.5, 0, 14), alive: true, radius: .45, height: 1.75 },
  { id: 'far', position: new THREE.Vector3(0, 0, 25), alive: true, radius: .45, height: 1.75 },
];
const claims = [];
const fireball = createSpellSystem(new THREE.Scene(), { getTargets: () => [], getPlayers: () => nearby,
  onPlayerContact: (p, shot) => claims.push({ id: p.id, damage: shot.damage }) });
fireball.strike({ element: 'fire', delivery: 'bolt', spellId: 'fire-fireball', title: 'Fireball', damage: 30,
  radius: 2.4, origin, direction, range: 30, speed: 20, ownerId: 'caster' });
for (let i = 0; i < 100; i++) fireball.update(.01, i * .01);
assert.equal(claims.find(c => c.id === 'primary')?.damage, 30);
assert.ok(claims.find(c => c.id === 'splash')?.damage > 0 && claims.find(c => c.id === 'splash').damage < 30);
assert.equal(claims.some(c => c.id === 'far'), false);

// Lower quality reduces the expensive particle objects actually emitted.
function trailCount(preset) {
  const flight = createSpellSystem(new THREE.Scene(), { getTargets: () => [] });
  flight.setQuality(preset);
  flight.cast({ element: 'fire', power: 1, damage: 0, origin, direction, speed: 20 });
  for (let i = 0; i < 30; i++) flight.update(.01, i * .01);
  return flight.effects.filter((e) => e.kind === 'trail').length;
}
assert.ok(trailCount(QUALITY_PRESETS.performance) < trailCount(QUALITY_PRESETS.high));
console.log('Graphics defaults and moving-target homing passed.');
