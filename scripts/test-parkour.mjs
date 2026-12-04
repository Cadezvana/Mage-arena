import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createParkour, shouldShowSoloPractice, parkourBearing, parkourLayout, PARKOUR_STAGES, CHECKPOINT_INTERVAL } from '../src/parkour.js';
import { ARENA_BOUNDARY_RADIUS, PLAYER_BOUNDARY_RADIUS, clampArenaPosition } from '../src/arena-bounds.js';
import { performMove, previewMove } from '../src/movement.js';
import { activeWalls, createCover, surfaceAt, blockedAtHeight, wallContains, circleCastAt, depenetrateAt, blockedAt } from '../src/cover.js';
import { createPlayer, EYE_HEIGHT } from '../src/player.js';
import { createDummies } from '../src/dummies.js';
import { remoteFeetY } from '../src/net/client.js';
import { groundHeight } from '../src/world.js';

assert.ok(Math.abs(remoteFeetY(0, EYE_HEIGHT + 2, 0) - 2) < 1e-9);
assert.equal(remoteFeetY(0, 0, 0), Math.max(0, groundHeight(0, 0)));
assert.equal(remoteFeetY(0, NaN, 0), Math.max(0, groundHeight(0, 0)));
const online = { status: 'fighting', room: 'ARENA', members: [{ id: 'me' }] };
assert.equal(shouldShowSoloPractice({ started: true, mode: 'arena', arenaActive: true, netState: online }), true);
assert.equal(shouldShowSoloPractice({ started: true, mode: 'arena', arenaActive: false, netState: { status: 'offline' } }), true);
assert.equal(shouldShowSoloPractice({ started: true, mode: 'arena', arenaActive: false, netState: { status: 'connecting' } }), true);
assert.equal(shouldShowSoloPractice({ started: true, mode: 'arena', arenaActive: true, netState: { ...online, members: [{}, {}] } }), false);
assert.equal(shouldShowSoloPractice({ started: true, mode: 'arena', arenaActive: true, netState: { ...online, members: [] } }), false);
assert.equal(shouldShowSoloPractice({ started: true, mode: 'training', arenaActive: false }), false);
assert.equal(shouldShowSoloPractice({ started: false, mode: 'arena', arenaActive: false }), false);
const b = parkourBearing({ x: 0, z: 0 }, 0, { x: 10, z: 0 });
assert.equal(b.distance, 10); assert.ok(Math.abs(b.angle - Math.PI / 2) < 1e-9);
assert.ok(Math.hypot(...Object.values(clampArenaPosition(100, 100))) <= PLAYER_BOUNDARY_RADIUS + 1e-9);
const events = {};
globalThis.window = { addEventListener(type, cb) { (events[type] ??= []).push(cb); } };
globalThis.document = { addEventListener() {}, pointerLockElement: null, createElement: () => ({ getContext: () => ({ createRadialGradient: () => ({ addColorStop() {} }), fillRect() {}, translate() {}, fillText() {} }) }) };
const key = (type, code) => (events[type] || []).forEach(fn => fn({ code, preventDefault() {}, repeat: false }));
const scene = new THREE.Scene();
const collider = createCover(scene);
const course = createParkour(scene, { seed: 42 });
assert.equal(course.group.visible, false);
assert.equal(activeWalls().length, 0);
course.setEnabled(true);
assert.equal(activeWalls().length, PARKOUR_STAGES);
assert.equal(course.group.visible, true);
assert.ok(course.layout.at(-1).top > 90, 'course reaches space');
assert.ok(course.layout[0].top - Math.max(0, groundHeight(course.layout[0].x, course.layout[0].z)) < .2, 'start is at ground level');
assert.ok(course.group.children.length < 20, 'platforms are batched for rendering');
assert.deepEqual(parkourLayout(42), parkourLayout(42), 'seeded generation is reproducible');
assert.notDeepEqual(parkourLayout(42), parkourLayout(43), 'different seeds vary the course');
assert.deepEqual(new Set(course.layout.map(p => p.shape)), new Set(['square', 'diamond', 'plank', 'disc']));
const ordinary = course.layout.filter(p => p.stage > 1 && !p.checkpoint);
const area = p => p.shape === 'disc' ? Math.PI * (p.w / 2) ** 2 : p.w * p.d;
const mean = list => list.reduce((sum, p) => sum + area(p), 0) / list.length;
assert.ok(mean(ordinary.slice(-20)) < mean(ordinary.slice(0, 20)) * .65, 'landing areas shrink substantially toward the end');
assert.ok(course.layout.at(-1).top - course.layout.at(-2).top > course.layout[2].top - course.layout[1].top, 'rises grow toward the end');
assert.ok(course.group.getObjectByName('parkour-band-0-disc'));

for (const [i, p] of course.layout.entries()) {
  assert.equal(p.h, .32);
  assert.ok(Math.hypot(p.x, p.z) + Math.hypot(p.w, p.d) / 2 < PLAYER_BOUNDARY_RADIUS, 'the complete platform is inside the border');
  assert.ok(Math.abs(surfaceAt(p.x, p.z, p.top + .001) - p.top) < 1e-9);
  assert.equal(blockedAtHeight(p.x, p.top - .1, p.z), p, 'slab is solid at its own height');
  if (i) assert.ok(p.top > course.layout[i - 1].top, 'course rises');
}
const first = course.layout[0];
const upper = course.layout.at(-1);
assert.equal(blockedAtHeight(upper.x, Math.max(0, groundHeight(upper.x, upper.z)) + 1.2, upper.z), null, 'floating platforms do not form columns down to ground');
assert.equal(blockedAtHeight(upper.x, upper.top + 1, upper.z), null, 'space above a platform is clear');
assert.ok(course.group.getObjectByName('parkour-start-beacon'));
assert.ok(course.group.getObjectByName('parkour-checkpoints'));
const player = createPlayer(new THREE.PerspectiveCamera(), {});
player.collider = collider;
// Start is accessible directly from the grass.
player.reset(new THREE.Vector3(first.x - 4, 0, first.z), -Math.PI / 2);
player.position.y = Math.max(0, groundHeight(player.position.x, player.position.z)) + EYE_HEIGHT;
player.syncCollisionOrigin();
key('keydown', 'KeyW');
let onFirst = false;
for (let frame = 0; frame < 240; frame++) {
  player.update(1 / 120);
  if (player.onGround && Math.abs(player.position.y - EYE_HEIGHT - first.top) < .04 && Math.abs(player.position.x - first.x) < first.w / 2) { onFirst = true; break; }
}
key('keyup', 'KeyW');
assert.ok(onFirst, 'the ground-level start is walkable');
// Every generated jump is exercised from rest with the real controller, starting
// within the footprint and steering toward the next platform without buffs.
function exerciseJumps(generated, seed) {
  for (let i = 0; i < generated.layout.length - 1; i++) {
    const a = generated.layout[i], b = generated.layout[i + 1];
    const dx = b.x - a.x, dz = b.z - a.z, len = Math.hypot(dx, dz);
    const ux = dx / len, uz = dz / len;
    // Measure the actual rotated/circular footprint along the jump direction.
    let lo = 0, hi = Math.max(a.w, a.d);
    for (let n = 0; n < 20; n++) {
      const mid = (lo + hi) / 2;
      if (wallContains(a, a.x - ux * mid, a.z - uz * mid)) lo = mid; else hi = mid;
    }
    const start = lo * .65;
    player.reset(new THREE.Vector3(a.x - ux * start, 0, a.z - uz * start), Math.atan2(-dx, -dz));
    player.position.y = a.top + EYE_HEIGHT;
    player.syncCollisionOrigin();
    key('keydown', 'KeyW');
    let landed = false, jumped = false;
    for (let frame = 0; frame < 200; frame++) {
      if (!jumped && (player.position.x - a.x) * ux + (player.position.z - a.z) * uz >= .15) {
        key('keydown', 'Space'); jumped = true;
      }
      player.update(1 / 120);
      if (Math.hypot(player.position.x - b.x, player.position.z - b.z) < 1.1) key('keyup', 'KeyW');
      if (player.onGround && Math.abs(player.position.y - EYE_HEIGHT - b.top) < .03 && wallContains(b, player.position.x, player.position.z)) {
        landed = true; break;
      }
    }
    key('keyup', 'KeyW'); key('keyup', 'Space');
    assert.ok(landed, `seed ${seed}: stage ${i + 1} (${a.shape}) to ${i + 2} (${b.shape}) is reachable and standable`);
  }
}
exerciseJumps(course, 42);
course.setEnabled(false);
for (const seed of [...Array.from({ length: 40 }, (_, i) => i), 123, 999, 0xffffffff]) {
  const generated = createParkour(new THREE.Scene(), { seed });
  generated.setEnabled(true);
  exerciseJumps(generated, seed);
  generated.setEnabled(false);
}
course.setEnabled(true);
// Round stones are solid on the sides and tops, but their empty bounding-box
// corners are not invisible platforms or walls.
const round = course.layout.find(p => p.shape === 'disc' && p.top > 20);
const edge = round.w / 2 * .8;
assert.ok(!wallContains(round, round.x + edge, round.z + edge));
assert.equal(blockedAt(round.x + edge, round.z + edge, 0, [round]), null);
assert.ok(surfaceAt(round.x + edge, round.z + edge, round.top + .001) < round.top);
assert.equal(blockedAtHeight(round.x + edge, round.top - .1, round.z + edge, [round]), null);
assert.equal(blockedAtHeight(round.x, round.top - .1, round.z, [round]), round);
course.updateCheckpoint(new THREE.Vector3(round.x + edge, round.top + EYE_HEIGHT, round.z + edge), true, EYE_HEIGHT);
assert.notEqual(course.currentStage, round.stage - 1, 'progress does not count empty corners of round stones');
course.updateCheckpoint(new THREE.Vector3(round.x, round.top + EYE_HEIGHT, round.z), true, EYE_HEIGHT);
assert.equal(course.currentStage, round.stage - 1);
const diamond = course.layout.find(p => p.shape === 'diamond' && p.top > 20);
const c = Math.cos(diamond.rot), s = Math.sin(diamond.rot);
const inside = { x: diamond.x + c * diamond.w * .49 - s * diamond.d * .49,
  z: diamond.z + s * diamond.w * .49 + c * diamond.d * .49 };
const outside = { x: diamond.x + c * diamond.w * .51, z: diamond.z + s * diamond.w * .51 };
assert.ok(wallContains(diamond, inside.x, inside.z));
assert.equal(blockedAtHeight(inside.x, diamond.top - .1, inside.z, [diamond]), diamond);
assert.equal(blockedAtHeight(outside.x, diamond.top - .1, outside.z, [diamond]), null);
assert.ok(Math.abs(surfaceAt(inside.x, inside.z, diamond.top + .001) - diamond.top) < 1e-9);

assert.ok(circleCastAt(round.x - round.w, round.z, round.w * 2, 0, .42, round.bottom, .5, [round]));
assert.equal(circleCastAt(round.x - round.w, round.z, round.w * 2, 0, .42, round.bottom - 3, 1, [round]), null);
const pushed = depenetrateAt(round.x, round.z, .42, round.bottom, .5, [round]);
assert.ok(Math.hypot(pushed.x - round.x, pushed.z - round.z) >= round.w / 2 + .42 - 1e-9);
// Ground resets and blinks cannot jump to the highest overlapping spiral slab.
player.reset(new THREE.Vector3(first.x, 0, first.z), 0);
assert.ok(player.position.y - EYE_HEIGHT < first.top + .5, 'reset remains on the ground floor');
player.getAimDirection = () => new THREE.Vector3(1, 0, 0);
performMove({ name: 'Blink', range: 2 }, player, { limit: PLAYER_BOUNDARY_RADIUS });
assert.ok(player.position.y - EYE_HEIGHT < 3, 'blink does not snap to a platform in the sky');
const checkpoint = course.layout[CHECKPOINT_INTERVAL];
assert.ok(course.updateCheckpoint(new THREE.Vector3(checkpoint.x, checkpoint.top + EYE_HEIGHT, checkpoint.z), true, EYE_HEIGHT));
assert.equal(course.checkpoint, CHECKPOINT_INTERVAL);
assert.equal(course.currentStage, CHECKPOINT_INTERVAL);
assert.equal(course.updateCheckpoint(new THREE.Vector3(checkpoint.x, checkpoint.top + EYE_HEIGHT, checkpoint.z), true, EYE_HEIGHT), false);
// Reset updates the swept-collision origin: starting a multiplayer round from a
// high platform must not sweep the player through the old course position.
player.reset(new THREE.Vector3(0, 0, 0), 0);
player.update(1 / 60);
assert.ok(Math.hypot(player.position.x, player.position.z) < .01);
course.setEnabled(false);
// Walking, jumping and blinking all respect the same visible border.
player.reset(new THREE.Vector3(PLAYER_BOUNDARY_RADIUS - .1, 0, 0), -Math.PI / 2);
key('keydown', 'KeyW'); key('keydown', 'Space');
for (let i = 0; i < 180; i++) {
  player.update(1 / 120);
  assert.ok(Math.hypot(player.position.x, player.position.z) <= PLAYER_BOUNDARY_RADIUS + 1e-8);
}
key('keyup', 'KeyW'); key('keyup', 'Space');
player.getAimDirection = () => new THREE.Vector3(1, 0, 0);
const blink = performMove({ name: 'Blink', range: 12 }, player, { limit: PLAYER_BOUNDARY_RADIUS });
assert.ok(blink && Math.hypot(player.position.x, player.position.z) <= PLAYER_BOUNDARY_RADIUS + 1e-8);
player.update(1 / 60);
assert.ok(Math.hypot(player.position.x, player.position.z) <= PLAYER_BOUNDARY_RADIUS + 1e-8);
assert.ok(ARENA_BOUNDARY_RADIUS > PLAYER_BOUNDARY_RADIUS);
const behind = previewMove({ name: 'Shadow Step', status: 'teleport behind the target', range: 100 }, player,
  { limit: PLAYER_BOUNDARY_RADIUS, target: { x: 90, z: 0 } });
assert.ok(Math.hypot(behind.to.x, behind.to.z) <= PLAYER_BOUNDARY_RADIUS + 1e-8);
// A teleport across a practice platform does not sweep back into it next frame.
course.setEnabled(true);
player.reset(new THREE.Vector3(first.x - 5, 0, first.z), -Math.PI / 2);
player.getAimDirection = () => new THREE.Vector3(1, 0, 0);
performMove({ name: 'Blink', range: 12 }, player, { limit: PLAYER_BOUNDARY_RADIUS });
const arrival = player.position.x;
player.update(1 / 120);
assert.ok(Math.abs(player.position.x - arrival) < .01);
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
