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
 * The hard requirement: a spell that costs more than this does not work at
 * all. It is not a payment problem — the pool could be full and the spell
 * still refuses — it is the rule itself: nothing in the kit may reach past
 * 130 mana, and the caster is told exactly that.
 */
export const MANA_REQUIREMENT = 130;

/**
 * The floor of the overuse band. A spell costing between this and
 * `MANA_REQUIREMENT` (both ends included) can be cast — at a price: the
 * caster lands *Mana Overuse* for ten seconds. See `OVERUSE_DURATION`.
 */
export const MANA_OVERUSE_FLOOR = 100;

/** How long the strain of one overuse cast lasts, in seconds. */
export const OVERUSE_DURATION = 10;

/**
 * The mana gate, as one pure function.
 *
 *   cost > 130            → 'blocked'  — refused, "Mana requirement not met"
 *   100 ≤ cost ≤ 130      → 'overuse'  — castable, lands the ten-second strain
 *   anything else         → 'ok'
 *
 * The cost handed in is the *charged* figure — after passives, the Shock tax
 * and the consecutive surcharge — because that is what the spell actually
 * takes from the bar. A non-finite cost is not a spell anybody can cast, and
 * it is treated as ordinary rather than refused here: the payment check
 * downstream already turns it into a refusal.
 *
 * @param {number} cost
 * @returns {'ok' | 'overuse' | 'blocked'}
 */
export function manaGateFor(cost) {
  const c = Number(cost);
  if (!Number.isFinite(c) || c < MANA_OVERUSE_FLOOR) return 'ok';
  if (c > MANA_REQUIREMENT) return 'blocked';
  return 'overuse';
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
 * @param {{ rate?: number, max?: number, current?: number }} [opts]
 * @returns {number} mana to restore
 */
export function manaRegenStep(state, dt, { rate = BASE_REGEN, max = Infinity, current = 0 } = {}) {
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
