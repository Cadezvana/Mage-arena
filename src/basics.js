/**
 * MAGE ARENA — the five basic spells.
 *
 * These are the spells every mage knows from the first moment of the game, with
 * no skill point spent and no node bound. They are deliberately simple and
 * readable: one damage number, one mana cost, one cooldown. Everything the skill
 * tree unlocks sits on top of them rather than replacing them, so a brand-new
 * player always has a full kit that works.
 *
 * They are cast either by naming them in a chant ("I cast fireball") or by
 * pressing Q, E or R for the first three. Healing is the exception: it is a
 * self-buff, so it has no projectile and grants regeneration instead.
 */
import { ELEMENT_INFO } from './magic.js';
import { namedSpellIn } from './spellbook.js';

/**
 * `kind: 'bolt'` spells fly from the wand and detonate.
 * `kind: 'regen'` spells apply health over time and never leave the hand.
 */
export const BASIC_SPELLS = [
  {
    id: 'fireball',
    name: 'Fireball',
    element: 'fire',
    kind: 'bolt',
    // The words that summon it by name in a chant. "Firebolt" is the
    // joined form players type when they hear the name as one word; both
    // habits are first-class names, not tolerated misses.
    words: ['fireball', 'fire ball', 'firebolt', 'fire bolt'],
    damage: 34,
    mana: 8,
    cooldown: 1.1,
    speed: 34,
    power: 1.9,
    blurb: 'A sphere of flame that bursts where it lands.',
    detail: 'Reliable mid-range damage with a small splash. The default answer to everything.',
    status: 'burn',
  },
  {
    id: 'waterball',
    name: 'Water Ball',
    element: 'water',
    kind: 'bolt',
    words: ['waterball', 'water ball', 'water orb'],
    damage: 28,
    mana: 7,
    cooldown: 1.0,
    speed: 32,
    power: 1.8,
    blurb: 'A compact orb of pressurised water.',
    detail: 'Slightly cheaper than fire, with a wider splash that soaks a group.',
    status: 'soak',
  },
  {
    id: 'rockthrow',
    name: 'Rock Throw',
    element: 'earth',
    kind: 'bolt',
    words: ['rock throw', 'rockthrow', 'throw rock', 'stone throw'],
    damage: 42,
    mana: 10,
    cooldown: 1.6,
    speed: 27,
    power: 2.0,
    blurb: 'A heavy stone hurled hard enough to stagger.',
    detail: 'The heaviest and slowest of the bolts. Big single-target damage for a fair mana price.',
    status: 'stagger',
  },
  {
    id: 'windcutter',
    name: 'Wind Cutter',
    element: 'air',
    kind: 'bolt',
    words: ['wind cutter', 'windcutter', 'cutter', 'wind blade'],
    damage: 22,
    mana: 6,
    cooldown: 0.7,
    speed: 42,
    power: 1.7,
    blurb: 'A thin blade of compressed air, thrown flat and fast.',
    detail: 'A fast, wide blade that pierces enemies in its path. Each enemy is hit once; solid cover stops it.',
    status: 'bleed',
  },
  {
    id: 'heal',
    name: 'Heal',
    element: 'light',
    kind: 'regen',
    // The verb forms are the same instruction. "Heals" and "healed" are
    // what a player types when they are asking for the effect rather than
    // the name; "unhealed" still matches nothing because it is a longer
    // word that merely contains this one.
    words: ['heal', 'healing', 'heals', 'healed', 'mend', 'regenerate'],
    damage: 0,
    mana: 20,
    cooldown: 6,
    // 30 health spread evenly across the duration.
    healTotal: 30,
    healDuration: 5,
    power: 1.5,
    blurb: 'A slow warmth that knits the body shut over five seconds.',
    detail: 'Restores 30 health in even ticks. Interrupting it does not refund the mana, so cast it where you are safe.',
    status: 'regeneration 30 over 5s',
  },
];

/** Look up a basic spell by its id. */
export function basicById(id) {
  return BASIC_SPELLS.find((s) => s.id === id) || null;
}

/**
 * Pick the basic spell a chant is asking for by name, or null.
 *
 * Longer phrases win so "water ball" is not read as a stray "water" before
 * its own two-word name gets a chance. That ordering now lives inside the
 * spellbook matcher, which is why this delegates to it instead of keeping
 * its own exact-only scan.
 *
 * The old scan matched whole words exactly and nothing else, so a basic
 * spell was the only spell in the game that a single typo made uncastable:
 * "firebal", "watre ball" and "wind cuttr" all matched nothing while the
 * same slips on a tree name ("heavens gaet", "sancturay") were forgiven.
 * The five basics are the spells a new player types first, and the ones
 * they type most, so they are the worst place for that gap. Delegating
 * gives them the same transposition, vowel-slip and one-edit forgiveness
 * the tree already has, with the same guards — "wheel" still matches
 * nothing because it does not start the way "heal" does, and "fireballing"
 * still matches nothing because it is three edits away, not one.
 */
export function basicMatchForChant(text) {
  const raw = String(text || '');
  if (!raw.trim()) return null;
  const catalogue = BASIC_SPELLS.map((sp) => ({
    id: sp.id,
    name: sp.name,
    tier: 'basic',
    element: sp.element,
    aliases: sp.words.filter((w) => w !== sp.name.toLowerCase()),
  }));
  const found = namedSpellIn(raw, catalogue);
  return found ? { ...found, spell: basicById(found.spell.id) } : null;
}

export function basicForChant(text) {
  return basicMatchForChant(text)?.spell || null;
}

/**
 * A regeneration effect: `total` health paid out evenly across `duration`.
 *
 * Kept as pure state plus a stepper rather than inline in the game loop, so the
 * "30 health over 5 seconds" promise can be proved exactly in a unit test — and
 * so a long frame cannot accidentally pay out more or less than 30.
 */
export function createRegen(total, duration) {
  return { total, remaining: total, duration, elapsed: 0 };
}

/**
 * Advance a regeneration by `seconds`, returning the health to add.
 *
 * The budget is decremented as it is spent, so the sum over the whole effect is
 * exactly `total` even with uneven frames. Returns 0 once it has run dry.
 */
export function stepRegen(regen, seconds) {
  if (!regen || regen.remaining <= 0 || seconds <= 0) return 0;
  const perSecond = regen.duration > 0 ? regen.total / regen.duration : regen.total;
  const budget = Math.min(regen.remaining, perSecond * seconds);
  regen.remaining -= budget;
  regen.elapsed += seconds;
  return budget;
}

/** True once a regeneration has paid out everything it owes. */
export function regenDone(regen) {
  if (!regen) return true;
  return regen.remaining <= 0.0001 || regen.elapsed >= regen.duration;
}

/**
 * Turn a basic spell into the analysis shape the rest of the game expects.
 *
 * The spell system and HUD both speak `analysis`, so a basic spell is dressed
 * as one rather than teaching every caller about a second shape.
 */
export function basicAnalysis(spell, { damageMultiplier = 1, strength = null } = {}) {
  if (!spell) return null;
  const info = ELEMENT_INFO[spell.element] || ELEMENT_INFO.arcane;
  /*
   * A basic spell spoken bare is a half-strength spell; sung inside a line it is
   * whole, and a longer chant pushes it past that. `strength` is the chant-power
   * receipt for the words that named the spell, so the same rule that governs a
   * poetic chant governs a named one — the name is not a way round the wage.
   */
  const mul = strength ? strength.multiplier : 0.5;
  const damage = Math.round(spell.damage * damageMultiplier * mul);
  const healTotal = spell.healTotal ? Math.round(spell.healTotal * mul) : 0;
  return {
    basic: true,
    basicId: spell.id,
    kind: spell.kind,
    title: spell.name,
    element: spell.element,
    elementInfo: info,
    power: Math.round(spell.power * mul * 100) / 100,
    charge: 0.5,
    damage,
    tier: 'Cantrip',
    wordCount: 1,
    rhymePairs: 0,
    // The strength receipt, so the HUD can say why a fireball hit for 17.
    strength: mul,
    chantStrength: strength,
    misspelled: Boolean(strength?.misspelled),
    bare: !strength || strength.bare,
    healTotal,
    healDuration: spell.healDuration || 0,
    manaCost: spell.mana,
    cooldown: spell.cooldown,
  };
}
