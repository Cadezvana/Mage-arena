/**
 * MAGE ARENA — multiplayer wire protocol.
 *
 * Pure data and pure functions, imported by both the browser client and the
 * Node room server. Keeping it here means the two can never disagree about a
 * message name or a field, and it means the protocol can be unit-tested without
 * a socket, a browser or a game.
 *
 * ## Why a server and not peer-to-peer
 *
 * A duel needs a single authority for health. If each client decides whether it
 * hit the other, both players "win" on a slow connection. The room server is
 * therefore the referee: it owns each player's health, accepts a *hit claim*
 * from whoever fired, checks it against that player's remaining cooldown, and
 * broadcasts the result. The clients are wrong-but-honest renderers of what the
 * server says.
 *
 * ## What is trusted
 *
 * Nothing a client sends is trusted to be in date. The server stamps positions
 * with its own clock and refuses hits that arrive faster than the spell allows.
 * This is not anti-cheat for a friendly LAN game — it is there so one dropped
 * packet cannot produce two hits, and so a laggy client cannot burst five.
 *
 * ## NOTE on casts
 *
 * A cast is not authoritative: it is a *hint*. The server relays it so the
 * shooter's spell appears on the other screen at the moment it was fired, but
 * whether it hurt anybody is decided by a separate HIT claim. That split is what
 * lets the client render a spell the instant the button is pressed, with no
 * round-trip in the way, while health still lives on the server.
 */

export const PROTOCOL_VERSION = 1;

/** Message types, as sent over the wire. */
export const MSG = {
  // client → server
  HELLO: 'hello',
  CREATE: 'create',
  JOIN: 'join',
  PUBLIC: 'public', // "put me in the one open arena" — no code, no host
  LEAVE: 'leave',
  STATE: 'state', // position + facing, ~15/s
  CAST: 'cast', // "I fired this, draw it" — see NOTE on casts
  HIT: 'hit', // "my spell reached player X"
  READY: 'ready',
  PING: 'ping',
  CHAT: 'chat', // a message, or a /command parsed server-side
  ADMIN: 'admin', // "I claim to be the admin" — the server verifies the name

  // server → client
  WELCOME: 'welcome',
  ROOM: 'room', // room snapshot: id, host, members
  SNAPSHOT: 'snapshot', // everyone else's position, ~15/s
  DAMAGE: 'damage', // authoritative damage to you
  KILL: 'kill',
  ROUND: 'round', // round state machine
  ERROR: 'error',
  PONG: 'pong',
  MESSAGE: 'message', // chat line, broadcast to the room
  KICKED: 'kicked', // you were removed, and why
  PEER_LEFT: 'peerleft',
};

/** How fast the client streams its own position. 15 Hz is plenty at 7 m/s. */
export const STATE_HZ = 15;
/** How fast the server re-broadcasts the room's positions. */
export const SNAPSHOT_HZ = 15;

/** Arena limits, mirrored from the game so the server can reject nonsense. */
export const ARENA_LIMIT = 120;
export const MAX_SPEED = 40; // units/second — a teleporting client gets clamped

/**
 * Spawn slots.
 *
 * Both clients used to place their own mage at a single hard-coded point, which
 * meant two players began a duel standing inside each other: neither could hit
 * the other, because the crosshair test could not tell two bodies at the same
 * coordinates apart. The server now hands out slots and each client puts *itself*
 * on its own, so the two start apart without anyone needing to agree on a rule.
 */
export const SPAWN_RADIUS = 14.5;

export function spawnPoint(slot, count = 2) {
  const n = Math.max(2, count);
  // Slot 0 starts on the south side, so the host is always the one looking down
  // the arena's long axis.
  const a = Math.PI / 2 + (slot / n) * Math.PI * 2;
  /*
   * Face the middle.
   *
   * The camera looks down -Z at yaw 0 and `forward = (-sin yaw, -cos yaw)`, so
   * the yaw that faces a direction (dx, dz) is atan2(-dx, -dz). Aiming at the
   * centre from a point on the ring means facing (-cos a, -sin a).
   *
   * The first version used `a + PI`, which is the *outward* direction: both
   * mages opened every duel looking at the hedge with the other behind them.
   */
  return {
    x: Math.cos(a) * SPAWN_RADIUS,
    z: Math.sin(a) * SPAWN_RADIUS,
    yaw: Math.atan2(Math.cos(a), Math.sin(a)),
  };
}

/** Rounds. */
export const ROUND_TIME = 180; // seconds before the round is a draw
export const RESPAWN_DELAY = 2.5;
export const STARTING_HP = 220;

/**
 * Seconds of preparation before the fighting starts.
 *
 * The prep phase exists so that a round does not open with two mages already
 * mid-cast. Ten seconds is long enough to pick a spell, read its chant and get
 * your bearings, and short enough that nobody gets bored waiting.
 *
 * It is *not* enforced only by the client: the server refuses casts and hits
 * until the clock has run out, so a modified client cannot start the fight
 * early. See `prepEndsAt` on the round message.
 */
export const PREP_TIME = 10;

/**
 * Astral Fragment payouts.
 *
 * Fragments are the cosmetic currency, so these numbers are the pace of the
 * unlock economy. A kill is worth 40 and a round win 240 — a win is therefore
 * worth six kills, which is the right ratio for a round that is only ever won
 * by the last mage standing.
 */
export const FRAGMENTS_PER_KILL = 40;
export const FRAGMENTS_PER_WIN = 240;

/**
 * Fragments for reaching character level `n`.
 *
 * 50 + 10n: level 1 pays 60, level 10 pays 150, level 30 pays 350. Deliberately
 * linear with a floor, because the XP curve (`levelTotalCost`) already grows
 * super-linearly — a compounding reward on a compounding curve would make the
 * last levels worth more than the rest of the game put together.
 */
export function fragmentsForLevel(n) {
  const level = Math.max(0, Math.floor(Number(n) || 0));
  return 50 + 10 * level;
}

/** Room codes are short and unambiguous to read aloud. */
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // no I, O, 0, 1

export function makeRoomCode(random = Math.random) {
  let out = '';
  for (let i = 0; i < 5; i++) {
    out += CODE_ALPHABET[Math.floor(random() * CODE_ALPHABET.length)];
  }
  return out;
}

/** Does this look like a room code at all? */
export function isRoomCode(s) {
  return typeof s === 'string' && /^[A-Z2-9]{5}$/.test(s) && !/[IO01]/.test(s);
}

/**
 * Clean up a name into something safe to draw.
 *
 * Names are rendered into the HUD and into floating labels, so this strips
 * control characters and punctuation that could be used to fake a UI element,
 * and clamps the length. Emoji are deliberately kept — people type them.
 */
/** One name length everywhere: accounts, chat commands and the wire. */
export const MAX_NAME_LENGTH = 24;

export function sanitizeName(raw, fallback = 'Mage') {
  if (typeof raw !== 'string') return fallback;
  const stripped = raw
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u001f\u007f]/g, '')
    .replace(/[<>{}[\]\\|]/g, '')
    .trim();
  return stripped || fallback;
}

/**
 * Validate and clamp an incoming state message.
 *
 * @returns {{x,y,z,yaw,anim,hp} | null} a clean state, or null if unusable
 */
export function sanitizeState(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const num = (v, lo, hi, fallback) => {
    const n = Number(v);
    if (!Number.isFinite(n)) return fallback;
    return Math.min(hi, Math.max(lo, n));
  };
  const x = num(raw.x, -ARENA_LIMIT, ARENA_LIMIT, null);
  const z = num(raw.z, -ARENA_LIMIT, ARENA_LIMIT, null);
  if (x === null || z === null) return null;
  return {
    x,
    y: num(raw.y, -10, 40, 0),
    z,
    yaw: num(raw.yaw, -Math.PI * 4, Math.PI * 4, 0),
    // Which pose to draw: idle, walk, cast, dead. Free-form strings are not
    // allowed into the renderer.
    anim: ['idle', 'walk', 'cast', 'dead'].includes(raw.anim) ? raw.anim : 'idle',
    hp: num(raw.hp, 0, STARTING_HP, STARTING_HP),
  };
}

/**
 * Is a claimed hit allowed, given when this attacker last landed one?
 *
 * The window is deliberately generous relative to the fastest spell in the
 * basic kit (0.7 s cooldown): a client that is 200 ms out of date is not a
 * cheater, and a duel against a laggy opponent that refuses all hits is worse
 * than one that occasionally allows a fast one.
 */
export function hitAllowed(lastHitAt, now, minGap = 0.35) {
  if (!Number.isFinite(lastHitAt)) return true;
  return now - lastHitAt >= minGap;
}
