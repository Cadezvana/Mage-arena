/**
 * MAGE ARENA — the *consecutive* chant.
 *
 * Saying "consecutive" in a chant commits the mage to a volley instead of a
 * single cast: the spell fires where they aimed it, and two smaller golden
 * sigils snap open on screen beside the main cast circle the moment the word
 * is spoken. They stay there for the whole volley and stream the same spell
 * out of themselves — one bolt every half-second-ish, alternating sigil, all
 * of them flying at the middle of the screen at half power. The word buys a
 * *storm*, not a pair of follow-ups. It costs extra mana up front.
 *
 * Everything about it is arithmetic, so it lives here rather than inside the
 * cast path: what the word costs, what each shot is worth, when the stream
 * fires, and what colour the sigils burn. The cast path and `circle.js` only
 * have to open the sigils and fire the schedule.
 *
 * Three rules, and the reasons they are the numbers they are:
 *
 *   - **20 extra mana, charged once.** The volley is not free spells; they are
 *     the same cast thrown again, so the price should be in the same league as
 *     the cast rather than a whole stream's worth. Twenty is also what a mage
 *     can afford next to an ordinary spell, which is what makes the choice
 *     real rather than theoretical.
 *   - **Half power per shot.** The shot that leaves the caster's own hand is
 *     the real cast; everything the sigils throw is an echo of it at half —
 *     many small honest bolts rather than one expensive one.
 *   - **A steady stream across a five-second window.** The word means
 *     *consecutive*: shots one after another, alternating sigil, so the fire
 *     never stops for the whole window. A hair of jitter on the first shot
 *     keeps two casts from syncing, but the rhythm itself is a promise the
 *     picture can keep.
 */

/** Extra mana the word costs, charged once on top of the spell. */
export const CONSECUTIVE_COST = 20;

/** Fraction of the cast's power each echo carries — half power. */
export const CONSECUTIVE_POWER = 0.5;

/** The whole volley plays out across this many seconds. */
export const CONSECUTIVE_WINDOW = 5;

/** Seconds between shots in the stream. */
export const CONSECUTIVE_CADENCE = 0.55;

/**
 * The golden identity of the word.
 *
 * Whatever the chant named, the sigils the word opens burn gold — the light
 * school's own palette — so "consecutive" reads as one thing from across the
 * arena no matter what it is carrying. The bolts keep the spell's element;
 * the *sigils* are the signature.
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
 * What the word costs, on top of the spell itself.
 *
 * `power` and `manaCost` are the *resolved* figures for the main cast — after
 * passives, buffs and the zone the mage is standing in — because the volley is
 * the same spell and should inherit whatever shaped it.
 *
 * @param {{ power: number, manaCost: number }} base
 * @returns {{ cost: number, totalCost: number }}
 */
export function consecutivePlan({ power, manaCost } = {}) {
  const baseCost = Number(manaCost) > 0 ? Number(manaCost) : 0;
  return {
    cost: CONSECUTIVE_COST,
    totalCost: baseCost + CONSECUTIVE_COST,
  };
}

/**
 * The volley schedule: one stream, two sigils, one five-second window.
 *
 * The first bolt leaves 0.45 s after the release (with a hair of jitter so two
 * casts never sync), then another every `CONSECUTIVE_CADENCE` seconds,
 * alternating left and right, until the window is up. That is a stream of
 * roughly nine bolts at half power — consecutive in the literal sense of the
 * word, and the last one always lands inside the window.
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