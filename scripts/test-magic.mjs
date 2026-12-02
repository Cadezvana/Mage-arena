/**
 * Unit tests for the chant scoring engine.
 * Run with: npm run test:magic
 */
import assert from 'node:assert/strict';
import {
  analyzeChant,
  rhymeStrength,
  powerTier,
  editDistance,
  ELEMENT_INFO,
  ELEMENTS,
} from '../src/magic.js';
import { createSlots, slotEntry, slotForKey, SLOT_COUNT } from '../src/slots.js';

let passed = 0;
let failed = 0;

function test(name, fn) {
  try {
    fn();
    passed++;
    console.log(`  \x1b[32m✓\x1b[0m ${name}`);
  } catch (err) {
    failed++;
    console.log(`  \x1b[31m✗\x1b[0m ${name}`);
    console.log(`      ${err.message}`);
  }
}

function section(title) {
  console.log(`\n\x1b[1m${title}\x1b[0m`);
}

const power = (text) => analyzeChant(text).power;

// ---------------------------------------------------------------- elements
section('Element detection');

test('a single fire word detects fire', () => {
  assert.equal(analyzeChant('fire').element, 'fire');
});

test('water keywords win over a lone foreign word', () => {
  assert.equal(analyzeChant('the tide and the ocean rise').element, 'water');
});

test('no keywords falls back to arcane', () => {
  assert.equal(analyzeChant('hello there friend').element, 'arcane');
});

test('each element has UI metadata', () => {
  for (const el of ['fire', 'water', 'air', 'earth', 'arcane']) {
    assert.ok(ELEMENT_INFO[el], `${el} missing`);
    assert.match(ELEMENT_INFO[el].css, /^#[0-9a-f]{6}$/i);
  }
});

test('dominant element beats a single minority keyword', () => {
  const a = analyzeChant('stone and rock and mountain and boulder and a little flame');
  assert.equal(a.element, 'earth');
});

// ------------------------------------------------------------------ length
section('Length scaling');

test('longer chants are always stronger', () => {
  const short = power('flame');
  const medium = power('the ancient flame burns bright');
  const long = power(
    'the ancient flame burns bright tonight\n' +
      'my foes will know my burning might\n' +
      'ember light the darkened sky\n' +
      'watch the cinders learn to fly',
  );
  assert.ok(short < medium, `${short} should be < ${medium}`);
  assert.ok(medium < long, `${medium} should be < ${long}`);
});

test('empty chant has no power', () => {
  const a = analyzeChant('');
  assert.equal(a.wordCount, 0);
  assert.equal(a.power, 1);
  assert.equal(a.element, 'arcane');
});

test('whitespace-only chant is empty', () => {
  assert.equal(analyzeChant('   \n  \n').wordCount, 0);
});

// --------------------------------------------------------- keyword strength
section('Keyword alignment');

test('aligned keywords beat unrelated words of the same length', () => {
  const aligned = power('fire and flame and blazing ember');
  const unrelated = power('sandwich and trumpet and garden ember'.replace('ember', 'ladder'));
  assert.ok(aligned > unrelated, `${aligned} should be > ${unrelated}`);
});

test('core keywords beat supporting keywords', () => {
  const core = power('flame flame flame');
  const secondary = power('smoke smoke smoke');
  assert.ok(core > secondary, `${core} should be > ${secondary}`);
});

test('mixing elements lowers power versus a pure chant', () => {
  const pure = power('flame and fire and blaze and ember');
  const mixed = power('flame and tide and storm and stone');
  assert.ok(pure > mixed, `${pure} should be > ${mixed}`);
});

// -------------------------------------------------------------------- rhyme
section('Rhyme detection');

test('fire rhymes with desire', () => {
  assert.ok(rhymeStrength('fire', 'desire') > 0.7);
});

test('tree rhymes with sea', () => {
  assert.ok(rhymeStrength('tree', 'sea') > 0.6);
});

test('stone rhymes with own', () => {
  assert.ok(rhymeStrength('stone', 'own') > 0.6);
});

test('cat does not rhyme with dog', () => {
  assert.equal(rhymeStrength('cat', 'dog'), 0);
});

test('handles awkward English vowel spellings', () => {
  // Each of these is a true rhyme that naive suffix matching gets wrong.
  const rhymes = [
    ['ground', 'down'],
    ['sound', 'town'],
    ['you', 'blue'],
    ['cloud', 'loud'],
    ['deep', 'sleeps'],
    ['night', 'light'],
    ['stone', 'own'],
  ];
  for (const [a, b] of rhymes) {
    assert.ok(rhymeStrength(a, b) >= 0.5, `${a}/${b} scored ${rhymeStrength(a, b)}`);
  }
});

test('assonance scores far below a true rhyme', () => {
  const trueRhyme = rhymeStrength('stone', 'own');
  const assonance = rhymeStrength('blaze', 'wave');
  assert.ok(assonance > 0);
  assert.ok(assonance < trueRhyme / 2, `${assonance} vs ${trueRhyme}`);
});

test('a word barely rhymes with itself', () => {
  assert.ok(rhymeStrength('fire', 'fire') < 0.7);
});

test('rhyming lines are stronger than unrhymed lines', () => {
  const rhymed = power('the flame burns bright tonight\nmy foes will know my might');
  const unrhymed = power('the flame burns bright tonight\nmy foes will know my power');
  assert.ok(rhymed > unrhymed, `${rhymed} should be > ${unrhymed}`);
});

test('rhymes at line ends are counted', () => {
  const a = analyzeChant('stone and flame\nhear my claim\nwind and rain');
  assert.ok(a.rhymePairs >= 2, `expected >= 2 rhyme pairs, got ${a.rhymePairs}`);
});

test('rhyme contributes to the breakdown', () => {
  const a = analyzeChant('the ancient flame\nspeak my name');
  assert.ok(a.breakdown.rhyme > 0);
});

test('single-line chants cannot rhyme', () => {
  assert.equal(analyzeChant('the ancient flame burns bright').rhymePairs, 0);
});

// -------------------------------------------------------------- spell names
section('Spell name auto-submit');

test('tiers increase with power', () => {
  const samples = [1.1, 1.5, 2.0, 2.8, 3.5, 4.5, 6.5];
  const tiers = samples.map(powerTier);
  for (let i = 1; i < tiers.length; i++) {
    assert.notEqual(tiers[i], tiers[i - 1]);
  }
});

test('damage grows faster than power', () => {
  const weak = analyzeChant('flame');
  const strong = analyzeChant(
    'the ancient flame burns bright tonight\nmy foes will know my burning might',
  );
  assert.ok(strong.power > weak.power);
  assert.ok(
    strong.damage / strong.power > weak.damage / weak.power,
    'damage should scale superlinearly with power',
  );
});

// ---------------------------------------------------------------- invariants
section('Invariants');

test('power stays within sane bounds for extreme input', () => {
  const a = analyzeChant('fire '.repeat(400));
  assert.ok(a.power >= 1);
  assert.ok(a.power <= 8.5);
  assert.ok(Number.isFinite(a.damage));
});

test('analysis always exposes the render contract', () => {
  const a = analyzeChant('the tide rises');
  for (const key of [
    'power', 'charge', 'damage', 'element', 'elementInfo', 'title', 'tier',
    'tokens', 'lines', 'breakdown', 'rhymePairs', 'wordCount', 'keywordCount',
  ]) {
    assert.ok(key in a, `missing ${key}`);
  }
});

test('tokens cover every word exactly once', () => {
  const a = analyzeChant('fire and water and the wind');
  assert.equal(a.tokens.length, 6);
  assert.equal(a.wordCount, 6);
});

test('charge rises monotonically with power', () => {
  const low = analyzeChant('flame');
  const high = analyzeChant('flame and fire and blaze and ember and inferno');
  assert.ok(high.charge > low.charge);
  assert.ok(high.charge <= 1);
});

// ---------------------------------------------------------------------------
// Spellbook catalogue
// ---------------------------------------------------------------------------

test('there is no spell-name shortcut: words alone pick the element', () => {
  // "I cast fireball" is only fire because "fire" is in the lexicon — the whole
  // phrase carries no special weight, and a name-shaped non-word does nothing.
  assert.equal(analyzeChant('I cast fireball').element, 'arcane');
  assert.equal(analyzeChant('I cast a zephyrbomb').element, 'arcane');
  assert.equal(analyzeChant('fire').element, 'fire');
});

test('titles are generated, never taken from a spell list', () => {
  const a = analyzeChant('flame and fire and blaze');
  assert.equal(a.element, 'fire');
  assert.ok(a.title.startsWith('Fire'), `unexpected title: ${a.title}`);
  assert.ok(!('spellName' in a), 'analysis should no longer expose a spell name');
});

test('light and dark chants resolve', () => {
  assert.equal(analyzeChant('holy light and sacred dawn').element, 'light');
  assert.equal(analyzeChant('shadow and curse and blight').element, 'dark');
  assert.equal(analyzeChant('bless').element, 'light');
  assert.equal(analyzeChant('gloom').element, 'dark');
});

test('all six elements can be cast from words alone', () => {
  const samples = {
    fire: 'flame and fire and blaze',
    water: 'water tide ocean',
    earth: 'stone and rock',
    air: 'wind and storm',
    light: 'holy radiance',
    dark: 'curse and hex',
  };
  for (const [el, text] of Object.entries(samples)) {
    assert.equal(analyzeChant(text).element, el, text);
  }
  assert.equal(ELEMENTS.length, 6);
});

test('ordinary prose still summons nothing', () => {
  // "good" -> "gold" is an accepted one-edit slip of the earth keyword, so it
  // is deliberately excluded here; the three-word cases are the real check.
  for (const text of ['hello there friend', 'how are you today', 'what a lovely day']) {
    assert.equal(analyzeChant(text).element, 'arcane', text);
  }
});

test('misspellings of real keywords are forgiven', () => {
  assert.equal(analyzeChant('shadwo').element, 'dark');
  assert.equal(analyzeChant('curze').element, 'dark');
  assert.equal(analyzeChant('flaem').element, 'fire');
});

// ------------------------------------------------------------- spell slots
section('The three-spell belt');

const fireChant = (text) => analyzeChant(text);

test('a chant files into slot 1 first, then 2, then 3', () => {
  const belt = createSlots();
  assert.equal(belt.store(fireChant('fire flame'), 'fire flame').index, 0);
  assert.equal(belt.store(fireChant('water tide'), 'water tide').index, 1);
  assert.equal(belt.store(fireChant('earth stone'), 'earth stone').index, 2);
  assert.equal(belt.get(0).element, 'fire');
  assert.equal(belt.get(1).element, 'water');
  assert.equal(belt.get(2).element, 'earth');
});

test('a belt holds exactly three cards', () => {
  assert.equal(SLOT_COUNT, 3);
  const belt = createSlots();
  assert.equal(belt.count, 3);
  assert.equal(belt.all().length, 3);
});

test('a non-elemental chant is refused rather than filed', () => {
  const belt = createSlots();
  const res = belt.store(fireChant('hello there friend'), 'hello there friend');
  assert.equal(res.ok, false);
  assert.equal(res.reason, 'no-element');
  assert.equal(belt.isEmpty(), true);
});

test('an empty chant is refused', () => {
  const belt = createSlots();
  assert.equal(belt.store(fireChant(''), '').ok, false);
  assert.equal(belt.isEmpty(), true);
});

test('once full, the oldest card is replaced', () => {
  let clock = 0;
  const belt = createSlots({ now: () => clock++ });
  belt.store(fireChant('fire flame'), 'a');
  belt.store(fireChant('water tide'), 'b');
  belt.store(fireChant('earth stone'), 'c');
  assert.equal(belt.full(), true);
  const res = belt.store(fireChant('dark shadow'), 'd');
  assert.equal(res.ok, true);
  assert.equal(res.replaced, true);
  // Slot 1 held the first chant, so it is the one to go.
  assert.equal(res.index, 0);
  assert.equal(belt.get(0).element, 'dark');
  assert.equal(belt.get(1).element, 'water');
  assert.equal(belt.get(2).element, 'earth');
});

test('taking a slot empties it and hands back the card', () => {
  const belt = createSlots();
  const a = fireChant('fire flame');
  belt.store(a, 'fire flame');
  const card = belt.take(0);
  assert.equal(card.element, 'fire');
  assert.equal(card.title, a.title);
  assert.equal(belt.get(0), null);
  assert.equal(belt.take(0), null);
});

test('a freed slot is refilled before any occupied one', () => {
  const belt = createSlots();
  belt.store(fireChant('fire flame'), 'a');
  belt.store(fireChant('water tide'), 'b');
  belt.take(0);
  const res = belt.store(fireChant('air wind'), 'c');
  assert.equal(res.index, 0);
  assert.equal(belt.get(1).element, 'water');
});

test('the belt does not alias the analysis object', () => {
  const belt = createSlots();
  const a = fireChant('fire flame');
  belt.store(a, 'fire flame');
  a.power = 99;
  assert.notEqual(belt.get(0).power, 99);
});

test('titles, damage and power survive into the card', () => {
  const a = fireChant('fire fire fire');
  const belt = createSlots();
  belt.store(a, 'fire fire fire');
  const card = belt.get(0);
  assert.equal(card.title, a.title);
  assert.equal(card.damage, a.damage);
  assert.equal(card.power, a.power);
  assert.equal(card.element, 'fire');
});

test('each stored card carries the words that made it', () => {
  const belt = createSlots();
  belt.store(fireChant('fire flame'), '  fire flame  ');
  assert.equal(belt.get(0).text, 'fire flame');
});

test('the digit and numpad rows both pick slots', () => {
  assert.equal(slotForKey('Digit1'), 0);
  assert.equal(slotForKey('Digit2'), 1);
  assert.equal(slotForKey('Digit3'), 2);
  assert.equal(slotForKey('Numpad1'), 0);
  assert.equal(slotForKey('Numpad3'), 2);
  assert.equal(slotForKey('Digit4'), -1);
  assert.equal(slotForKey('KeyW'), -1);
});

test('clear empties one slot or all of them', () => {
  const belt = createSlots();
  belt.store(fireChant('fire flame'), 'a');
  belt.store(fireChant('water tide'), 'b');
  belt.clear(0);
  assert.equal(belt.get(0), null);
  assert.equal(belt.get(1).element, 'water');
  belt.clear();
  assert.equal(belt.isEmpty(), true);
});

test('slotEntry refuses the arcane placeholder', () => {
  assert.equal(slotEntry(fireChant('')), null);
  assert.equal(slotEntry(null), null);
  assert.equal(slotEntry(fireChant('the and of')), null);
});

// ---------------------------------------------------------------------------
console.log(
  `\n\x1b[1m${passed} passed\x1b[0m` +
    (failed ? `, \x1b[31m${failed} failed\x1b[0m` : '') +
    '\n',
);
process.exit(failed ? 1 : 0);
