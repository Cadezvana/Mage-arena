/**
 * MAGE ARENA — ANCIENT SPELLS
 *
 * The tier above the tree. A school teaches a ladder; a fusion combines two
 * schools; a great work combines three. An Ancient spell does not belong to a
 * school at all — it is recovered, and it takes *whatever* elements the chant
 * gives it. That is the whole idea, so it cannot be authored as a fire spell
 * with a special case bolted on. It is authored as a shape with its elements
 * left open, and the chant fills them in.
 *
 * There is exactly one Ancient spell so far: MANA ZONE.
 *
 * ---------------------------------------------------------------------------
 * MANA ZONE, as specified
 * ---------------------------------------------------------------------------
 *
 *   - element(s) chosen by a five-keyword, five-line chant
 *   - a large zone whose colour matches those elements
 *   - 30% less damage taken while you stand in it
 *   - 1.2x magic power while you stand in it
 *   - removes the need to chant full lines or keywords to get base power:
 *     inside the zone a bare spell name casts at full strength
 *   - a passive damage effect on enemies inside (a fire zone burns them)
 *   - every five seconds it grants an advanced-or-lower spell of its element
 *
 * The numbers below are that spec, written once so the rules, the renderer and
 * the tests all read the same constants.
 */

/**
 * How a zone's elements are chosen.
 *
 * Five keywords and five lines, and both are required — a player who writes four
 * lines gets a refusal that says so rather than a weaker zone, because a weaker
 * zone would be a silent lie about what the chant bought.
 */
export const MANA_ZONE_CHANT = {
  keywords: 5,
  lines: 5,
  // How many distinct elements the chant may open the zone with.
  maxElements: 3,
  /*
   * The bare minimum for the zone to exist at all is one element; the zone then
   * matches that element's colour. More elements make it larger and give it a
   * second or third passive, which is the reward for a broader chant rather than
   * a higher damage number.
   */
  minElements: 1,
};

/** The mechanical payload, in one place. */
export const MANA_ZONE = {
  /** Fraction of incoming damage removed while you stand inside. */
  damageReduction: 0.3,
  /** Multiplier on magic power while you stand inside. */
  powerScale: 1.2,
  /**
   * Inside the zone no line or keyword is needed to reach base power: a bare
   * spell name casts as though it had been written as a whole line.
   */
  bareNameIsFull: true,
  /** Seconds between granted spells. */
  grantInterval: 5,
  /** The highest tier the zone will hand you. */
  grantMaxTier: 'advanced',
  /** Where the granted spell goes: an auto-cast at a nearby enemy *and* a card. */
  autoCast: true,
  grantCard: true,
  /**
   * Passive damage, per element, per second. Deliberately a slow burn for fire
   * and a bigger single tick for earth: the number is not the identity, the shape
   * of the damage is.
   */
  passive: {
    fire: { dps: 9, status: 'burn', blurb: 'the floor is on fire' },
    water: { dps: 6, status: 'chill', blurb: 'the water pulls at their legs' },
    air: { dps: 5, status: 'blind', blurb: 'the wind will not let them see' },
    earth: { dps: 7, status: 'root', blurb: 'the ground will not let them move' },
    light: { dps: 8, status: 'sear', blurb: 'the light does not look away' },
    dark: { dps: 10, status: 'drain', blurb: 'the dark is eating them' },
    // A fusion of elements burns at the average of its parts, so a broader
    // chant is not automatically a stronger tick — it is a wider one.
  },

  /**
   * How the zone grows with the number of elements in the chant.
   *
   * Radii are 1.58x what they were — the square root of 2.5 — because the ask
   * was for the zone's *area* to be two and a half times bigger. Area goes as
   * the square of the radius, so multiplying the radius by 2.5 would have made
   * the zone six and a quarter times the area, not two and a half. Getting this
   * wrong is the difference between a bigger place and the whole arena.
   *
   * The old values were base 7 / +1.6 per element / max 12, which made a
   * three-element zone 10.2m across — smaller than the spread between two cover
   * pillars, so it read as a puddle. The new set makes the same zone 16.1m and
   * a six-element one 19m, which is a place you can stand in and move around
   * inside rather than a ring around your feet.
   */
  radius: { base: 11, perElement: 2.5, max: 19 },
  /** How long it stands. Long on purpose: it is a place, not a hit. */
  duration: 22,
  cooldown: 40,
  mana: 55,
};

// ---------------------------------------------------------------------------
// The node
// ---------------------------------------------------------------------------

/**
 * MANA ZONE, authored as an Ancient node.
 *
 * `elements: null` is the important field: this spell's schools are not decided
 * until it is cast. `element` is only what the tree draws it as when it is
 * sitting uncast on the map, because a circle must have *some* colour.
 */
export const MANA_ZONE_NODE = {
  id: 'ancient-mana-zone',
  name: 'Mana Zone',
  type: 'ultimate',
  tier: 'ancient',
  ancient: true,
  /*
   * The chant is the spell. No school owns it and no school's words satisfy it,
   * so the summon is a place you make rather than a thing you throw.
   */
  combat:
    'Raise a vast zone of raw mana keyed to the elements of the chant. Inside it: 30% less damage taken, 1.2x magic power, a bare spell name casts at full strength, enemies suffer the zone passive, and every 5s it grants an advanced-or-lower spell of those elements.',
  desc:
    'Five keywords, five lines. The zone takes the colour of what you named.',
  effect: {
    damage: 0,
    range: 0,
    cooldown: MANA_ZONE.cooldown,
    mana: MANA_ZONE.mana,
    radius: MANA_ZONE.radius.max,
    duration: MANA_ZONE.duration,
    status: 'zone · −30% damage taken · 1.2x power',
  },
  /*
   * A zone is not a buff and not a bolt: it is a standing place whose rules are
   * evaluated while you are inside it. `zone` marks it for the caster so the
   * combat loop can ask "am I in it?" without knowing what an Ancient is.
   */
  zone: true,
  elements: null,
  requires: [],
  upgrades: {
    2: 'Radius 7 → 9, passive damage +20%',
    3: 'Duration 22 → 28s',
    4: 'Granted spells may be master tier',
    5: 'Standing in the zone also restores mana',
  },
};

export default {
  id: 'ancients',
  nodes: [MANA_ZONE_NODE],
};
