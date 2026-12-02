#!/usr/bin/env node
/**
 * MAGE ARENA — LAN room server.
 *
 * A tiny authoritative room server for duels on a local network. It serves the
 * built game over HTTP and accepts WebSocket connections on the same port, so a
 * friend only needs one URL: `http://<your-ip>:8787`.
 *
 *   npm run server          # build the game, then serve it with rooms
 *
 * Design notes:
 *
 *   - **The server is the referee.** It owns health. A client says "my spell
 *     reached player X"; the server checks the claim against its own clock and
 *     broadcasts the result. No client ever decides that it won.
 *   - **Positions are relayed, not simulated.** For a LAN duel at 15 Hz there is
 *     no useful prediction to do: send where you are, draw everyone else where
 *     the server last saw them, and smooth in between on the client.
 *   - **Rooms are ephemeral.** A room exists while it has members. No accounts,
 *     no persistence, no database.
 */
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { extname, join, normalize, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from 'ws';
import {
  ARENA_LIMIT,
  MSG,
  PROTOCOL_VERSION,
  STARTING_HP,
  ROUND_TIME,
  RESPAWN_DELAY,
  hitAllowed,
  makeRoomCode,
  sanitizeName,
  sanitizeState,
  isRoomCode,
} from '../src/net/protocol.js';

const __dirname = fileURLToPath(new URL('.', import.meta.url));
const ROOT = resolve(__dirname, '..');
const DIST = join(ROOT, 'dist');

const PORT = Number(process.env.PORT || 8787);
const HOST = process.env.HOST || '0.0.0.0';

/**
 * The most a client may move in one second before the server assumes a warp.
 *
 * Set well above the game's own top speed (sprinting is about 9 units/s) so an
 * honest player is never rejected, but low enough that a client cannot simply
 * teleport across the arena in one frame.
 */
const MAX_SPEED_CLAMP = 60;

// ---------------------------------------------------------------------------
// Static files
// ---------------------------------------------------------------------------

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.ico': 'image/x-icon',
  '.map': 'application/json; charset=utf-8',
};

async function serveStatic(req, res) {
  if (!existsSync(DIST)) {
    res.writeHead(503, { 'content-type': 'text/plain; charset=utf-8' });
    res.end('No build found. Run: npm run build\n');
    return;
  }
  // Strip the query string and refuse anything that escapes dist/.
  const raw = decodeURIComponent((req.url || '/').split('?')[0]);
  const rel = normalize(raw).replace(/^(\.\.[/\\])+/, '');
  let file = join(DIST, rel);
  if (!file.startsWith(DIST)) {
    res.writeHead(403).end('Forbidden');
    return;
  }
  try {
    const info = await stat(file);
    if (info.isDirectory()) file = join(file, 'index.html');
  } catch {
    // Single-page app: anything unknown falls back to the shell.
    file = join(DIST, 'index.html');
  }
  try {
    const body = await readFile(file);
    res.writeHead(200, {
      'content-type': MIME[extname(file)] || 'application/octet-stream',
      'cache-control': 'no-cache',
    });
    res.end(body);
  } catch {
    res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
    res.end('Not found\n');
  }
}

const http = createServer((req, res) => {
  if (req.url === '/healthz') {
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ ok: true, rooms: rooms.size }));
    return;
  }
  serveStatic(req, res).catch((err) => {
    console.error('[server] static error', err);
    res.writeHead(500).end('Internal error');
  });
});

// ---------------------------------------------------------------------------
// Rooms
// ---------------------------------------------------------------------------

/** @type {Map<string, Room>} */
const rooms = new Map();
let nextId = 1;

const now = () => Date.now() / 1000;

function makePlayer(ws, name) {
  return {
    id: `p${nextId++}`,
    ws,
    name,
    x: 0, y: 0, z: 0,
    yaw: 0,
    anim: 'idle',
    hp: STARTING_HP,
    alive: true,
    lastHitAt: -Infinity,
    respawnAt: 0,
    joinedAt: now(),
    lastStateAt: 0,
  };
}

function send(ws, type, data = {}) {
  if (ws.readyState !== 1) return;
  ws.send(JSON.stringify({ t: type, ...data }));
}

function broadcast(room, type, data = {}, exceptId = null) {
  for (const p of room.players.values()) {
    if (p.id === exceptId) continue;
    send(p.ws, type, data);
  }
}

function roomSnapshot(room) {
  return {
    id: room.id,
    host: room.hostId,
    members: [...room.players.values()].map((p) => ({
      id: p.id,
      name: p.name,
      hp: p.hp,
      alive: p.alive,
      ready: p.ready,
      slot: p.slot ?? 0,
    })),
    count: room.players.size,
  };
}

function pushRoom(room) {
  const snap = roomSnapshot(room);
  for (const p of room.players.values()) {
    send(p.ws, MSG.ROOM, { ...snap, you: p.id });
  }
}

function createRoom(hostWs, name) {
  let code = makeRoomCode();
  // Astronomically unlikely, but a collision would silently merge two games.
  let guard = 0;
  while (rooms.has(code) && guard++ < 500) code = makeRoomCode();

  const room = {
    id: code,
    hostId: null,
    players: new Map(),
    roundStartedAt: 0,
    roundOver: false,
    createdAt: now(),
  };
  rooms.set(code, room);

  const player = makePlayer(hostWs, name);
  room.players.set(player.id, player);
  room.hostId = player.id;
  hostWs.roomId = code;
  hostWs.playerId = player.id;
  return { room, player };
}

function joinRoom(code, ws, name) {
  const room = rooms.get(code);
  if (!room) return { error: 'No room with that code.' };
  if (room.players.size >= 8) return { error: 'That room is full.' };
  if (room.roundStartedAt) return { error: 'That duel has already begun.' };

  const player = makePlayer(ws, name);
  room.players.set(player.id, player);
  ws.roomId = code;
  ws.playerId = player.id;
  return { room, player };
}

function leaveRoom(ws) {
  const room = rooms.get(ws.roomId);
  if (!room) return;
  const player = room.players.get(ws.playerId);
  room.players.delete(ws.playerId);

  broadcast(room, MSG.PEER_LEFT, {
    id: ws.playerId,
    name: player ? player.name : 'Mage',
  });

  if (room.players.size === 0) {
    rooms.delete(room.id);
    return;
  }
  // The host leaving hands the room to whoever is left rather than closing it.
  if (room.hostId === ws.playerId) {
    room.hostId = room.players.keys().next().value;
  }
  pushRoom(room);
  ws.roomId = null;
  ws.playerId = null;
}

function startRound(room) {
  room.roundStartedAt = now();
  room.roundOver = false;
  const players = [...room.players.values()];
  players.forEach((p, i) => {
    p.hp = STARTING_HP;
    p.alive = true;
    p.respawnAt = 0;
    p.lastHitAt = -Infinity;
    p.ready = false;
    /*
     * Slot order is fixed for the whole round. If it were recomputed per frame,
     * a player leaving mid-round would shuffle everyone else's spawn and both
     * mages would teleport.
     */
    p.slot = i;
  });
  /*
   * Room first, then the round.
   *
   * Slots are assigned just above, so the ROOM message is what carries them to
   * the clients. Sending ROUND first made each client place itself from the
   * *previous* room snapshot, where every player still had slot 0 — both mages
   * spawned on the host's point, inside each other, and neither could hit the
   * other because the crosshair saw one body at two coordinates.
   */
  pushRoom(room);
  broadcast(room, MSG.ROUND, {
    phase: 'fight',
    startedAt: room.roundStartedAt,
    count: players.length,
  });
}

function endRound(room, winnerId, reason) {
  if (room.roundOver) return;
  room.roundOver = true;
  const winner = room.players.get(winnerId);
  broadcast(room, MSG.ROUND, {
    phase: 'over',
    winner: winnerId,
    winnerName: winner ? winner.name : null,
    reason,
  });
  // A round stays open for a rematch: reset it a few seconds later.
  setTimeout(() => {
    if (!rooms.has(room.id)) return;
    room.roundStartedAt = 0;
    room.roundOver = false;
    for (const p of room.players.values()) {
      p.hp = STARTING_HP;
      p.alive = true;
      p.ready = false;
    }
    broadcast(room, MSG.ROUND, { phase: 'lobby' });
    pushRoom(room);
  }, 6000);
}

// ---------------------------------------------------------------------------
// WebSocket handling
// ---------------------------------------------------------------------------

const wss = new WebSocketServer({ server: http, path: '/ws' });

wss.on('connection', (ws) => {
  ws.roomId = null;
  ws.playerId = null;
  ws.lastPingAt = 0;

  send(ws, MSG.WELCOME, { version: PROTOCOL_VERSION, hp: STARTING_HP });

  ws.on('message', (raw) => {
    let msg;
    try {
      msg = JSON.parse(raw.toString());
    } catch {
      return; // a malformed frame is dropped, not fatal
    }
    if (!msg || typeof msg.t !== 'string') return;

    // Only ping is legal before joining; everything else needs a room.
    if (msg.t === MSG.PING) {
      send(ws, MSG.PONG, { at: msg.at });
      return;
    }

    if (msg.t === MSG.CREATE) {
      leaveRoom(ws);
      const name = sanitizeName(msg.name);
      const { room, player } = createRoom(ws, name);
      send(ws, MSG.WELCOME, {
        version: PROTOCOL_VERSION,
        you: player.id,
        room: room.id,
        hp: STARTING_HP,
      });
      pushRoom(room);
      return;
    }

    if (msg.t === MSG.JOIN) {
      const code = String(msg.room || '').toUpperCase();
      if (!isRoomCode(code)) {
        send(ws, MSG.ERROR, { message: 'That is not a room code.' });
        return;
      }
      leaveRoom(ws);
      const name = sanitizeName(msg.name);
      const result = joinRoom(code, ws, name);
      if (result.error) {
        send(ws, MSG.ERROR, { message: result.error });
        return;
      }
      send(ws, MSG.WELCOME, {
        version: PROTOCOL_VERSION,
        you: result.player.id,
        room: result.room.id,
        hp: STARTING_HP,
      });
      pushRoom(result.room);
      return;
    }

    const room = rooms.get(ws.roomId);
    const player = room && room.players.get(ws.playerId);
    if (!room || !player) return;

    if (msg.t === MSG.STATE) {
      const state = sanitizeState(msg);
      if (!state) return;
      const t = now();
      // Reject absurd teleports rather than clamping: a clamped client would
      // rubber-band, and a rejected one merely pauses where it was.
      const jump = Math.hypot(state.x - player.x, state.z - player.z);
      const dt = Math.max(1 / 240, t - player.lastStateAt);
      if (player.lastStateAt && jump / dt > MAX_SPEED_CLAMP) return;
      player.x = state.x;
      player.y = state.y;
      player.z = state.z;
      player.yaw = state.yaw;
      player.anim = state.anim;
      player.lastStateAt = t;
      return;
    }

    if (msg.t === MSG.HIT) {
      const target = room.players.get(String(msg.target || ''));
      const t = now();
      if (!target || target.id === player.id || !target.alive) return;
      if (!room.roundStartedAt || room.roundOver) return;
      if (!player.alive) return;
      if (!hitAllowed(player.lastHitAt, t)) return;

      const amount = Math.max(1, Math.min(400, Math.round(Number(msg.amount) || 18)));
      player.lastHitAt = t;
      target.hp = Math.max(0, target.hp - amount);

      send(target.ws, MSG.DAMAGE, {
        amount,
        from: player.id,
        fromName: player.name,
        hp: target.hp,
        element: typeof msg.element === 'string' ? msg.element.slice(0, 12) : null,
      });

      if (target.hp <= 0 && target.alive) {
        target.alive = false;
        target.anim = 'dead';
        target.respawnAt = t + RESPAWN_DELAY;
        broadcast(room, MSG.KILL, { killer: player.id, killerName: player.name, victim: target.id, victimName: target.name });
        pushRoom(room);
        const remaining = [...room.players.values()].filter((p) => p.id !== target.id);
        if (remaining.length === 1) endRound(room, remaining[0].id, 'last mage standing');
      }
      return;
    }

    if (msg.t === MSG.CAST) {
      /*
       * Relayed, not simulated. The shooter already drew this spell locally;
       * this tells everyone else to draw it too, from the same origin and along
       * the same direction, so a duel looks like two people casting rather than
       * two people whose bolts only exist on their own screen.
       */
      if (!room.roundStartedAt || room.roundOver) return;
      const num = (v, lo, hi, f) => {
        const n = Number(v);
        return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : f;
      };
      broadcast(room, MSG.CAST, {
        from: player.id,
        fromName: player.name,
        element: typeof msg.element === 'string' ? msg.element.slice(0, 12) : 'arcane',
        title: typeof msg.title === 'string' ? msg.title.slice(0, 40) : 'Spell',
        kind: typeof msg.kind === 'string' ? msg.kind.slice(0, 12) : 'bolt',
        power: num(msg.power, 0, 12, 1),
        damage: num(msg.damage, 0, 400, 10),
        spellId: typeof msg.spellId === 'string' ? msg.spellId.slice(0, 40) : null,
        x: num(msg.x, -ARENA_LIMIT, ARENA_LIMIT, 0),
        y: num(msg.y, -10, 40, 1.3),
        z: num(msg.z, -ARENA_LIMIT, ARENA_LIMIT, 0),
        dx: num(msg.dx, -1, 1, 0),
        dy: num(msg.dy, -1, 1, 0),
        dz: num(msg.dz, -1, 1, 1),
      }, player.id);
      return;
    }

    if (msg.t === MSG.READY) {
      player.ready = true;
      pushRoom(room);
      const all = [...room.players.values()];
      if (all.length >= 2 && all.every((p) => p.ready) && !room.roundStartedAt) {
        startRound(room);
      }
      return;
    }

    if (msg.t === MSG.LEAVE) {
      leaveRoom(ws);
    }
  });

  ws.on('close', () => leaveRoom(ws));
  ws.on('error', () => leaveRoom(ws));
});

// ---------------------------------------------------------------------------
// Broadcast + round clock
// ---------------------------------------------------------------------------

setInterval(() => {
  const t = now();
  for (const room of rooms.values()) {
    // Respawns.
    let changed = false;
    for (const p of room.players.values()) {
      if (!p.alive && p.respawnAt && t >= p.respawnAt) {
        // In a duel a death ends the round; in a skirmish of three or more the
        // player comes back so the last two do not have to wait.
        if (room.players.size > 2) {
          p.alive = true;
          p.hp = STARTING_HP;
          p.respawnAt = 0;
          changed = true;
        }
      }
    }
    if (changed) pushRoom(room);

    // Positions.
    if (room.players.size > 1) {
      const snapshot = {};
      for (const p of room.players.values()) {
        snapshot[p.id] = {
          x: p.x, y: p.y, z: p.z, yaw: p.yaw, anim: p.anim,
          hp: p.hp, alive: p.alive, name: p.name, slot: p.slot ?? 0,
        };
      }
      for (const p of room.players.values()) {
        send(p.ws, MSG.SNAPSHOT, {
          players: snapshot,
          serverTime: t,
          roundStartedAt: room.roundStartedAt,
          roundTime: ROUND_TIME,
        });
      }
    }

    // A duel that runs out of time is a draw — better than an endless stalemate
    // between two defensive players.
    if (room.roundStartedAt && !room.roundOver && t - room.roundStartedAt > ROUND_TIME) {
      endRound(room, null, 'time');
    }
  }
}, 1000 / 15).unref?.();

http.listen(PORT, HOST, () => {
  const shown = HOST === '0.0.0.0' ? 'localhost' : HOST;
  console.log(`\n  MAGE ARENA rooms on http://${shown}:${PORT}`);
  console.log(`  On your network, share http://<your-lan-ip>:${PORT}\n`);
});
