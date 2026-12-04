import assert from 'node:assert/strict';
import * as THREE from 'three';
import { selectHomingTarget, HOMING_TURN, HOMING_TTL } from '../src/homing.js';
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
for (let i = 0; i < 20; i++) system.update(.01, i * .01);
assert.ok(shot.velocity.x > 1, 'locked projectile visibly turns toward a target initially off-centre');
assert.ok(Math.abs(shot.velocity.length() - 20) < 1e-6, 'homing does not change projectile speed');
target.position.x = -8;
for (let i = 0; i < 40; i++) system.update(.01, .2 + i * .01);
assert.ok(shot.velocity.x < -1, 'bolt changes course as its target moves');
target.alive = false;
system.update(.01, .61);
assert.equal(shot.homing, null, 'dead or departed target breaks lock');

// The same flight can claim a real multiplayer contact; it is not just cosmetic.
const enemy = { id: 'enemy', position: new THREE.Vector3(2.5, 0, 24), alive: true, radius: .5, height: 1.75 };
let contact = 0;
const multiplayer = createSpellSystem(new THREE.Scene(), { getTargets: () => [], getPlayers: () => [enemy], onPlayerContact: (p) => { if (p.id === enemy.id) contact++; } });
multiplayer.cast({ element: 'fire', power: 1, damage: 10, origin, direction, speed: 20, ownerId: 'caster',
  homing: { target: enemy, turn: HOMING_TURN, ttl: HOMING_TTL } });
for (let i = 0; i < 180 && !contact; i++) multiplayer.update(.01, i * .01);
assert.equal(contact, 1, 'a guided bolt contacts an enemy player');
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
