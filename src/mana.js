/**
 * MAGE ARENA — mana economy.
 *
 * Mana is the resource that makes a big spell a decision rather than a habit.
 * Everything about how fast it comes back and what a spell costs lives here as
 * plain arithmetic, so the rules can be proved by a test instead of watched in
 * a browser at 60fps.
 *
 * The two numbers that matter:
 *
 *   BASE_REGEN   how much mana returns per second while the mage is not
 *                locked out. This is the ceiling on sustained casting.
 *
 *   LOCKOUT      after an ultimate, regeneration stops entirely for this long.
 *                An ultimate is not just expensive, it is a commitment: for
 *                those seconds the mage has no way to answer with another one.
 */

/**
 * Mana returned per second under normal circumstances.
 *
 * Halved once more, from 7 to 3.5. The history above is the reason this is a
 * named export rather than a literal in the loop: the rate has now been asked
 * down at every step, and each halving is deliberate.
 */
export const BASE_REGEN = 3.5;

/**
 * The original rate, kept next to the current one.
 *
 * The rate has been asked down twice now: 14 → 10.5 → 7. Writing the history
 * here rather than leaving a bare `7` in a call site means the next person can
 * see that halving was deliberate both times, and roughly where the floor is.
 */
export const LEGACY_REGEN = 14;

/**
 * The cost every ultimate is set to.
 *
 * A flat number rather than a percentage of max, because the whole point is
 * that it is nearly the entire bar: a mage at full mana can cast one, and then
 * has to live on the remainder.
 */
export const ULTIMATE_COST = 99;

/**
 * Seconds of no regeneration after *any* spell is cast.
 *
 * Casting is a commitment even when the spell is cheap: for these seconds the
 * bar does not move at all. This is what makes a spell a decision about *when*
 * rather than only about what — a mage who spends their pool in a burst has to
 * live on the empty bar until it comes back.
 *
 * Applied on the frame the cast is committed (mana already spent), and it is
 * independent of the ultimates below, whose longer lockouts still win when they
 * overlap.
 */
export const CAST_SILENCE = 2;

/**
 * The base mana cap every mage starts with.
 *
 * The maximum itself is variable — buffs, passives, or mode rules may raise or
 * lower a mage's `maxMana` at runtime — while `BASE_MAX_MANA` is the resting
 * ceiling of 100 that a fresh pool is built from.
 */
export const BASE_MAX_MANA = 100;

/**
 * Resolve a variable mana cap from the base pool, a multiplier, and a flat
 * bonus. Floored at 1 so a degenerate modifier never produces a zero-width bar.
 *
 * @param {{ base?: number, scale?: number, bonus?: number }} [opts]
 * @returns {number}
 */
export function maxManaFor({ base = BASE_MAX_MANA, scale = 1, bonus = 0 } = {}) {
  const b = Number.isFinite(Number(base)) && Number(base) > 0 ? Number(base) : BASE_MAX_MANA;
  const s = Number.isFinite(Number(scale)) && Number(scale) > 0 ? Number(scale) : 1;
  const add = Number.isFinite(Number(bonus)) ? Number(bonus) : 0;
  return Math.max(1, Math.round(b * s + add));
}

/**
 * Mana depletion / overreach penalties when a mage spends their mana to 0 or
 * casts a spell past their mana capability:
 *
 *   - 0.75× movement speed for 4 seconds
 *   - Inability to cast for 3 seconds
 *   - 1.1× damage taken for 7 seconds
 *   - 0.8× vision range for 5 seconds
 */
export const MANA_DEPLETION_SPEED_SCALE = 0.75;
export const MANA_DEPLETION_SPEED_DURATION = 4;
export const MANA_DEPLETION_CAST_LOCK_DURATION = 3;
export const MANA_DEPLETION_DAMAGE_TAKEN = 1.1;
export const MANA_DEPLETION_DAMAGE_DURATION = 7;
export const MANA_DEPLETION_VISION_SCALE = 0.8;
export const MANA_DEPLETION_VISION_DURATION = 5;

/**
 * Spend mana for a cast and decide whether the cast triggers mana depletion.
 *
 * A mage who is not currently cast-locked may cast even when the spell drains
 * their pool to 0 or costs more than their current / maximum mana capability.
 * Doing so empties the bar to 0 and flags `exhausted: true`, which lands the
 * four staggered depletion debuffs (0.75× movement for 4s, inability to cast
 * for 3s, 1.1× damage taken for 7s, and 0.8× vision for 5s).
 *
 * @param {number} current
 * @param {number} cost
 * @param {{ max?: number, castLocked?: boolean }} [opts]
 * @returns {{ allowed: boolean, reason?: string, remaining: number, exhausted: boolean }}
 */
export function manaSpendStep(current, cost, { max = BASE_MAX_MANA, castLocked = false } = {}) {
  const cur = Math.max(0, Number(current) || 0);
  const cap = Math.max(1, Number(max) || BASE_MAX_MANA);
  const c = Number(cost);
  if (castLocked) {
    return { allowed: false, reason: 'cast-locked', remaining: cur, exhausted: false };
  }
  if (!Number.isFinite(c) || c < 0) {
    return { allowed: false, reason: 'invalid', remaining: cur, exhausted: false };
  }
  const exhausted = c >= cur || c > cap;
  const remaining = exhausted ? 0 : Math.max(0, cur - c);
  return { allowed: true, remaining, exhausted };
}

/**
 * Seconds of *no* regeneration after an ultimate is cast, by how many schools
 * went into it.
 *
 * A three-school great work costs the most mana *and* the longest silence: the
 * deeper the spell, the longer the mage is spent afterwards. That is what makes
 * reaching for a triple a decision rather than a bigger number.
 */
export const ULTIMATE_LOCKOUT = 4;

/** Lockout after an ultimate, keyed by the number of schools it draws on. */
export const LOCKOUT_BY_SCHOOLS = { 1: 2, 2: 3.5, 3: 4 };

/** The fixed cost of an ultimate, keyed by the number of schools it draws on. */
export const ULTIMATE_COST_BY_SCHOOLS = { 1: 60, 2: 80, 3: 95 };

/**
 * Mana cost and lockout for an ultimate, from its school count.
 *
 * Monoelement ultimates are the cheapest and recover fastest; a three-school
 * great work is nearly the whole bar and seals regeneration for four seconds.
 * Counts outside 1..3 clamp, because a spell with no school list at all is still
 * *some* ultimate and should not cost nothing.
 */
export function ultimateCosts(schoolCount) {
  const n = Math.min(3, Math.max(1, Math.round(Number(schoolCount) || 1)));
  return {
    cost: ULTIMATE_COST_BY_SCHOOLS[n],
    lockout: LOCKOUT_BY_SCHOOLS[n],
  };
}

/**
 * Clamp a spell's mana cost according to its tier.
 *
 * Ultimates are pinned to `ULTIMATE_COST` whatever the tree says, so the rule
 * lives in exactly one place. Everything else keeps its authored cost — those
 * numbers are hand-tuned per spell and were not the problem.
 *
 * @param {number} cost the cost the spell was authored with
 * @param {string} [tier] the spell's tier
 * @returns {number}
 */
export function manaCostFor(cost, tier, schoolCount = 1) {
  if (tier === 'ultimate') return ultimateCosts(schoolCount).cost;
  const n = Number(cost);
  if (!Number.isFinite(n) || n < 1) return 1;
  return Math.max(1, Math.round(n));
}

/**
 * The mana regeneration state machine, as a pure stepper.
 *
 * Kept independent of the HUD and of `requestAnimationFrame` because "no
 * regeneration for four seconds after an ultimate" is a rule about time, and
 * the only honest way to test a rule about time is to step it directly.
 *
 * `state` is `{ lockout }`, the seconds remaining before regeneration resumes.
 * Returns the mana to add this step.
 *
 * @param {{lockout: number}} state mutated in place
 * @param {number} dt seconds elapsed
 * Shielding pauses restoration without pausing the separate cast-lockout clock.
 * @param {{ rate?: number, max?: number, current?: number, shielding?: boolean }} [opts]
 * @returns {number} mana to restore
 */
export function manaRegenStep(state, dt, { rate = BASE_REGEN, max = Infinity, current = 0, shielding = false } = {}) {
  if (!(dt > 0)) return 0;
  /*
   * The lockout is consumed exactly, and whatever is left of the frame is paid.
   *
   * This used to return zero for the whole frame that ended a lockout, on the
   * reasoning that partial credit would make the lockout depend on frame rate.
   * It does — but that error is at most one frame, and the alternative is worse:
   * a mage who casts every couple of seconds (every cast now silences
   * regeneration for two) would spend most of the game in frames that "end a
   * lockout" and would never regenerate at all. Walking the remaining time
   * instead removes the frame-rate dependence entirely rather than papering over
   * it with a whole discarded frame.
   */
  if (state.lockout > 0) {
    if (dt < state.lockout) {
      state.lockout -= dt;
      return 0;
    }
    dt -= state.lockout;
    state.lockout = 0;
  }
  if (shielding) return 0;
  return Math.max(0, Math.min(rate * dt, max - current));
}

/**
 * Start the lockout, or extend one that is already running.
 *
 * Re-casting during a lockout is impossible anyway because the mana is gone,
 * but a spell that refunds or a future item could change that, and an ultimate
 * should never be able to *shorten* its own lockout by overlapping.
 */
export function beginLockout(state, seconds = ULTIMATE_LOCKOUT) {
  state.lockout = Math.max(state.lockout || 0, seconds);
  return state.lockout;
}

/** True when regeneration is currently stopped. */
export function isLockedOut(state) {
  return (state.lockout || 0) > 0;
}
