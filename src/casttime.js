/**
 * MAGE ARENA — how long a spell takes to cast.
 *
 * The rule this file encodes:
 *
 *   A basic spell is thrown. An ultimate is a decision. Everything between
 *   scales, and the wind-up is the spell telling you what it is going to cost
 *   before it costs it.
 *
 * Before this, casting was instant at every tier: a Fireball and a Sunfall had
 * the same feel in the hand, and the only difference between a small spell and
 * a large one was the size of the number that appeared afterwards. A cast time
 * gives the big spells a *shape* in time — you commit, you cannot strafe freely
 * while it builds, and an enemy can see it coming.
 *
 * Kept as pure data and pure functions so the timings are printable, testable,
 * and cannot drift apart from the animation that is supposed to match them.
 */

/** Seconds of wind-up, by the tier of the spell being cast. */
export const CAST_TIME = {
  basic: 0.18,
  intermediate: 0.42,
  advanced: 0.78,
  master: 1.25,
  ultimate: 1.9,
  transformation: 1.6,
  ancient: 2.4,
};

/**
 * The named tiers the chant system uses.
 *
 * A chant produces a *tier name* ("Rite", "Cataclysm") rather than a tree tier,
 * and those names have to map onto the same ladder or a Fireball that reached
 * Cataclysm would still fire with a basic spell's timing.
 */
export const CHANT_TIER_CAST = {
  Flicker: CAST_TIME.basic,
  Cantrip: CAST_TIME.basic * 0.9,
  Rite: CAST_TIME.intermediate,
  'Greater Rite': CAST_TIME.advanced * 0.85,
  'Grand Rite': CAST_TIME.advanced,
  Cataclysm: CAST_TIME.master,
  Worldbreaker: CAST_TIME.ultimate,
};

/**
 * How long this cast should take.
 *
 * A tree ability uses its own tier. A chanted spell uses the tier its words
 * earned, because that is the thing that actually decided how hard it hits —
 * a spell reaching Cataclysm is a master-grade spell whatever its basic entry
 * says. Zone and self spells are deliberately quicker than a nuke of the same
 * tier: standing still for two seconds to put a pool on your own feet is a tax,
 * not a choice.
 *
 * @param {{tier?: string, kind?: string, delivery?: string}} spell
 * @returns {number} seconds
 */
export function castTimeFor(spell) {
  if (!spell) return CAST_TIME.basic;
  const tier = String(spell.tier || '').trim();
  if (CHANT_TIER_CAST[tier] !== undefined) return CHANT_TIER_CAST[tier];
  const key = tier.toLowerCase();
  const base = CAST_TIME[key] ?? CAST_TIME.basic;
  /*
   * Self and zone casts are shorter.
   *
   * The commitment of a cast time is worth paying for something you throw at
   * somebody; it is not worth paying to buff yourself or to put a place down.
   * 0.6 keeps them feeling deliberate without making the defensive option the
   * slowest thing on the bar.
   */
  const delivery = spell.delivery || spell.kind;
  if (delivery === 'self' || delivery === 'zone') return base * 0.6;
  return base;
}

/**
 * The shape of the wind-up at a given fraction of completion.
 *
 * Returns everything a renderer needs to draw a cast that is *building*:
 * how large the circle should be, how bright, how fast it should spin, and how
 * much the hand should tremble. All of it eases in rather than starting at
 * full, because a cast that is already maximal at zero has nowhere to go.
 *
 * @param {number} k completion, 0..1
 * @returns {{ eased: number, scale: number, glow: number, spin: number, shake: number }}
 */
export function castPose(k) {
  const t = Math.max(0, Math.min(1, Number(k) || 0));
  // Ease-in: the first half of a cast barely moves, the last half accelerates.
  // That is what makes the moment of release feel like a release.
  const eased = t * t * (3 - 2 * t);
  return {
    eased,
    // The circle closes in as the spell builds, like an aperture.
    scale: 1.35 - eased * 0.35,
    glow: 0.25 + eased * 0.75,
    spin: 0.4 + eased * 2.6,
    // A shake that only becomes visible in the final third, so it reads as
    // strain rather than as instability.
    shake: Math.max(0, (t - 0.66) / 0.34) * 0.045,
  };
}

/**
 * What the cast is doing right now, in words, for the HUD.
 *
 * A player holding a finger on the button deserves to know whether the spell is
 * coming or whether something ate the input, and "nothing happened" is the worst
 * possible answer.
 */
export function castStage(k) {
  const t = Math.max(0, Math.min(1, Number(k) || 0));
  if (t <= 0) return 'gathering';
  if (t < 0.5) return 'gathering';
  if (t < 0.85) return 'shaping';
  if (t < 1) return 'releasing';
  return 'cast';
}

/**
 * Does moving this fast break the cast?
 *
 * A cast time only means something if committing to it costs you something, so
 * a sprint interrupts the wind-up and the spell is lost. Walking does not:
 * turning a fight into "stand perfectly still" would make the whole arena a
 * turret duel, and the point of the zone spells is that position matters.
 *
 * @param {number} speed horizontal metres per second
 * @param {number} limit the speed above which the cast breaks
 */
export function sprintBreaksCast(speed, limit) {
  return Number(speed) > Number(limit);
}
