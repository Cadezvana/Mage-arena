/**
 * MAGE ARENA — what a spell *looks like*, read from what it says it does.
 *
 * A spell already has a school and a substance. Neither of those is enough to
 * make it look like its own description. Every zone spell was the same flat
 * ring, every beam the same bar of light, so "Sanctuary Spring" — a pool that
 * heals and purifies — arrived as a damaging orange disc, and "Heaven's Gate" —
 * a pillar of light descending from the sky — arrived as whatever generic shape
 * its delivery happened to be.
 *
 * The fix is one more layer of *data* between the spell and the renderer. Each
 * archetype below names a visual form and lists the words that imply it. The
 * classifier reads the spell's own combat text (the sentence that says what it
 * does) and its name, picks the archetype that its words argue for most
 * strongly, and the renderer draws that form.
 *
 * Deliberately kept out of the Three.js module for the same reason
 * `substance.js` is: the *decision* that Sanctuary Spring is a healing spring is
 * a fact about the text, and should be provable by a test that never opens a
 * browser.
 */

/**
 * Visual archetypes.
 *
 * `words` are matched against the spell's combat text and name. A word further
 * down a list is worth less than one at the top, so the ordering inside each
 * entry is itself the ranking: "pillar" is a stronger claim about a spell than
 * "light" is.
 *
 * `form` names the geometry the renderer builds. `ground` means the effect owns
 * a place on the floor and should draw its own circle there. `sky` means it
 * descends from above and should be visible there first.
 */
export const ARCHETYPES = [
  {
    id: 'spring',
    form: 'pool',
    label: 'Spring',
    /*
     * Healing water. The words are the ones a spell uses when it means "stand
     * in this and be made well" — pool, spring, font, well — plus the verbs
     * that make it a place rather than a moment.
     */
    words: ['spring', 'pool', 'font', 'well', 'fountain', 'grove', 'oasis', 'consecrat', 'purif', 'cleanse', 'regenerat', 'sanctuary'],
    ground: true,
    heals: true,
    palette: 'water',
  },
  {
    id: 'gate',
    form: 'pillar',
    label: 'Gate',
    /*
     * Something arriving from above, or a door being opened. This is the
     * Heaven's Gate case: a column of light that has to be seen coming down
     * from the sky, with the circles that channel it visible above the arena.
     */
    words: ['pillar', 'column', 'descend', 'heaven', 'sky', 'gate', 'portal', 'celestial'],
    ground: true,
    sky: true,
    palette: 'light',
  },
  {
    id: 'judgement',
    form: 'rain',
    label: 'Judgement',
    words: ['rain', 'hail', 'meteor', 'shower', 'barrage', 'volley', 'fall', 'impact', 'strikes from above'],
    ground: true,
    sky: true,
  },
  {
    id: 'bloom',
    form: 'bloom',
    label: 'Bloom',
    words: ['bloom', 'blossom', 'flower', 'garden', 'grove', 'tree', 'roots', 'root', 'seed', 'sprout'],
    ground: true,
  },
  {
    id: 'collapse',
    form: 'implode',
    label: 'Collapse',
    words: ['collapse', 'collaps', 'implod', 'singularity', 'black hole', 'devour', 'consum', 'hollow', 'void', 'vacuum', 'draw in', 'drains', 'drain', 'pulls in', 'compresses'],
  },
  {
    id: 'wreath',
    form: 'orbit',
    label: 'Wreath',
    words: ['orbit', 'ring', 'halo', 'around you', 'circles you', 'wreath', 'crown of', 'aura'],
    ground: false,
  },
  {
    id: 'chain',
    form: 'chain',
    label: 'Chain',
    words: ['chain', 'leap', 'fork', 'branch', 'scatter', 'split', 'arcing'],
  },
  {
    id: 'wall',
    form: 'wall',
    label: 'Wall',
    words: ['wall', 'barrier', 'shield', 'ward', 'bulwark', 'fortress', 'aegis', 'dome', 'bubble'],
  },
  {
    id: 'lance',
    form: 'lance',
    label: 'Lance',
    words: ['lance', 'spear', 'javelin', 'arrow', 'needle', 'spike', 'pierce', 'impale', 'thrust'],
  },
  {
    id: 'blade',
    form: 'blade',
    label: 'Blade',
    words: ['blade', 'slash', 'cut', 'scythe', 'cleave', 'sweep', 'crescent', 'gash', 'rend'],
  },
  {
    id: 'aura',
    form: 'aura',
    label: 'Aura',
    /*
     * Armour, veils and enchantments — the spells that are worn rather than
     * thrown. Before this existed, "Frozen Shell" and "Stone Skin" were classified
     * by whatever shape word happened to appear in their sentence, so a defensive
     * buff could come out as a projectile. Anything that says it encases,
     * hardens, shields or absorbs is a ring around the caster.
     */
    /*
     * Deliberately does *not* include the bare word "armour".
     *
     * Half the attack spells in the tree talk about armour — they pierce it,
     * strip it, ignore it — so matching the word alone classified "Shadow Bolt"
     * and "Sandblast" as things the mage wears. These are the phrases that mean
     * the spell is *made of* protection, not that it is good against it.
     */
    words: ['shell', 'skin', 'veil', 'cloak', 'mantle', 'aegis', 'ward', 'shield', 'encase', 'harden', 'absorbs damage', 'enchant', 'barrier', 'bubble', 'immune to'],
    ground: true,
    self: true,
    palette: 'light',
  },
  {
    id: 'cage',
    form: 'cage',
    label: 'Cage',
    /*
     * A trap that holds something in place. Distinct from a wall, which is a line
     * you put between yourself and a charge, and from a zone, which is ground
     * you make dangerous. A cage is bars, and it has to look like bars.
     */
    words: ['cage', 'prison', 'snare', 'bind', 'trap', 'shackle', 'fetter', 'jail'],
    ground: true,
    palette: 'air',
  },
  {
    id: 'trench',
    form: 'trench',
    label: 'Trench',
    /*
     * Ground that has been cut open — a fissure, a trench, a sinkhole. It reads
     * as a channel rather than a disc: a long dark opening in the floor with
     * something moving in it. Distinct from a wall because it is sunk, and from
     * a zone because its shape is a *line*.
     */
    words: ['trench', 'fissure', 'sinkhole', 'chasm', 'rift', 'crack', 'pit', 'ravine'],
    ground: true,
    palette: 'earth',
  },
  {
    id: 'tempest',
    form: 'vortex',
    label: 'Tempest',
    /*
     * Anything that spins: a tornado, a storm, a blizzard, a sandstorm. The
     * vortex form already existed for it but the word list did not reach the
     * weather, so "Blizzard" and "Sandstorm" were coming out as generic fields.
     */
    words: ['tempest', 'tornado', 'cyclone', 'whirlwind', 'storm', 'blizzard', 'sandstorm', 'gale', 'maelstrom', 'hurricane'],
    ground: true,
    palette: 'air',
  },
  {
    id: 'beam',
    form: 'beam',
    label: 'Beam',
    words: ['beam', 'ray', 'laser', 'lance of light', 'line of', 'stream', 'jet'],
  },
  {
    id: 'nova',
    form: 'nova',
    label: 'Nova',
    words: ['nova', 'burst', 'explode', 'erupt', 'detonat', 'shockwave', 'outward', 'all around', 'every direction'],
  },
  {
    id: 'miasma',
    form: 'miasma',
    label: 'Miasma',
    words: ['plague', 'poison', 'curse', 'miasma', 'rot', 'blight', 'corrupt', 'wither', 'decay', 'disease'],
  },
  {
    id: 'vortex',
    form: 'vortex',
    label: 'Vortex',
    words: ['vortex', 'whirl', 'spiral', 'twister', 'cyclone', 'tornado', 'maelstrom', 'swirl'],
  },
  {
    id: 'prism',
    form: 'prism',
    label: 'Prism',
    words: ['prism', 'rainbow', 'spectrum', 'refract', 'facet', 'kaleidoscop', 'shimmer'],
  },
];

/** Lookup by id, so callers can name an archetype without importing the list. */
export const ARCHETYPE_BY_ID = Object.fromEntries(ARCHETYPES.map((a) => [a.id, a]));

/**
 * Score one archetype against a body of text.
 *
 * A whole-word hit is worth more than a stem hit, and an earlier word in the
 * list is worth more than a later one. Summing means a spell that says "pool"
 * three times beats one that mentions "heal" once, which is the behaviour a
 * reader would expect: the text is arguing for the pool.
 */
function scoreArchetype(text, archetype) {
  let score = 0;
  for (let i = 0; i < archetype.words.length; i++) {
    const word = archetype.words[i];
    // Earlier words are stronger claims; the decline is gentle so a long list
    // does not make its tail worthless.
    const weight = 1 + (archetype.words.length - i) / archetype.words.length;
    if (containsWord(text, word)) score += weight * 2;
  }
  return score;
}

/**
 * Does `text` contain `word` as a whole word (or as the start of one)?
 *
 * The distinction matters more than it sounds. A plain `includes` found "rain"
 * inside "drains" and turned Black Hole into a rain of meteors; it found "rot"
 * inside "root" and "arc" inside "arcane". Every one of those is a false
 * positive that silently overrode the archetype the spell was actually
 * describing, and there is no error to notice because the spell still draws
 * *something*.
 *
 * A trailing letter class allows stems: "purif" matches "purifies", "erupt"
 * matches "erupts", which is why the word lists are written as stems. A
 * multi-word phrase is matched as a phrase.
 */
function containsWord(text, word) {
  const escaped = word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  // A phrase like "drops from" keeps its space; a stem ends in a letter and may
  // continue into an inflection.
  const tail = /[a-z]$/.test(word) ? '[a-z]*' : '';
  return new RegExp(`\\b${escaped}${tail}\\b`).test(text);
}

/**
 * Classify a spell into a visual archetype.
 *
 * Reads the *combat* sentence first because that is the one that says what the
 * spell actually does; the name is a weaker signal and is weighted down. The
 * blurb is read last and only lightly, because it is prose about how the spell
 * feels rather than a claim about its shape.
 *
 * Returns `null` when nothing in the text argues for a particular form, which
 * tells the renderer to fall back to the shape its delivery implies. That is a
 * real answer and not a failure: some spells genuinely are "a bolt of fire".
 *
 * @param {{name?: string, combat?: string, desc?: string, tier?: string, delivery?: string}} spell
 * @returns {object|null}
 */
export function archetypeOf(spell = {}) {
  const combat = String(spell.combat || '').toLowerCase();
  const name = String(spell.name || '').toLowerCase();
  const desc = String(spell.desc || '').toLowerCase();
  if (!combat && !name && !desc) return null;

  let best = null;
  for (const archetype of ARCHETYPES) {
    // The combat sentence is the authority on what the spell does.
    /*
     * The name is weighted above the combat text, not below it.
     *
     * A spell called "Voidfire Tornado" is a tornado whatever else its sentence
     * mentions — the sentence goes on to say it drains, which is true, but the
     * name is the spell's own claim about its shape. Prose about what it does
     * follows the noun; it does not replace it.
     */
    const score =
      scoreArchetype(combat, archetype) * 1.0 +
      scoreArchetype(name, archetype) * 1.6 +
      scoreArchetype(desc, archetype) * 0.45;
    if (score <= 0) continue;
    // Ties go to the archetype declared first, which is the more specific form.
    if (!best || score > best.score) best = { archetype, score };
  }
  if (!best) return null;
  return { ...best.archetype, score: best.score };
}

/**
 * Words that mean "this spell heals", for the renderer's benefit.
 *
 * Separate from the archetype because healing is orthogonal to form: a spring
 * heals, but so does a beam, and a spell should not be drawn as a pool merely
 * because it restores health.
 */
const HEAL_WORDS = ['heal', 'regenerat', 'mend', 'restore', 'regen', 'revive', 'purif', 'cleanse'];

/** True when the spell's own text says it restores health. */
export function healsOf(spell = {}) {
  const text = `${spell.combat || ''} ${spell.desc || ''}`.toLowerCase();
  return HEAL_WORDS.some((w) => text.includes(w));
}

/**
 * How long a spell's effect should stay on screen, in seconds.
 *
 * The spell's authored `duration`, floored so a persistent-looking effect is
 * never a single frame of flicker, and capped so nothing outlives its welcome
 * when a player walks away. Used by the renderer to keep a pillar of light
 * standing for the six seconds its description promises instead of flashing
 * once and vanishing.
 */
export function effectDuration(duration, archetype) {
  const authored = Number(duration) || 0;
  if (archetype && (archetype.sky || archetype.ground)) {
    // A place on the ground or a column in the sky is meant to be seen; give it
    // a real lifetime even when the tree forgot to author one.
    return Math.min(12, Math.max(3, authored || 4));
  }
  return Math.min(12, Math.max(0.6, authored || 0.6));
}

/**
 * The tier of a magic circle that suits a spell.
 *
 * Item: higher-tier magic should not draw the same ring as a basic spell. The
 * circle gets more rings, more runes and a wider footprint as the tier climbs,
 * which is why this returns a description rather than a single number.
 */
export const CIRCLE_TIERS = [
  { id: 'basic', rings: 1, runes: 12, radius: 1, spin: 0.3 },
  { id: 'intermediate', rings: 2, runes: 18, radius: 1.2, spin: 0.45 },
  { id: 'advanced', rings: 2, runes: 24, radius: 1.45, spin: 0.6 },
  { id: 'master', rings: 3, runes: 32, radius: 1.7, spin: 0.8 },
  { id: 'ultimate', rings: 4, runes: 44, radius: 2.1, spin: 1.05 },
  { id: 'transformation', rings: 5, runes: 56, radius: 2.5, spin: 1.3 },
];

/** The circle description for a tier id, defaulting to the plainest. */
export function circleFor(tier) {
  return CIRCLE_TIERS.find((t) => t.id === tier) || CIRCLE_TIERS[0];
}
