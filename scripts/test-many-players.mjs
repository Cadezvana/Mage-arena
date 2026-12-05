/** Eight real WebSocket clients exercise prep, snapshots, casts and combat. */
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import WebSocket from 'ws';
import { PLAYER_BOUNDARY_RADIUS } from '../src/arena-bounds.js';
import { MAX_ARENA_PLAYERS, PREP_SECONDS, STARTING_HP, spawnPoint } from '../src/net/protocol.js';

const port = await new Promise((resolve, reject) => {
  const server = createServer().once('error', reject);
  server.listen(0, '127.0.0.1', () => { const n = server.address().port; server.close(() => resolve(n)); });
});
const server = spawn(process.execPath, ['server/room-server.mjs'], { env: { ...process.env, HONOR_FILE: ':memory:', PORT: String(port) }, stdio: ['ignore', 'pipe', 'pipe'] });
let log = ''; server.stdout.on('data', b => { log += b; }); server.stderr.on('data', b => { log += b; });
const sockets = [];
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
async function until(fn, timeout = 5000) {
  const end = Date.now() + timeout;
  while (Date.now() < end) { const found = fn(); if (found) return found; await wait(25); }
  throw new Error(`Timed out waiting for multiplayer event. Server log: ${log}`);
}
function last(ws, type, predicate = () => true) { return [...ws.events].reverse().find(e => e.t === type && predicate(e)); }
try {
  await until(() => log.includes('one shared arena'), 7000);
  for (let i = 0; i <= MAX_ARENA_PLAYERS; i++) {
    const ws = new WebSocket(`ws://127.0.0.1:${port}/ws`);
    ws.events = []; ws.on('message', b => ws.events.push(JSON.parse(b.toString())));
    sockets.push(ws);
    await new Promise((resolve, reject) => { ws.once('open', resolve); ws.once('error', reject); });
    ws.send(JSON.stringify({ t: 'public', name: `Mage${i}` }));
    if (i < MAX_ARENA_PLAYERS) await until(() => last(ws, 'room', e => e.members.length === i + 1));
  }
  const rejected = await until(() => last(sockets.at(-1), 'error'));
  assert.match(rejected.message, /full/i, 'ninth mage is clearly refused');
  const roster = await until(() => last(sockets[0], 'room', e => e.members.length === MAX_ARENA_PLAYERS));
  assert.equal(roster.round.phase, 'prep');
  assert.ok(roster.members.every(m => m.alive && m.participating));
  const slots = roster.members.map(m => m.slot);
  assert.equal(new Set(slots).size, MAX_ARENA_PLAYERS);
  const points = slots.map(slot => spawnPoint(slot, MAX_ARENA_PLAYERS));
  assert.equal(new Set(points.map(p => `${p.x.toFixed(3)},${p.z.toFixed(3)}`)).size, MAX_ARENA_PLAYERS);
  for (const ws of sockets.slice(0, MAX_ARENA_PLAYERS)) {
    assert.equal(last(ws, 'room').members.length, MAX_ARENA_PLAYERS);
  }
  await until(() => last(sockets[0], 'room', e => e.round.phase === 'live'), (PREP_SECONDS + 3) * 1000);
  const member = roster.members[0];
  sockets[0].send(JSON.stringify({ t: 'state', x: 4, y: 1.68, z: 3, yaw: .3, anim: 'walk' }));
  await until(() => last(sockets[7], 'snapshot', e => e.players?.[member.id]?.x === 4));
  sockets[0].send(JSON.stringify({ t: 'cast', element: 'fire', title: 'Fireball', kind: 'bolt', power: 1, damage: 30,
    homingTarget: roster.members[1].id, homingTurn: 4.2, speed: 27, range: 38, abilityBolt: true,
    origin: { x: 4, y: 1.7, z: 3 }, direction: { x: 1, y: 0, z: 0 } }));
  const relayed = await Promise.all(sockets.slice(1, MAX_ARENA_PLAYERS).map(ws => until(() => last(ws, 'cast', e => e.from === member.id))));
  assert.ok(relayed.every(cast => cast.homingTarget === roster.members[1].id && cast.homingTurn === 4.2 && cast.speed === 27 && cast.range === 38 && cast.abilityBolt === true), 'homing lock, speed, range and projectile type are relayed to observers');
  sockets[0].send(JSON.stringify({ t: 'cast', element: 'air', title: 'Homing Cut', kind: 'slash', power: 1, damage: 20,
    homingTarget: roster.members[2].id, homingTurn: 5.1, speed: 30, range: 25,
    x: 4, y: 1.7, z: 3, dx: 1, dy: 0, dz: 0 }));
  const slash = await until(() => last(sockets[1], 'cast', e => e.title === 'Homing Cut'));
  assert.equal(slash.kind, 'slash'); assert.equal(slash.homingTarget, roster.members[2].id);
  assert.equal(slash.homingTurn, 5.1); assert.equal(slash.speed, 30); assert.equal(slash.range, 25);
  sockets[0].send(JSON.stringify({ t: 'cast', element: 'air', title: 'Wind Cutter', kind: 'bolt', power: 1.7, damage: 22,
    spellId: 'windcutter', homingTarget: roster.members[1].id, homingTurn: 4.2, speed: 42,
    x: 4, y: 1.7, z: 3, dx: 1, dy: 0, dz: 0 }));
  const cutter = await until(() => last(sockets[1], 'cast', e => e.spellId === 'windcutter'));
  assert.equal(cutter.kind, 'bolt'); assert.equal(cutter.spellId, 'windcutter');
  assert.equal(cutter.homingTarget, roster.members[1].id);
  assert.equal(cutter.homingTurn, 4.2); assert.equal(cutter.speed, 42);
  for (const target of roster.members.slice(1, 4)) sockets[0].send(JSON.stringify({ t: 'hit', target: target.id, amount: 30, element: 'fire' }));
  for (let i = 1; i <= 3; i++) {
    const damage = await until(() => last(sockets[i], 'damage', e => e.amount === 30));
    assert.equal(damage.hp, STARTING_HP - 30);
  }
  await until(() => sockets[0].events.filter(e => e.t === 'hit-confirmed' && e.amount === 30).length === 3);
  const snapshot = await until(() => last(sockets[7], 'snapshot', e => roster.members.slice(1, 4).every(m => e.players?.[m.id]?.hp === STARTING_HP - 30)));
  assert.equal(Object.keys(snapshot.players).length, MAX_ARENA_PLAYERS);
  // Even a modified client cannot advertise a position beyond the shared border.
  await wait(900);
  sockets[0].send(JSON.stringify({ t: 'state', x: 100, y: 1.68, z: 100, yaw: 0, anim: 'walk' }));
  const bounded = await until(() => last(sockets[7], 'snapshot', e => e.players?.[member.id]?.x > 20));
  assert.ok(Math.hypot(bounded.players[member.id].x, bounded.players[member.id].z) <= PLAYER_BOUNDARY_RADIUS + 1e-8);
  sockets[0].send(JSON.stringify({ t: 'state', x: bounded.players[member.id].x, y: 95, z: bounded.players[member.id].z, yaw: 0, anim: 'idle' }));
  await until(() => last(sockets[7], 'snapshot', e => e.players?.[member.id]?.y === 95));
  // Departures are propagated to everyone and do not eject the remaining mage.
  for (const ws of sockets.slice(1, MAX_ARENA_PLAYERS)) ws.close();
  await until(() => last(sockets[0], 'room', e => e.members.length === 1));
  assert.equal(sockets[0].readyState, WebSocket.OPEN);
  console.log('Eight-player capacity, spawns, snapshots, casts, multi-target combat and departures passed.');
} finally {
  for (const ws of sockets) ws.terminate();
  server.kill('SIGTERM');
}
