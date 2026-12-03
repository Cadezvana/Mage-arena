/**
 * MAGE ARENA — the *consecutive* chant.
 *
 * Saying "consecutive" in a chant commits the mage to a volley instead of a
 * single cast: the spell fires where they aimed it, and two smaller sigils snap
 * open on screen beside the main cast circle the moment the word is spoken.
 * The sigils wear the main circle's own base colour; the *word* is what burns
 * gold — in the chant mirror as it is typed, and in the halo around the hero
 * circle. The sigils stay for the whole volley and stream the same spell out
 * of themselves — one bolt every 0.45 s, alternating sigil, all of them flying
 * at the middle of the screen at half power. The word buys a *storm*, not a
 * pair of follow-ups — a fast one, and a short one. It costs double the mana
 * up front.
 *
 * Everything about it is arithmetic, so it lives here rather than inside the
 * cast path: what the word costs, what each shot is worth, when the stream
 * fires, and what colour the sigils burn. The cast path and `circle.js` only
 * have to open the sigils and fire the schedule.
 *
 * The rules, and the reasons they are the numbers they are:
 *
 *   - **Double the mana, charged once.** The word buys a storm, and a storm is
 *     paid for: the whole chant costs twice the mana of the same chant without
 *     it. Charged up front, so a cast you cannot afford is refused before the
 *     wind-up rather than half-happening mid-stream.
 *   - **Half power per shot.** The shot that leaves the caster's own hand is
 *     the real cast; everything the sigils throw is an echo of it at half —
 *     many small honest bolts rather than one expensive one.
 *   - **A further 20% off every echo's damage.** The stream is dense — nine
 *     bolts across the window — and density is its own kind of power. The cut
 *     is what keeps each echo honest: a bolt lands at 40% of the real cast,
 *     so the storm is seven smaller truths rather than one spell in disguise.
 *   - **A fast stream across a three-and-a-half-second window.** The word
 *     means *consecutive*: shots one after another, alternating sigil, so the
 *     fire never stops — but the storm is short and sharp now, seven bolts in
 *     the time the old one spent on nine. A hair of jitter on the first shot
 *     keeps two casts from syncing, but the rhythm itself is a promise the
 *     picture can keep.
 */

/** Fraction of the cast's power each echo carries — half power. */
export const CONSECUTIVE_POWER = 0.5;

/** Extra cut to every echo's damage, on top of the power fraction. */
export const CONSECUTIVE_DAMAGE_SCALE = 0.8;

/** The whole volley plays out across this many seconds. */
export const CONSECUTIVE_WINDOW = 3.5;

/** Seconds between shots in the stream — faster than the old half-second. */
export const CONSECUTIVE_CADENCE = 0.45;

/**
 * The golden identity of the word.
 *
 * The gold is the *word's*, not the storm's: it is painted on "consecutive" in
 * the chant mirror the moment it is typed, and it is the halo that breathes
 * around the hero circle while the word is being written. The sigils the word
 * opens wear the main circle's base colour instead, and the bolts keep the
 * spell's element — so the word reads as gold from across the arena whatever
 * it is carrying, and everything it summons reads as *the caster's* magic.
 */
export const CONSECUTIVE_GLOW = { color: 0xffd166, accent: 0xfffbe8 };

/** The word that turns this on, and the spellings that count as the same word. */
export const CONSECUTIVE_WORD = 'consecutive';

/**
 * Words that are the same instruction to a player.
 *
 * Only the exact word is *required* to reach the feature — "consecutive" is what
 * the design asks for — but a chant that misses it by a plural would be a
 * miserable thing to refuse, and the analyser treats words by stem anyway.
 */
const ALIASES = new Set(['consecutive', 'consecutively']);

/**
 * Does this chant ask for consecutive casting?
 *
 * Case-insensitive and whole-word: "consecutive" matches, "inconsecutive" does
 * not, and neither does the word buried inside a longer one.
 *
 * @param {string} text
 * @returns {boolean}
 */
export function wantsConsecutive(text) {
  const words = String(text ?? '').toLowerCase().match(/[a-z]+/g);
  if (!words) return false;
  return words.some((w) => ALIASES.has(w));
}

/**
 * What the word costs: double the spell's own mana.
 *
 * `power` and `manaCost` are the *resolved* figures for the main cast — after
 * passives, buffs and the zone the mage is standing in — because the volley is
 * the same spell and should inherit whatever shaped it. The surcharge is the
 * spell's own price again, so `totalCost` is exactly twice the plain cast.
 *
 * @param {{ power: number, manaCost: number }} base
 * @returns {{ cost: number, totalCost: number }}
 */
export function consecutivePlan({ power, manaCost } = {}) {
  const baseCost = Number(manaCost) > 0 ? Number(manaCost) : 0;
  return {
    cost: baseCost,
    totalCost: baseCost * 2,
  };
}

/**
 * The volley schedule: one stream, two sigils, one three-and-a-half-second
 * window.
 *
 * The first bolt leaves 0.45 s after the release (with a hair of jitter so two
 * casts never sync), then another every `CONSECUTIVE_CADENCE` seconds,
 * alternating left and right, until the window is up. That is a stream of
 * seven bolts at half power — consecutive in the literal sense of the word —
 * and the last one always lands inside the window.
 *
 * @param {{ random?: () => number }} [opts]
 * @returns {Array<{ side: -1 | 1, delay: number }>} sorted by `delay`
 */
export function consecutiveVolley({ random = Math.random } = {}) {
  const shots = [];
  const first = 0.45 + (typeof random === 'function' ? random() * 0.1 : 0);
  let side = -1;
  for (let d = first; d <= CONSECUTIVE_WINDOW + 1e-9; d += CONSECUTIVE_CADENCE) {
    shots.push({ side, delay: Number(d.toFixed(3)) });
    side = -side;
  }
  return shots;
}