#!/usr/bin/env node
import { facesSource } from '../src/guard-direction.js';
import { takeFrame } from './traffic.mjs';
import { damageMultiplier } from '../src/shield.js';
import { clampArenaPosition } from '../src/arena-bounds.js';
import { createHonorStore, honorKey } from './honor-store.mjs';
/**
 * MAGE ARENA — LAN room server.
 *
 * A tiny authoritative server for **one shared arena**. It serves the built
 * game over HTTP and accepts WebSocket connections on the same port, so a
 * friend only needs one URL: `http://<your-ip>:8787`. Everyone who enters is
 * in the same arena, with server-authoritative elimination rounds.
 *
 *   npm run server          # build the game, then serve it
 *
 * Design notes:
 *
 *   - **The server is the referee.** It owns health. A client says "my
 *     projectile touched player X"; the server checks the claim against its own
 *     clock and rate limit, and broadcasts the result. No client ever decides
 *     that it hit something.
 *   - **Positions are relayed, not simulated.** For a LAN arena at 15 Hz there
 *     is no useful prediction to do: send where you are, draw everyone else
 *     where the server last saw them, and smooth in between on the client.
 *   - **Rounds are authoritative.** Two players start a ten-second prep;
 *     the last survivor wins, followed by a short intermission and a reset.
 *   - **Honor is server-owned.** Standings are stored on disk; the room and
 *     local account profiles remain ephemeral and name-based.
 */
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { extname, join, normalize, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from 'ws';
import {
  ARENA_LIMIT,
  MAX_ARENA_PLAYERS,
  MAX_NAME_LENGTH,
  MSG,
  PROTOCOL_VERSION,
  STARTING_HP,
  PREP_SECONDS,
  ROUND_END_SECONDS,
  spawnPoint,
  HIT_BURST,
  takeHitToken,
  FRAGMENTS_PER_KILL,
  sanitizeName,
  sanitizeState,
  OVERUSE_DAMAGE_TAKEN,
} from '../src/net/protocol.js';

const __dirname = fileURLToPath(new URL('.', import.meta.url));
const ROOT = resolve(__dirname, '..');
const DIST = join(ROOT, 'dist');

const PORT = Number(process.env.PORT || 8787);
const HOST = process.env.HOST || '0.0.0.0';
const honor = createHonorStore(process.env.HONOR_FILE || join(ROOT, 'data', 'honor.json'));

/**
 * The most a client may move in one second before the server assumes a warp.
 *
 * Set well above the game's own walking speed and buffed movement so an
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
  if ((req.url || '').split('?')[0] === '/api/honor') {
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      res.writeHead(405, { allow: 'GET, HEAD' }).end();
      return;
    }
    res.writeHead(200, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
    res.end(req.method === 'HEAD' ? undefined : JSON.stringify({ leaderboard: honor.leaderboard() }));
    return;
  }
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

/**
 * The name that owns admin powers.
 *
 * Verified on the server rather than trusted from the client: a `chat` frame
 * carrying "/ban" is only obeyed if the *connection* is joined under this name,
 * so editing the client cannot grant powers. It is a LAN game with no passwords,
 * so the honest claim this makes is "this name is the owner", not "this is
 * secure against a determined friend".
 */
/**
 * The one arena.
 *
 * The game used to be code-based: someone hosted, read out a five-character
 * code, and everyone else typed it in — and once inside, two mages were put in
 * a *round*: prep, fight, last mage standing, repeat. That was a tournament
 * bolted onto a place. There is no tournament any more: there is exactly one
 * arena, always open, joined by pressing Enter, and everyone in it is simply
 * fighting. The code is a fixed string so it is stable across restarts.
 */
const PUBLIC_ROOM_CODE = 'ARENA';
const PUBLIC_ROOM_NAME = 'The Arena';
const MAX_PLAYERS = MAX_ARENA_PLAYERS;

const ADMIN_NAME = 'monochromebutterfly';

/**
 * Bans, per room and surviving that room being emptied.
 *
 * Keyed by normalised name rather than by connection, because a banned player
 * can simply reconnect — banning the socket would be a kick with extra steps.
 */
const bans = new Map(); // roomCode -> Set(normalisedName)

const normaliseName = (name) => String(name || '').trim().toLowerCase();

function isAdmin(ws) {
  const room = rooms.get(ws.roomId);
  const player = room && room.players.get(ws.playerId);
  if (!player) return false;
  const name = normaliseName(player.name);
  // The name travels over the wire, where it is capped. Match the owner on the
  // full name or on any prefix of it that a shorter cap could have produced,
  // so a name-length change can never silently lock the owner out.
  return name === ADMIN_NAME || (name.length >= 12 && ADMIN_NAME.startsWith(name));
}

/** The one place a chat line is fanned out to a room. */
function roomMessage(room, payload) {
  broadcast(room, MSG.MESSAGE, payload);
}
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
    // The Mana Overuse strain, mirrored from the client's own pose stream.
    // False until the client says otherwise; the client is the only thing
    // that knows when its ten seconds are up.
    overuse: false,
    guarding: false,
    hp: STARTING_HP,
    alive: false,
    participating: false,
    slot: 0,
    roundStats: { damageDealt: 0, damageTaken: 0, hits: 0 },
    hitTokens: HIT_BURST,
    hitTokenAt: now(),
    joinedAt: now(),
    lastStateAt: 0,
  };
}

function send(ws, type, data = {}) {
  if (ws.readyState !== 1) return;
  ws.send(JSON.stringify({ t: type, ...data }));
}

function broadcast(room, type, data = {}, exceptId = null) {
  const frame = JSON.stringify({ t: type, ...data });
  for (const p of room.players.values()) {
    if (p.id !== exceptId && p.ws.readyState === 1) p.ws.send(frame);
  }
}

function roomSnapshot(room) {
  const leaderboard = honor.leaderboard();
  const champion = leaderboard[0];
  return {
    leaderboard,
    id: room.id,
    host: room.hostId,
    /*
     * `slot` falls back to the player's position in the list, not to 0.
     *
     * A player who has not been placed yet has no slot, and defaulting them all
     * to 0 told every client it owned the same spawn — the exact "two mages in
     * one body" condition the slot system exists to prevent.
     */
    members: [...room.players.values()].map((p, i) => ({
      id: p.id,
      name: p.name,
      hp: p.hp,
      alive: p.alive,
      participating: p.participating,
      slot: p.slot ?? i,
      kills: p.score.kills,
      wins: p.score.wins,
      honor: honor.get(p.name)?.honor || 0,
      title: champion && honorKey(champion.name) === honorKey(p.name) ? champion.title : null,
      roundStats: { ...p.roundStats },
    })),
    count: room.players.size,
    round: { ...room.round, serverTime: now() },
  };
}

function pushRoom(room) {
  const snap = roomSnapshot(room);
  for (const p of room.players.values()) {
    send(p.ws, MSG.ROOM, { ...snap, you: p.id });
  }
}

/**
 * The one arena, created on first use and kept alive forever.
 *
 * It is never reaped: anyone sitting on the title screen waiting for people to
 * arrive would otherwise watch the whole place vanish under them. There are no
 * other rooms — one shared space is the entire multiplayer design now.
 */
function publicRoom() {
  let room = rooms.get(PUBLIC_ROOM_CODE);
  if (!room) {
    room = {
      id: PUBLIC_ROOM_CODE,
      name: PUBLIC_ROOM_NAME,
      public: true,
      hostId: null,
      players: new Map(),
      scores: new Map(),
      round: { phase: 'waiting', number: 0, endsAt: null, winner: null },
      createdAt: now(),
    };
    rooms.set(PUBLIC_ROOM_CODE, room);
  }
  return room;
}

// Stable, evenly distributed spawn slots avoid overlap as players join prep.
const SLOT_ORDER = [0, 4, 2, 6, 1, 5, 3, 7];
function resetPlayer(player) {
  const spawn = spawnPoint(player.slot, MAX_PLAYERS);
  player.x = spawn.x; player.z = spawn.z; player.y = 0; player.yaw = spawn.yaw;
  player.hp = STARTING_HP; player.alive = true; player.participating = true;
  player.anim = 'idle'; player.guarding = false; player.overuse = false;
  player.pitch = 0; player.grounded = true; player.castElement = null; player.castMain = false; player.castVolley = false;
  player.roundStats = { damageDealt: 0, damageTaken: 0, hits: 0 };
  player.hitTokens = HIT_BURST; player.hitTokenAt = now(); player.lastStateAt = 0;
}
function beginPrep(room, t = now()) {
  if (room.players.size < 2) {
    room.round = { ...room.round, phase: 'waiting', endsAt: null, winner: null };
    for (const p of room.players.values()) { p.alive = false; p.participating = false; }
    return;
  }
  for (const p of room.players.values()) resetPlayer(p);
  room.round = { phase: 'prep', number: room.round.number + 1, endsAt: t + PREP_SECONDS, winner: null };
}
function finishRound(room, t = now()) {
  if (room.round.phase !== 'live') return;
  const alive = [...room.players.values()].filter((p) => p.participating && p.alive);
  if (alive.length > 1) return;
  const winner = alive[0] || null;
  if (winner) {
    winner.score.wins += 1;
    honor.award(winner.name, 'win');
  }
  room.round = { ...room.round, phase: 'finished', endsAt: t + ROUND_END_SECONDS,
    winner: winner ? { id: winner.id, name: winner.name } : null };
}

/** Put a connection into the public arena, creating its player record. */
function enterPublicRoom(ws, name) {
  const room = publicRoom();
  if (room.players.size >= MAX_PLAYERS) {
    return { error: `The arena is full (${MAX_PLAYERS} mages).` };
  }
  if ([...room.players.values()].some((p) => normaliseName(p.name) === normaliseName(name))) {
    return { error: 'That name is already in the arena.' };
  }
  const player = makePlayer(ws, name);
  const used = new Set([...room.players.values()].map((p) => p.slot));
  player.slot = SLOT_ORDER.find((slot) => !used.has(slot));
  const key = normaliseName(name);
  if (!room.scores.has(key)) room.scores.set(key, { kills: 0, wins: 0 });
  player.score = room.scores.get(key);
  room.players.set(player.id, player);
  if (room.round.phase === 'prep') resetPlayer(player);
  else if (room.round.phase === 'waiting' && room.players.size >= 2) beginPrep(room);
  if (!room.hostId) room.hostId = player.id;
  ws.roomId = room.id;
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

  // A departure may cancel prep or decide the live round.
  if (room.hostId === ws.playerId) {
    room.hostId = room.players.keys().next().value;
  }
  if (room.round.phase === 'live') finishRound(room);
  if ((room.round.phase === 'prep' && room.players.size < 2) || room.players.size === 0) {
    room.round = { ...room.round, phase: 'waiting', endsAt: null, winner: null };
    for (const p of room.players.values()) { p.alive = false; p.participating = false; }
  }
  pushRoom(room);
  ws.roomId = null;
  ws.playerId = null;
}

// ---------------------------------------------------------------------------
// WebSocket handling
// ---------------------------------------------------------------------------

// Normal game messages are tiny. Cap frames before JSON parsing to bound memory.
const wss = new WebSocketServer({ server: http, path: '/ws', maxPayload: 16 * 1024 });

/*
 * Heartbeat.
 *
 * A phone that sleeps, a laptop that loses Wi-Fi and a load balancer that drops
 * an idle connection all produce the same thing: a socket that looks open to the
 * server and is gone to the client. Without a heartbeat the server keeps the
 * ghost in the room, sends it snapshots, and counts it toward the round — so a
 * three-mage duel never reaches one survivor because one of the mages is a
 * corpse the server cannot see.
 *
 * Ping every connection on the usual interval and reap anything that missed the
 * previous round of pings. `isAlive` is a ws convention, not a protocol message:
 * the browser answers ping frames natively.
 */
const HEARTBEAT_MS = 30000;
setInterval(() => {
  for (const ws of wss.clients) {
    if (ws.isAlive === false) {
      try {
        ws.terminate();
      } catch {
        /* already gone */
      }
      continue;
    }
    ws.isAlive = false;
    try {
      ws.ping();
    } catch {
      /* a socket that cannot be pinged is reaped next tick */
    }
  }
}, HEARTBEAT_MS).unref?.();

wss.on('connection', (ws) => {
  ws.roomId = null;
  ws.playerId = null;
  ws.lastPingAt = 0;
  ws.isAlive = true;
  const traffic = {};
  ws.on('pong', () => {
    ws.isAlive = true;
  });

  send(ws, MSG.WELCOME, { version: PROTOCOL_VERSION, hp: STARTING_HP });

  ws.on('message', (raw) => {
    if (!takeFrame(traffic, now())) return;
    let msg;
    try {
      msg = JSON.parse(raw.toString());
    } catch {
      return; // a malformed frame is dropped, not fatal
    }
    if (!msg || typeof msg.t !== 'string') return;

    // Only ping is legal before joining; everything else needs a room.
    if (msg.t === MSG.PING) {
      if (typeof msg.at === 'number' && Number.isFinite(msg.at)) send(ws, MSG.PONG, { at: msg.at });
      return;
    }

    /*
     * Entering the arena: the one and only path in. No code, no host, no
     * readiness dance — the player is put into the single public arena, and the
     * fight is whatever they make of it from the moment they arrive.
     */
    if (msg.t === MSG.PUBLIC) {
      const existingRoom = rooms.get(ws.roomId);
      const existingPlayer = existingRoom?.players.get(ws.playerId);
      if (existingPlayer && normaliseName(existingPlayer.name) === normaliseName(sanitizeName(msg.name))) {
        pushRoom(existingRoom);
        return;
      }
      leaveRoom(ws);
      if (typeof msg.name === 'string' && msg.name.trim().length > MAX_NAME_LENGTH) {
        send(ws, MSG.ERROR, { message: `Names are ${MAX_NAME_LENGTH} characters or fewer.` });
        return;
      }
      const name = sanitizeName(msg.name);
      const banned = bans.get(PUBLIC_ROOM_CODE);
      if (banned && banned.has(normaliseName(name))) {
        send(ws, MSG.ERROR, { message: 'You are banned from the arena.' });
        return;
      }
      const joined = enterPublicRoom(ws, name);
      if (joined.error) {
        send(ws, MSG.ERROR, { message: joined.error });
        return;
      }
      send(ws, MSG.WELCOME, {
        version: PROTOCOL_VERSION,
        you: joined.player.id,
        room: joined.room.id,
        roomName: joined.room.name,
        public: true,
        hp: STARTING_HP,
      });
      pushRoom(joined.room);
      return;
    }

    const room = rooms.get(ws.roomId);
    const player = room && room.players.get(ws.playerId);
    if (!room || !player) return;

    if (msg.t === MSG.STATE) {
      const state = sanitizeState(msg);
      if (!state) return;
      const t = now();
      // Enforce the same radial boundary on server snapshots, even if a
      // client sends an out-of-bounds pose.
      Object.assign(state, clampArenaPosition(state.x, state.z));
      // Reject absurd teleports rather than clamping: a clamped client would
      // rubber-band, and a rejected one merely pauses where it was.
      const jump = Math.hypot(state.x - player.x, state.z - player.z);
      const dt = Math.max(1 / 240, t - player.lastStateAt);
      if (player.lastStateAt && jump / dt > MAX_SPEED_CLAMP) return;
      player.x = state.x;
      player.y = state.y;
      player.z = state.z;
      player.yaw = state.yaw;
      player.pitch = state.pitch;
      player.grounded = state.grounded;
      player.anim = state.anim;
      player.castElement = state.castElement;
      player.castMain = state.castMain;
      player.castVolley = state.castVolley;
      // The strain flag rides along with the pose: the client declares it,
      // the server mirrors it, and the HIT handler pays for it.
      player.overuse = state.overuse;
      player.guarding = state.guarding;
      player.lastStateAt = t;
      return;
    }

    if (msg.t === MSG.HIT) {
      const target = room.players.get(String(msg.target || ''));
      const t = now();
      if (room.round.phase !== 'live' || !target || target.id === player.id || !target.alive || !target.participating) return;
      if (!player.alive || !player.participating) return;
      // Allow legitimate bursts (beams, volleys and multiple targets) while
      // bounding sustained claim spam. Refill on the server's clock.
      if (!takeHitToken(player, t)) return;

      const claimed = Math.max(1, Math.min(400, Math.round(Number(msg.amount) || 18)));
      /*
       * Mana Overuse: a mage who has cast past the safe line takes 20% more
       * from everything for the ten seconds the strain lasts. The multiplier
       * is applied *here* — health lives only on this server — so the
       * victim's health and the DAMAGE message it receives always agree.
       * The flag is the victim's own declaration in its pose stream, and
       * trusting it is safe because it is strictly a cost to the sender.
       */
      const incoming = target.overuse
        ? Math.min(400, Math.round(claimed * OVERUSE_DAMAGE_TAKEN))
        : claimed;
      // Use the actual incoming path when supplied: the caster may have moved
      // behind the defender since firing. Older clients fall back to caster position.
      const dx = Number(msg.dx);
      const dz = Number(msg.dz);
      const length = Math.hypot(dx, dz);
      const source = Number.isFinite(length) && length > 1e-6
        ? { x: target.x - dx / length, z: target.z - dz / length }
        : player;
      const guarded = target.guarding && facesSource(target, target.yaw, source);
      const amount = Math.round(incoming * damageMultiplier(guarded));
      const blocked = incoming - amount;
      const before = target.hp;
      target.hp = Math.max(0, target.hp - amount);
      const dealt = before - target.hp;
      if (dealt > 0) { player.roundStats.damageDealt += dealt; player.roundStats.hits += 1; target.roundStats.damageTaken += dealt; }
      const element = typeof msg.element === 'string' ? msg.element.slice(0, 12) : null;
      send(player.ws, MSG.HIT_CONFIRMED, {
        target: target.id, targetName: target.name, amount: dealt,
        hp: target.hp, blocked, element,
      });
      send(target.ws, MSG.DAMAGE, {
        amount: dealt,
        from: player.id,
        fromName: player.name,
        hp: target.hp,
        blocked,
        element,
      });

      if (dealt > 0) broadcast(room, MSG.IMPACT, { target: target.id, hp: target.hp, element, blocked });

      if (target.hp <= 0 && target.alive) {
        target.alive = false;
        target.anim = 'dead';
        player.score.kills += 1;
        honor.award(player.name, 'kill');
        /*
         * Kills pay Astral Fragments separately from server-owned Honor.
         * The last surviving mage also earns Honor when the round finishes.
         *
         * The payout rides in the KILL broadcast rather than a private message
         * because every client needs it: the victim's HUD shows what the blow
         * cost them, the winner's shows what it earned.
         */
        broadcast(room, MSG.KILL, {
          killer: player.id,
          killerName: player.name,
          victim: target.id,
          victimName: target.name,
          fragments: FRAGMENTS_PER_KILL,
        });
        finishRound(room, t);
        pushRoom(room);
      }
      return;
    }

    if (msg.t === MSG.CAST) {
      if (!player.alive || !player.participating || !['prep', 'live'].includes(room.round.phase)) return;
      /*
       * Relayed, not simulated. The shooter already drew this spell locally;
       * this tells everyone else to draw it too, from the same origin and along
       * the same direction, so the arena looks like a place full of people
       * casting rather than one where bolts only exist on their own screen.
       *
       * No gate: there is no round to be "inside" any more. Casting is always
       * legal; whether anything it touches *hurts* is the HIT claim's business.
       */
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
        homingTarget: room.players.has(msg.homingTarget) && msg.homingTarget !== player.id ? msg.homingTarget : null,
        homingTurn: num(msg.homingTurn, 0, 12, 0),
        speed: msg.speed == null ? 34 : num(msg.speed, 1, 100, 34),
        range: msg.range == null ? null : num(msg.range, 1, 90, 30),
        radiusScale: num(msg.radiusScale, 0.1, 3, 1),
        zoneElements: Array.isArray(msg.zoneElements)
          ? [...new Set(msg.zoneElements.filter(el => ['fire', 'water', 'air', 'earth', 'light', 'dark'].includes(el)))].slice(0, 6) : null,
        zoneRank: msg.zoneRank == null ? 1 : num(msg.zoneRank, 1, 10, 1),
        abilityBolt: msg.abilityBolt === true && (msg.kind === 'bolt' || !msg.kind),
        x: num(msg.x, -ARENA_LIMIT, ARENA_LIMIT, 0),
        y: num(msg.y, -10, 120, 1.3),
        z: num(msg.z, -ARENA_LIMIT, ARENA_LIMIT, 0),
        dx: num(msg.dx, -1, 1, 0),
        dy: num(msg.dy, -1, 1, 0),
        dz: num(msg.dz, -1, 1, 1),
      }, player.id);
      return;
    }

    if (msg.t === MSG.LEAVE) {
      leaveRoom(ws);
    }

    /*
     * Chat, and the admin commands that travel through it.
     *
     * Ordinary text is broadcast to the room. A slash command from the admin is
     * acted on here and announced, because a kick that only happened on the
     * sender's screen is not a kick. Everyone else's slash commands are refused
     * visibly — silently ignoring them makes the feature look broken rather than
     * forbidden.
     */
    if (msg.t === MSG.CHAT) {
      const raw = typeof msg.text === 'string' ? msg.text.slice(0, 200) : '';
      const text = raw.trim();
      if (!text) return;

      const playerName = player.name;
      if (!text.startsWith('/')) {
        roomMessage(room, {
          kind: 'chat',
          from: playerName,
          id: player.id,
          text,
          at: now(),
        });
        return;
      }

      const [word, ...rest] = text.slice(1).split(/\s+/);
      const arg = rest.join(' ').trim().replace(/^@/, '');
      const command = word.toLowerCase();

      if (!isAdmin(ws)) {
        // The admin name is never revealed here: that would turn "you may not do
        // that" into "here is the name to impersonate".
        send(ws, MSG.MESSAGE, {
          kind: 'system',
          text: 'Only the arena owner can use commands.',
          at: now(),
        });
        return;
      }

      if (command === 'bans') {
        const list = [...(bans.get(room.id) || [])];
        send(ws, MSG.MESSAGE, {
          kind: 'system',
          text: list.length ? `Banned: ${list.join(', ')}` : 'Nobody is banned.',
          at: now(),
        });
        return;
      }

      if (command === 'unban') {
        const set = bans.get(room.id);
        const key = normaliseName(arg);
        if (!set || !set.has(key)) {
          send(ws, MSG.MESSAGE, { kind: 'system', text: `${arg || 'That name'} was not banned.`, at: now() });
          return;
        }
        set.delete(key);
        roomMessage(room, { kind: 'system', text: `${arg} may rejoin.`, at: now() });
        return;
      }

      if (command === 'kick' || command === 'ban') {
        const key = normaliseName(arg);
        if (!key) {
          send(ws, MSG.MESSAGE, { kind: 'system', text: `/${command} needs a name.`, at: now() });
          return;
        }
        // Find the connection by name, not by id, since that is what was typed.
        let victim = null;
        for (const candidate of room.players.values()) {
          if (normaliseName(candidate.name) === key) victim = candidate;
        }
        if (!victim) {
          send(ws, MSG.MESSAGE, { kind: 'system', text: `No one called "${arg}" is here.`, at: now() });
          return;
        }
        if (victim.id === player.id) {
          send(ws, MSG.MESSAGE, { kind: 'system', text: 'You cannot remove yourself.', at: now() });
          return;
        }
        if (command === 'ban') {
          if (!bans.has(room.id)) bans.set(room.id, new Set());
          bans.get(room.id).add(key);
        }
        // Tell them first, then close the socket: a kicked client that only sees
        // the socket die reports "connection lost", which is not what happened.
        const victimWs = [...wss.clients].find((c) => c.playerId === victim.id && c.roomId === room.id);
        if (victimWs) {
          send(victimWs, MSG.KICKED, {
            reason: command === 'ban'
              ? `Banned by the arena owner`
              : `Kicked by the arena owner`,
            by: playerName,
          });
          // Give the frame a moment to flush before the socket goes.
          setTimeout(() => {
            try {
              victimWs.close();
            } catch {
              /* already gone */
            }
          }, 60);
        }
        roomMessage(room, {
          kind: 'system',
          text: command === 'ban' ? `${victim.name} was banned.` : `${victim.name} was kicked.`,
          at: now(),
        });
        return;
      }

      send(ws, MSG.MESSAGE, {
        kind: 'system',
        text: `Unknown command: /${command}`,
        at: now(),
      });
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
    if (room.round.phase === 'prep' && t >= room.round.endsAt) {
      if ([...room.players.values()].filter((p) => p.participating && p.alive).length >= 2) {
        room.round = { ...room.round, phase: 'live', endsAt: null };
      } else {
        room.round = { ...room.round, phase: 'waiting', endsAt: null, winner: null };
      }
      pushRoom(room);
    } else if (room.round.phase === 'finished' && t >= room.round.endsAt) {
      beginPrep(room, t);
      pushRoom(room);
    }

    // Positions.
    if (room.players.size > 1) {
      const snapshot = {};
      for (const p of room.players.values()) {
        snapshot[p.id] = {
          x: p.x, y: p.y, z: p.z, yaw: p.yaw, pitch: p.pitch || 0, anim: p.anim,
          grounded: p.grounded !== false, guarding: p.guarding === true,
          castElement: p.castElement || null, castMain: p.castMain === true, castVolley: p.castVolley === true,
          hp: p.hp, alive: p.alive, name: p.name, slot: p.slot ?? 0,
        };
      }
      const frame = JSON.stringify({ t: MSG.SNAPSHOT, players: snapshot, serverTime: t });
      for (const p of room.players.values()) {
        if (p.ws.readyState === 1 && p.ws.bufferedAmount < 256 * 1024) p.ws.send(frame);
      }
    }
  }
}, 1000 / 15).unref?.();

http.listen(PORT, HOST, () => {
  const shown = HOST === '0.0.0.0' ? 'localhost' : HOST;
  console.log(`\n  MAGE ARENA — one shared arena on http://${shown}:${PORT}`);
  console.log(`  On your network, share http://<your-lan-ip>:${PORT}\n`);
});
