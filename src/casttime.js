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

/**
 * Seconds of wind-up, by the tier of the spell being cast.
 *
 * The master-and-above figures were raised once the rituals landed: below master
 * the wind-up is a formality you barely notice, and from master up it is a
 * *scene* — circles opening on the floor, shafts of light, a ring closing in.
 * A two-second build with nothing happening in it is a stutter; a two-second
 * build with a ritual in it is a summoning. The lower tiers were left alone,
 * because a Fireball that takes a second to leave your hand is not more
 * impressive, just slower.
 */
export const CAST_TIME = {
  basic: 0.18,
  intermediate: 0.48,
  advanced: 0.95,
  master: 1.85,
  ultimate: 2.75,
  transformation: 2.4,
  ancient: 3.3,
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
 * The tier each chant name corresponds to on the *tree* ladder.
 *
 * `RITUAL_BY_TIER` in fieldfx.js speaks in tree tiers ("master", "ultimate") and
 * a chanted spell arrives with a chant tier ("Cataclysm"). This maps across so a
 * spell draws the same circles however it was reached — a Fireball that climbed
 * to Cataclysm has earned a master's ritual, and it would be wrong for the
 * ground to disagree with the cast time about how big the spell is.
 */
export const LADDER_TIER_OF = {
  Flicker: 'basic',
  Cantrip: 'basic',
  Rite: 'intermediate',
  'Greater Rite': 'advanced',
  'Grand Rite': 'advanced',
  Cataclysm: 'master',
  Worldbreaker: 'ultimate',
};

/**
 * Does this cast get the long wind-up treatment?
 *
 * Master and above. This is deliberately a *rank* question rather than a list of
 * names, so a new tier added above ultimate inherits the behaviour without
 * anyone remembering to add it here.
 */
export function isMajorCast(spell) {
  if (!spell) return false;
  const ladder = ['basic', 'intermediate', 'advanced', 'master', 'ultimate', 'transformation', 'ancient'];
  const raw = LADDER_TIER_OF[String(spell.tier || '').trim()] || String(spell.tier || '').trim().toLowerCase();
  const rank = ladder.indexOf(raw);
  return rank >= ladder.indexOf('master');
}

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
  /*
   * Three beats, not one ramp.
   *
   * A single smooth curve made every cast feel the same whatever its length —
   * the eye reads shape, not duration, so a 0.9s cast and a 3.75s cast looked
   * identical and only the clock differed. Splitting the build into a gather, a
   * shape and a release gives the long casts something to *do*:
   *
   *   gather (0.00–0.42)  the circle opens wide and dims — it is being drawn
   *   shape  (0.42–0.82)  it snaps inward, brightens, and begins to turn fast
   *   hold   (0.82–1.00)  everything stops accelerating and the frame trembles
   *
   * The last beat is the important one: holding the pose still at full charge is
   * what makes the release feel like a spring letting go instead of a curve
   * reaching its end.
   */
  const gather = Math.min(1, t / 0.42);
  const shape = Math.max(0, Math.min(1, (t - 0.42) / 0.4));
  const hold = Math.max(0, Math.min(1, (t - 0.82) / 0.18));
  return {
    eased,
    gather,
    shape,
    hold,
    // The circle opens out during the gather, then closes to an aperture.
    scale: 1.15 + gather * 0.32 - shape * 0.5 - hold * 0.02,
    glow: 0.18 + eased * 0.6 + hold * 0.22,
    spin: 0.3 + gather * 0.5 + shape * 2.4,
    // A shake that only becomes visible in the final fifth, so it reads as
    // strain rather than as instability — and it keeps growing while the pose
    // holds, which is what sells the last beat.
    shake: Math.max(0, (t - 0.8) / 0.2) * 0.05 + hold * 0.02,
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
 * unusually fast movement interrupts the wind-up. Normal walking does not:
 * turning a fight into "stand perfectly still" would make the whole arena a
 * turret duel, and the point of the zone spells is that position matters.
 *
 * @param {number} speed horizontal metres per second
 * @param {number} limit the speed above which the cast breaks
 */
export function movementBreaksCast(speed, limit) {
  return Number(speed) > Number(limit);
}
