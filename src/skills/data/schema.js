/**
 * MAGE ARENA — ability schema helpers.
 *
 * Every ability in the codex is authored through one of the four constructors
 * below, so a node can never be missing a field the UI, the combat loop or the
 * generated design document expects.
 *
 * Stat key shorthand (all optional, defaulting to 0 / null):
 *   d    damage        r    range (m)      aoe  area radius (m)
 *   cd   cooldown (s)  m    mana cost      dur  duration (s)
 *   st   status effects string
 */

export const TIER_SEQ = ['basic', 'intermediate', 'advanced', 'master', 'ultimate'];

function stats(o = {}) {
  return {
    damage: o.d ?? 0,
    range: o.r ?? 0,
    cooldown: o.cd ?? 0,
    mana: o.m ?? 0,
    radius: o.aoe ?? 0,
    duration: o.dur ?? 0,
    status: o.st ?? null,
  };
}

/**
 * The content files pass passives as `{ passive: { damage: 1.05 } }` for
 * readability at the call site. Normalise that here so the runtime always sees
 * a flat multiplier map.
 */
function unwrapPassive(passive) {
  if (!passive) return null;
  if (passive.passive && typeof passive.passive === 'object') return passive.passive;
  return passive;
}

function node(id, name, type, desc, combat, s, extra) {
  return {
    id,
    name,
    type,
    desc,
    combat,
    effect: stats(s),
    upgrades: extra.up || null,
    passive: unwrapPassive(extra.passive),
    ...(extra.from ? { from: extra.from } : {}),
    ...(extra.pair ? { pair: extra.pair } : {}),
  };
}

/** Active ability. */
export function a(id, name, desc, combat, s, up) {
  return node(id, name, 'active', desc, combat, s, { up });
}

/** Passive ability. No cast, so damage / range / cooldown are N/A. */
export function p(id, name, desc, combat, passive, up) {
  return node(id, name, 'passive', desc, combat, {}, { up, passive });
}

/** Ultimate — same shape as an active, different cost and gating. */
export function u(id, name, desc, combat, s, up) {
  return node(id, name, 'ultimate', desc, combat, s, { up });
}

/**
 * Transformation — a sustained form with a passive payload.
 *
 * The last two arguments are accepted in either order: the content files pass
 * `(upgrades, passive)` and the schema historically documented `(passive, up)`.
 * Telling them apart by shape means a swapped call site cannot silently turn
 * upgrade ranks into stat multipliers.
 */
export function t(id, name, desc, combat, s, a, b) {
  const isUpgradeTable = (x) =>
    x && typeof x === 'object' && !Array.isArray(x) &&
    Object.keys(x).length > 0 &&
    Object.keys(x).every((k) => /^\d+$/.test(k) && typeof x[k] === 'string');

  let passive = null;
  let up = null;
  if (isUpgradeTable(a)) {
    up = a;
    passive = b || null;
  } else if (isUpgradeTable(b)) {
    passive = a || null;
    up = b;
  } else {
    passive = a || null;
    up = b || null;
  }
  return node(id, name, 'transformation', desc, combat, s, { up, passive });
}
