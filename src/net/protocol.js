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
 * A shared arena needs a single authority for health. If each client decides
 * whether it hit the other, both players "win" on a slow connection. The room
 * server is therefore the referee: it owns each player's health, accepts a *hit
 * claim* from whoever fired — a claim its own simulation only makes when a
 * projectile physically touched a body — checks it against that player's
 * remaining cooldown, and broadcasts the result. The clients are
 * wrong-but-honest renderers of what the server says.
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

export const PROTOCOL_VERSION = 4;

/** Message types, as sent over the wire. */
export const MSG = {
  // client → server
  HELLO: 'hello',
  PUBLIC: 'public', // "put me in the one open arena" — no code, no host
  LEAVE: 'leave',
  STATE: 'state', // position + facing, ~15/s
  CAST: 'cast', // "I fired this, draw it" — see NOTE on casts
  HIT: 'hit', // "my projectile physically touched player X"
  PING: 'ping',
  CHAT: 'chat', // a message, or a /command parsed server-side
  ADMIN: 'admin', // "I claim to be the admin" — the server verifies the name

  // server → client
  WELCOME: 'welcome',
  ROOM: 'room', // room snapshot: id, host, members
  SNAPSHOT: 'snapshot', // everyone else's position, ~15/s
  DAMAGE: 'damage', // authoritative damage to you
  HIT_CONFIRMED: 'hit-confirmed',
  IMPACT: 'impact', // damage actually accepted by the server
  KILL: 'kill',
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
export const MAX_ARENA_PLAYERS = 8;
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

/** Server-controlled preparation and intermission lengths. */
export const RESPAWN_DELAY = 2.5; // retained for older clients
export const PREP_SECONDS = 10;
export const ROUND_END_SECONDS = 5;
export const STARTING_HP = 220;

/**
 * Mana Overuse: the price of casting past the safe line.
 *
 * A spell that costs between 100 and 130 mana can still be cast — but the
 * strain lands on the caster for ten seconds (slowed, half-blind, mana regen
 * cut in half), and it lands on the *receiving end* of every fight too: a
 * mage in overuse takes 20% more damage from everything, because their guard
 * is spent. The multiplier is applied by the server — the only place health
 * lives — from the flag the client mirrors in its pose stream.
 */
export const OVERUSE_DAMAGE_TAKEN = 1.2;

/**
 * Astral Fragment payouts.
 *
 * Fragments are the cosmetic currency, so these numbers are the pace of the
 * unlock economy. With no rounds there is no win bonus to pay — a kill is
 * simply worth 40, however many mages are in the arena.
 */
export const FRAGMENTS_PER_KILL = 40;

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
    y: num(raw.y, -10, 120, 0),
    z,
    yaw: num(raw.yaw, -Math.PI * 4, Math.PI * 4, 0),
    pitch: num(raw.pitch, -Math.PI / 2, Math.PI / 2, 0),
    // Which pose to draw: idle, walk, cast, dead. Free-form strings are not
    // allowed into the renderer.
    anim: ['idle', 'walk', 'cast', 'dead'].includes(raw.anim) ? raw.anim : 'idle',
    grounded: raw.grounded !== false,
    castElement: typeof raw.castElement === 'string' ? raw.castElement.slice(0, 12) : null,
    castMain: raw.castMain === true,
    castVolley: raw.castVolley === true,
    hp: num(raw.hp, 0, STARTING_HP, STARTING_HP),
    /*
     * The Mana Overuse flag: true while the caster is under the strain. It
     * is only ever a *cost* to the sender — the server trusts it as a nerf,
     * never as a buff — so a lying client can only hurt itself. Anything
     * that is not strictly `true` is false.
     */
    overuse: raw.overuse === true,
    guarding: raw.guarding === true,
  };
}

/** Rate-limit malicious hit floods without discarding normal simultaneous hits. */
export const HIT_BURST = 64;
export const HIT_REFILL_PER_SECOND = 32;
export function takeHitToken(bucket, now) {
  const elapsed = Math.max(0, now - bucket.hitTokenAt);
  bucket.hitTokens = Math.min(HIT_BURST, bucket.hitTokens + elapsed * HIT_REFILL_PER_SECOND);
  bucket.hitTokenAt = Math.max(bucket.hitTokenAt, now);
  if (bucket.hitTokens < 1) return false;
  bucket.hitTokens -= 1;
  return true;
}
