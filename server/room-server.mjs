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
  MAX_NAME_LENGTH,
  MSG,
  PROTOCOL_VERSION,
  STARTING_HP,
  ROUND_TIME,
  PREP_TIME,
  RESPAWN_DELAY,
  FRAGMENTS_PER_KILL,
  FRAGMENTS_PER_WIN,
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
 * The one public room.
 *
 * The game used to be code-based: someone hosted, read out a five-character
 * code, and everyone else typed it in. That is a LAN-party flow, and it made
 * "play with other people" a chore — most sessions had nobody to join because
 * nobody had started a room.
 *
 * Now there is exactly one arena, always open, joined by pressing Enter. The code
 * is a fixed string so it is stable across server restarts and shows up clearly
 * in the lobby UI.
 */
const PUBLIC_ROOM_CODE = 'ARENA';
const PUBLIC_ROOM_NAME = 'The Arena';
const MAX_PLAYERS = 8;

/**
 * Seconds between "enough mages are in the room" and the prep phase starting.
 *
 * Long enough that a joiner sees the arena before it changes under them, short
 * enough that nobody sits waiting and wonders whether the game is broken.
 */
const AUTO_START_DELAY = 3;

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
    /*
     * `slot` falls back to the player's position in the list, not to 0.
     *
     * Before the first round every player has no slot, and defaulting them all
     * to 0 told every client it owned the same spawn — the exact "two mages in
     * one body" condition the slot system exists to prevent. `startRound`
     * assigns slots by this same insertion order, so the index is not a guess:
     * it is the slot the player is about to be given.
     */
    members: [...room.players.values()].map((p, i) => ({
      id: p.id,
      name: p.name,
      hp: p.hp,
      alive: p.alive,
      ready: p.ready,
      slot: p.slot ?? i,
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

/**
 * The public room, created on first use and kept alive forever.
 *
 * A normal room is deleted when its last player leaves, which is right for a
 * private duel and wrong for a lobby: the arena would vanish under anyone
 * sitting on the title screen waiting for people to arrive. This one is never
 * reaped — see `leaveRoom`.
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
      roundStartedAt: 0,
      roundOver: false,
      createdAt: now(),
    };
    rooms.set(PUBLIC_ROOM_CODE, room);
  }
  return room;
}

/** Put a connection into the public arena, creating its player record. */
function enterPublicRoom(ws, name) {
  const room = publicRoom();
  if (room.players.size >= MAX_PLAYERS) {
    return { error: `The arena is full (${MAX_PLAYERS} mages).` };
  }
  const player = makePlayer(ws, name);
  room.players.set(player.id, player);
  if (!room.hostId) room.hostId = player.id;
  ws.roomId = room.id;
  ws.playerId = player.id;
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
    // The public arena outlives its players; a private duel does not.
    if (!room.public) rooms.delete(room.id);
    /*
     * The arena outlives its players, but the *round* must not.
     *
     * A round is only startable while `roundStartedAt` is zero, and a round that
     * ended without a winner — everybody walked away, or the last two never
     * landed a blow — leaves it set forever. The public room never gets deleted,
     * so that one abandoned round wedged the arena permanently: every later
     * player joined a room where the ready button could never start anything.
     *
     * Resetting on empty is the only place that can be guaranteed to run, since
     * whoever left is by definition not around to finish the round.
     */
    room.roundStartedAt = 0;
    room.prepEndsAt = 0;
    room.autoStartAt = 0;
    room.roundOver = false;
    pushRoom(room);
    ws.roomId = null;
    ws.playerId = null;
    return;
  }
  /*
   * A round cannot continue with one player in it.
   *
   * The surviving mage has won by default — there is nobody left to fight. This
   * used to be left to the damage path, which only runs when a blow lands, so a
   * round could sit in "fight" with a single player indefinitely.
   */
  if (room.roundStartedAt && !room.roundOver && room.players.size < 2) {
    endRound(room, room.players.keys().next().value, 'last mage standing');
  }
  // The host leaving hands the room to whoever is left rather than closing it.
  if (room.hostId === ws.playerId) {
    room.hostId = room.players.keys().next().value;
  }
  pushRoom(room);
  ws.roomId = null;
  ws.playerId = null;
}

/**
 * Start a round when the room is ready for one — on a short countdown.
 *
 * The countdown exists for a real reason: a second player joining must not be
 * dropped into a fight that began before their first frame rendered. `AUTO_START`
 * gives them a moment to spawn, and gives the round a clean, predictable start
 * that nobody has to organise.
 */
function maybeStartRound(room) {
  if (room.roundStartedAt || room.roundOver || room.prepEndsAt) return; // already running
  const players = [...room.players.values()];
  if (players.length < 2) {
    // Not enough mages. Cancel any countdown that was running for one who left.
    room.autoStartAt = 0;
    return;
  }
  if (!room.autoStartAt) {
    room.autoStartAt = now() + AUTO_START_DELAY;
    return;
  }
  if (now() >= room.autoStartAt) {
    room.autoStartAt = 0;
    startRound(room);
  }
}

/**
 * Begin the preparation phase.
 *
 * `roundStartedAt` is deliberately *not* set here. The round clock, the damage
 * window and the "is this player fighting" test all key off it, so setting it
 * at the start of prep would let a player be hit — and lose the round — before
 * the fight had begun. It is set by `startFight` when prep expires.
 *
 * `prepEndsAt` is what the clients count down, and it is on the server's clock
 * rather than a duration so a client cannot shorten its own wait.
 */
function startRound(room) {
  room.roundStartedAt = 0;
  room.roundOver = false;
  room.prepEndsAt = now() + PREP_TIME;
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
    phase: 'prep',
    prepEndsAt: room.prepEndsAt,
    prepTime: PREP_TIME,
    startedAt: 0,
    count: players.length,
  });
}

/**
 * Prep is over: the fight is live.
 *
 * Called from the room clock rather than a `setTimeout` so that it is cancelled
 * correctly when a room empties or the round is aborted mid-prep — a stray timer
 * would fire into a room that no longer exists.
 */
function startFight(room) {
  if (!room.prepEndsAt || room.roundOver) return;
  room.prepEndsAt = 0;
  room.roundStartedAt = now();
  // Anyone still dead from a previous round starts the fight on their feet.
  for (const p of room.players.values()) {
    if (!p.alive) {
      p.alive = true;
      p.hp = STARTING_HP;
      p.respawnAt = 0;
    }
  }
  pushRoom(room);
  broadcast(room, MSG.ROUND, {
    phase: 'fight',
    startedAt: room.roundStartedAt,
    count: room.players.size,
  });
}


function endRound(room, winnerId, reason) {
  if (room.roundOver) return;
  room.roundOver = true;
  // A round that ends during prep (a player leaving leaves one behind) must not
  // still have a pending fight start waiting to fire into the post-round lobby.
  room.prepEndsAt = 0;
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
    room.prepEndsAt = 0;
    room.autoStartAt = 0;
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
  ws.on('pong', () => {
    ws.isAlive = true;
  });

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
      if (typeof msg.name === 'string' && msg.name.trim().length > MAX_NAME_LENGTH) {
        send(ws, MSG.ERROR, { message: `Names are ${MAX_NAME_LENGTH} characters or fewer.` });
        return;
      }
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

    /*
     * Entering the arena: no code, no host, no readiness dance. The player is put
     * into the single public room, and the reply is the same WELCOME a code join
     * sends, so the client does not need two paths.
     */
    if (msg.t === MSG.PUBLIC) {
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
      maybeStartRound(joined.room);
      return;
    }

    if (msg.t === MSG.JOIN) {
      const code = String(msg.room || '').toUpperCase();
      if (!isRoomCode(code)) {
        send(ws, MSG.ERROR, { message: 'That is not a room code.' });
        return;
      }
      if (typeof msg.name === 'string' && msg.name.trim().length > MAX_NAME_LENGTH) {
        send(ws, MSG.ERROR, { message: `Names are ${MAX_NAME_LENGTH} characters or fewer.` });
        return;
      }
      leaveRoom(ws);
      const name = sanitizeName(msg.name);
      /*
       * A ban has to be checked *here*, on the way in, or it is only ever a kick:
       * the banned player reconnects and walks straight back into the room. This
       * is the difference between the two commands, and it is the whole reason
       * both exist.
       */
      const banned = bans.get(code);
      if (banned && banned.has(normaliseName(name))) {
        send(ws, MSG.ERROR, { message: 'You are banned from this room.' });
        return;
      }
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
      /*
       * `roundStartedAt` is 0 through the whole prep phase, so this one test
       * covers both "the round has not begun" and "the round is over". A client
       * that ignored the prep countdown and fired anyway gets its hit dropped
       * here rather than being trusted to behave.
       */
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
        /*
         * Kills pay in Astral Fragments, and the final kill pays twice.
         *
         * A last-standing win is by definition the kill that ended the round, so
         * the winner collects `FRAGMENTS_PER_KILL + FRAGMENTS_PER_WIN` — 280 for
         * a clean sweep. Paying the win bonus separately from the kill would be
         * wrong here: it would make a win *not* worth the 40 for the mage you
         * beat, and the announcement of two awards for one blow reads as a bug.
         *
         * The payout is announced in the KILL message rather than sent as a
         * private message, because every client needs it: the victim's HUD has to
         * show what the killing blow cost them, and the winner's has to show what
         * it earned. A ward that absorbed the hit never reaches this branch, so
         * fragments can never be paid for a kill that did not happen.
         */
        /*
         * "Remaining" means *standing*, not merely *connected*.
         *
         * This filtered on `p.id !== target.id`, which counted every player who
         * had already died this round. In a three-mage duel that meant the first
         * mage to fall never stopped counting: after the second kill there were
         * still two entries in the list, so `wins` came out false, the round
         * carried on with a single living player and no way to end — a stalemate
         * that could only be broken by someone leaving the room.
         *
         * Every player who has dropped out of the round is `alive === false`
         * (that is set for a death, and reset for everyone at the start of a
         * fight), so filtering on it is the honest reading of the rule.
         */
        const remaining = [...room.players.values()].filter((p) => p.alive);
        const wins = remaining.length === 1;
        const earnedByKiller = FRAGMENTS_PER_KILL + (wins ? FRAGMENTS_PER_WIN : 0);
        broadcast(room, MSG.KILL, {
          killer: player.id,
          killerName: player.name,
          victim: target.id,
          victimName: target.name,
          fragments: earnedByKiller,
          win: wins,
        });
        pushRoom(room);
        if (wins) endRound(room, remaining[0].id, 'last mage standing');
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
      /*
       * Ready is now a courtesy, not a gate.
       *
       * Rounds used to require every player in the room to press Ready before
       * anything happened. In a public arena that is a deadlock nobody can see:
       * a player joins, presses Enter the Arena, and waits forever because the
       * other mage never opens the lobby panel — where the Ready button lives
       * and is only rendered while the panel is open. With no round there was no
       * prep phase, no fight and no damage, which is exactly the report: "the
       * prep phase never happened and I couldn't damage the other player".
       *
       * `maybeStartRound` below is what actually starts rounds now, on a timer
       * and on join. This handler just records the flag the lobby panel shows.
       */
      player.ready = true;
      pushRoom(room);
      maybeStartRound(room);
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
    /*
     * Prep → fight.
     *
     * Checked before anything else in the tick so that the fight starts on the
     * frame the clock crosses, and so that the respawn and damage paths below
     * already see `roundStartedAt` set. A room that emptied mid-prep clears
     * `prepEndsAt` on leave, so this simply never fires for it.
     */
    if (room.prepEndsAt && !room.roundOver && t >= room.prepEndsAt) {
      startFight(room);
    }

    /*
     * Auto-start, evaluated every tick for every room.
     *
     * The arena is a place people are *in*, not a lobby they organise. Whenever
     * two mages are standing in a room with no round running, a new round counts
     * itself down and begins. That covers all three ways a room becomes ready:
     * someone joined, the previous round finished and reset, or a player who was
     * blocking the countdown left.
     *
     * Checked here rather than armed with a `setTimeout` so that a player leaving
     * mid-countdown cancels it cleanly — a stray timer would fire into a room that
     * no longer has two mages in it.
     */
    if (!room.roundStartedAt && !room.roundOver && room.players.size >= 2) {
      maybeStartRound(room);
    }

    /*
     * No respawns inside a round.
     *
     * The rule the round plays by is "until one mage is standing": a death is
     * final until the round is over. This used to resurrect players in a room of
     * three or more so the last two did not have to wait, which meant a skirmish
     * could never actually end — the mage who died came back and the round ran
     * until the draw timer. With the round now running to a single survivor, a
     * respawn would contradict the win condition outright.
     *
     * `respawnAt` is still cleared here so a stale timestamp cannot resurrect
     * someone the moment the next round starts.
     */
    let changed = false;
    for (const p of room.players.values()) {
      if (!p.alive && p.respawnAt && t >= p.respawnAt) {
        p.respawnAt = 0;
        changed = true;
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

    /*
     * There is no draw timer any more.
     *
     * The round is defined as running until one mage remains, so cutting it off
     * at ROUND_TIME and calling it a draw is the one outcome the rule forbids.
     * A stalemate is broken by the players, not the clock: the arena shrinks to
     * nothing to hide in, and the prep phase's spell selection is what makes an
     * aggressive opener available.
     *
     * `ROUND_TIME` is still exported and still sent in the snapshot as the
     * *display* clock, so the HUD keeps counting up from zero rather than the
     * layout changing shape.
     */
  }
}, 1000 / 15).unref?.();

http.listen(PORT, HOST, () => {
  const shown = HOST === '0.0.0.0' ? 'localhost' : HOST;
  console.log(`\n  MAGE ARENA rooms on http://${shown}:${PORT}`);
  console.log(`  On your network, share http://<your-lan-ip>:${PORT}\n`);
});
