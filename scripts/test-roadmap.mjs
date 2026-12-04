import assert from 'node:assert/strict';
import * as THREE from 'three';
import { castGesture, spellMastery, discoveryAchievements, shouldRenderScene } from '../src/cast-feedback.js';
import { abilityRoles } from '../src/skills/roles.js';
import { TREE } from '../src/skills/index.js';
import { takeFrame } from '../server/traffic.mjs';

for (const delivery of ['bolt', 'slash', 'cone', 'beam', 'spear', 'nova', 'zone', 'chain', 'self', 'unknown']) {
  const start = castGesture(delivery, 'fire', 0, 1);
  const end = castGesture(delivery, 'fire', 1, 1);
  assert.ok(Object.values(start).every((n) => n === 0));
  assert.ok(Object.values(end).every((n) => Math.abs(n) < 1e-10));
  assert.ok(Object.values(castGesture(delivery, 'fire', .5, 1)).every(Number.isFinite));
}
assert.notDeepEqual(castGesture('slash', 'fire', .5), castGesture('bolt', 'fire', .5));
assert.notDeepEqual(castGesture('bolt', 'light', .5), castGesture('bolt', 'dark', .5));
assert.equal(spellMastery(4).title, 'New');
assert.equal(spellMastery(5).title, 'Practiced');
assert.equal(spellMastery(20).title, 'Adept');
assert.equal(spellMastery(50).next, null);
const entries = [{ id: 'fireball', casts: 20, element: 'fire' }, { id: 'waterball', casts: 1, element: 'water' }];
const goals = discoveryAchievements(entries, ['fireball', 'waterball', 'heal']);
assert.equal(goals.find((g) => g.name === 'First Spark').progress, 1);
assert.equal(goals.find((g) => g.name === 'Dedicated Caster').progress, 20);
assert.equal(goals.find((g) => g.name === 'Field Researcher').progress, 2);
assert.ok(abilityRoles({ type: 'active', name: 'Blink', effect: { status: 'teleport' } }).includes('Mobility'));
assert.ok(abilityRoles({ type: 'active', name: 'Bolt', effect: { damage: 25, range: 20 } }).includes('Destruction'));
assert.ok(abilityRoles({ type: 'passive', passive: { manaCost: .9 } }).includes('Utility'));
assert.ok(!abilityRoles({ type: 'passive', name: 'Blink', passive: {} }).includes('Mobility'));
for (const node of TREE.__index.nodes.values()) {
  const roles = abilityRoles(node);
  assert.ok(roles.length > 0, node.id);
  assert.ok(roles.every((r) => ['Destruction', 'Mobility', 'Protection', 'Utility'].includes(r)), node.id);
}
assert.equal(shouldRenderScene(100, 0), true);
assert.equal(shouldRenderScene(100, 101), true);
assert.equal(shouldRenderScene(101, 101), false);
assert.equal(shouldRenderScene(110, 101), false);
const bucket = {};
for (let i = 0; i < 480; i++) assert.equal(takeFrame(bucket, 10), true);
assert.equal(takeFrame(bucket, 10), false);
assert.equal(takeFrame(bucket, 9), false, 'backward clocks do not refill');
assert.equal(takeFrame(bucket, 10.01), true);
assert.equal(takeFrame({}, Infinity), false);

// Exercise actual wand integration in a headless scene.
globalThis.document = { createElement: () => ({ getContext: () => ({ createRadialGradient: () => ({ addColorStop() {} }), fillRect() {} }) }) };
const { createWand } = await import('../src/wand.js');
const wand = createWand(new THREE.PerspectiveCamera());
wand.update(.05);
wand.kick(.9, 'slash', 'air');
wand.update(.12);
const slash = wand.group.rotation.clone();
wand.kick(.9, 'self', 'light');
wand.update(.12);
assert.notEqual(wand.group.rotation.z, slash.z);
wand.update(1);
assert.ok(Number.isFinite(wand.group.position.x));
console.log('Casting feedback, role navigation, achievement milestones and traffic budgets passed.');

// WebAudio voices are exercised with a small fake graph; real playback still
// needs browser QA. Separate schools must produce different oscillator pitches.
const tones = [];
const param = () => ({ value: 0, setValueAtTime(value) { this.value = value; }, exponentialRampToValueAtTime(value) { assert.ok(value > 0); } });
class FakeNode { connect(next) { return next; } start() {} stop() {} }
class FakeAudioContext {
  constructor() { this.sampleRate = 100; this.currentTime = 1; this.state = 'running'; this.destination = new FakeNode(); }
  createGain() { const node = new FakeNode(); node.gain = param(); return node; }
  createBuffer(_channels, length) { return { getChannelData: () => new Float32Array(length) }; }
  createBufferSource() { return new FakeNode(); }
  createBiquadFilter() { const node = new FakeNode(); node.frequency = param(); node.Q = param(); return node; }
  createOscillator() { const node = new FakeNode(); node.frequency = param(); node.start = () => tones.push(node.frequency.value); return node; }
}
globalThis.window = { AudioContext: FakeAudioContext };
const { createAudio } = await import('../src/audio.js');
const audio = createAudio();
audio.cast('light', 2);
const lightTones = tones.splice(0);
audio.cast('dark', 2);
const darkTones = tones.splice(0);
assert.notDeepEqual(lightTones, darkTones);
audio.hitConfirmed();
assert.ok(tones.length >= 1);
