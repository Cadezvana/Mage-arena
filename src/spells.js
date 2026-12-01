// Spell engine: turns a typed chant into an element + power.
// Pure logic (no DOM / three.js) so it can be unit tested.

export const ELEMENTS = {
  fire: {
    label: 'Fireball',
    spellName: 'fireball',
    color: '#ff7a1a',
    keywords: [
      'flame', 'flames', 'fire', 'fires', 'blaze', 'blazing', 'burn', 'burning',
      'ember', 'embers', 'inferno', 'ignite', 'scorch', 'heat', 'magma', 'lava',
      'torch', 'sun', 'hot', 'spark', 'sparks', 'kindle', 'smolder',
    ],
  },
  water: {
    label: 'Water',
    spellName: 'water',
    color: '#2fb4ff',
    keywords: [
      'wave', 'waves', 'rain', 'sea', 'ocean', 'tide', 'tides', 'river', 'stream',
      'flow', 'flowing', 'mist', 'splash', 'ripple', 'frost', 'ice', 'torrent',
      'rapids', 'drip', 'lake', 'droplet', 'surf',
    ],
  },
  air: {
    label: 'Air',
    spellName: 'air',
    color: '#e6fbff',
    keywords: [
      'wind', 'winds', 'gust', 'gale', 'breeze', 'storm', 'sky', 'cloud', 'clouds',
      'swift', 'breath', 'whirl', 'tempest', 'zephyr', 'soar', 'hurricane', 'tornado',
    ],
  },
  earth: {
    label: 'Earth',
    spellName: 'earth',
    color: '#9a6b3f',
    keywords: [
      'stone', 'stones', 'rock', 'rocks', 'boulder', 'mountain', 'quake', 'soil',
      'dirt', 'root', 'roots', 'crystal', 'iron', 'sand', 'clay', 'mud', 'canyon',
      'pebble', 'cliff', 'terra',
    ],
  },
};

const SPELL_NAME_TO_ELEMENT = Object.fromEntries(
  Object.entries(ELEMENTS).map(([el, def]) => [def.spellName, el]),
);
const SPELL_NAMES = new Set(Object.keys(SPELL_NAME_TO_ELEMENT));

// Filler words: they never add or subtract power.
const STOP = new Set([
  'i', 'a', 'an', 'the', 'and', 'or', 'of', 'to', 'in', 'on', 'at', 'my', 'me',
  'you', 'your', 'it', 'is', 'be', 'with', 'for', 'from', 'by', 'as', 'so', 'cast',
  'this', 'that', 'all', 'we', 'our', 'no', 'not', 'up', 'down', 'do', 'am', 'are',
]);

const VOWELS = 'aeiou';

// Tuning knobs for the power formula.
export const TUNING = {
  lengthBase: 0.5,        // power multiplier of an empty-ish chant
  lengthPerWord: 0.075,   // each word adds this much
  lengthMin: 0.5,
  lengthMax: 2.5,
  relatedPerWord: 0.5,    // each unique keyword that matches the spell (x1 + 0.5 each)
  relatedMaxWords: 4,     // cap on counted keywords
  unrelatedPerWord: 0.02, // each unrelated word adds slightly
  unrelatedMax: 0.4,      // cap on the total slight bonus
  rhymePerPair: 1.0,      // each rhyming pair of line endings (x1 + 1 each)
  rhymeMaxPairs: 3,
};

export function tokenize(text) {
  return (text || '').toLowerCase().match(/[a-z]+/g) || [];
}

// Returns a key describing the sound of the word's ending (e.g. "flame" -> "am",
// "fire" -> "ir", "fireball" -> "all"). Words with the same key rhyme.
export function rhymeKey(word) {
  let w = (word || '').toLowerCase().replace(/[^a-z]/g, '');
  if (w.length < 2) return null;
  // Silent final "e": flame -> flam
  if (w.length > 2 && w.endsWith('e') && !VOWELS.includes(w[w.length - 2])) {
    w = w.slice(0, -1);
  }
  let i = w.length - 1;
  while (i >= 0 && !VOWELS.includes(w[i])) i--;
  if (i < 0) return null;
  while (i > 0 && VOWELS.includes(w[i - 1])) i--;
  const key = w.slice(i);
  return key.length >= 2 ? key : null;
}

export function rhymes(a, b) {
  if (!a || !b) return false;
  if (a.toLowerCase() === b.toLowerCase()) return false; // same word is not a rhyme
  const ka = rhymeKey(a);
  return ka !== null && ka === rhymeKey(b);
}

// Detects the auto-submit trigger: the text ends with "cast <spell name>".
export function detectAutoSubmit(text) {
  return /\bcast\s+(fireball|water|air|earth)[\s.!?,]*$/i.test(text || '');
}

export function tierFor(power) {
  if (power < 1.5) return 'Weak';
  if (power < 3) return 'Solid';
  if (power < 6) return 'Strong';
  return 'Overwhelming';
}

// Analyse a chant. Returns the chosen element (or null if the chant fizzles)
// and a full breakdown of how the power was computed.
export function analyzeChant(text) {
  const raw = text || '';
  const tokens = tokenize(raw);
  const lines = raw.split(/\r?\n/).map((l) => l.trim()).filter((l) => l.length > 0);

  // Which keywords of each element appear in the chant?
  const matchedByElement = {};
  for (const [el, def] of Object.entries(ELEMENTS)) {
    const set = new Set(def.keywords);
    matchedByElement[el] = [...new Set(tokens.filter((t) => set.has(t)))];
  }

  const castMatch = raw.match(/\bcast\s+(fireball|water|air|earth)\b/i);
  const spellName = castMatch ? castMatch[1].toLowerCase() : null;
  const namedElement = spellName ? SPELL_NAME_TO_ELEMENT[spellName] : null;

  // A named spell wins. Otherwise the element with the most keyword hits wins.
  let element = namedElement;
  if (!element) {
    let best = 0;
    for (const el of Object.keys(ELEMENTS)) {
      if (matchedByElement[el].length > best) {
        best = matchedByElement[el].length;
        element = el;
      }
    }
  }

  const base = {
    element: null,
    spellName,
    words: tokens.length,
    lines: lines.length,
    related: [],
    unrelatedCount: 0,
    rhymePairs: [],
    lengthMult: 1,
    relatedMult: 1,
    unrelatedMult: 1,
    rhymeMult: 1,
    power: 0,
    tier: 'None',
    fizzle: true,
  };
  if (!element) return base;

  // Length: longer chants are stronger.
  const lengthMult = clamp(
    TUNING.lengthBase + TUNING.lengthPerWord * tokens.length,
    TUNING.lengthMin,
    TUNING.lengthMax,
  );

  // Related keywords: big boost per unique keyword.
  const related = matchedByElement[element].slice(0, TUNING.relatedMaxWords);
  const relatedMult = 1 + TUNING.relatedPerWord * related.length;

  // Unrelated content words: only a slight boost.
  const relatedSet = new Set(ELEMENTS[element].keywords);
  const unrelatedCount = tokens.filter(
    (t) => !STOP.has(t) && !SPELL_NAMES.has(t) && !relatedSet.has(t),
  ).length;
  const unrelatedMult = 1 + Math.min(TUNING.unrelatedPerWord * unrelatedCount, TUNING.unrelatedMax);

  // Rhyme: last word of each line rhymes with another line's last word.
  const endWords = lines.map((l) => tokenize(l).at(-1)).filter(Boolean);
  const rhymePairs = [];
  for (let i = 0; i < endWords.length; i++) {
    for (let j = i + 1; j < endWords.length; j++) {
      if (rhymes(endWords[i], endWords[j])) rhymePairs.push([endWords[i], endWords[j]]);
    }
  }
  const rhymeMult = 1 + TUNING.rhymePerPair * Math.min(rhymePairs.length, TUNING.rhymeMaxPairs);

  const power = round2(lengthMult * relatedMult * unrelatedMult * rhymeMult);

  return {
    element,
    spellName,
    words: tokens.length,
    lines: lines.length,
    related,
    unrelatedCount,
    rhymePairs,
    lengthMult: round2(lengthMult),
    relatedMult: round2(relatedMult),
    unrelatedMult: round2(unrelatedMult),
    rhymeMult: round2(rhymeMult),
    power,
    tier: tierFor(power),
    fizzle: false,
  };
}

// Human-readable one-line breakdown of a non-fizzling analysis.
export function describeAnalysis(a) {
  if (a.fizzle) return 'No spell yet. Type e.g. "I cast fireball".';
  const parts = [
    `length x${a.lengthMult}`,
    `keywords x${a.relatedMult}`,
    `extra words x${a.unrelatedMult}`,
    `rhyme x${a.rhymeMult}`,
  ];
  return `${ELEMENTS[a.element].label} · power x${a.power} (${a.tier}) — ${parts.join(' · ')}`;
}

function clamp(v, lo, hi) {
  return Math.min(hi, Math.max(lo, v));
}

function round2(v) {
  return Math.round(v * 100) / 100;
}
