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
 * How much a word of power pays for its nth use.
 *
 * Saying a word once is worth full value. Saying it again is worth a fifth less,
 * and again less than that, geometrically, until a word you have already chanted
 * the bones out of is worth *nothing at all*. The floor is deliberately zero
 * rather than a small trickle: the point of the rule is that leaning on one
 * adjective is not a strategy, and a floor above zero would still reward spamming
 * it. Saying a fresh word always pays in full.
 */
export const REPEAT_FALLOFF = 0.62;

/** The value of the `nth` use of one word, 1-indexed. Exactly 0 past the tail. */
export function repeatWeight(nth) {
  if (!(nth >= 1)) return 0;
  const w = Math.pow(REPEAT_FALLOFF, nth - 1);
  // Below a rounding error it is over: stop pretending the eleventh "burning" counts.
  return w < 0.01 ? 0 : w;
}

/**
 * How many power words are in a phrase.
 *
 * Counts each *distinct* word once: repeating "burning burning burning" is one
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

/**
 * The power words in a chant, with how *much* each one is worth after repeats.
 *
 * `count` is how many times the word appears, `weight` what it actually pays
 * (1 for the first use, decaying geometrically, exactly 0 once the tail has run
 * out). Order is first appearance, so the receipt reads in the player's own
 * word order rather than alphabetically.
 */
export function powerWordUse(text) {
  const flat = ` ${String(text || '')
    .toLowerCase()
    .replace(/[^a-z\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()} `;
  if (!flat.trim()) return [];

  const order = [];
  const counts = new Map();
  const bump = (w) => {
    if (!counts.has(w)) {
      counts.set(w, 0);
      order.push(w);
    }
    counts.set(w, counts.get(w) + 1);
  };

  // Phrases claim their own words, same as powerWordsIn, so "by the light" is one
  // idea rather than three loose tokens.
  const words = flat.trim().split(' ');
  const claimed = new Set();
  for (const phrase of POWER_WORDS) {
    if (!phrase.includes(' ')) continue;
    if (!flat.includes(` ${phrase} `)) continue;
    for (const w of phrase.split(' ')) claimed.add(w);
    bump(phrase);
  }
  for (const raw of words) {
    if (claimed.has(raw)) continue;
    if (POWER_SET.has(raw)) bump(raw);
  }

  return order
    .filter((w) => w !== 'the' && w !== 'of' && w !== 'by' && w !== 'from')
    .map((word) => {
      const count = counts.get(word);
      return {
        word,
        count,
        weight: repeatWeight(count),
        // Every use after the first is diminished; this drives the HUD receipt.
        decayed: count > 1,
      };
    });
}

/** Non-empty, non-whitespace lines: a chant's line count. */
export function countLines(text) {
  return String(text || '')
    .split('\n')
    .filter((line) => line.trim().length > 0).length;
}

/** Each nonempty line with more than five words adds one mana to the cast. */
export function chantManaSurcharge(text) {
  return String(text || '').split(/\r?\n/).reduce((total, line) =>
    total + ((line.match(/[A-Za-z]+(?:['’][A-Za-z]+)*/g) || []).length > 5 ? 1 : 0), 0);
}

/** Ultimates retain their base strength but gain only half of extra chant power. */
export function ultimateChantMultiplier(multiplier) {
  const value = Math.max(0, Number(multiplier) || 0);
  return value <= 1 ? value : 1 + (value - 1) * 0.5;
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
  const n = Math.max(0, Number(count) || 0);
  if (n <= 0) return 1;
  /*
   * The same curve as before, but continuous rather than summed over whole
   * keywords: a keyword repeated past its useful life is worth a fraction of a
   * keyword, and the bonus has to be able to *shrink* as well as stop growing.
   * The series 1 + 0.75 + 0.75² … converges to 1/(1−0.75) = 4, so the bonus
   * tends to 1 + 0.2·4 = 1.8 for a chant made entirely of fresh words.
   */
  const FULL_SERIES = 4;
  const sum = FULL_SERIES * (1 - Math.pow(0.75, n));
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
/**
 * What a bare chant — one name, no verse — is worth.
 *
 * Exported because it is a balance number the tests assert against, and because
 * a value that appears in a comment, a test and a HUD string should have one
 * definition.
 */
export const BARE_CHANT = 0.62;

export function chantStrength(text, { named = false, bareIsFull = false } = {}) {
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
  /*
   * Bare means *one idea*, not "one or two words".
   *
   * A bare chant is a lone name or element: one line, no word of power, and at
   * most two distinct words ("fire ball"). Counting repetitions toward the limit
   * was a loophole — "fire fire fire" tripped past it and collected the full-line
   * base for saying one word three times. Repeats are not extra vocabulary, so
   * they must not buy extra strength.
   */
  const distinctWords = new Set(
    String(text || '').toLowerCase().match(/[a-z']+/g) || [],
  ).size;
  const loneName = distinctWords <= 2 && lines <= 1;
  const bare = loneName;

  /*
   * Keywords pay according to how *fresh* they are. The first use of a word is
   * worth its full share; repeating it decays geometrically until it is worth
   * nothing, so a chant of "burning burning burning" is not a stronger chant than
   * one that says "burning" once. `keywordMultiplier` takes the total weight, so
   * the dimishing-returns curve applies to how much new word-power a chant
   * actually carries.
   */
  const uses = powerWordUse(text);
  const keywordWeight = uses.reduce((sum, u) => sum + u.weight, 0);
  const keywordMul = keywordMultiplier(keywordWeight);
  /*
   * A bare chant is worth more than it used to be.
   *
   * At 0.5 a lone "fireball" did exactly half of its listed damage — 17 instead
   * of 34 — which made the fastest way to play feel like a punishment and pushed
   * everyone into writing verse just to reach par. 0.62 keeps the shape of the
   * rule (speaking a name is still cheaper than composing a line, and one line of
   * verse still beats a bare name) while making the simple chant a real option
   * rather than a tax.
   */
  /*
   * Standing in a Mana Zone removes the bare-name tax.
   *
   * The zone's promise is "the need to chant full lines or keywords to get base
   * power" is gone while you are inside it, so a lone name there earns the same
   * base a written line would. This is passed in rather than looked up here
   * because `chant-power.js` has no idea where the caster is standing — the
   * caller decides, and this function stays a pure function of the words.
   */
  const base = bare && !bareIsFull ? BARE_CHANT : lineMultiplier(lines);

  /*
   * The power of a chant is the base it earns for how it is *spoken* (bare name,
   * or a line, or several) times what it earns for the words of power inside it.
   * One line of chant is the full base; keywords only ever add on top.
   */
  const multiplier = Math.min(6.5, base * keywordMul);

  return {
    multiplier: Math.round(multiplier * 1000) / 1000,
    bare,
    // True when a bare name was paid at full base because a zone lifted the tax.
    bareTaxWaived: bare && bareIsFull,
    // Kept distinct from `bare`: a lone keyword is bare in shape but carries
    // strength, and the HUD says different things about each.
    loneKeyword: bare && words.length > 0,
    lines,
    words: words.length,
    // How much keyword power survived the repeat rule, and what was repeated.
    keywordWeight: Math.round(keywordWeight * 100) / 100,
    wordUses: uses,
    lineMultiplier: base,
    keywordMultiplier: keywordMul,
    keywords: words,
  };
}

function countWords(text) {
  const m = String(text || '').trim().match(/[A-Za-z']+/g);
  return m ? m.length : 0;
}
