/**
 * MAGE ARENA — the spellbook.
 *
 * The skill tree has always been able to *offer* two hundred and fifty
 * abilities, but binding one only ever changed a multiplier. This module closes
 * that gap: it turns an unlocked node into a spell the player can actually
 * chant, with the node's own damage, cost, cooldown and shape.
 *
 * Two jobs live here, and they are deliberately separable:
 *
 *   - **Recognising names.** A chant like "Let the wind cutter answer" has to be
 *     read as a request for that ability rather than as poetry, so every node
 *     gets a matcher built from its name plus a few synonyms.
 *   - **Shaping a cast.** A node's `combat` line describes what it does — "a wide
 *     cone", "a ground-targeted eruption", "a line of cutting air" — and that is
 *     what decides how the spell is drawn and how it hits. Reading the prose to
 *     pick a shape means the visuals can never drift from the description the
 *     player read in the tree.
 *
 * Nothing here mutates the tree. It is a read-only view of it plus some maths.
 */
import { ELEMENT_INFO } from './magic.js';
import { substanceOf } from './substance.js';

/** Every attribute the spell system knows how to draw. */
export const DELIVERY = {
  BOLT: 'bolt',
  SLASH: 'slash',
  CONE: 'cone',
  NOVA: 'nova',
  BEAM: 'beam',
  ZONE: 'zone',
  SPEAR: 'spear',
  CHAIN: 'chain',
  SELF: 'self',
};

/**
 * Words in an ability's name or description that imply each shape.
 *
 * Ordered: the first hit wins, because a "cutting beam of wind" is a beam and a
 * "beam that cuts" is a slash, but naming the noun the author used is a better
 * guess than inferring from a verb. These are matched against lowercased text.
 */
const SHAPE_RULES = [
  { delivery: DELIVERY.SLASH, words: ['slash', 'cutter', 'cut', 'lacerat', 'blade', 'scythe', 'sweep', 'carve', 'nightcut', 'cleave'] },
  { delivery: DELIVERY.BEAM, words: ['beam', 'ray', 'lance', 'pierc', 'laser', 'jet', 'focus'] },
  { delivery: DELIVERY.CHAIN, words: ['chain', 'cascade', 'arc', 'ricochet', 'fork', 'branch'] },
  { delivery: DELIVERY.CONE, words: ['cone', 'fan', 'wave', 'gust', 'breath', 'spray', 'shockwave', 'shout'] },
  {
    delivery: DELIVERY.NOVA,
    words: [
      'nova', 'burst', 'burst around', 'detonates around', 'everything in a',
      'explodes around', 'aura of', 'pulse', 'ring out', 'in a radius',
      'wide area', 'around you', 'sphere',
      // A ring that sweeps as it turns, and anything that lands on *you* first.
      'halo', 'rotating ring', 'large radius', 'nearby enemies',
    ],
  },
  {
    delivery: DELIVERY.ZONE,
    words: [
      'field', 'zone', 'ground', 'rain', 'storm', 'pool', 'cloud', 'area over time',
      'linger', 'column of fire', 'vortex', 'cyclone', 'twister', 'wall', 'cage',
      'traps', 'follows the nearest',
      // Things that stay where they are put rather than flying at a target.
      'fissure', 'vent', 'gate', 'cairn', 'fissures', 'patch of', 'in place',
      'persist', 'erupts', 'pulls enemies', 'roots a target',
    ],
  },
  { delivery: DELIVERY.SPEAR, words: ['spear', 'spike', 'lance of stone', 'shard', 'stake', 'pillar'] },
  // Self is checked last and only on the ability's own name, because almost
  // every combat line mentions a shield, a ward or a veil in passing — "a cone
  // that shatters wards" is not a self-buff.
  /*
   * Wards, shells and cloaks land on the caster. They were reaching `bolt` by
   * falling all the way through the list, so a spell called "Dawn Ward" fired a
   * projectile at the enemy — the opposite of what its own description said.
   * `nameOnly` keeps this from stealing any spell that merely mentions a ward
   * in its flavour text.
   */
  {
    delivery: DELIVERY.SELF,
    words: [
      'enchant', 'harden', 'regenerat', 'cloak yourself', 'veil yourself', 'mantle',
      'sanctuary', 'aegis', 'ward', 'shell', 'cloak', 'shroud', 'veil', 'bulwark',
      'shield', 'guard', 'fortress', 'armour', 'armor',
    ],
    nameOnly: true,
  },
];

/** Words that mean the ability lands on the caster whether or not it has range. */
const SELF_NAME = /(enchant|harden|regenerat|cloak|veil|mantle|sanctuary|aegis|ward|shield|purify|soothe|healing|renewal|blessing)/i;

/** A short, readable word for each shape, used in the UI. */
export const DELIVERY_LABEL = {
  bolt: 'bolt',
  slash: 'cutting arc',
  cone: 'cone',
  nova: 'radial burst',
  beam: 'beam',
  zone: 'field',
  spear: 'shards',
  chain: 'chain',
  self: 'self',
};

/**
 * Extra words that summon an ability by name.
 *
 * Data files name nodes well, but players type what they see in the tree rather
 * than the exact label. Each entry adds search terms to one node; the node's own
 * name is always matched regardless.
 */
const ALIASES = {
  'fire-fireball': ['fire ball', 'firebolt'],
  'fire-spark': ['spark', 'mote'],
  'water-whip': ['surge', 'tide lash'],
  'air-wind-cutter': ['wind cutter', 'cutter', 'gale slash'],
  'earth-rock-throw': ['rock throw', 'stone throw', 'hurl rock'],
  'fire-ember-lash': ['ember whip', 'lash'],
};

/** Every school id, in the order the tree lists them. */
const SCHOOL_ORDER = ['fire', 'water', 'earth', 'air', 'light', 'dark'];

/**
 * Which school an unlocked node grants, including hybrids.
 *
 * A fusion belongs to two schools at once; for the purposes of mastery and
 * colouring it takes the first of its pair that the chant was written in, and
 * `element` on the returned spell is what the renderer uses.
 */
export function schoolsOf(node) {
  if (!node) return [];
  if (node.kind === 'fusion' && Array.isArray(node.tiers)) return node.tiers;
  // A secret (a great work that names three or more schools) carries
  // `elements: []` rather than a single `element`, so it had no school at all
  // and fell through to arcane — which then had no substance to draw with.
  if (Array.isArray(node.elements) && node.elements.length) return node.elements;
  if (Array.isArray(node.tiers) && node.tiers.length) return node.tiers;
  if (typeof node.pair === 'string' && node.pair.includes('+')) return node.pair.split('+');
  return node.element ? [node.element] : [];
}

/**
 * The delivery shape implied by an ability.
 *
 * The name is checked before the description, because the name is the shorter
 * and blunter statement of intent: "Wind Cutter" says slash even if its combat
 * text happens to mention a "burst".
 */
export function deliveryOf(node) {
  if (!node) return DELIVERY.BOLT;
  if (node.type === 'passive' || node.type === 'transformation') return DELIVERY.SELF;

  const name = String(node.name || '').toLowerCase();
  const combat = String(node.combat || '').toLowerCase();

  /*
   * A heal or a purification is a self-cast no matter what range the table
   * happens to list, because there is nothing to throw.
   */
  if (SELF_NAME.test(name) && !/throw|hurl|launch|projectile|slash|beam|bolt/i.test(combat)) {
    return DELIVERY.SELF;
  }

  /*
   * Otherwise the shape has to be a verb the sentence actually commits to.
   * The name is checked first because it is the bluntest statement of intent:
   * "Chain Reaction" is a chain even though its description says "explodes".
   */
  for (const stack of [name, combat]) {
    for (const rule of SHAPE_RULES) {
      if (rule.nameOnly && stack !== name) continue;
      if (rule.words.some((w) => stack.includes(w))) return rule.delivery;
    }
  }

  /*
   * An ability with no range cannot be thrown at anything, so it belongs to the
   * caster even if the shape words did not catch it.
   */
  if ((node.effect?.range || 0) <= 0 && (node.effect?.radius || 0) <= 0) return DELIVERY.SELF;

  /*
   * A heal is a self-cast even when the spell also lists a range.
   *
   * `SELF_NAME` above catches the obvious ones, but it bails out whenever the
   * combat text mentions "throw", "bolt" or "beam" — which meant "Healing
   * Spring" (a spring, that heals) was classed as a bolt and lobbed at the
   * enemy. Anything that restores health has no business having a projectile.
   */
  if (/\b(heal|heals|healing|regenerat\w*|mend\w*|restore\w*|sooth\w*|renew\w*)\b/i.test(name)) {
    return DELIVERY.SELF;
  }

  // An ultimate with no other shape is a nova: the big ones are the ones that
  // rearrange the whole arena around the caster.
  if (node.type === 'ultimate') return DELIVERY.NOVA;
  return DELIVERY.BOLT;
}

/**
 * Turn a node plus a rank into a castable spell.
 *
 * The numbers come straight from the tree so the circle panel, the codex and
 * the thing that actually hits all agree. Rank 1 values are the authored ones;
 * each rank above adds a slice of damage and trims the cooldown slightly, which
 * is the same promise the upgrade table makes in words.
 */
export function spellFromNode(node, { rank = 1, mastery = 0 } = {}) {
  if (!node) return null;
  const e = node.effect || {};
  const r = Math.max(1, Math.round(rank));
  // Ranks past the first are a modest, honest bonus rather than a new spell.
  const rankDamage = 1 + (r - 1) * 0.18;
  const rankCooldown = Math.max(0.35, 1 - (r - 1) * 0.06);
  // Mastery in the node's schools sharpens it further, so the tree and the
  // spellbook point in the same direction.
  const masteryBonus = 1 + Math.min(0.45, Math.max(0, mastery) * 0.05);

  const delivery = deliveryOf(node);
  const damage = Math.round((e.damage || 0) * rankDamage * masteryBonus);
  const element = schoolsOf(node)[0] || 'arcane';

  return {
    id: node.id,
    name: node.name,
    element,
    schools: schoolsOf(node),
    delivery,
    type: node.type,
    tier: node.tier,
    rank: r,
    damage,
    // A self-cast with a duration and no range is a buff; one with healing in
    // its description restores health instead of dealing damage.
    heal: /\bheal|regenerat|mend|restore/i.test(node.combat || node.desc || '')
      ? Math.max(10, Math.round(damage * 0.8) || 18)
      : 0,
    mana: Math.max(1, Math.round(e.mana || 6)),
    cooldown: Math.max(0.35, (e.cooldown || 2) * rankCooldown),
    radius: e.radius || 0,
    range: e.range || 24,
    duration: e.duration || 0,
    status: e.status || null,
    speed: delivery === DELIVERY.BOLT || delivery === DELIVERY.SPEAR ? 34 : 0,
    blurb: node.desc || '',
    detail: node.combat || '',
    /*
     * What the spell is *made of*, which is not the same as its school. A water
     * mage's "Glacier" is ice and a fire mage's "Magma Bolt" is molten rock; both
     * read wrong in their element's plain colour. The renderer uses this to pick
     * the body it draws and the colour it glows.
     */
    substance: substanceOf(node.name, element, node.combat || node.desc || ''),
    node,
  };
}

/**
 * Every ability the player has actually bound, as castable spells.
 *
 * This is the list the recommendation column draws from and the chant parser
 * searches, so it has to be cheap — it is rebuilt on every keystroke.
 */
export function boundSpells(progression, { index } = {}) {
  if (!progression) return [];
  const out = [];
  const nodes = index || progression.index?.nodes;
  if (!nodes) return out;
  for (const [id, node] of nodes) {
    if (!progression.isUnlocked(id)) continue;
    if (node.type === 'passive' || node.type === 'transformation') continue;
    const rank = progression.rankOf(id);
    out.push(
      spellFromNode(node, { rank, mastery: schoolsOf(node).reduce((m, s) => Math.max(m, progression.masteryOf(s)), 0) }),
    );
  }
  // Cheapest first, so an early-game list reads in the order you can use it.
  out.sort((a, b) => a.mana - b.mana || a.name.localeCompare(b.name));
  return out;
}

/**
 * Build a matcher for one spell name.
 *
 * Word-boundary matching over a normalised string, longest alias first, so
 * "wind cutter" cannot be shadowed by a shorter entry. Returns the matched
 * phrase or null.
 */
const matcherCache = new Map();
function matcherFor(spell) {
  const cached = matcherCache.get(spell.id);
  if (cached) return cached;
  const terms = new Set([spell.name.toLowerCase()]);
  for (const alias of ALIASES[spell.id] || []) terms.add(alias);
  // A caller may hand us entries that carry their own aliases (the five basics
  // do, from `words`). Accept them so one matcher serves both.
  for (const alias of spell.aliases || []) terms.add(alias.toLowerCase());
  const compiled = [...terms]
    .sort((a, b) => b.length - a.length)
    .map((term) => ({ term, re: new RegExp(`(^|[^a-z])${term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/ /g, '\\s+')}([^a-z]|$)`) }));
  matcherCache.set(spell.id, compiled);
  return compiled;
}

/**
 * Find the bound spell a chant is naming, if any.
 *
 * Longest name wins: "Chain Reaction" beats "Chain", and a two-word name beats
 * either of its halves. Ties break toward the higher tier, because a player who
 * typed the words of an ultimate meant the ultimate.
 */
export function namedSpellIn(text, spells) {
  const flat = ` ${String(text || '').toLowerCase().replace(/[^a-z\s]/g, ' ').replace(/\s+/g, ' ').trim()} `;
  if (!flat.trim() || !Array.isArray(spells)) return null;

  let best = null;
  for (const spell of spells) {
    for (const { term, re } of matcherFor(spell)) {
      if (!re.test(flat)) continue;
      const score = term.length * 10 + (spell.tier === 'ultimate' ? 3 : 0);
      if (!best || score > best.score) best = { spell, term, score };
    }
  }
  return best ? { spell: best.spell, matched: best.term } : null;
}

/**
 * The best few spells to suggest while the player is mid-chant.
 *
 * Ranking is intentionally legible rather than clever:
 *
 *   1. a spell whose name is already being typed comes first, always
 *   2. then spells of the element the words so far are leaning toward
 *   3. then spells the player has mastery in, which is what "and your mastery"
 *      means — the column should teach you the school you are already good at
 *   4. then whatever is cheapest, so the list is never empty
 *
 * `hint` is the element the chant is currently pointing at, which the caller
 * gets from the same analyser the HUD uses.
 */
export function recommendSpells(text, spells, { hint = null, masteryOf = () => 0, limit = 3 } = {}) {
  if (!Array.isArray(spells) || !spells.length) return [];
  /*
   * Nothing typed, nothing to advise. The column is a coach, not a spellbook: it
   * should answer what you are reaching for, never open with three arbitrary
   * spells that happen to be cheap.
   */
  if (!String(text || '').trim()) return [];
  const flat = String(text || '').toLowerCase();
  const named = namedSpellIn(text, spells);

  const scored = spells.map((spell) => {
    let score = 0;
    const reasons = [];

    if (named && named.spell.id === spell.id) {
      score += 1000;
      reasons.push('named in your chant');
    }

    // A partial name match ("wind" while typing "wind cutter").
    const firstWord = spell.name.toLowerCase().split(' ')[0];
    if (firstWord.length > 3 && flat.includes(firstWord) && !(named && named.spell.id === spell.id)) {
      score += 260;
      reasons.push('name matches what you are typing');
    }

    if (hint && spell.schools && spell.schools.includes(hint)) {
      score += 120;
      reasons.push(`${(ELEMENT_INFO[hint]?.name || hint).toLowerCase()} school`);
    }

    const mastery = Math.max(0, ...(spell.schools || []).map((s) => masteryOf(s) || 0));
    if (mastery > 0) {
      score += mastery * 14;
      reasons.push(`mastery ${mastery}`);
    }

    // Bound but never practised still beats nothing; cheaper spells are more
    // likely to be castable right now, which is the point of a suggestion.
    score += Math.max(0, 30 - spell.mana);

    return { spell, score, reasons };
  });

  scored.sort((a, b) => b.score - a.score || a.spell.name.localeCompare(b.spell.name));
  if (named) {
    // Whatever else happens, never suggest the spell that is already being cast.
    return scored.filter((r) => r.spell.id !== named.spell.id).slice(0, limit);
  }
  return scored.slice(0, limit);
}

export { SCHOOL_ORDER };

/**
 * Find every spell name in a chant, with the character range it occupies.
 *
 * `namedSpellIn` answers "which spell did this chant name?" and stops at the
 * first best hit, which is all the spell needs to fire. The composer needs the
 * opposite: every name, and *where* it is, so the words can be painted as they
 * are typed. That is a different question over the same data, so it lives here
 * next to the matcher rather than re-implementing the alias table in the HUD.
 *
 * Offsets are into the original `text` (not the flattened haystack), because the
 * caller is highlighting the player's exact keystrokes — newlines, punctuation
 * and casing included. Matching is case-insensitive and tolerates any run of
 * non-letters between the words of a name, so "chain-reaction" and
 * "chain\nreaction" both resolve.
 *
 * Longer names are claimed first so "water ball" is not also reported as
 * "water", and a range is never yielded twice.
 *
 * @returns {{spell: object, start: number, end: number, term: string}[]}
 */
export function spellNameMatches(text, spells) {
  const raw = String(text || '');
  if (!raw || !Array.isArray(spells) || !spells.length) return [];

  const candidates = [];
  for (const spell of spells) {
    for (const { term } of matcherFor(spell)) {
      // The compiled matcher requires a non-letter on both sides; build a
      // range-finding version of the same pattern over the *raw* text.
      const escaped = term
        .replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
        .replace(/ /g, '[^a-zA-Z]+');
      const re = new RegExp(`(^|[^a-zA-Z])(${escaped})(?=[^a-zA-Z]|$)`, 'gi');
      candidates.push({ spell, term, re });
    }
  }
  // Longest term first: a full name must win over one of its own words.
  candidates.sort((a, b) => b.term.length - a.term.length);

  const taken = [];
  const hits = [];
  const overlaps = (s, e) => taken.some((r) => s < r.end && e > r.start);

  for (const { spell, term, re } of candidates) {
    re.lastIndex = 0;
    let m;
    while ((m = re.exec(raw))) {
      const start = m.index + m[1].length;
      const end = start + m[2].length;
      if (!overlaps(start, end)) {
        taken.push({ start, end });
        hits.push({ spell, term, start, end });
      }
      // Zero-length guards are impossible here (every term has letters), but a
      // manual bump keeps a pathological alias from spinning the loop.
      if (re.lastIndex === m.index) re.lastIndex += 1;
    }
  }
  return hits.sort((a, b) => a.start - b.start);
}

/**
 * The longest run of the chant, from the start, that is still a prefix of some
 * spell name.
 *
 * This is what lets the composer say "you are on your way to saying something
 * real" — type `fireb` and the name is incomplete, not simply wrong. Only the
 * trailing word is considered: everything before it has already resolved or
 * not, and a stale prefix further back would keep the hint alive forever.
 *
 * @returns {{term: string, word: string, spells: object[]}|null}
 */
export function partialSpellName(text, spells) {
  const raw = String(text || '');
  if (!raw || !Array.isArray(spells) || !spells.length) return null;
  // The word being typed right now: letters only, up to the caret.
  const m = /([A-Za-z][A-Za-z']*)\s*$/.exec(raw);
  if (!m) return null;
  const word = m[1].toLowerCase();
  if (word.length < 2) return null;

  let best = null;
  for (const spell of spells) {
    for (const { term } of matcherFor(spell)) {
      const first = term.split(' ')[0];
      if (!first.startsWith(word)) continue;
      // Prefer the longest term still in play, so `fireb` hunts "fireball"
      // rather than stopping on a shorter alias that happens to share it.
      if (!best || term.length > best.term.length) {
        best = { term, word, spells: [spell] };
      } else if (best && term === best.term && !best.spells.includes(spell)) {
        best.spells.push(spell);
      }
    }
  }
  return best;
}
