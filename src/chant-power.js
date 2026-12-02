/**
 * MAGE ARENA — how much a chant is worth.
 *
 * The rule the arena runs on:
 *
 *   A bare name is half a spell. One line of verse makes it whole. Every line
 *   after that, and every word of power in it, adds a little more.
 *
 * So "fireball" is exactly twice as cheap as it should be, and "fireball" on its
 * own line inside a couplet is the full spell. This module is the whole of that
 * rule, kept away from the game so it can be measured instead of admired.
 *
 * Nothing here knows about damage, mana or cooldowns — it returns a multiplier
 * and a receipt explaining it. `magic.js` decides what a multiplier is worth.
 */

/**
 * The words that make a chant stronger without changing what it is.
 *
 * These are crafting words, not colour words: a fire chant is already fire, and
 * saying "burning" should make it hotter rather than make it more fiery. They
 * are counted multiplicatively but with diminishing returns, so a wall of
 * adjectives is worth more than one and much less than a good line of verse.
 *
 * Words are matched after `normalizeKeyword` (lowercased, punctuation stripped).
 * Multi-word keys are matched as phrases against the same normalised text.
 */
export const POWER_WORDS = [
  // --- heat, force and destruction -------------------------------------------
  'burning', 'blazing', 'searing', 'scorching', 'molten', 'infernal',
  'frozen', 'freezing', 'bitter', 'glacial',
  'crushing', 'shattering', 'sundering', 'ruinous', 'devastating', 'cataclysmic',
  'howling', 'roaring', 'thunderous', 'shrieking', 'bellowing',
  'radiant', 'blinding', 'brilliant', 'dazzling',
  'hollow', 'withering', 'consuming', 'unmaking', 'unbound', 'relentless',

  // --- scale and permanence --------------------------------------------------
  'ancient', 'elder', 'primeval', 'forgotten', 'fabled', 'legendary',
  'infinite', 'endless', 'eternal', 'everlasting', 'timeless',
  'absolute', 'supreme', 'sovereign', 'almighty', 'ultimate',
  'true', 'pure', 'perfect', 'flawless',

  // --- the arena's own vocabulary --------------------------------------------
  'astral', 'astralfire', 'starlight', 'skyfire', 'sunfire', 'moonfire',
  'voidfire', 'voidborn', 'worldbreaker', 'sunbreaker', 'stormborn',
  'bloodforged', 'stormforged', 'starforged', 'runebound', 'godforged',

  // --- classic incantation furniture -----------------------------------------
  'invoke', 'invoking', 'summon', 'summoning', 'conjure', 'conjuring',
  'command', 'commanding', 'unleash', 'unleashing', 'release', 'releasing',
  'behold', 'hark', 'arise', 'awaken', 'rise', 'descend', 'shatter', 'break',
  'hurl', 'hurls', 'strike', 'strikes', 'rend', 'rends', 'smite', 'smites',
  'obey', 'answer', 'hear', 'attend', 'yield',

  // --- multi-word power phrases ----------------------------------------------
  'by the light', 'by the flame', 'by the storm', 'by the deep', 'by the stone',
  'from the deep', 'from the void', 'from the sky', 'from the stars',
  'of the abyss', 'of the ancients', 'of the old world', 'of the first flame',
  'world breaker', 'skysplitter', 'storm bringer', 'dawnbringer', 'nightbringer',
];

const POWER_SET = new Set(POWER_WORDS);

/**
 * How many power words are in a phrase.
 *
 * Counts each distinct word once: repeating "burning burning burning" is one
 * idea said three times, and should not pay three times.
 */
export function powerWordsIn(text) {
  const flat = ` ${String(text || '')
    .toLowerCase()
    .replace(/[^a-z\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()} `;
  if (!flat.trim()) return [];

  const found = new Set();

  // Multi-word phrases first, matched with word boundaries.
  for (const phrase of POWER_WORDS) {
    if (!phrase.includes(' ')) continue;
    if (flat.includes(` ${phrase} `)) {
      found.add(phrase);
      // A phrase also claims its words, so "by the light" does not additionally
      // count as the stray word "light" if that ever becomes a keyword.
      for (const w of phrase.split(' ')) found.add(w);
    }
  }

  // Then single words.
  for (const raw of flat.trim().split(' ')) {
    if (POWER_SET.has(raw)) found.add(raw);
  }

  return [...found].filter((w) => w !== 'the' && w !== 'of' && w !== 'by' && w !== 'from');
}

/** Non-empty, non-whitespace lines: a chant's line count. */
export function countLines(text) {
  return String(text || '')
    .split('\n')
    .filter((line) => line.trim().length > 0).length;
}

/**
 * How much a keyword is worth.
 *
 * Diminishing: the first is worth a fifth again, and each one after that adds
 * less, so five keywords are strong (×~1.7) and ten are still strong rather than
 * absurd (×~2.1). The cap is deliberate — a chant should reward craft, and the
 * line count is the better lever for real power.
 */
export function keywordMultiplier(count) {
  if (!(count > 0)) return 1;
  // 1 + 0.2 * (1 + 0.75 + 0.75^2 + ...) — a geometric tail.
  let sum = 0;
  let term = 1;
  for (let i = 0; i < count; i++) {
    sum += term;
    term *= 0.75;
  }
  return 1 + 0.2 * sum;
}

/** Every multiplier that went into a chant's final strength. */
export const LINE_BONUS = [
  // Index is the line count; 0 and 1 are both "one line or none".
  { lines: 0, multiplier: 0.55 }, // a bare element word, not even a spell name
  { lines: 1, multiplier: 1.0 }, // one line: a whole spell
  { lines: 2, multiplier: 1.3 },
  { lines: 3, multiplier: 1.6 },
  { lines: 4, multiplier: 1.95 },
  { lines: 5, multiplier: 2.3 },
];

/** The line multiplier for a chant of `n` lines, past the table it keeps climbing. */
export function lineMultiplier(n) {
  const lines = Math.max(0, Math.floor(n));
  if (lines < LINE_BONUS.length) return LINE_BONUS[lines].multiplier;
  // +0.35 a line after the table, soft-capped so a huge chant is not a cheat.
  const extra = 0.35 * (lines - (LINE_BONUS.length - 1));
  return Math.min(6.5, LINE_BONUS[LINE_BONUS.length - 1].multiplier + extra);
}

/**
 * Score a chant.
 *
 * `named` is true when the chant names a spell outright ("fireball"). A named
 * spell spoken bare is half strength; a named spell inside a line is whole.
 *
 * Returns the multiplier plus the parts that made it, so the HUD and the tests
 * can both read the same arithmetic.
 */
// eslint-disable-next-line no-unused-vars -- `named` is kept for callers that know
// they named a spell; the scoring itself is purely about the words.
export function chantStrength(text, { named = false } = {}) {
  const lines = countLines(text);
  const words = powerWordsIn(text);
  const wordCount = countWords(text);

  /*
   * "Bare" means a name and nothing else: one line, one or two words, no word of
   * power in it. That covers a named spell ("fireball") and a raw element
   * ("fire") alike, because both are the player doing the minimum.
   *
   * A *keyword on its own* is not bare — but it is not a line of verse either.
   * It used to score the first rung of the line table (×1.2) while a whole
   * spoken line scored ×1.0, which meant "burning" beat a real chant. A lone
   * word of power is now a name that happens to be potent: half base, then its
   * own keyword bonus, so adding a keyword to a bare name always helps and a
   * bare keyword never outranks a line.
   */
  const loneWord = wordCount <= 2 && lines <= 1;
  const bare = loneWord;

  const keywordMul = keywordMultiplier(words.length);
  const base = bare ? 0.5 : lineMultiplier(lines);

  /*
   * The power of a chant is the base it earns for how it is *spoken* (bare name,
   * or a line, or several) times what it earns for the words of power inside it.
   * One line of chant is the full base; keywords only ever add on top.
   */
  const multiplier = Math.min(6.5, base * keywordMul);

  return {
    multiplier: Math.round(multiplier * 1000) / 1000,
    bare,
    // Kept distinct from `bare`: a lone keyword is bare in shape but carries
    // strength, and the HUD says different things about each.
    loneKeyword: bare && words.length > 0,
    lines,
    words: words.length,
    lineMultiplier: base,
    keywordMultiplier: keywordMul,
    keywords: words,
  };
}

function countWords(text) {
  const m = String(text || '').trim().match(/[A-Za-z']+/g);
  return m ? m.length : 0;
}
