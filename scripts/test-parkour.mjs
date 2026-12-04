import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createParkour, isSoloWaitingRoom } from '../src/parkour.js';
import { activeWalls, createCover, surfaceAt } from '../src/cover.js';
import { createPlayer, EYE_HEIGHT } from '../src/player.js';
import { createDummies } from '../src/dummies.js';
import { remoteFeetY } from '../src/net/client.js';
import { groundHeight } from '../src/world.js';

assert.ok(Math.abs(remoteFeetY(0, EYE_HEIGHT + 2, 0) - 2) < 1e-9);
assert.equal(remoteFeetY(0, 0, 0), Math.max(0, groundHeight(0, 0)));
assert.equal(remoteFeetY(0, NaN, 0), Math.max(0, groundHeight(0, 0)));
assert.equal(isSoloWaitingRoom({ status: 'fighting', room: 'ARENA', members: [{ id: 'me' }] }), true);
for (const state of [
  { status: 'fighting', room: 'ARENA', members: [] },
  { status: 'fighting', room: 'ARENA', members: [{}, {}] },
  { status: 'offline', room: null, members: [{}] },
  { status: 'connecting', room: 'ARENA', members: [{}] },
]) assert.equal(isSoloWaitingRoom(state), false);
const events = {};
globalThis.window = { addEventListener(type, cb) { (events[type] ??= []).push(cb); } };
globalThis.document = { addEventListener() {}, pointerLockElement: null, createElement: () => ({ getContext: () => ({ createRadialGradient: () => ({ addColorStop() {} }), fillRect() {}, translate() {}, fillText() {} }) }) };
const key = (type, code) => (events[type] || []).forEach(fn => fn({ code, preventDefault() {}, repeat: false }));
const scene = new THREE.Scene();
const collider = createCover(scene);
const course = createParkour(scene);
assert.equal(course.group.visible, false);
assert.equal(activeWalls().length, 0);
course.setEnabled(true);
assert.equal(activeWalls().length, 12);
assert.equal(course.group.visible, true);
for (const [i, p] of course.layout.entries()) {
  assert.ok(p.h > 0);
  assert.ok(Math.abs(surfaceAt(p.x, p.z) - p.top) < 1e-9);
  assert.ok(course.group.getObjectByName(`parkour-stage-${i + 1}`));
  if (i) {
    const prev = course.layout[i - 1];
    assert.ok(p.top > prev.top && p.w < prev.w, 'rises and landing widths increase difficulty');
    assert.ok(p.x - prev.x > (p.w + prev.w) / 2, 'columns do not overlap');
  }
}
// Exercise real controller physics: every consecutive platform can be reached
// with ordinary walking speed, including collision and landing on the top.
const player = createPlayer(new THREE.PerspectiveCamera(), {});
player.collider = collider;
// The low first platform is reachable from the ground, not just after a teleport.
const first = course.layout[0];
player.reset(new THREE.Vector3(first.x - 3, 0, first.z), -Math.PI / 2);
player.velocity.x = 4;
key('keydown', 'KeyW'); key('keydown', 'Space');
let onFirst = false;
for (let frame = 0; frame < 180; frame++) {
  player.update(1 / 120);
  if (player.position.x > first.x - 1) key('keyup', 'KeyW');
  if (player.onGround && Math.abs(player.position.y - EYE_HEIGHT - first.top) < .03 && Math.abs(player.position.x - first.x) < first.w / 2) { onFirst = true; break; }
}
key('keyup', 'KeyW'); key('keyup', 'Space');
assert.ok(onFirst, 'the first platform is reachable from ground level');
for (let i = 0; i < course.layout.length - 1; i++) {
  const a = course.layout[i], b = course.layout[i + 1];
  player.reset(new THREE.Vector3(a.x, 0, a.z), -Math.PI / 2);
  assert.ok(Math.abs(player.position.y - EYE_HEIGHT - a.top) < 1e-6);
  player.velocity.x = 6.4; // approach speed achievable by a short run-up
  key('keydown', 'KeyW'); key('keydown', 'Space');
  let landed = false;
  for (let frame = 0; frame < 180; frame++) {
    player.update(1 / 120);
    if (Math.hypot(player.position.x - b.x, player.position.z - b.z) < 1.4) key('keyup', 'KeyW');
    if (player.onGround && Math.abs(player.position.y - EYE_HEIGHT - b.top) < .03 &&
        Math.abs(player.position.x - b.x) < b.w / 2 && Math.abs(player.position.z - b.z) < b.d / 2) {
      landed = true; break;
    }
  }
  key('keyup', 'KeyW'); key('keyup', 'Space');
  assert.ok(landed, `stage ${i + 1} to ${i + 2} is reachable and standable`);
}
// Reset updates the swept-collision origin: starting a multiplayer round from a
// high platform must not sweep the player through the old course position.
player.reset(new THREE.Vector3(0, 0, 0), 0);
player.update(1 / 60);
assert.ok(Math.hypot(player.position.x, player.position.z) < .01);
course.setEnabled(false);
assert.equal(course.group.visible, false);
assert.equal(activeWalls().length, 0);
assert.ok(surfaceAt(course.layout.at(-1).x, course.layout.at(-1).z) < course.layout.at(-1).top);

// Solo dummies are real local targets, but do not change server-owned health.
const dummies = createDummies(scene);
const target = dummies.list[0];
target.attackCd = 0;
for (let i = 0; i < 10; i++) dummies.update(.2, target.position, i * .2, [], { canAttack: false });
assert.equal(dummies.drainHits().length, 0);
// Exercise the actual shaped-spell path with a network owner in solo mode.
const { createSpellSystem } = await import('../src/spells.js');
let solo = true;
const spellSystem = createSpellSystem(scene, {
  getTargets: () => solo ? dummies.list : [],
  getPlayers: () => [], onPlayerContact: () => assert.fail('dummy is not a mage'),
});
const origin = target.position.clone().add(new THREE.Vector3(0, 1.2, -3));
spellSystem.strike({ element: 'water', delivery: 'bolt', damage: 45, origin,
  direction: new THREE.Vector3(0, 0, 1), range: 8, ownerId: 'solo-mage' });
assert.ok(target.hp < target.maxHp, 'a solo network-owned cast damages a dummy');
const hp = target.hp; solo = false;
spellSystem.strike({ element: 'water', delivery: 'bolt', damage: 45, origin,
  direction: new THREE.Vector3(0, 0, 1), range: 8, ownerId: 'solo-mage' });
assert.equal(target.hp, hp, 'disabled solo targets cannot intercept combat casts');
target.attackCd = 0;
dummies.update(.1, target.position, 3, [], { canAttack: true });
assert.ok(dummies.drainHits().length > 0, 'normal training dummies still attack');
dummies.setEnabled(false);
assert.ok(dummies.list.every(d => !d.alive && !d.group.visible));
dummies.setEnabled(true);
assert.ok(dummies.list.every(d => d.alive && d.group.visible && d.hp === d.maxHp));
console.log('Solo waiting scenery, parkour physics and dummies passed.');
