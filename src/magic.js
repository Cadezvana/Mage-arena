/**
 * MAGE ARENA — chant analysis & spell scoring.
 *
 * Pure JS (no three.js) so it can be unit-tested in Node.
 *
 * Rules implemented:
 *  - Longer chants => stronger spells.
 *  - Element-aligned keywords (fire, flame, ember...) => much stronger.
 *  - Off-key words => only a slight boost (they still add length).
 *  - Rhyming line endings => a big boost.
 *  - Spell names ("I cast fireball") are detected for auto-submit.
 */

export const ELEMENTS = ['fire', 'water', 'air', 'earth'];

export const ELEMENT_INFO = {
  fire: {
    name: 'Fire',
    glyph: '△',
    color: 0xff6a2a,
    accent: 0xffcf6b,
    css: '#ff7a3c',
    cssAccent: '#ffd884',
    glow: 'rgba(255, 106, 42, 0.55)',
    ringColor: '#ff8a46',
  },
  water: {
    name: 'Water',
    glyph: '▽',
    color: 0x35b8ff,
    accent: 0xbdf1ff,
    css: '#3ec6ff',
    cssAccent: '#c6f3ff',
    glow: 'rgba(53, 184, 255, 0.55)',
    ringColor: '#5cd6ff',
  },
  air: {
    name: 'Air',
    glyph: '◇',
    color: 0xa9f2ff,
    accent: 0xffffff,
    css: '#aef4ff',
    cssAccent: '#ffffff',
    glow: 'rgba(174, 244, 255, 0.55)',
    ringColor: '#c8fbff',
  },
  earth: {
    name: 'Earth',
    glyph: '⬡',
    color: 0xb8834c,
    accent: 0xe4d798,
    css: '#c08d54',
    cssAccent: '#ecdf9f',
    glow: 'rgba(192, 141, 84, 0.55)',
    ringColor: '#d7a86a',
  },
  arcane: {
    name: 'Arcane',
    glyph: '✧',
    color: 0xd8c8ff,
    accent: 0xffffff,
    css: '#d8c8ff',
    cssAccent: '#ffffff',
    glow: 'rgba(216, 200, 255, 0.55)',
    ringColor: '#e6dcff',
  },
};

const LEXICON = {
  fire: {
    core: [
      'fire', 'flame', 'flames', 'flaming', 'blaze', 'blazing', 'burn', 'burning',
      'burnt', 'ember', 'embers', 'inferno', 'scorch', 'scorching', 'ignite',
      'ignition', 'pyre', 'magma', 'lava', 'wildfire', 'flare', 'heat', 'fiery',
      'smolder', 'smoulder', 'cinder', 'cinders', 'bonfire', 'pyromancy', 'sear',
      'searing', 'kindle', 'furnace', 'conflagration', 'phoenix', 'dragon', 'solar',
    ],
    secondary: [
      'sun', 'sunlight', 'smoke', 'spark', 'sparks', 'glow', 'glowing', 'radiance',
      'radiant', 'warmth', 'hot', 'crimson', 'orange', 'red', 'ash', 'soot',
      'volcano', 'torch', 'candle', 'fever', 'passion', 'rage',
    ],
  },
  water: {
    core: [
      'water', 'wave', 'waves', 'tide', 'tides', 'ocean', 'sea', 'rain', 'river',
      'flood', 'splash', 'aqua', 'liquid', 'ice', 'icy', 'frost', 'frozen', 'freeze',
      'freezing', 'snow', 'hail', 'geyser', 'riptide', 'deluge', 'stream', 'current',
      'torrent', 'waterfall', 'brine', 'lagoon', 'monsoon', 'swell', 'surge', 'azure',
      'hydro', 'neptune', 'kraken', 'abyss',
    ],
    secondary: [
      'blue', 'wet', 'damp', 'mist', 'misty', 'dew', 'lake', 'pond', 'droplet',
      'drop', 'drops', 'flow', 'flowing', 'cold', 'cool', 'glacier', 'coral',
      'pearl', 'moon', 'tear', 'tears', 'vapor', 'cloudburst', 'drown', 'deep',
    ],
  },
  air: {
    core: [
      'wind', 'winds', 'windy', 'air', 'gust', 'gusts', 'gale', 'breeze', 'cyclone',
      'tornado', 'thunder', 'lightning', 'storm', 'tempest', 'zephyr', 'squall',
      'whirlwind', 'sky', 'skies', 'hurricane', 'twister', 'vortex', 'breath',
      'thunderbolt', 'thunderclap', 'updraft', 'aether', 'atmosphere', 'turbulence',
      'sirocco', 'electric', 'static', 'voltage',
    ],
    secondary: [
      'cloud', 'clouds', 'cloudy', 'blow', 'blowing', 'swift', 'fast', 'whisper',
      'whispering', 'feather', 'feathers', 'flight', 'fly', 'flying', 'soaring',
      'soar', 'bolt', 'high', 'hollow', 'echo', 'song', 'silence', 'sigh',
      'kite', 'wing', 'wings', 'float', 'floating', 'drift', 'drifting',
    ],
  },
  earth: {
    core: [
      'earth', 'stone', 'stones', 'rock', 'rocks', 'boulder', 'ground', 'soil',
      'mountain', 'quake', 'quakes', 'tremor', 'terra', 'land', 'dirt', 'granite',
      'pebble', 'cliff', 'roots', 'root', 'iron', 'ore', 'steel', 'crystal',
      'geode', 'obsidian', 'basalt', 'quarry', 'cavern', 'cave', 'adamant',
      'titan', 'golem', 'bedrock', 'sandstone',
    ],
    secondary: [
      'heavy', 'hard', 'solid', 'deep', 'moss', 'mossy', 'vine', 'vines', 'bloom',
      'forest', 'tree', 'trees', 'grow', 'growth', 'dust', 'dusty', 'brown',
      'gold', 'golden', 'ancient', 'sturdy', 'mighty', 'sand', 'field', 'meadow',
      'thorn', 'thorns', 'bark', 'leaf', 'leaves',
    ],
  },
};

const INTENSIFIERS = new Set([
  'great', 'greater', 'grand', 'mighty', 'ancient', 'eternal', 'sacred', 'divine',
  'almighty', 'boundless', 'limitless', 'ultimate', 'supreme', 'cosmic', 'primal',
  'pure', 'true', 'vast', 'endless', 'undying', 'furious', 'wrathful', 'royal',
  'savage', 'violent', 'powerful', 'unstoppable', 'cataclysmic', 'world',
  'shattering', 'roaring', 'howling', 'searing', 'terrible', 'dread',
  'legendary', 'mythic', 'titanic', 'colossal', 'ruinous', 'absolute',
]);

const STOPWORDS = new Set([
  'i', 'a', 'an', 'the', 'and', 'or', 'but', 'to', 'of', 'with', 'without', 'my',
  'me', 'you', 'your', 'it', 'its', 'is', 'are', 'was', 'be', 'been', 'being',
  'by', 'from', 'in', 'on', 'at', 'as', 'so', 'that', 'this', 'these', 'those',
  'for', 'am', 'cast', 'casting', 'spell', 'chant', 'will', 'shall', 'let',
  'oh', 'o', 'upon', 'into', 'through', 'we', 'us', 'our', 'all', 'then', 'than',
  'now', 'here', 'there', 'where', 'when', 'who', 'what', 'do', 'does', 'did',
  'have', 'has', 'had', 'not', 'no', 'yes', 'if', 'else', 'out', 'up',
  'down', 'over', 'under', 'again', 'once', 'come', 'forth', 'rise', 'rising',
  'call', 'bring', 'give', 'take', 'make', 'command', 'commanding',
  'hear', 'see', 'feel', 'know', 'like', 'just', 'very', 'too', 'more', 'most',
]);

/** Spell names that auto-submit the chant when typed. Order matters for display. */
export const SPELL_NAMES = [
  // Fire
  { phrase: 'ember', element: 'fire', label: 'Ember' },
  { phrase: 'fireball', element: 'fire', label: 'Fireball' },
  { phrase: 'fire ball', element: 'fire', label: 'Fireball' },
  { phrase: 'flamestrike', element: 'fire', label: 'Flamestrike' },
  { phrase: 'flame strike', element: 'fire', label: 'Flamestrike' },
  { phrase: 'firestorm', element: 'fire', label: 'Firestorm' },
  { phrase: 'fire storm', element: 'fire', label: 'Firestorm' },
  { phrase: 'inferno', element: 'fire', label: 'Inferno' },
  { phrase: 'meteor', element: 'fire', label: 'Meteor' },
  { phrase: 'pyroblast', element: 'fire', label: 'Pyroblast' },
  { phrase: 'flamewave', element: 'fire', label: 'Flame Wave' },
  { phrase: 'flame wave', element: 'fire', label: 'Flame Wave' },
  // Water
  { phrase: 'ripple', element: 'water', label: 'Ripple' },
  { phrase: 'waterball', element: 'water', label: 'Waterball' },
  { phrase: 'water ball', element: 'water', label: 'Waterball' },
  { phrase: 'waterbolt', element: 'water', label: 'Waterbolt' },
  { phrase: 'water bolt', element: 'water', label: 'Waterbolt' },
  { phrase: 'tidal wave', element: 'water', label: 'Tidal Wave' },
  { phrase: 'geyser', element: 'water', label: 'Geyser' },
  { phrase: 'riptide', element: 'water', label: 'Riptide' },
  { phrase: 'deluge', element: 'water', label: 'Deluge' },
  { phrase: 'frostbolt', element: 'water', label: 'Frostbolt' },
  // Air
  { phrase: 'gust', element: 'air', label: 'Gust' },
  { phrase: 'cyclone', element: 'air', label: 'Cyclone' },
  { phrase: 'tornado', element: 'air', label: 'Tornado' },
  { phrase: 'thunderstrike', element: 'air', label: 'Thunderstrike' },
  { phrase: 'thunder strike', element: 'air', label: 'Thunderstrike' },
  { phrase: 'lightning bolt', element: 'air', label: 'Lightning Bolt' },
  { phrase: 'lightning', element: 'air', label: 'Lightning' },
  { phrase: 'tempest', element: 'air', label: 'Tempest' },
  { phrase: 'zephyr', element: 'air', label: 'Zephyr' },
  { phrase: 'wind blade', element: 'air', label: 'Wind Blade' },
  { phrase: 'windblade', element: 'air', label: 'Wind Blade' },
  { phrase: 'squall', element: 'air', label: 'Squall' },
  // Earth
  { phrase: 'pebble', element: 'earth', label: 'Pebble' },
  { phrase: 'earthquake', element: 'earth', label: 'Earthquake' },
  { phrase: 'quake', element: 'earth', label: 'Quake' },
  { phrase: 'boulder', element: 'earth', label: 'Boulder' },
  { phrase: 'stone spike', element: 'earth', label: 'Stone Spike' },
  { phrase: 'stonespike', element: 'earth', label: 'Stone Spike' },
  { phrase: 'rock throw', element: 'earth', label: 'Rock Throw' },
  { phrase: 'rockfall', element: 'earth', label: 'Rockfall' },
  { phrase: 'terra', element: 'earth', label: 'Terra' },
  { phrase: 'geode', element: 'earth', label: 'Geode' },
];

/**
 * The spellbook, keyed by element and ordered weakest -> strongest.
 *
 * `phrase` is the canonical incantation the player types; `tier` describes the
 * scale of the working; `cost` is its mana price when cast through a named
 * invocation (free-form chants are priced from their power instead).
 */
export const SPELLBOOK = {
  fire: [
    { label: 'Ember', phrase: 'ember', tier: 'Cantrip', cost: 6, blurb: 'A sputtering spark. Cheap, quick, and it still stings.' },
    { label: 'Fireball', phrase: 'fireball', tier: 'Rite', cost: 14, blurb: 'The workhorse of the school. A roiling sphere that bursts on impact.' },
    { label: 'Flamestrike', phrase: 'flamestrike', tier: 'Rite', cost: 18, blurb: 'A pillar of fire driven down onto a single target.' },
    { label: 'Flame Wave', phrase: 'flame wave', tier: 'Greater Rite', cost: 24, blurb: 'Fire that runs along the ground and scours everything in its path.' },
    { label: 'Firestorm', phrase: 'firestorm', tier: 'Grand Rite', cost: 32, blurb: 'The sky opens. Burning cinders rain across the arena.' },
    { label: 'Inferno', phrase: 'inferno', tier: 'Grand Rite', cost: 38, blurb: 'A sustained conflagration. The most destructive thing fire can do.' },
  ],
  water: [
    { label: 'Ripple', phrase: 'ripple', tier: 'Cantrip', cost: 6, blurb: 'A thin jet of water. Enough to stagger, not to drown.' },
    { label: 'Waterbolt', phrase: 'waterbolt', tier: 'Rite', cost: 14, blurb: 'A compressed lance of water that punches through a target.' },
    { label: 'Frostbolt', phrase: 'frostbolt', tier: 'Rite', cost: 18, blurb: 'Water pulled cold enough to burn. Leaves a rim of ice.' },
    { label: 'Tidal Wave', phrase: 'tidal wave', tier: 'Greater Rite', cost: 24, blurb: 'A wall of water that sweeps the field and drags foes down.' },
    { label: 'Geyser', phrase: 'geyser', tier: 'Greater Rite', cost: 26, blurb: 'The ground splits and boiling water erupts beneath a target.' },
    { label: 'Deluge', phrase: 'deluge', tier: 'Grand Rite', cost: 34, blurb: 'The whole sky becomes rain. Relentless, drowning pressure.' },
  ],
  air: [
    { label: 'Gust', phrase: 'gust', tier: 'Cantrip', cost: 5, blurb: 'A shove of wind. Harmless-looking, surprisingly hard to stand against.' },
    { label: 'Wind Blade', phrase: 'wind blade', tier: 'Rite', cost: 13, blurb: 'A crescent of compressed air with a razor edge.' },
    { label: 'Zephyr', phrase: 'zephyr', tier: 'Rite', cost: 16, blurb: 'A fast, gentle current that carries the caster’s next working further.' },
    { label: 'Cyclone', phrase: 'cyclone', tier: 'Greater Rite', cost: 23, blurb: 'A spinning column that flings anything light into the air.' },
    { label: 'Thunderstrike', phrase: 'thunderstrike', tier: 'Greater Rite', cost: 28, blurb: 'Lightning called down in a single white instant.' },
    { label: 'Tempest', phrase: 'tempest', tier: 'Grand Rite', cost: 36, blurb: 'Storm given intent. Wind, thunder and hail at once.' },
  ],
  earth: [
    { label: 'Pebble', phrase: 'pebble', tier: 'Cantrip', cost: 5, blurb: 'One stone, accelerated. The oldest spell there is.' },
    { label: 'Boulder', phrase: 'boulder', tier: 'Rite', cost: 15, blurb: 'A heavy mass of rock hurled hard enough to crack stone.' },
    { label: 'Stone Spike', phrase: 'stone spike', tier: 'Rite', cost: 18, blurb: 'A spear of bedrock erupting from the ground beneath a foe.' },
    { label: 'Rockfall', phrase: 'rockfall', tier: 'Greater Rite', cost: 24, blurb: 'The cliff face lets go. Rubble comes down in a wide curtain.' },
    { label: 'Earthquake', phrase: 'earthquake', tier: 'Greater Rite', cost: 30, blurb: 'The arena itself shudders, bucking everything standing on it.' },
    { label: 'Geode', phrase: 'geode', tier: 'Grand Rite', cost: 34, blurb: 'A buried crystal blooms outward in a lattice of cutting facets.' },
  ],
};

/** Flat, de-duplicated list of every named spell, in element order. */
export const SPELL_CATALOGUE = ELEMENTS.flatMap((element) =>
  SPELLBOOK[element].map((spell) => ({ ...spell, element, info: ELEMENT_INFO[element] })),
);

/** Look up catalogue metadata for a recognised spell label, if any. */
const CATALOGUE_BY_LABEL = (() => {
  const map = new Map();
  for (const spell of SPELL_CATALOGUE) {
    if (!map.has(spell.label)) map.set(spell.label, spell);
  }
  return map;
})();

export function lookupSpell(label) {
  return CATALOGUE_BY_LABEL.get(label) || null;
}

// ---------------------------------------------------------------------------
// Word utilities
// ---------------------------------------------------------------------------

const WORD_RE = /[A-Za-z][A-Za-z']*/g;

export function normalizeWord(raw) {
  return String(raw).toLowerCase().replace(/'s$/g, '').replace(/[^a-z]/g, '');
}

/** Build fast lookup tables: word -> { element, tier, weight }. */
const WORD_LOOKUP = (() => {
  const map = new Map();
  for (const el of ELEMENTS) {
    for (const w of LEXICON[el].core) {
      if (!map.has(w)) map.set(w, { element: el, tier: 'core', weight: 1 });
    }
  }
  for (const el of ELEMENTS) {
    for (const w of LEXICON[el].secondary) {
      if (!map.has(w)) map.set(w, { element: el, tier: 'secondary', weight: 0.5 });
    }
  }
  return map;
})();

const SPELL_PHRASE_TOKENS = SPELL_NAMES.map((s) => ({
  ...s,
  tokens: s.phrase.split(' '),
}));

/**
 * Resolve a typed word to a lexicon entry, forgiving small typos.
 * Exact matches always win; typo'd matches are cached because analysis runs on
 * every keystroke and this scan is over a few hundred words.
 */
const FUZZY_CACHE = new Map();

/** Distance between two words for keyword matching (single slip only). */
function keywordDistance(a, b) {
  return editDistance(a, b, 1);
}

function lookupWord(word) {
  const exact = WORD_LOOKUP.get(word);
  if (exact) return { ...exact, typo: 0 };

  const cached = FUZZY_CACHE.get(word);
  if (cached !== undefined) return cached;

  // Never "correct" a short function word onto a keyword — "cast" is one edit
  // from "gust" but obviously isn't a spell component.
  // Keyword matching stays conservative: only a single slip is forgiven.
  // Looser matching here would let ordinary prose ("hello" -> "hollow",
  // "friend" -> "thorns") accidentally summon an element.
  let best = null;
  if (!STOPWORDS.has(word) && word.length >= 4) {
    let bestDist = 2;
    for (const [candidate, entry] of WORD_LOOKUP) {
      if (Math.abs(candidate.length - word.length) > 1) continue;
      const dist = keywordDistance(word, candidate);
      if (dist < bestDist) {
        bestDist = dist;
        best = entry;
      }
    }
    if (best) best = { ...best, typo: bestDist };
  }

  if (FUZZY_CACHE.size > 4000) FUZZY_CACHE.clear();
  FUZZY_CACHE.set(word, best);
  return best;
}

/**
 * Damerau-Levenshtein distance (optimal string alignment).
 * Small, dependency-free, and good enough for catching a mistyped spell name.
 */
export function editDistance(a, b, max = 99) {
  const s1 = String(a);
  const s2 = String(b);
  if (s1 === s2) return 0;
  if (Math.abs(s1.length - s2.length) > max) return max + 1;
  const n = s1.length;
  const m = s2.length;
  if (n === 0) return m;
  if (m === 0) return n;

  let prevPrev = null;
  let prev = new Array(m + 1);
  let curr = new Array(m + 1);
  for (let j = 0; j <= m; j++) prev[j] = j;

  for (let i = 1; i <= n; i++) {
    curr[0] = i;
    let rowMin = curr[0];
    for (let j = 1; j <= m; j++) {
      const cost = s1[i - 1] === s2[j - 1] ? 0 : 1;
      let value = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
      // transposition (teh -> the, frieball -> fireball)
      if (
        prevPrev &&
        i > 1 &&
        j > 1 &&
        s1[i - 1] === s2[j - 2] &&
        s1[i - 2] === s2[j - 1]
      ) {
        value = Math.min(value, prevPrev[j - 2] + 1);
      }
      curr[j] = value;
      if (value < rowMin) rowMin = value;
    }
    prevPrev = prev;
    prev = curr;
    curr = new Array(m + 1);
    if (rowMin > max) return max + 1;
  }
  return prev[m];
}

/** How many typos a word of this length may contain and still be recognised. */
export function typoBudget(word) {
  const len = String(word).length;
  if (len <= 3) return 0; // too short to guess safely
  if (len <= 5) return 1;
  return 2;
}

/** True when every edit is a single slip (not one 2+ character rewrite). */
export function isSpreadTypo(got, want, budget) {
  if (budget < 2) return true;
  // Removing each single character must leave something within `budget - 1`
  // of the target; otherwise the words merely look similar (fireball/waterball).
  for (let i = 0; i < got.length; i++) {
    const shorter = got.slice(0, i) + got.slice(i + 1);
    if (editDistance(shorter, want, budget - 1) <= budget - 1) return true;
  }
  return false;
}

/**
 * Finds every spell-name occurrence in the text.
 *
 * Matching is case-insensitive and tolerant of small typos ("frieball",
 * "watrebolt", "litening bolt"). Results include the matched span in the
 * *original* string so the UI can highlight it.
 */
export function findSpellNames(text) {
  const source = String(text);
  const tokenRe = /[A-Za-z]+/g;
  const tokens = [];
  let m;
  while ((m = tokenRe.exec(source))) {
    tokens.push({
      raw: m[0],
      word: normalizeWord(m[0]),
      start: m.index,
      end: m.index + m[0].length,
    });
  }

  const matches = [];
  for (const spell of SPELL_PHRASE_TOKENS) {
    const target = spell.tokens; // lower-case words of the phrase
    const n = target.length;
    if (!n) continue;

    for (let i = 0; i + n <= tokens.length; i++) {
      let totalCost = 0;
      let ok = true;
      for (let k = 0; k < n; k++) {
        const got = tokens[i + k].word;
        const want = target[k];
        if (got === want) continue;
        const budget = typoBudget(want);
        if (budget === 0) {
          ok = false;
          break;
        }
        const dist = editDistance(got, want, budget);
        if (dist > budget || !isSpreadTypo(got, want, dist)) {
          ok = false;
          break;
        }
        totalCost += dist;
      }
      if (!ok) continue;

      const startChar = tokens[i].start;
      const endChar = tokens[i + n - 1].end;
      const before = startChar === 0 ? '' : source[startChar - 1];
      const after = source[endChar] || '';
      if (/[A-Za-z]/.test(before) || /[A-Za-z]/.test(after)) continue;

      matches.push({
        phrase: source.slice(startChar, endChar),
        canonical: spell.phrase,
        label: spell.label,
        element: spell.element,
        start: startChar,
        end: endChar,
        typos: totalCost,
      });
    }
  }

  // Best match first: exact spelling beats a typo, then the longer phrase wins
  // ("waterbolt" must not be swallowed by the looser "waterball").
  matches.sort(
    (a, b) =>
      a.start - b.start ||
      a.typos - b.typos ||
      b.end - b.start - (a.end - a.start),
  );

  // Remove near-duplicates that cover the same span.
  const filtered = [];
  for (const match of matches) {
    const duplicate = filtered.some(
      (kept) => match.start === kept.start && match.end === kept.end,
    );
    if (!duplicate) filtered.push(match);
  }

  // A match that overlaps a strictly better one is discarded.
  return filtered.filter(
    (match) =>
      !filtered.some(
        (other) =>
          other !== match &&
          other.typos < match.typos &&
          match.start < other.end &&
          other.start < match.end,
      ),
  );
}

/**
 * Words that are spell names on their own but also ordinary English nouns.
 * "squall", "boulder" and "gust" only trigger a cast when they are clearly
 * being invoked ("I cast a boulder", "... a boulder!").
 */
const WEAK_SPELL_WORDS = new Set([
  'gust', 'squall', 'cyclone', 'inferno', 'boulder', 'geyser', 'quake', 'terra',
  'geode', 'meteor', 'tempest', 'zephyr', 'riptide', 'deluge', 'lightning',
  'tornado', 'ember', 'embers', 'ripple', 'pebble',
]);

// Words that mark an invocation of a spell rather than incidental use.
const INVOCATION_WORDS =
  /\b(cast|casting|casts|summon|summoning|invoke|invoking|release|unleash|conjure|conjuring|call forth|strike with|throw|hurl|launch|speak|channel|weave|shape|form|i cast)\b/;

/**
 * Returns the most recently completed spell invocation at the very end of the
 * chant, or null. Used for auto-submit ("I cast fireball" casts immediately).
 */
export function detectSpellName(text) {
  const source = String(text);
  const matches = findSpellNames(source);
  if (!matches.length) return null;

  for (let i = matches.length - 1; i >= 0; i--) {
    const match = matches[i];
    // Must sit at the end of the chant (only punctuation may follow).
    const tail = source.slice(match.end).replace(/[\s.,!?;:…'"-]+/g, '');
    if (tail.length > 0) continue;

    // Ambiguous common nouns ("squall", "boulder", "gust") need a clear
    // invocation so ordinary prose doesn't cast by accident. Small typos are
    // still forgiven, since the invocation word makes the intent obvious.
    if (WEAK_SPELL_WORDS.has(match.canonical)) {
      const before = source.slice(0, match.start);
      if (!INVOCATION_WORDS.test(before)) continue;
    }

    return match;
  }
  return null;
}

/**
 * Canonical spelling of a word, used for rhyme matching. Normalises common
 * English digraphs, silent final e, and final y-as-vowel so that pairs like
 * "tree"/"sea", "fire"/"desire" and "light"/"night" compare correctly.
 */
export function phoneticWord(rawWord) {
  let w = normalizeWord(rawWord);
  if (!w) return '';
  w = w
    .replace(/eigh/g, 'ei')
    .replace(/igh/g, 'i')
    .replace(/ough/g, 'o')
    .replace(/augh/g, 'a')
    .replace(/ph/g, 'f')
    .replace(/ck/g, 'k')
    .replace(/qu/g, 'kw')
    .replace(/x/g, 'ks')
    .replace(/wh/g, 'w')
    .replace(/gh/g, '')
    .replace(/dg/g, 'j')
    .replace(/tch/g, 'ch')
    .replace(/c(?=[ei])/g, 's')
    .replace(/c/g, 'k')
    .replace(/z/g, 's');
  // Silent final e, but keep doubled vowels like "tree" or "blue".
  if (w.length > 3 && w.endsWith('e') && !/[aeiou]e$/.test(w.slice(-3))) {
    w = w.slice(0, -1);
  }
  // Final y acts as a vowel: sky -> ski, destiny -> destini.
  if (w.length > 2 && w.endsWith('y')) w = w.slice(0, -1) + 'i';
  return w;
}

const VOWELS = 'aeiou';

/** Map a written vowel group to a rough sound class. */
export function vowelClass(rawVowel, atWordEnd = false) {
  // Normalise case and treat "y" as the vowel "i". The caller may append the
  // "w" of an ow/aw diphthong, so this string can be "ow" or "aw".
  const v = String(rawVowel).toLowerCase().replace(/y/g, 'i');

  // --- diphthongs and long vowels (check the raw spelling before rewriting) --
  // /aʊ/: down, town, ground, sound. "ou" before a consonant is the same sound.
  if (v === 'ow') return 'O';
  if (v === 'ou') return atWordEnd ? 'U' : 'O';
  // /uː/: you, through, true, blue, moon
  if (v === 'oo' || v === 'ue' || v === 'ew' || v === 'ui' || v === 'u') return 'U';
  // /iː/: tree, sea, beat, sky
  if (v === 'ee' || v === 'ea' || v === 'ie' || v === 'ey' || v === 'i') return 'I';
  // /eɪ/: rain, day, flame
  if (v === 'ai' || v === 'ay' || v === 'ei' || v === 'a') return 'A';
  // /oʊ/: stone, bone, hold
  if (v === 'oa' || v === 'oe' || v === 'o') return 'O';
  // /ɔɪ/: coin, boy
  if (v === 'oi' || v === 'oy') return 'Y';
  // /ɔː/: dawn, fall
  if (v === 'au' || v === 'aw' || v === 'al') return 'W';
  // /ɛ/: bed, flame (after the silent e is stripped)
  if (v === 'e') return 'E';
  // Fall back to the first letter so anything unrecognised is at least stable.
  return v.slice(0, 1).toUpperCase();
}


/**
 * Reduce a trailing consonant cluster to something comparable.
 * Plurals and final clusters often differ on paper while still rhyming aloud
 * ("deep" / "sleeps", "ground" / "downs").
 */
function consonantKey(consonants) {
  let c = consonants.replace(/w/g, '');
  // sibilant plural / third person: p+s, k+s behave like p, k
  c = c.replace(/^(s|z)$/, '');
  c = c.replace(/(s|z)$/, '');
  // Common equivalent clusters.
  c = c.replace(/^d$/, 'd').replace(/^t$/, 't');
  c = c.replace(/ght$/, 't');
  return c;
}

/**
 * Rhyme signature of a word: its final vowel sound class plus the consonants
 * that follow it. Two words rhyme best when both match.
 */
export function rhymeSignature(rawWord) {
  const w = phoneticWord(rawWord);
  if (!w) return null;
  let i = w.length - 1;
  while (i >= 0 && !VOWELS.includes(w[i])) i--;
  if (i < 0) return null;
  let start = i;
  while (start > 0 && VOWELS.includes(w[start - 1])) start--;
  let vowel = w.slice(start, i + 1);
  let consonants = w.slice(i + 1);
  // A trailing "w" belongs to the vowel sound (down -> dow + n).
  if (consonants.startsWith('w')) {
    vowel += 'w';
    consonants = consonants.slice(1);
  }
  // "ou" is /uː/ at the end of a word (you, through) but /aʊ/ before a
  // consonant (ground, sound), so pass that distinction through.
  const atWordEnd = consonants.length === 0;
  const cls = vowelClass(vowel, atWordEnd);
  const cKey = consonantKey(consonants);
  return {
    key: cls + cKey,
    rawKey: cls + consonants,
    vowelClass: cls,
    consonants,
    consonantKey: cKey,
  };
}

/** Backwards-compatible key for display/debug. */
export function rhymeKey(rawWord) {
  const sig = rhymeSignature(rawWord);
  return sig ? sig.key : '';
}

/** Strength of a rhyme between two words: 0 (none) .. 1 (perfect). */
export function rhymeStrength(wordA, wordB) {
  const a = normalizeWord(wordA);
  const b = normalizeWord(wordB);
  if (!a || !b) return 0;
  if (a === b) return 0.6; // repeating the exact same word is a weak rhyme
  const sa = rhymeSignature(a);
  const sb = rhymeSignature(b);
  if (!sa || !sb) return 0;

  // Identical full signature => true rhyme. Very short signatures are a touch
  // weaker because they match a lot of words.
  if (sa.rawKey === sb.rawKey) {
    return Math.min(1, 0.84 + Math.min(2, sa.rawKey.length) * 0.05);
  }
  // Same vowel + equivalent consonants after plural/normalisation
  // (deep / sleeps, ground / downs).
  if (sa.key === sb.key && sa.key.length > 1) {
    return 0.8;
  }
  // One ending inside the other: desire / fire, thorn / born, moon / spoon.
  const minLen = Math.min(sa.rawKey.length, sb.rawKey.length);
  if (minLen >= 2 && (sa.rawKey.endsWith(sb.rawKey) || sb.rawKey.endsWith(sa.rawKey))) {
    return 0.86;
  }
  // Same vowel sound, and one consonant cluster starts the same way as the
  // other: ground / down, storm / warm.
  const firstA = sa.consonantKey.slice(0, 1);
  const firstB = sb.consonantKey.slice(0, 1);
  if (sa.vowelClass === sb.vowelClass && firstA && firstA === firstB) {
    return 0.72;
  }
  // Same vowel sound and the same final consonant: stone / own.
  const lastA = sa.consonantKey.slice(-1);
  const lastB = sb.consonantKey.slice(-1);
  if (sa.vowelClass === sb.vowelClass && lastA && lastA === lastB) {
    return 0.7;
  }
  // Assonance: same vowel sound, different consonants (blaze / wave).
  if (sa.vowelClass === sb.vowelClass) return 0.36;
  // Consonance: same ending cluster, different vowel (stone / mine).
  const minC = Math.min(sa.consonants.length, sb.consonants.length);
  if (minC >= 2 && sa.consonants === sb.consonants) return 0.3;
  return 0;
}

// ---------------------------------------------------------------------------
// Chant analysis
// ---------------------------------------------------------------------------

function emptyAnalysis() {
  return {
    power: 1,
    charge: 0,
    damage: 0,
    element: 'arcane',
    elementInfo: ELEMENT_INFO.arcane,
    title: 'Arcane Flicker',
    tier: 'Flicker',
    spellName: null,
    tokens: [],
    words: [],
    wordCount: 0,
    keywordCount: 0,
    lines: [],
    lineCount: 0,
    elementStrength: 0,
    elementPts: 0,
    lengthStrength: 0,
    lengthPts: 0,
    rhymeStrength: 0,
    rhymePts: 0,
    rhymePairs: 0,
    rhymeScore: 0,
    offStrength: 0,
    offPts: 0,
    namedBonus: 0,
    elementRaw: 0,
    elementScores: { fire: 0, water: 0, air: 0, earth: 0 },
    breakdown: { length: 0, element: 0, rhyme: 0, offkey: 0, name: 0 },
  };
}

const TIERS = ['Flicker', 'Cantrip', 'Rite', 'Greater Rite', 'Grand Rite', 'Cataclysm', 'Worldbreaker'];

export function powerTier(power) {
  if (power < 1.35) return 'Flicker';
  if (power < 1.75) return 'Cantrip';
  if (power < 2.35) return 'Rite';
  if (power < 3.1) return 'Greater Rite';
  if (power < 4.0) return 'Grand Rite';
  if (power < 5.4) return 'Cataclysm';
  return 'Worldbreaker';
}

export function powerTitle(element, power) {
  const name = (ELEMENT_INFO[element] || ELEMENT_INFO.arcane).name;
  return `${name} ${powerTier(power)}`;
}

/** Tokenize text into words with positions. */
function tokenize(text) {
  const tokens = [];
  WORD_RE.lastIndex = 0;
  let m;
  while ((m = WORD_RE.exec(text))) {
    tokens.push({
      raw: m[0],
      word: normalizeWord(m[0]),
      start: m.index,
      end: m.index + m[0].length,
    });
  }
  return tokens;
}

/**
 * Analyze a chant.
 * @param {string} text
 * @returns {object} analysis
 */
export function analyzeChant(text) {
  const raw = String(text || '');
  const analysis = emptyAnalysis();
  const tokens = tokenize(raw);
  if (!tokens.length) return analysis;

  const nameMatches = findSpellNames(raw);

  // Mark tokens that are part of spell names.
  const nameTokenIndex = new Map(); // token index -> {element, label}
  for (const match of nameMatches) {
    tokens.forEach((t, i) => {
      if (t.start >= match.start && t.end <= match.end) {
        nameTokenIndex.set(i, { element: match.element, label: match.label });
      }
    });
  }

  const elementScores = { fire: 0, water: 0, air: 0, earth: 0 };
  const classified = [];

  tokens.forEach((t, i) => {
    let type = 'neutral';
    let element = null;
    let weight = 0.1;
    let typo = 0;

    const nameInfo = nameTokenIndex.get(i);
    if (nameInfo) {
      type = 'name';
      element = nameInfo.element;
      weight = 1.6;
      elementScores[element] += 1.6;
    } else {
      const hit = lookupWord(t.word);
      if (hit) {
        type = hit.tier;
        element = hit.element;
        typo = hit.typo || 0;
        // A guessed word is worth a little less than a correctly spelled one.
        weight = typo ? Math.max(0.15, hit.weight * 0.75) : hit.weight;
        elementScores[element] += weight;
      } else if (INTENSIFIERS.has(t.word)) {
        type = 'intensify';
        weight = 0.35;
      } else if (STOPWORDS.has(t.word)) {
        type = 'stop';
        weight = 0.04;
      } else {
        // A real, unrelated word: slight boost only.
        type = 'foreign';
        weight = 0.12;
      }
    }

    classified.push({
      raw: t.raw,
      word: t.word,
      start: t.start,
      end: t.end,
      type,
      element,
      weight,
      typo,
    });
  });

  // Choose element: an invoked spell name at the end wins, otherwise the
  // element with the most aligned keyword weight.
  let element = 'arcane';
  const invoked = detectSpellName(raw);
  if (invoked) {
    element = invoked.element;
  } else {
    let best = 0;
    for (const el of ELEMENTS) {
      if (elementScores[el] > best + 0.0001) {
        best = elementScores[el];
        element = el;
      }
    }
  }
  const hasElement = element !== 'arcane';
  const info = ELEMENT_INFO[element];

  // Mark alignment for highlighting.
  for (const t of classified) {
    t.aligned = hasElement && t.element === element;
    t.foreign = hasElement ? !!t.element && t.element !== element : !!t.element;
  }

  let alignedRaw = 0;
  let foreignRaw = 0;
  let neutralRaw = 0;
  let keywordCount = 0;

  for (const t of classified) {
    if (t.type === 'stop') {
      neutralRaw += 0.03;
      continue;
    }
    if (t.type === 'name') {
      if (t.element === element) alignedRaw += t.weight;
      else foreignRaw += 1.1;
      keywordCount++;
      continue;
    }
    if (t.element) {
      if (t.element === element) {
        alignedRaw += t.weight;
        keywordCount++;
      } else {
        foreignRaw += t.weight * 0.7;
      }
      continue;
    }
    if (t.type === 'intensify') neutralRaw += 0.5;
    else neutralRaw += 0.1;
  }

  const wordCount = tokens.length;

  // ----- Length -----------------------------------------------------------
  const lengthStrength = Math.min(1, Math.pow(wordCount / 20, 0.8));
  const lengthPts = 0.95 * lengthStrength;

  // ----- Element alignment ------------------------------------------------
  const elementStrength = hasElement ? 1 - Math.exp(-alignedRaw / 3.2) : 0;
  const elementPts = 1.85 * elementStrength;

  // ----- Off-key / filler words (slight) ---------------------------------
  const offStrength = 1 - Math.exp(-(foreignRaw * 0.55 + neutralRaw * 0.35) / 6);
  const offPts = 0.42 * offStrength;

  // ----- Lines & rhyme ----------------------------------------------------
  const rawLines = raw.split('\n');
  const lines = [];
  for (const line of rawLines) {
    const lineTokens = tokenize(line);
    if (!lineTokens.length) continue;
    const last = lineTokens[lineTokens.length - 1];
    lines.push({
      text: line.trim(),
      lastWord: last.raw,
      key: rhymeKey(last.raw),
      tokenCount: lineTokens.length,
    });
  }

  const pairs = [];
  for (let i = 0; i < lines.length; i++) {
    for (let j = i + 1; j < lines.length; j++) {
      let strength = rhymeStrength(lines[i].lastWord, lines[j].lastWord);
      if (strength <= 0) continue;
      // Adjacent lines are worth more than distant ones.
      const distance = j - i;
      if (distance > 1) strength *= 0.7 / distance;
      // Only true rhymes are "rhymes"; assonance counts for a little.
      strength = strength < 0.5 ? strength * 0.5 : strength;
      pairs.push({ a: i, b: j, strength });
    }
  }
  const rhymeScore = pairs.reduce((sum, p) => sum + p.strength * p.strength, 0);
  const rhymeFactor = pairs.length ? 1 - Math.exp(-rhymeScore / 0.85) : 0;
  const rhymePts = 1.4 * rhymeFactor;

  // ----- Named spell bonus ------------------------------------------------
  const namedBonus = invoked ? 0.45 : 0;

  let power = 1 + lengthPts + elementPts + offPts + rhymePts + namedBonus;
  power = Math.min(8.5, Math.round(power * 100) / 100);

  const tier = powerTier(power);
  const title = invoked ? invoked.label : `${info.name} ${tier}`;

  analysis.power = power;
  analysis.charge = Math.min(1, (power - 1) / 6.2);
  analysis.damage = Math.round(12 * Math.pow(power, 1.7));
  analysis.element = element;
  analysis.elementInfo = info;
  analysis.tier = tier;
  analysis.title = title;
  analysis.spellName = invoked ? invoked.label : null;
  analysis.tokens = classified;
  analysis.words = classified.map((t) => t.word);
  analysis.wordCount = wordCount;
  analysis.keywordCount = keywordCount;
  analysis.lines = lines;
  analysis.lineCount = lines.length;
  analysis.elementStrength = elementStrength;
  analysis.elementPts = elementPts;
  analysis.lengthStrength = lengthStrength;
  analysis.lengthPts = lengthPts;
  analysis.rhymeStrength = rhymeFactor;
  analysis.rhymePts = rhymePts;
  analysis.rhymePairs = pairs.length;
  analysis.rhymeScore = rhymeScore;
  analysis.offStrength = offStrength;
  analysis.offPts = offPts;
  analysis.namedBonus = namedBonus;
  analysis.elementRaw = alignedRaw;
  analysis.elementScores = elementScores;
  analysis.breakdown = {
    length: lengthPts,
    element: elementPts,
    rhyme: rhymePts,
    offkey: offPts,
    name: namedBonus,
  };
  return analysis;
}

export { TIERS };
