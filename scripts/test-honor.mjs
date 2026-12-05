import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createServer } from 'node:net';
import WebSocket from 'ws';
import { createHonorStore, HONOR_PER_KILL, HONOR_PER_WIN, CHAMPION_TITLE } from '../server/honor-store.mjs';
import { PREP_SECONDS } from '../src/net/protocol.js';

const dir = mkdtempSync(join(tmpdir(), 'mage-honor-'));
const file = join(dir, 'honor.json');
const sockets = [];
let server;
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
async function until(fn, timeout = 5000) {
  const deadline = Date.now() + timeout;
  while (Date.now() < deadline) { const v = fn(); if (v) return v; await wait(20); }
  throw new Error('Timed out waiting for Honor server event');
}
function last(ws, type, predicate = () => true) { return [...ws.events].reverse().find(e => e.t === type && predicate(e)); }
async function startServer() {
  const port = await new Promise((resolve, reject) => {
    const s = createServer().once('error', reject);
    s.listen(0, '127.0.0.1', () => { const n = s.address().port; s.close(() => resolve(n)); });
  });
  const proc = spawn(process.execPath, ['server/room-server.mjs'], { env: { ...process.env, HONOR_FILE: file, PORT: String(port) }, stdio: ['ignore', 'pipe', 'pipe'] });
  let logs = ''; proc.stdout.on('data', b => { logs += b; }); proc.stderr.on('data', b => { logs += b; });
  await until(() => logs.includes('one shared arena'), 7000);
  return { proc, url: `ws://127.0.0.1:${port}/ws` };
}
async function connect(url, name) {
  const ws = new WebSocket(url); ws.events = [];
  ws.on('message', data => ws.events.push(JSON.parse(data.toString())));
  sockets.push(ws);
  await new Promise((resolve, reject) => { ws.once('open', resolve); ws.once('error', reject); });
  ws.send(JSON.stringify({ t: 'public', name }));
  await until(() => last(ws, 'room'));
  return ws;
}
async function stopServer(proc) {
  if (proc.exitCode !== null) return;
  const exited = new Promise(resolve => proc.once('exit', resolve));
  proc.kill('SIGTERM'); await exited;
}
try {
  assert.equal(HONOR_PER_KILL, 2); assert.equal(HONOR_PER_WIN, 10);
  const honor = createHonorStore(file);
  assert.deepEqual(honor.leaderboard(), [], 'zero-Honor mages do not hold the title');
  honor.award('Nera', 'win');
  assert.equal(honor.get('NERA').honor, HONOR_PER_WIN);
  assert.equal(honor.leaderboard()[0].title, CHAMPION_TITLE);
  const loaded = createHonorStore(file);
  assert.equal(loaded.get('nera').wins, 1, 'records persist');
  const ties = createHonorStore(':memory:');
  ties.award('Zed', 'kill'); ties.award('anna', 'kill');
  assert.equal(ties.leaderboard()[0].name, 'anna', 'ties use deterministic name order');
  assert.equal(ties.leaderboard().filter(p => p.title === CHAMPION_TITLE).length, 1);
  const legacyFile = join(dir, 'legacy.json');
  writeFileSync(legacyFile, JSON.stringify({ version: 1, players: [{ name: 'Veteran', honor: 50, kills: 0, wins: 1 }] }));
  const legacy = createHonorStore(legacyFile);
  legacy.award('Veteran', 'kill');
  assert.equal(legacy.get('Veteran').honor, 52, 'existing Honor is retained; new kills use the new rate');
  const badFile = join(dir, 'bad.json'); writeFileSync(badFile, '{broken');
  assert.throws(() => createHonorStore(badFile), 'corrupt data is not overwritten silently');
  server = await startServer();
  const standingsUrl = server.url.replace('ws://', 'http://').replace('/ws', '/api/honor');
  const response = await fetch(standingsUrl);
  assert.equal(response.status, 200); assert.equal(response.headers.get('cache-control'), 'no-store');
  assert.equal((await response.json()).leaderboard[0].name, 'Nera', 'menu standings need no arena join');
  assert.equal((await fetch(standingsUrl, { method: 'POST' })).status, 405);
  const a = await connect(server.url, 'Anna');
  const b = await connect(server.url, 'Bea');
  const prep = await until(() => last(a, 'room', e => e.members.length === 2 && e.round.phase === 'prep'));
  assert.equal(prep.leaderboard[0].name, 'Nera', 'leaderboard includes offline players');
  assert.equal(prep.members.find(m => m.name === 'Anna').honor, 0);
  const victim = prep.members.find(m => m.name === 'Bea');
  a.send(JSON.stringify({ t: 'hit', target: victim.id, amount: 220 }));
  await wait(150);
  assert.equal(last(a, 'room').leaderboard[0].name, 'Nera', 'prep hits award no Honor');
  await until(() => last(a, 'room', e => e.round.phase === 'live'), (PREP_SECONDS + 3) * 1000);
  a.send(JSON.stringify({ t: 'hit', target: victim.id, amount: 220 }));
  const finished = await until(() => last(b, 'room', e => e.round.phase === 'finished'));
  const anna = finished.members.find(m => m.name === 'Anna');
  assert.equal(anna.honor, HONOR_PER_KILL + HONOR_PER_WIN);
  assert.equal(anna.title, CHAMPION_TITLE);
  assert.equal(finished.leaderboard[0].name, 'Anna');
  assert.equal(finished.leaderboard[0].title, CHAMPION_TITLE);
  assert.equal(finished.leaderboard[1].name, 'Nera');
  assert.equal(finished.round.winner.name, 'Anna');
  assert.equal((await (await fetch(standingsUrl)).json()).leaderboard[0].honor, 12, 'menu sees new kills and wins');
  for (const ws of sockets) ws.terminate();
  await stopServer(server.proc); server = null;
  server = await startServer();
  const restartUrl = server.url.replace('ws://', 'http://').replace('/ws', '/api/honor');
  assert.equal((await (await fetch(restartUrl)).json()).leaderboard[0].honor, 12, 'menu standings survive restart');
  const c = await connect(server.url, 'ANNA');
  const restored = last(c, 'room');
  assert.equal(restored.leaderboard[0].name, 'Anna');
  assert.equal(restored.members[0].honor, HONOR_PER_KILL + HONOR_PER_WIN);
  assert.equal(restored.members[0].title, CHAMPION_TITLE);
  console.log('Persistent global Honor, title, awards, ties and live server restart passed.');
} finally {
  for (const ws of sockets) ws.terminate();
  if (server) await stopServer(server.proc);
  rmSync(dir, { recursive: true, force: true });
}
