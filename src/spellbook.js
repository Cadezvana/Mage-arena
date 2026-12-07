import { CONSTRUCTS } from './constructs.js';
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
import { ELEMENT_INFO, editDistance, typoBudget } from './magic.js';
import { substanceOf } from './substance.js';
import { archetypeOf, healsOf, effectDuration, circleFor } from './archetype.js';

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
  'fire-fireball': ['fire ball', 'firebolt', 'fire bolt'],
  'fire-spark': ['spark', 'mote'],
  'water-whip': ['surge', 'tide lash'],
  // The tree renamed the basic's Wind Cutter to Cutting Wind, but players
  // still type the basic's name for it — and the basic is checked first, so
  // this alias only ever fires for a mage who has actually bound Cutting
  // Wind. The old id (`air-wind-cutter`) matched nothing and is gone.
  'air-cutting-wind': ['wind cutter', 'cutter', 'gale slash'],
  'fire-ember-lash': ['ember whip', 'lash'],
  // The tree uses British spelling, while players commonly say the shorter
  // pressure-jet name or type its American spelling.
  'water-pressurised-jet': ['pressure jet', 'pressurized jet', 'pressurised water jet', 'pressurized water jet'],
  // The veil's short name drops the whole adjective, the way the jet's does.
  // The American spelling comes from the systematic swap below; this entry
  // is only for the clipped form the swap cannot invent.
  'fire-water-4': ['pressure veil'],
  // The possessive s is the one letter nobody says. The elision below gives
  // "heavens gate"; this is the same name without the s at all.
  'triple-heavens-gate': ['heaven gate'],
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
  if (CONSTRUCTS[node.id] || node.id === 'fire-flame-burst') return DELIVERY.ZONE;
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
  const rankDamage = 1 + (r - 1) * (node.type === 'ultimate' || node.tier === 'ultimate' ? 0.09 : 0.18);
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
    /*
     * An Ancient has no element until it is cast, so it has no substance yet.
     *
     * Every other spell's colour comes from what it is made of. A Mana Zone's
     * colour comes from the chant that raises it, so resolving a substance here
     * would bake in an arcane grey that the caster could never escape. `null` is
     * the honest value and the renderer fills it in from the zone's elements.
     */
    substance: node.ancient ? null : substanceOf(node.name, element, node.combat || node.desc || ''),
    /*
     * The form the spell should take on screen, read from its own description.
     *
     * This is the layer that makes the picture match the promise. A spell whose
     * text says it creates a healing pool is drawn as a pool on the ground; one
     * whose text says a pillar descends is drawn coming down out of the sky.
     * `null` means the text does not argue for anything in particular and the
     * renderer should use the default shape for its delivery.
     */
    archetype: archetypeOf({ name: node.name, combat: node.combat, desc: node.desc }),
    heals: healsOf({ combat: node.combat, desc: node.desc }),
    // How long its effect stays visible, and which circle tier it is drawn with.
    effectLife: effectDuration(e.duration, archetypeOf({ name: node.name, combat: node.combat, desc: node.desc })),
    circle: circleFor(node.tier),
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
 * Find the name of a tree node the chant is naming that cannot be cast.
 *
 * The tree is not only spells. Forty-four of its nodes are passives — stat
 * nodes whose entire payload is a multiplier — and a handful of people will
 * reasonably try to cast one, because from the skill tree a passive looks
 * exactly like every other circle. "Dawnfire" is the example that came up: a
 * real, listed, unlockable node whose name the matcher could never find,
 * because it was filtered out of the castable list before matching began.
 *
 * The honest answer to "why did nothing happen" is to say what the node is, so
 * this returns it rather than letting the chant fall through to a generic
 * "no element found" complaint.
 *
 * @returns {{node: object, matched: string} | null}
 */
export function passiveNamedIn(text, progression) {
  const nodes = progression?.index?.nodes;
  if (!nodes) return null;
  const flat = ` ${String(text || '').toLowerCase().replace(/[^a-z\s]/g, ' ').replace(/\s+/g, ' ').trim()} `;
  if (!flat.trim()) return null;
  const squashed = squash(text);

  let best = null;
  for (const [, node] of nodes) {
    if (node.type !== 'passive') continue;
    // Only nodes the player actually holds can be named — an unmet node is a
    // different complaint ("you have not learned that"), not this one.
    if (!progression.isUnlocked?.(node.id)) continue;
    for (const term of matcherFor({ id: node.id, name: node.name })) {
      const detail = { misspelled: false };
      const score = termScore(flat, squashed, term, detail);
      if (score > 0 && (!best || score > best.score)) best = { node, matched: term.term, score, misspelled: detail.misspelled };
    }
  }
  return best ? { node: best.node, matched: best.matched, misspelled: best.misspelled } : null;
}

/**
 * British and American spellings of the same word.
 *
 * The tree is written in British English — Pressurised, Judgement, Ionised —
 * and a player who learned English in the United States types the American
 * form without thinking about it. The fuzzy pass below already forgives the
 * one-letter difference when the chant is *cast* (judgment is one deletion
 * from judgement), but the composer paints exact names only, so the American
 * spelling lit nothing and Shift would not submit it. Registering the swap
 * as an exact term makes the two spellings the same name everywhere, which
 * is what they are.
 *
 * Whole words only. A substring swap would turn "promise" into "promize"
 * and "surprise" into "surprize", neither of which is a spell; the list is
 * the words that actually occur in spell names, plus the -ised family that
 * the generic rule below covers.
 */
const SPELLING_PAIRS = [
  ['pressurised', 'pressurized'],
  ['judgement', 'judgment'],
  ['ionised', 'ionized'],
  ['armour', 'armor'],
  ['behaviour', 'behavior'],
  ['colour', 'color'],
  ['centre', 'center'],
  ['favour', 'favor'],
  ['honour', 'honor'],
  ['labour', 'labor'],
  ['organised', 'organized'],
  ['realised', 'realized'],
  ['utilised', 'utilized'],
  ['defence', 'defense'],
  ['licence', 'license'],
  ['sulphur', 'sulfur'],
  ['smoulder', 'smolder'],
  ['mould', 'mold'],
  ['fibre', 'fiber'],
  ['litre', 'liter'],
  ['metre', 'meter'],
  ['theatre', 'theater'],
  ['grey', 'gray'],
];

/**
 * The same phrase in the other spelling, or null when it has no swap.
 *
 * Both directions are generated: the tree is British today, but a future
 * node written in American English should be reachable in British too.
 * The generic -ised/-ising/-isation rule covers verbs the list does not
 * name (organised, realising, organisation); bare -ise is deliberately
 * excluded because "promise" and "surprise" end in -ise without being
 * -ise verbs.
 */
function spellingVariant(term) {
  // One direction only. Converting British to American and then back in
  // the same pass would undo itself — "pressurised" would become
  // "pressurized" and then "pressurised" again — so the direction is
  // chosen by which spelling the term is already in.
  const toAmerican = (t) => {
    let out = t;
    for (const [uk, us] of SPELLING_PAIRS) {
      out = out.replace(new RegExp(`\\b${uk}\\b`, 'g'), us);
    }
    // The -ised family, applied to whole words only. A word already in
    // the list above has been swapped; this catches the rest.
    return out
      .replace(/\b(\w+)ised\b/g, '$1ized')
      .replace(/\b(\w+)ising\b/g, '$1izing')
      .replace(/\b(\w+)isation\b/g, '$1ization');
  };
  const toBritish = (t) => {
    let out = t;
    for (const [uk, us] of SPELLING_PAIRS) {
      out = out.replace(new RegExp(`\\b${us}\\b`, 'g'), uk);
    }
    return out
      .replace(/\b(\w+)ized\b/g, '$1ised')
      .replace(/\b(\w+)izing\b/g, '$1ising')
      .replace(/\b(\w+)ization\b/g, '$1isation');
  };
  const american = toAmerican(term);
  if (american !== term) return american;
  const british = toBritish(term);
  if (british !== term) return british;
  return null;
}

/**
 * The same name with its filler words dropped, in every combination.
 *
 * "Of", "the" and "and" are glue, not identity: nobody chants "plague of
 * the deep" when "plague deep" is what they mean, and "judgement curse"
 * is the name without the conjunction. The matcher used to squeeze out
 * only a medial "of", which left "plague the deep" as the short form —
 * so "plague deep" matched nothing and "ossuary deep" fell through to
 * the shorter Ossuary. Generating each filler dropped on its own and all
 * of them together makes every honest short form a first-class name.
 *
 * "Your" is not filler. "Your Shadow" without "your" is "shadow", which
 * is also the start of Shadow Bolt and Shadow Step, so dropping it would
 * hand the player a different spell.
 */
function fillerVariants(spoken) {
  const out = new Set();
  const drop = (re) => spoken.replace(re, ' ').replace(/\s+/g, ' ').trim();
  const noOf = drop(/\bof\b/g);
  const noThe = drop(/\bthe\b/g);
  const noAnd = drop(/\band\b/g);
  const noAll = drop(/\b(of|the|and|a|an)\b/g);
  for (const v of [noOf, noThe, noAnd, noAll]) {
    if (v && v !== spoken) out.add(v);
  }
  // A leading article is dropped on its own as well, so "the hollow crown"
  // and "hollow crown" are both names even before the medial rules run.
  const noLead = spoken.replace(/^(the|a|an)\s+/, '');
  if (noLead && noLead !== spoken) out.add(noLead);
  return out;
}

/**
 * Build a matcher for one spell name.
 *
 * Word-boundary matching over a normalised string, longest alias first, so
 * "wind cutter" cannot be shadowed by a shorter entry.
 *
 * Each term is stored as its own word list as well as a regex, because the
 * fuzzy pass below has to compare word to word — a regex can say "this exact
 * phrase appears", but it cannot say "the player meant this and mistyped it".
 */
const matcherCache = new Map();
function matcherFor(spell) {
  const cached = matcherCache.get(spell.id);
  if (cached) return cached;
  const raw = new Set([spell.name.toLowerCase()]);
  for (const alias of ALIASES[spell.id] || []) raw.add(alias);
  // A caller may hand us entries that carry their own aliases (the five basics
  // do, from `words`). Accept them so one matcher serves both.
  for (const alias of spell.aliases || []) raw.add(alias.toLowerCase());

  /*
   * A leading article is not part of the name, and neither is the glue
   * inside it.
   *
   * "The Hollow Crown" is a spell called Hollow Crown with a definite article
   * in front of it, and nobody types the article: "hollow crown" was the
   * natural chant and it matched nothing, because the only registered phrase
   * was the full title. Each term is therefore also registered without its
   * leading "the"/"a"/"an", and with its medial filler squeezed out — "of",
   * "the" and "and" each on their own and all together — so every honest
   * short form ("plague deep", "judgement curse", "eye perfect storm") is a
   * first-class name rather than a tolerated miss. The American spelling of
   * the same name is registered alongside it for the same reason: "judgment"
   * is not a typo for "judgement", it is the same name in the other
   * spelling, and the composer should paint it as one.
   */
  const terms = new Set();
  for (const term of raw) {
    /*
     * Normalise the punctuation a spell title carries but a chant will not.
     *
     * "Judgement & Curse" is typed "judgement and curse" by anyone speaking
     * normally, and the literal `&` is not a letter, so the spaced form has to
     * expand it. The squashed form then drops it entirely, which is what makes
     * both habits reach the same node.
     */
    /*
     * An apostrophe is *elided*, not kept and not turned into a space.
     *
     * "Heaven's Gate" was the source of the worst matcher bug reported: the
     * literal apostrophe survived into the name's word list, so the term was one
     * word — "heaven's" — and every spelling a person would actually type
     * ("heavens", "heavans") was measured against it as a deletion, which the
     * edit budget then had to forgive on top of whatever else was wrong.
     *
     * Splitting on it instead produces "heaven", "s", "gate", and the lone "s"
     * becomes a required word that nobody says. Removing it gives "heavens" —
     * the spelling the word has when you say it aloud, and the one a player
     * types. Both "heavens gate" and "heavans gate" then compare word for word
     * against two words, which is what they are.
     */
    const spoken = term
      .replace(/[\u2018\u2019\u02bc`']/g, '')
      .replace(/\s*&\s*/g, ' and ')
      .replace(/\s+/g, ' ')
      .trim();
    // The name in both spellings, each with its filler dropped. Composing
    // the two is what reaches "judgment curse" — the American spelling of
    // the short form — without a hand-written entry for every combination.
    const bases = [spoken];
    const swapped = spellingVariant(spoken);
    if (swapped) bases.push(swapped);
    for (const base of bases) {
      terms.add(base);
      for (const short of fillerVariants(base)) terms.add(short);
    }
  }
  /*
   * Every term also matches with its spaces *removed*.
   *
   * Players write spell names the way they say them, and "mana zone" said aloud
   * is one run of syllables. Typing `manazone` used to match nothing at all,
   * because the compiled pattern demanded the space — and because the whole-name
   * term is the only thing that can resolve Mana Zone (a bare "mana" is a
   * stopword-adjacent fragment and "zone" alone is not a name), the spell was
   * simply unreachable without the space.
   *
   * The squashed form is added as a *separate* term rather than by making the
   * separator optional in one pattern. Optional separators would also let
   * "manazone" match inside "manazoned" and would let a two-word term match a
   * collision of the end of one word and the start of the next ("...mana
   * zone..." across a line break is fine; "hurricane zone" is not "hurricane"). A
   * distinct term has to start and end on a non-letter like any other.
   */
  const out = [];
  for (const term of terms) {
    const re = new RegExp(`(^|[^a-z])${term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/ /g, '\\s+')}([^a-z]|$)`);
    out.push({ term, words: term.split(/\s+/).filter(Boolean), re, squashed: false });
    const squashTerm = term.replace(/\s+/g, '');
    if (squashTerm !== term) {
      out.push({
        term: squashTerm,
        words: [squashTerm],
        re: new RegExp(`(^|[^a-z])${squashTerm.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}([^a-z]|$)`),
        squashed: true,
        spaced: term,
      });
    }
  }
  const compiled = out.sort((a, b) => b.term.length - a.term.length);
  matcherCache.set(spell.id, compiled);
  return compiled;
}

/**
 * Lowercase, strip punctuation, collapse whitespace, and drop spaces entirely.
 *
 * The squashed form is what makes "Dawnfire" and "dawn fire" the same word:
 * players hear a spell name and type it the way it sounds, and which of those
 * two they pick is nothing to do with which spell they mean.
 */
function squash(text) {
  return String(text || '')
    .toLowerCase()
    .replace(/[^a-z]/g, '');
}

/** Words of a chunk of text, punctuation removed. */
function wordList(text) {
  return String(text || '')
    .toLowerCase()
    /*
     * `&` is the word "and".
     *
     * It was being deleted along with every other symbol, so the literal spell
     * name "Judgement & Curse" cleaned down to "judgement  curse" — two words
     * that were then compared against the chant's four and lost on coverage to
     * the shorter "Judgement". Expanding it here rather than at the call site
     * means every comparison sees the same words a person would say.
     */
    .replace(/\s*&\s*/g, ' and ')
    .replace(/[^a-z\s]/g, ' ')
    .split(/\s+/)
    .filter(Boolean);
}

/*
 * How badly a typed word may miss a name word and still count.
 *
 * Long names can tolerate two small edits; short words remain conservative.
 * This applies only to spell names, not to the chant keyword analyser.
 */
/*
 * The shortest name word that may be matched fuzzily.
 *
 * This was six, and six was too strict in the one place it mattered most. "Gate"
 * is four letters, so "gaet" could never be compared to it at all — the fuzzy
 * pass bailed out before measuring the distance — and "heavens gaet" matched
 * nothing even though it is two transposed letters from a spell that exists.
 *
 * Four is the floor because of how much a short word can *lose*. At four
 * letters a single edit is a quarter of the word, which is a real ambiguity
 * ("fire"/"fore", "gate"/"gaze"), so a four-letter match is worth less than a
 * long one and never wins a tie. At three and below the ambiguity is worse than
 * the help: "air" and "our" are one edit apart and mean nothing to each other.
 */
const FUZZY_MIN_LENGTH = 4;

/**
 * A word that is genuinely ambiguous at short length, and must match exactly.
 *
 * These are pairs that differ by one edit and are both ordinary English, so
 * forgiving a typo between them would hand the player a spell they did not name.
 * The list is deliberately tiny — it is the guard rail, not the rule.
 */
const SHORT_EXACT = new Set([
  'air', 'our', 'fire', 'fore', 'gate', 'gaze', 'gale', 'pale',
  'sea', 'see', 'sun', 'sin', 'run', 'ruin', 'ice', 'ire',
]);

/**
 * One typed word against one name word.
 *
 * Short words are compared generously but scored cheaply: the caller weights an
 * exact match above a forgiven one, so a typo can *reach* a spell without being
 * able to beat a spell the player spelled correctly.
 */
/**
 * Does `typed` read as `want` with one vowel put in for another?
 *
 * Vowels are what spellings of the same sound disagree about. "heavens" and
 * "heavens"; "crystal" and "cristal"; "sanctuary" and "sanctary". Consonants are
 * not — swapping a consonant changes which word it is ("gate" / "gaze"), and that
 * is exactly the class of near-miss this matcher must *not* forgive.
 *
 * The test is deliberately strict: same length, a vowel-vowel difference, and the
 * vowels within one step of each other in the alphabet. That last clause is what
 * keeps it from being "up to two edits": a→e is a slip, a→u is a different word.
 *
 * @param {string} typed
 * @param {string} want
 * @returns {boolean} true when the only differences are neighbouring vowels
 */
function isVowelSlip(typed, want) {
  if (typed.length < 4 || want.length < 4) return false;
  if (typed[0] !== want[0]) return false;
  const vowels = 'aeiou';
  /*
   * Walk both words together and allow *one* vowel to differ — or one vowel to
   * be present in one spelling and absent in the other.
   *
   * The insertion case is not optional, and it is what the reported failure
   * actually was. "Heaven's Gate" loses its apostrophe on the way in, so the name
   * word is "heaven" while the player typed "heavans": an extra *a* on top of an
   * e-for-a. As a substitution that is two edits and no rule in the matcher
   * forgives it — but as a person hears it, it is one syllable spelled the way
   * it sounds, and the word is unmistakably the same word.
   *
   * Still bounded: one slip only, and only between vowels that are adjacent in
   * the alphabet (or a vowel against nothing at all). "gate" against "gaze" is
   * still refused, because a consonant changed and no vowel did.
   */
  let i = 0;
  let j = 0;
  let slips = 0;
  while (i < typed.length && j < want.length) {
    if (typed[i] === want[j]) { i += 1; j += 1; continue; }
    const a = vowels.indexOf(typed[i]);
    const b = vowels.indexOf(want[j]);
    if (a < 0 || b < 0) return false; // a consonant differs: not a slip
    // One vowel in place of an adjacent one.
    if (Math.abs(a - b) <= 1) {
      slips += 1;
      i += 1;
      j += 1;
    } else if (a >= 0 && vowels.includes(want[j + 1] || '')) {
      // An extra vowel that the other spelling does not have.
      slips += 1;
      i += 1;
    } else {
      return false;
    }
    if (slips > 1) return false;
  }
  // A leftover vowel at either end is the same slip, once.
  if (i < typed.length) {
    if (vowels.indexOf(typed[i]) < 0) return false;
    slips += 1;
    i += 1;
  }
  if (j < want.length) {
    if (vowels.indexOf(want[j]) < 0) return false;
    slips += 1;
    j += 1;
  }
  return slips === 1 && i === typed.length && j === want.length;
}

function wordMatches(typed, want) {
  if (typed === want) return { ok: true, exact: true, distance: 0 };
  /*
   * A transposition is one mistake, not two.
   *
   * "gaet" for "gate" is a single slip of the fingers, but Levenshtein counts it
   * as two edits (substitute and substitute) and so it blew through a
   * one-edit budget. Damerau's transposition — a swap of two adjacent letters —
   * is what actually models typing, so it is counted as one.
   */
  const swapped = isTransposition(typed, want);
  if (swapped) return { ok: true, exact: false, distance: 1 };

  if (typed.length < FUZZY_MIN_LENGTH || want.length < FUZZY_MIN_LENGTH) {
    return { ok: false, exact: false };
  }
  if (SHORT_EXACT.has(want) || SHORT_EXACT.has(typed)) {
    // Ambiguous short words still get one edit forgiven, but only when the two
    // spellings are not themselves both real words on the guard list.
    if (SHORT_EXACT.has(want) && SHORT_EXACT.has(typed)) return { ok: false, exact: false };
  }
  /*
   * The vowel slip is checked *before* the edit budget, and separately from it.
   *
   * "heavans" for "heavens" is two edits — an a for an e and an e for an a, in
   * the same word — so it blew a one-edit budget and the whole name failed. But
   * it is one mistake by the only standard that matters: the player spelled it
   * the way it sounds, and got one vowel wrong in a word where either vowel is
   * defensible. Vowels are where spelling and sound disagree; consonants are
   * where meaning lives.
   *
   * This is why the rule is restricted to *adjoining vowels of the same length*.
   * Loosening the general edit budget instead would have forgiven "gate" for
   * "gaze", which is a real spell's worth of difference.
   */
  if (isVowelSlip(typed, want)) return { ok: true, exact: false, distance: editDistance(typed, want, 2) };

  // Two edits are safe only on longer, recognisable words. Do not treat a
  // word with a long suffix/prefix as a misspelling of a contained name.
  const budget = want.length >= 7 && typed.length >= 5 ? typoBudget(want) : 1;
  const distance = editDistance(typed, want, budget);
  if (distance > budget) return { ok: false, exact: false };
  if (distance > 1 && (typed.includes(want) || want.includes(typed))) return { ok: false, exact: false };

  /*
   * The two spellings have to *start* the same way.
   *
   * Lowering the length floor to four made a one-substitution match possible on
   * four-letter words, and that is too much rope: "fire" and "mire" are one edit
   * apart and share three of their letters, but they are different words and
   * "dawn fire" was casting Mire. A typo is a slip *inside* a word the player
   * was already spelling — it almost never changes the first letter. Requiring a
   * shared opening letter (or two, on longer words) rules out the class of
   * accidental matches while leaving every real slip — "gaet", "sancturay",
   * "heavns" — still reachable.
   */
  const shared = Math.min(2, Math.floor(want.length / 3));
  if (want.slice(0, shared) !== typed.slice(0, shared)) return { ok: false, exact: false };

  return { ok: true, exact: false, distance };
}

/**
 * Are these two words one swap of adjacent letters apart?
 *
 * The commonest typing error there is, and the one Levenshtein charges double
 * for. Only applied at the same length, and only to a single pair, so it cannot
 * paper over a genuinely different word.
 */
function isTransposition(a, b) {
  if (a.length !== b.length || a.length < 3) return false;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  if (i >= a.length - 1) return false;
  return a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2);
}

/**
 * Score how well a whole chant names one spell term.
 *
 * Returns 0 when the term is not in the chant, and a number that grows with
 * how completely and how cleanly it was named. Used by `namedSpellIn`, which
 * takes the best score across every spell and every term.
 *
 * Three ways a term can be named, best first:
 *
 *   1. **Exactly**, on word boundaries — "second sun" in "cast second sun".
 *   2. **Joined**, ignoring spaces — "dawnfire" against the name "Dawn Fire".
 *      This is the case that made a real spell uncastable: the player typed the
 *      compound spelling of a two-word name and the matcher only ever compared
 *      spaced words.
 *   3. **Fuzzily**, up to two edits in longer words, including joined names.
 */
function termScore(flat, squashed, term, detail = null) {
  const typedWords = wordList(flat);
  /*
   * How much of what the player said this name accounts for.
   *
   * Used by every path below. A chant of "judgement and curse" contains the
   * name "judgement" exactly, but that name explains two of the four words; the
   * name "judgement and curse" explains all four. Without this, the *prefix*
   * always won, because an exact match scored the same either way.
   */
  const coverage = term.words.length / Math.max(term.words.length, typedWords.length);

  if (term.re.test(flat)) {
    // Exact phrase. Length in characters breaks ties between two names the chant
    // contains, and coverage decides when one name is a prefix of another.
    return 1000 + term.term.length * 10 + Math.round(coverage * 60);
  }

  const termSquashed = squash(term.term);
  if (!termSquashed) return 0;

  /*
   * Joined match. The chant is squashed and the term is searched inside it, so
   * a player who typed "dawnfire" reaches "Dawn Fire" and one who typed
   * "heavensgate" reaches "Heaven's Gate".
   *
   * Scored below an exact phrase because it is the coarser reading, but well
   * above a fuzzy one because every letter is right.
   *
   * A longer word that merely contains the name is not the name. Searching
   * the squashed string alone let "amanazone" reach Mana Zone and
   * "fireballing" reach Fireball, which is the same failure the composer's
   * exact matcher already refuses. The joined name has to be a whole word
   * the player typed — either the whole chant squashed, or one of its
   * words whole — never a proper substring of a longer word.
   */
  if (termSquashed.length >= 5 && squashed.includes(termSquashed)) {
    const contained = typedWords.some((w) => w !== termSquashed && w.includes(termSquashed));
    if (!contained) {
    /*
     * A joined match on a *shorter* squashed chant is the weaker reading.
     *
     * "dawn fire" squashes to "dawnfire", which contains "mire" — so Mire's
     * joined match fired and, because Dawnfire had no exact phrase of its own,
     * the shorter joined match won. Scaling by how much of the chant the term
     * covers fixes that generally: a term that explains four characters of an
     * eight-character chant is not the spell being named.
     */
    const joinedCoverage = termSquashed.length / Math.max(termSquashed.length, squashed.length);
    return 700 + termSquashed.length * 8 + Math.round(joinedCoverage * 220);
    }
  }

  /*
   * Fuzzy match, word for word. Every word of the term must be accounted for,
   * in order, against the chant's own words — a name is only recognised when
   * the player has typed something for each of its words.
   */
  const typed = typedWords;
  if (!typed.length) return 0;
  const want = term.words;
  let score = 0;
  let forgiven = 0;
  let editCost = 0;
  const corrections = [];
  let cursor = 0;
  for (const need of want) {
    let found = -1;
    let match = null;
    for (let i = cursor; i < typed.length; i++) {
      // A joined name must still occupy a whole typed word, not a suffix or
      // prefix in an unrelated word ("manazoned" is not "mana zone").
      if (term.squashed && typed[i] !== need && typed[i].includes(need)) continue;
      const m = wordMatches(typed[i], need);
      if (m.ok) { found = i; match = m; break; }
    }
    if (found < 0) return 0;
    const exact = match.exact;
    editCost += match.distance;
    /*
     * A forgiving match is worth less than a clean one, so "sanctuary" beats
     * "sancturay" when both could reach the same spell — and the *number* of
     * forgiven words is tracked, because a name reached entirely by typo should
     * not outrank a different name spelled correctly.
     */
    score += exact ? 4 : 2;
    if (!exact) { forgiven += 1; corrections.push({ index: found, word: need }); }
    cursor = found + 1;
  }

  /*
   * Short one-word names cannot claim long chants on fuzzy credit alone.
   * "Mire" must not win on a small fragment of a chant. Longer, distinctive
   * names can still be recognised in a full chant, subject to the edit guards.
   */
  if (want.length === 1 && want[0].length < 7 && typed.length > 2) return 0;
  /*
   * A whole name guessed from typos is discounted hard.
   *
   * This is what keeps "heavens gaet" working without "heavens gate" being
   * overtaken by it: the typo reaches the spell, the correct spelling still
   * wins, and a *different* spell spelled correctly beats either.
   */
  /*
   * A whole name guessed from typos is discounted — but not into oblivion.
   *
   * This is the penalty that produced the worst bug the matcher has had. A name
   * reached entirely through forgiving matches scored -6, which put "HEAVANS
   * GATE" — a two-word near-miss on a real spell's whole name — *below* a
   * one-word name that matched an unrelated chant on fuzzy credit alone. The
   * player typed the name of a spell and got a different spell.
   *
   * The distinction the old number missed is **coverage**. A name that accounts
   * for every word the player said is a much stronger claim than one that
   * accounts for one word out of two, even when the former is misspelled and the
   * latter is not. Coverage is already worth 40 points here, so it does most of
   * the work; the guess penalty only needs to be big enough to keep a *correct*
   * spelling of the same name ahead of a misspelled one, which the per-word
   * scoring handles.
   */
  const guessPenalty = forgiven === want.length ? 3 : forgiven > 0 ? 1 : 0;

  /*
   * A name that explains the whole chant beats one that only explains part of
   * it.
   *
   * "Judgement" is a real spell and a prefix of "Judgement & Curse". Chanting the
   * full name of the second used to resolve to the first, because both matched
   * their own words cleanly and the shorter term won the length tie-break in the
   * exact path. Every word the chant used that the name did *not* account for is
   * evidence the player meant something else, so coverage is worth more than
   * length.
   */
  if (detail) {
    detail.misspelled = forgiven > 0;
    detail.corrections = corrections;
  }
  return 300 + score * 10 + termSquashed.length * 2 - guessPenalty - editCost * 6 + Math.round(coverage * 40);
}

/**
 * Find the bound spell a chant is naming, if any.
 *
 * Longest name wins: "Chain Reaction" beats "Chain", and a two-word name beats
 * either of its halves. Ties break toward the higher tier, because a player who
 * typed the words of an ultimate meant the ultimate.
 */
export function namedSpellIn(text, spells) {
  const raw = String(text || '');
  /*
   * Normalise once, in the same way `wordList` does.
   *
   * The two used to disagree: `wordList` expanded `&` to "and" and this line
   * deleted it, so a chant of "judgement & curse" was compared against the name
   * "judgement and curse" with the conjunction missing and could never match it
   * exactly. One normalisation, applied to both sides, is the only way the two
   * comparisons can agree about what the player said.
   */
  const flat = ` ${raw.toLowerCase().replace(/[\u2018\u2019\u02bc`']/g, '').replace(/\s*&\s*/g, ' and ').replace(/[^a-z\s]/g, ' ').replace(/\s+/g, ' ').trim()} `;
  if (!flat.trim() || !Array.isArray(spells)) return null;
  const squashed = squash(raw);

  let best = null;
  for (const spell of spells) {
    for (const term of matcherFor(spell)) {
      const detail = { misspelled: false };
      const base = termScore(flat, squashed, term, detail);
      if (base <= 0) continue;
      /*
       * A named ultimate wins a tie.
       *
       * The tier nudge is worth far less than a single character of name length
       * — it only decides between two spells the chant names equally well, and
       * there it should favour the one a player would be more excited to have
       * recognised.
       */
      /*
       * A spell answering to its own name beats one answering to an alias.
       *
       * Two spells in the tree share a name — "Ashen Dominion" exists as both
       * a fire/dark node and a fire+dark fusion — and both must resolve to
       * themselves when typed in full. The canonical name is the only signal
       * that separates them, and it is a fair one: a chant that spells out a
       * spell's own name means that spell.
       */
      const canonical = term.term === String(spell.name || '').toLowerCase() ? 5 : 0;
      const score = base + canonical + (spell.tier === 'ultimate' ? 3 : 0);
      if (!best || score > best.score) best = { spell, term: term.term, score, misspelled: detail.misspelled, corrections: detail.corrections };
    }
  }
  if (!best) return null;
  // Correct only the winning name's forgiven words when scoring chant keywords.
  // This keeps a typo in a power-word name from losing both its keyword and 10%.
  const corrections = new Map((best.corrections || []).map(({ index, word }) => [index, word]));
  let index = 0;
  const powerText = raw.replace(/[a-z]+(?:['’][a-z]+)*|&/gi, (word) => corrections.get(index++) || word);
  return { spell: best.spell, matched: best.term, misspelled: best.misspelled, powerText };
}

/**
 * Words that appear in more than one spell's name and so cannot, on their own,
 * tell two spells apart.
 *
 * Kept at module scope because the suggestion code below and any future caller
 * should agree on what counts as "generic"; a per-call copy would drift.
 */
const GENERIC_NAME_WORDS = new Set([
  'ball', 'throw', 'cutter', 'heal', 'orb', 'bolt', 'blast', 'strike',
]);

/**
 * The best few spells to suggest while the player is mid-chant.
 *
 * The column is a coach, not a spellbook: it answers "what are these words
 * reaching for?". Two things drive that answer, and only two:
 *
 *   1. **The elements the words name.** `analyzeChant` scores every element the
 *      chant mentions, and all of those scores arrive here as `elementScores`.
 *      A chant that says "flame and frost" is *both*, and a spell of either
 *      school is a fair suggestion — that is why this takes the whole spread
 *      rather than the single winning element. Weak mentions still count, just
 *      less.
 *
 *   2. **The keywords themselves.** If a word of the chant appears in a spell's
 *      own name ("cutter" → Wind Cutter, "storm" → Firestorm) that is the
 *      strongest signal there is short of typing the whole name.
 *
 * A single `hint` element is still accepted, because that is what the analyser
 * used to hand over; it is folded into the same weighting so an older caller
 * behaves like a chant that named one element strongly.
 *
 * Ranking, in the order it is applied:
 *
 *   1. the spell the chant is already naming is excluded — you do not need to be
 *      told to cast what you are casting
 *   2. a spell whose name is being typed, in full or in part, comes first
 *   3. then spells by how strongly their schools are named in the chant
 *   4. then mastery, so the column favours the school you already practise
 *   5. then cost, so the list is never empty and never absurd
 *
 * @param {string} text the chant so far
 * @param {object[]} spells every castable spell known to the player
 * @param {object} [opts]
 * @param {string|null} [opts.hint] legacy single-element hint
 * @param {Record<string, number>} [opts.elementScores] per-element weights from
 *   the analyser; this is the main signal
 * @param {string[]} [opts.keywords] the significant words of the chant, so a
 *   suggestion can say *why* it was offered
 * @param {(element: string) => number} [opts.masteryOf]
 * @param {number} [opts.limit]
 */
export function recommendSpells(
  text,
  spells,
  { hint = null, elementScores = null, keywords = [], masteryOf = () => 0, limit = 3 } = {},
) {
  if (!Array.isArray(spells) || !spells.length) return [];
  /*
   * Nothing typed, nothing to advise. The column should answer what you are
   * reaching for, never open with three arbitrary spells that happen to be
   * cheap.
   */
  const raw = String(text || '');
  if (!raw.trim()) return [];

  const flat = raw.toLowerCase();
  const named = namedSpellIn(text, spells);

  /*
   * Normalise the element signal.
   *
   * `elementScores` from the analyser is unbounded (it is a sum of word
   * weights), so it is divided by its own maximum. That makes "the chant's
   * strongest element" worth 1.0 and a passing mention worth its true fraction
   * of that — a single word of frost in a chant about flame is a weak nudge
   * rather than a tie.
   */
  const scores = { ...(elementScores || {}) };
  if (hint) {
    // A legacy hint is treated as a strong mention unless the scores already
    // say more.
    scores[hint] = Math.max(scores[hint] || 0, 1);
  }
  let topScore = 0;
  for (const v of Object.values(scores)) if (v > topScore) topScore = v;
  const elementWeight = (element) => (topScore > 0 ? (scores[element] || 0) / topScore : 0);

  /*
   * The chant's own words, as a set. A spell name sharing one of these is a
   * much stronger match than sharing a school, so they score high.
   */
  const wordSet = new Set(
    (keywords && keywords.length ? keywords : flat.split(/[^a-z]+/))
      .map((w) => String(w).toLowerCase())
      .filter((w) => w.length > 2),
  );

  const scored = spells.map((spell) => {
    let score = 0;
    const reasons = [];
    const matchedKeywords = [];

    /*
     * A spell named outright is excluded from the list entirely (see below), but
     * it must still not leak its keywords into the ranking — "fireball" would
     * otherwise make every other "*ball" spell look like a match. `isNamed`
     * records that and the keyword loop skips it.
     */
    const isNamed = Boolean(named && named.spell.id === spell.id);

    /*
     * Generic nouns are not keywords.
     *
     * "ball", "throw", "cutter", "heal" — every basic spell carries one, so
     * matching on them means typing any spell's name suggests all the others.
     * They are still real signals when the *chant* leads with them ("cutter"
     * alone → Wind Cutter), which the fallback below handles; they just must not
     * be what breaks a tie between unrelated spells.
     */
    if (isNamed) {
      score += 1000;
      reasons.push('named in your chant');
    }

    /*
     * Keyword overlap with the spell's own name.
     *
     * "wind" → Wind Cutter; "cutter" → Wind Cutter; "storm" → Firestorm. Each
     * shared word of three letters or more counts, and a word that is the whole
     * first word of the name counts more than one buried later ("Fire" in
     * "Firestorm" is a better match than "Storm" in "Firestorm" only because it
     * leads — both are real signals, so the gap is small).
     */
    const nameWords = spell.name.toLowerCase().split(/[^a-z]+/).filter((w) => w.length > 2);

    /*
     * A named spell's own name words are already in the chant, so they would
     * match trivially and tell us nothing. Its *aliases* are different: a player
     * who types "cutter" has named Wind Cutter using a word that is nowhere in
     * its title, and that alias is the reason the spell is castable — so it is
     * also the reason the column should be able to answer.
     */
    const aliasWords = (spell.aliases || [])
      .flatMap((a) => String(a).toLowerCase().split(/[^a-z]+/))
      .filter((w) => w.length > 2);

    const ownWords = new Set(isNamed ? aliasWords : [...nameWords, ...aliasWords]);

    for (const nw of ownWords) {
      if (GENERIC_NAME_WORDS.has(nw)) {
        /*
         * A generic word only counts when it is the *whole* chant — that is the
         * player reaching for the spell by its distinctive half. "cutter" on its
         * own is a real request for Wind Cutter; "ball" inside a longer chant
         * about fire is not a request for Water Ball.
         */
        /*
         * Compare against the whole chant, not the keyword set: `wordSet` is the
         * analyser's significant words, and a lone "cutter" may already be the
         * named spell (Wind Cutter), so it never reaches here as a keyword.
         */
        const bare = flat.replace(/[^a-z]/g, ' ').trim().replace(/\s+/g, ' ');
        if (bare === nw) {
          score += 120;
          matchedKeywords.push(nw);
        }
        continue;
      }
      if (wordSet.has(nw)) {
        const lead = nameWords[0] === nw;
        score += lead ? 150 : 95;
        matchedKeywords.push(nw);
      } else if (nw.length > 3 && flat.includes(nw)) {
        // A partial word being typed: "windcu" still points at Wind Cutter.
        score += 55;
        matchedKeywords.push(nw);
      }
    }
    if (matchedKeywords.length && !isNamed) {
      /*
       * Say what was matched in the player's terms. "matches 'fire'" is
       * unhelpful when the spell is called Fireball — of course it does. The
       * reason is only worth showing when the shared word is *not* the obvious
       * one, so a name-word match falls back to the school wording instead.
       */
      const obvious = nameWords[0] === matchedKeywords[0];
      if (obvious) {
        reasons.push('name fits your words');
      } else {
        reasons.push(`“${matchedKeywords[0]}” is in its name`);
      }
    }

    /*
     * School weight, summed across *every* school the spell belongs to, so a
     * fusion is suggested by either of its halves. This is what makes an
     * elemental chant surface that element's spells even when no name overlaps.
     */
    let schoolWeight = 0;
    let bestSchool = null;
    for (const school of spell.schools || []) {
      const w = elementWeight(school);
      if (w > 0) {
        schoolWeight += w;
        if (!bestSchool || w > elementWeight(bestSchool)) bestSchool = school;
      }
    }
    if (schoolWeight > 0) {
      score += schoolWeight * 130;
      if (!matchedKeywords.length) {
        /*
         * Say what the chant named, not what the spell is.
         *
         * This used to read "fire school", which is a fact about the spell that
         * the player can already see from its colour and its pips. The useful
         * sentence is the one that connects their words to the suggestion: they
         * said something fiery, so fiery spells came up. A fusion names both
         * halves, because that is why it is in the list at all.
         */
        const named = (spell.schools || []).filter((el) => elementWeight(el) > 0);
        const labels = named.map((el) => (ELEMENT_INFO[el]?.name || el).toLowerCase());
        reasons.push(
          labels.length > 1
            ? `your ${labels.slice(0, -1).join(' and ')} words`
            : `your ${labels[0] || 'element'} words`,
        );
      }
    }

    const mastery = Math.max(0, ...(spell.schools || []).map((s) => masteryOf(s) || 0));
    if (mastery > 0) {
      score += mastery * 14;
      if (!reasons.length) reasons.push(`mastery ${mastery}`);
    }

    // Bound but never practised still beats nothing; cheaper spells are more
    // likely to be castable right now, which is the point of a suggestion.
    score += Math.max(0, 30 - spell.mana);

    return { spell, score, reasons, matchedKeywords };
  });

  /*
   * Only offer what the typed words actually point at.
   *
   * Without this filter the list always contains three spells, and on a blank
   * or off-topic chant they are just the cheapest ones — which is exactly the
   * "arbitrary spells dressed as advice" the column is meant to avoid. A spell
   * qualifies if any keyword overlapped or any of its schools was named.
   */
  /*
   * Exclude the spell being named *before* ranking, not after.
   *
   * Doing it the other way round was a real bug: the named spell scored 1000,
   * sorted to the top, then got filtered out — and because the slice had already
   * happened, the list came back one short and filled with the cheapest filler.
   * Typing "burning fireball" offered Water Ball.
   *
   * The five *starting* spells are the exception: they are castable from the
   * very first minute, so naming one is exactly when a player most needs to be
   * reminded the others exist. The test is an explicit flag rather than
   * `tier === 'basic'`, because tree nodes use "basic" as an ordinary tier word
   * and a node called "Air Gust" is not one of the starting kit.
   */
  const namedIsStartingKit = Boolean(named && named.spell.startingKit);
  const candidates = named && !namedIsStartingKit
    ? scored.filter((r) => r.spell.id !== named.spell.id)
    : scored;

  /*
   * A spell is relevant when the chant actually reached it.
   *
   * This used to test for a reason ending in "school", which coupled the filter
   * to the exact wording of the reason — so rewording that sentence to "your
   * fire words" silently emptied the entire column. The filter now asks the
   * question directly: did any of this spell's schools appear in the chant? The
   * answer is a fact about the analysis, not about a label.
   */
  let relevant = candidates.filter(
    (r) =>
      r.matchedKeywords.length > 0 ||
      (r.spell.schools || []).some((el) => elementWeight(el) > 0),
  );

  /*
   * If the chant already names a spell, offer its neighbours instead of nothing.
   *
   * "rock throw" is a complete, castable spell — excluding it is right, but
   * returning an empty column for someone who has just named a spell reads as
   * the coach having given up. Anything sharing a school with what they named is
   * a fair next suggestion.
   */
  /*
   * A chant that names a spell is a complete spell, so the named one is excluded
   * and the interesting question is what else those words point at. With only
   * the five basics bound, "rock throw" and "heal me" name the *only* spell of
   * their school — so there is nothing to say, and an empty column is honest.
   *
   * What is not acceptable is the column going blank while the player is still
   * typing, which reads as the coach having given up. So the last resort is a
   * single hint rather than a list: if the words point at a school we know of,
   * say so, and leave the casting to them.
   */
  if (!relevant.length) return [];


  /*
   * A named basic is useful to show, but it is the least useful thing to show
   * *first* — the player can already read the name they typed. It is pushed
   * behind everything else and only appears if the column would otherwise be
   * short.
   */
  relevant.sort((a, b) => {
    if (namedIsStartingKit && named) {
      const aNamed = a.spell.id === named.spell.id;
      const bNamed = b.spell.id === named.spell.id;
      if (aNamed !== bNamed) return aNamed ? 1 : -1;
    }
    return b.score - a.score || a.spell.name.localeCompare(b.spell.name);
  });
  return relevant.slice(0, limit);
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

  /*
   * Compare on the squashed form as well as the spaced one.
   *
   * Someone typing the compound spelling of a two-word name — `dawnfire` for
   * "Dawn Fire" — is still typing that name, but the first spaced word of the
   * term is `dawn` and the typed word is `dawnfire`, which does not start with
   * it the other way round. Matching the squashed prefix catches both habits
   * with one comparison.
   */
  const squashedWord = squash(word);
  let best = null;
  for (const spell of spells) {
    for (const { term } of matcherFor(spell)) {
      const first = term.split(' ')[0];
      const squashedFirst = squash(first);
      const spaced = first.startsWith(word);
      const joined = squashedWord.length >= 2 && squashedFirst.startsWith(squashedWord);
      if (!spaced && !joined) continue;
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

/** Resolve the composer's submit gate with the same forgiving matcher as casting. */
export function chantNameOutcome(text, spells) {
  const raw = String(text || '');
  if (!raw.trim()) return { state: 'none', hits: [], partial: null };
  const hits = spellNameMatches(raw, spells);
  const recognized = namedSpellIn(raw, spells);
  if (recognized) return { state: 'exact', hits, partial: null, misspelled: recognized.misspelled, recognized };
  if (hits.length) return { state: 'exact', hits, partial: null, misspelled: false };
  const partial = partialSpellName(raw, spells);
  return { state: partial ? 'partial' : 'none', hits: [], partial };
}
