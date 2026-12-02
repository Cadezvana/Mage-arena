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

/** Mana returned per second under normal circumstances. */
export const BASE_REGEN = 7;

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

/** Seconds of *no* regeneration after an ultimate is cast. */
export const ULTIMATE_LOCKOUT = 4;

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
export function manaCostFor(cost, tier) {
  if (tier === 'ultimate') return ULTIMATE_COST;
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
 * @param {{ rate?: number, max?: number, current?: number }} [opts]
 * @returns {number} mana to restore
 */
export function manaRegenStep(state, dt, { rate = BASE_REGEN, max = Infinity, current = 0 } = {}) {
  if (!(dt > 0)) return 0;
  if (state.lockout > 0) {
    state.lockout = Math.max(0, state.lockout - dt);
    /*
     * The frame that *ends* the lockout returns nothing.
     *
     * Partially crediting it would make the lockout depend on the frame rate:
     * a 144Hz player would resume a few milliseconds earlier than a 30Hz one,
     * and "four seconds" would quietly mean "about four". Ending on a clean
     * boundary is worth one frame of mana.
     */
    return 0;
  }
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
