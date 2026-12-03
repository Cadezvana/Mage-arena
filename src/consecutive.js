/**
 * MAGE ARENA — the *consecutive* chant.
 *
 * Saying "consecutive" in a chant commits the mage to three casts instead of
 * one: the spell fires where they aimed it, and then again to the left and to
 * the right a second apart, each at partial power. It costs extra mana up front
 * for the two echoes.
 *
 * Everything about it is arithmetic, so it lives here rather than inside the
 * cast path: what the word costs, what the echoes are worth, and where they go.
 * The cast path then only has to schedule three shots on a clock.
 *
 * Three rules, and the reasons they are the numbers they are:
 *
 *   - **20 extra mana, charged once.** The echoes are not free spells; they are
 *     the same cast thrown again, so the price should be in the same league as
 *     the cast rather than a separate cast's worth. Twenty is also what a mage
 *     can afford next to an ordinary spell, which is what makes the choice real
 *     rather than theoretical.
 *   - **65% power each.** Two echoes at full power would be a 230% damage
 *     increase for 20 mana, which is not a decision, it is a tax on not saying
 *     the word. At 65% the pair is worth 130% — a real gain, priced honestly.
 *   - **One second apart.** Long enough that the echoes read as follow-ups and
 *     can catch someone who has stepped out of the first shot; short enough that
 *     all three are still the same exchange.
 */

/** Extra mana the word costs, charged once on top of the spell. */
export const CONSECUTIVE_COST = 20;

/** Fraction of the cast's power each echo carries. */
export const CONSECUTIVE_POWER = 0.65;

/** Seconds between the main cast and each echo. */
export const CONSECUTIVE_INTERVAL = 1;

/** How many echoes follow the cast. Left and right: two. */
export const CONSECUTIVE_ECHOES = 2;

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
 * The full shape of a consecutive cast, from the base numbers.
 *
 * `power` and `manaCost` are the *resolved* figures for the main cast — after
 * passives, buffs and the zone the mage is standing in — because the echoes are
 * the same spell and should inherit whatever shaped it.
 *
 * @param {{ power: number, manaCost: number, element?: string }} base
 * @returns {{
 *   cost: number, totalCost: number, interval: number,
 *   echoes: Array<{ index: number, side: -1 | 0 | 1, power: number, delay: number }>
 * }}
 */
export function consecutivePlan({ power, manaCost } = {}) {
  const basePower = Number(power) > 0 ? Number(power) : 1;
  const baseCost = Number(manaCost) > 0 ? Number(manaCost) : 0;

  /*
   * The two echoes, in firing order: one second to the left, two to the right.
   *
   * Alternating rather than both at once, and left-then-right rather than both
   * together, so the volley reads as a sequence a player can follow and an
   * opponent can dodge — a simultaneous pair would just be a bigger spell.
   */
  const echoes = [
    { index: 1, side: -1, power: basePower * CONSECUTIVE_POWER, delay: CONSECUTIVE_INTERVAL },
    { index: 2, side: 1, power: basePower * CONSECUTIVE_POWER, delay: CONSECUTIVE_INTERVAL * 2 },
  ].slice(0, CONSECUTIVE_ECHOES);

  return {
    cost: CONSECUTIVE_COST,
    totalCost: baseCost + CONSECUTIVE_COST,
    interval: CONSECUTIVE_INTERVAL,
    echoes,
  };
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
