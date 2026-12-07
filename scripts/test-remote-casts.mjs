/** Socket dispatch through to the actual remote spell renderer, without WebGL. */
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createMultiplayer } from '../src/net/client.js';
import { createRemoteCastRenderer } from '../src/net/remote-casts.js';
import { MSG, PROTOCOL_VERSION } from '../src/net/protocol.js';
import { TREE } from '../src/skills/index.js';
import { useWalls } from '../src/cover.js';
import { HOMING_TURN, HOMING_TTL } from '../src/homing.js';

const context = new Proxy({}, { get(_o, key) {
  if (key === 'measureText') return () => ({ width: 40 });
  if (key === 'createRadialGradient' || key === 'createLinearGradient') return () => ({ addColorStop() {} });
  return () => {};
}, set() { return true; } });
globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: () => context }) };
globalThis.localStorage = { getItem: () => null };
globalThis.location = { protocol: 'http:', host: 'test.invalid' };
let fakeNow = 1000;
globalThis.performance = { now: () => fakeNow };
class FakeSocket {
  static latest;
  constructor() { this.readyState = 0; this.sent = []; FakeSocket.latest = this; }
  send(raw) { this.sent.push(JSON.parse(raw)); }
  receive(obj) { this.onmessage({ data: JSON.stringify(obj) }); }
  close() { this.readyState = 3; this.onclose?.(); }
}
globalThis.WebSocket = FakeSocket;
const { createSpellSystem } = await import('../src/spells.js');
useWalls([]);
const scene = new THREE.Scene();
const dummy = { position: new THREE.Vector3(0, 0, 10), hp: 100, alive: true };
const me = { id: 'me', position: new THREE.Vector3(0, 0, 15), isMe: true, alive: true, radius: .45, height: 1.75 };
let claims = 0, heals = 0;
const spells = createSpellSystem(scene, { getTargets: () => [dummy], getPlayers: () => [me], getPlayer: () => me,
  onPlayerContact: () => claims++, onHeal: () => heals++ });
let net;
const handler = createRemoteCastRenderer({ spells, audio: { cast() {} }, player: { position: new THREE.Vector3(0, 1.68, 15) },
  isDead: () => false, getNet: () => net, tree: TREE, eyeHeight: 1.68 });
net = createMultiplayer({ scene, getLocalPose: () => ({ x: 0, y: 1.68, z: 15, yaw: 0, castElement: 'fire', castMain: true, castVolley: true }),
  onCast: handler, onDamage() {}, onHealth() {} });
net.enterPublic('Observer');
const ws = FakeSocket.latest; ws.readyState = 1; ws.onopen();
ws.receive({ t: MSG.WELCOME, version: PROTOCOL_VERSION, you: 'me', room: 'ARENA' });
ws.receive({ t: MSG.ROOM, id: 'ARENA', you: 'me', members: [{ id: 'me', name: 'Observer', hp: 220, alive: true },
  { id: 'enemy', name: 'Enemy', hp: 220, alive: true }], round: { number: 1, phase: 'live' } });
ws.receive({ t: MSG.SNAPSHOT, serverTime: 1, players: { enemy: { x: 2, y: 1.68, z: 4, yaw: .3, pitch: .25, anim: 'cast', hp: 220,
  alive: true, castElement: 'fire', castMain: true, castVolley: true } } });
net.update(.1, 1);
const body = scene.children.find(o => o.position === net.remotes()[0].position);
assert.ok(body, 'remote model is in the scene');
assert.ok(Math.abs(body.rotation.y - (.3 + Math.PI)) < 1e-8, 'remote body faces the same way as its camera');
const sigils = body.children.at(-1);
assert.equal(sigils.rotation.x, -.25, 'sigils follow the caster pitch');
assert.equal(sigils.visible, true); assert.ok(sigils.children.every(g => g.visible), 'wind-up and volley sigils are visible');
assert.ok(sigils.children.every(g => g.userData.scan.progress > 0 && g.userData.scan.progress < 1), 'remote circles form over time');
assert.ok(sigils.children[0].userData.scan.group.visible, 'remote scan ray is visible');
net.update(.4, 1.4);
assert.ok(sigils.children.every(g => g.userData.scan.progress === 1), 'remote scans finish');
const remoteState = (element, serverTime) => ws.receive({ t: MSG.SNAPSHOT, serverTime, players: {
  enemy: { x: 2, y: 1.68, z: 4, yaw: .3, pitch: .25, anim: 'cast', hp: 220,
    alive: true, castElement: element, castMain: true, castVolley: true },
} });
remoteState('water', 1.1); net.update(.05, 1.5);
assert.ok(sigils.children.every(g => g.userData.scan.progress > 0 && g.userData.scan.progress < .2), 'colour change redraws all remote sigils');
const remoteProgress = sigils.children[0].userData.scan.progress;
remoteState('water', 1.2); net.update(.05, 1.55);
assert.ok(sigils.children[0].userData.scan.progress > remoteProgress, 'same-colour snapshots do not restart the scan');
remoteState('fire', 1.3); net.update(.05, 1.6);
assert.ok(sigils.children.every(g => g.userData.scan.progress < .2), 'another colour change restarts the scan');
const outgoingPose = ws.sent.find(m => m.t === MSG.STATE);
assert.equal(outgoingPose.castMain, true); assert.equal(outgoingPose.castVolley, true);
ws.receive({ t: MSG.SNAPSHOT, serverTime: 2, players: { enemy: { x: 2, y: 1.68, z: 4, yaw: .3, anim: 'idle', hp: 220,
  alive: true, castElement: null, castMain: false, castVolley: false } } });
net.update(.1, 2);
assert.equal(sigils.visible, false, 'cancelled wind-up is withdrawn');
assert.equal(sigils.children[0].userData.scan.progress, 0, 'cancelled scans reset');
ws.receive({ t: MSG.SNAPSHOT, serverTime: 3, players: { enemy: { x: 2, y: 1.68, z: 4, yaw: .3, anim: 'idle', hp: 220,
  alive: true, castElement: 'fire', castMain: false, castVolley: true } } });
net.update(.1, 3);
assert.equal(sigils.visible, true);
assert.equal(sigils.children[0].visible, false);
assert.ok(sigils.children.slice(1).every(g => g.visible), 'side sigils stay through the volley');
assert.ok(sigils.children[1].userData.scan.progress > 0 && sigils.children[1].userData.scan.progress < 1, 'new side sigils scan again');
net.sendCast({ element: 'water', kind: 'bolt', origin: new THREE.Vector3(1, 2, 3), direction: new THREE.Vector3(0, 0, 1),
  homing: { target: { id: 'enemy' }, turn: HOMING_TURN }, radiusScale: 1.3 });
const sent = ws.sent.find(m => m.t === MSG.CAST);
assert.deepEqual([sent.x, sent.y, sent.z, sent.dx, sent.dy, sent.dz], [1, 2, 3, 0, 0, 1]);
assert.equal(sent.homingTarget, 'enemy'); assert.equal(sent.homingTurn, HOMING_TURN); assert.equal(sent.radiusScale, 1.3);

// Snapshots interpolate continuously between packets, while guard, health and
// jump pose remain visible to all observers.
ws.receive({ t: MSG.SNAPSHOT, serverTime: 4, players: { enemy: { x: 0, y: 1.68, z: 4, yaw: 0, hp: 100, alive: true, guarding: true, grounded: false } } });
ws.receive({ t: MSG.SNAPSHOT, serverTime: 4.1, players: { enemy: { x: 1, y: 1.68, z: 4, yaw: 0, hp: 100, alive: true, guarding: true, grounded: false } } });
net.update(.016, 4);
const firstX = body.position.x;
assert.equal(body.children[3].visible, true, 'guard is shown to opponents');
assert.equal(body.children[5].visible, true, 'damaged enemy has a health bar');
fakeNow += 35;
net.update(.035, 4.035);
assert.ok(body.position.x > firstX + .15 && body.position.x < 1, 'interpolation advances between snapshots');
ws.receive({ t: MSG.IMPACT, target: 'enemy', hp: 60, element: 'fire', blocked: 0 });
net.update(.016, 4.05);
assert.ok(body.children[4].material.opacity > 0, 'server-confirmed contact flashes the target');
assert.ok(body.children[6].scale.x < .82 * .5, 'confirmed hit updates displayed health');

const base = { t: MSG.CAST, from: 'enemy', element: 'fire', title: 'Fireball', kind: 'bolt',
  power: 1, damage: 99, x: 0, y: 1.2, z: 0, dx: 0, dy: 0, dz: 1, speed: 20, range: 35, homingTarget: 'me', homingTurn: HOMING_TURN };
ws.receive(base);
assert.equal(spells.projectiles.length, 1, 'received cast becomes a projectile');
assert.equal(spells.projectiles[0].visualOnly, true);
assert.equal(spells.projectiles[0].damage, 0);
assert.equal(spells.effects.filter(e => e.kind === 'cast-circle').length, 1, 'release circle appears at the muzzle');
const releaseCircle = spells.effects.find(e => e.kind === 'cast-circle');
const releaseProgress = releaseCircle.object.children[0].material.userData.circleScanProgress;
assert.equal(releaseProgress.value, 0, 'release glyph does not appear fully formed');
releaseCircle.update(.1);
assert.ok(releaseProgress.value > 0 && releaseProgress.value < 1, 'release glyph scans without delaying the projectile');
for (let i = 0; i < 7; i++) ws.receive({ ...base, title: `Echo ${i}`, homingTarget: null });
assert.equal(spells.projectiles.length, 8, 'all consecutive echoes are rendered');
ws.receive({ ...base, kind: 'slash', element: 'air', spellId: 'air-cutting-wind', title: 'Cutting Wind' });
assert.ok(spells.abilities.some(a => a.kind === 'slash' && a.damage === 0 && a.visualOnly));
ws.receive({ ...base, kind: 'spear', element: 'water', spellId: 'water-frost-shard', title: 'Frost Shard' });
assert.equal(spells.projectiles.length, 11, 'spear rebuilds all three flying shards');
ws.receive({ ...base, kind: 'zone', spellId: 'fire-inferno', title: 'Inferno' });
assert.ok(spells.abilities.some(a => a.kind === 'archetype' && a.field), 'authored field visuals are reconstructed');
// A healing archetype from another caster is decorative, even if we stand in it.
spells.strike({ element: 'water', delivery: 'self', damage: 50, origin: new THREE.Vector3(0, 1.2, 15),
  direction: new THREE.Vector3(0, 0, 1), archetype: { form: 'pool', heals: true, self: true }, life: 3, visualOnly: true });
assert.ok(spells.abilities.some(a => a.kind === 'archetype' && a.healRate === 0));
ws.receive({ ...base, kind: 'manazone', title: 'Mana Zone', zoneElements: ['fire', 'water'], zoneRank: 2 });
assert.ok(spells.effects.some(e => e.kind === 'remote-mana-zone'), 'remote Mana Zone is visible');
assert.equal(spells.zones.length, 0, 'remote zone does not grant bonuses or passive damage locally');
for (let i = 0; i < 250; i++) spells.update(.01, i * .01);
assert.equal(dummy.hp, 100, 'remote visuals do not damage local targets');
assert.equal(claims, 0, 'remote visuals never submit a hit');
assert.equal(heals, 0, 'remote visuals cannot heal the observer');
assert.equal(spells.effects.filter(e => e.kind === 'cast-circle').length, 0, 'release circles are disposed');

// Same start and lock state produce the same guided trajectory for the caster
// and observer, even when a target moves.
const target = { position: new THREE.Vector3(3, 0, 35), alive: true };
const shooter = createSpellSystem(new THREE.Scene(), { getTargets: () => [] });
const observer = createSpellSystem(new THREE.Scene(), { getTargets: () => [] });
const args = { element: 'water', power: 1, damage: 0, origin: new THREE.Vector3(0, 1.2, 0), direction: new THREE.Vector3(0, 0, 1),
  speed: 20, homing: { target, turn: HOMING_TURN, ttl: HOMING_TTL } };
const a = shooter.cast(args), b = observer.cast({ ...args, visualOnly: true });
for (let i = 0; i < 90; i++) {
  if (i === 40) target.position.x = -2;
  shooter.update(.01, i * .01); observer.update(.01, i * .01);
  assert.ok(a.mesh.position.distanceTo(b.mesh.position) < 1e-9, 'same moving lock yields the same flight');
}
spells.clearRound();
assert.ok(!spells.effects.some(e => e.kind === 'remote-mana-zone'), 'round reset removes remote zones');
net.disconnect();
console.log('Remote pose, circles, cast dispatch, shaped attacks, echoes and visual-only flight passed.');
