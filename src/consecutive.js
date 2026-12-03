/**
 * MAGE ARENA — the *consecutive* chant.
 *
 * Saying "consecutive" in a chant commits the mage to a volley instead of a
 * single cast: the spell fires where they aimed it, and two more magic circles
 * open on the ground to the caster's left and right. Each of those circles
 * fires three times over the next five seconds, at partial power and at
 * irregular intervals — the word now buys a *storm*, not a pair of follow-ups.
 * It costs extra mana up front for the volley.
 *
 * Everything about it is arithmetic, so it lives here rather than inside the
 * cast path: what the word costs, what each shot is worth, and when the six
 * shots go off. The cast path then only has to open the two circles and fire
 * the schedule.
 *
 * Three rules, and the reasons they are the numbers they are:
 *
 *   - **20 extra mana, charged once.** The volley is not free spells; they are
 *     the same cast thrown again, so the price should be in the same league as
 *     the cast rather than six casts' worth. Twenty is also what a mage can
 *     afford next to an ordinary spell, which is what makes the choice real
 *     rather than theoretical.
 *   - **65% power per shot.** The shot that leaves the caster's own hand is the
 *     real cast; everything the circles throw is an echo of it at the same
 *     honest discount it has always carried.
 *   - **Irregular intervals across a five-second window.** Fixed gaps read as a
 *     metronome and can be sidestepped on a count; a volley whose shots land
 *     0.9–2.2 seconds apart keeps pressure on a moving target for the whole
 *     window without ever feeling scripted.
 */

/** Extra mana the word costs, charged once on top of the spell. */
export const CONSECUTIVE_COST = 20;

/** Fraction of the cast's power each echo carries. */
export const CONSECUTIVE_POWER = 0.65;

/** How many shots each side circle throws. */
export const CONSECUTIVE_SHOTS = 3;

/** The whole volley plays out across this many seconds. */
export const CONSECUTIVE_WINDOW = 5;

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
 * The volley schedule: two circles, three shots each, one five-second window.
 *
 * The shots are generated with jitter so no two consecutive casts fire on the
 * same rhythm, and the gaps are compressed only if the natural spread would
 * overrun the window — the last shot always lands by five seconds.
 *
 * @param {{ random?: () => number }} [opts]
 * @returns {Array<{ side: -1 | 1, delay: number }>} sorted by `delay`
 */
export function consecutiveVolley({ random = Math.random } = {}) {
  const shots = [];
  for (const side of [-1, 1]) {
    // First shot 0.45–1.1 s in; the next two gaps vary between 0.85 and 2.3 s.
    const cuts = [0.45 + random() * 0.65];
    for (let i = 1; i < CONSECUTIVE_SHOTS; i++) {
      cuts.push(cuts[i - 1] + 0.85 + random() * 1.45);
    }
    const span = cuts[cuts.length - 1];
    const scale = span > CONSECUTIVE_WINDOW ? CONSECUTIVE_WINDOW / span : 1;
    for (const c of cuts) {
      shots.push({ side, delay: Number((c * scale).toFixed(3)) });
    }
  }
  shots.sort((a, b) => a.delay - b.delay);
  return shots;
}

/**
 * Where an echo is aimed, relative to the main shot's direction.
 *
 * The echoes fan out from the caster's aim rather than rotating around the
 * caster's body, so all three leave in roughly the direction the player was
 * looking — a side cast that swung 30 degrees behind the mage would miss
 * everything in front of them and read as a bug.
 *
 * `yaw` is the camera's yaw, in the game's convention: forward is
 * `(-sin yaw, -cos yaw)`.
 *
 * @param {number} yaw
 * @param {-1|1} side -1 for left, 1 for right
 * @param {number} [degrees] how far to fan out
 * @returns {{ x: number, z: number }} a unit direction
 */
export function echoDirection(yaw, side, degrees = 18) {
  const offset = ((side < 0 ? 1 : -1) * degrees * Math.PI) / 180;
  const a = yaw + offset;
  return { x: -Math.sin(a), z: -Math.cos(a) };
}
