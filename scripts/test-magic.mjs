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
import {
  BASIC_SPELLS,
  basicById,
  basicForChant,
  basicAnalysis,
  createRegen,
  stepRegen,
  regenDone,
} from '../src/basics.js';
import { SHIELD_REDUCTION, damageMultiplier } from '../src/shield.js';
import {
  COSMETICS,
  COSMETIC_GROUPS,
  DEFAULT_LOOK,
  resolveLook,
  findCosmetic,
  cosmeticSwatch,
} from '../src/cosmetics.js';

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

test('releasing a chant fills the earliest free slot, not the next one', () => {
  // Releasing Shift submits, and the card must land in the first gap rather
  // than after the last card, so a spent slot is reused before a new one.
  const belt = createSlots();
  belt.store(fireChant('fire flame'), 'a');
  belt.store(fireChant('water tide'), 'b');
  belt.store(fireChant('earth stone'), 'c');
  assert.equal(belt.full(), true);
  belt.take(1); // slot 2 spent
  const res = belt.store(fireChant('dark shadow'), 'd');
  assert.equal(res.index, 1, 'the gap in slot 2 must be filled first');
  assert.equal(belt.get(0).element, 'fire');
  assert.equal(belt.get(1).element, 'dark');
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

// ----------------------------------------------------------- basic spells
section('The five basic spells');

test('there are exactly five basic spells, one per named spell', () => {
  assert.equal(BASIC_SPELLS.length, 5);
  const ids = BASIC_SPELLS.map((s) => s.id).sort();
  assert.deepEqual(ids, ['fireball', 'heal', 'rockthrow', 'waterball', 'windcutter']);
});

test('each basic spell has a name, an element and usable numbers', () => {
  for (const sp of BASIC_SPELLS) {
    assert.ok(sp.name && sp.name.length > 2, `${sp.id} needs a name`);
    assert.ok(ELEMENT_INFO[sp.element], `${sp.id} has an unknown element`);
    assert.ok(sp.mana > 0, `${sp.id} needs a mana cost`);
    assert.ok(sp.cooldown > 0, `${sp.id} needs a cooldown`);
    assert.ok(sp.blurb && sp.blurb.length > 10, `${sp.id} needs a description`);
  }
});

test('the four damaging basics deal damage; heal does not', () => {
  for (const sp of BASIC_SPELLS) {
    if (sp.id === 'heal') {
      assert.equal(sp.damage, 0);
      assert.equal(sp.kind, 'regen');
    } else {
      assert.ok(sp.damage > 0, `${sp.id} must deal damage`);
      assert.equal(sp.kind, 'bolt');
      assert.ok(sp.speed > 0, `${sp.id} must have a projectile speed`);
    }
  }
});

test('heal restores exactly 30 health over time', () => {
  const heal = basicById('heal');
  assert.equal(heal.healTotal, 30);
  assert.ok(heal.healDuration > 0, 'healing must be spread over time');
});

test('a chant that names a basic spell selects it', () => {
  assert.equal(basicForChant('I cast fireball').id, 'fireball');
  assert.equal(basicForChant('a water ball, please').id, 'waterball');
  assert.equal(basicForChant('rock throw!').id, 'rockthrow');
  assert.equal(basicForChant('wind cutter').id, 'windcutter');
  assert.equal(basicForChant('heal me now').id, 'heal');
});

test('basic spell names only match whole words', () => {
  assert.equal(basicForChant('wheel of time'), null);
  assert.equal(basicForChant('fireballing'), null);
  assert.equal(basicForChant('unhealed wounds'), null);
  assert.equal(basicForChant(''), null);
  assert.equal(basicForChant(null), null);
});

test('two-word names are matched before their shorter parts', () => {
  // "water ball" must not be read as a stray "water" and lose its identity.
  const sp = basicForChant('water ball');
  assert.equal(sp.id, 'waterball');
});

test('a basic spell analyses into the shape the game expects', () => {
  const a = basicAnalysis(basicById('fireball'));
  assert.equal(a.basic, true);
  assert.equal(a.basicId, 'fireball');
  assert.equal(a.element, 'fire');
  assert.equal(a.title, 'Fireball');
  assert.equal(a.damage, 34);
  assert.ok(a.elementInfo, 'analysis must carry element info for the HUD');
  assert.equal(a.wordCount, 1);
});

test('passives scale basic spell damage', () => {
  const plain = basicAnalysis(basicById('fireball'));
  const boosted = basicAnalysis(basicById('fireball'), { damageMultiplier: 1.5 });
  assert.equal(boosted.damage, Math.round(plain.damage * 1.5));
});

test('an unknown basic id resolves to nothing rather than throwing', () => {
  assert.equal(basicById('nope'), null);
  assert.equal(basicAnalysis(null), null);
});

test('heal pays out exactly 30 health over 5 seconds', () => {
  const heal = basicById('heal');
  const r = createRegen(heal.healTotal, heal.healDuration);
  let paid = 0;
  // 60 frames a second for the full duration.
  for (let i = 0; i < 300; i++) paid += stepRegen(r, 1 / 60);
  assert.ok(Math.abs(paid - 30) < 1e-9, `paid ${paid}, expected 30`);
  assert.equal(regenDone(r), true);
});

test('heal pays out exactly 30 even when frames are wildly uneven', () => {
  const heal = basicById('heal');
  const r = createRegen(heal.healTotal, heal.healDuration);
  let paid = 0;
  // A stuttering frame rate: alternating long and short frames.
  const steps = [0.4, 0.016, 0.25, 0.05, 0.5, 0.016, 0.3, 0.9, 0.2, 0.016];
  let i = 0;
  while (!regenDone(r)) {
    paid += stepRegen(r, steps[i % steps.length]);
    i++;
    if (i > 500) break;
  }
  assert.ok(Math.abs(paid - 30) < 1e-9, `paid ${paid}, expected 30`);
});

test('heal never pays more than 30 however long a frame is', () => {
  const r = createRegen(30, 5);
  const paid = stepRegen(r, 1000);
  assert.ok(paid <= 30 + 1e-9, `a single huge frame paid ${paid}`);
});

test('healing arrives over time rather than all at once', () => {
  const r = createRegen(30, 5);
  const first = stepRegen(r, 0.5);
  assert.ok(first > 0 && first < 30, `first half second paid ${first}`);
  assert.ok(Math.abs(first - 3) < 1e-9, 'half a second of a 5s effect is 3 health');
});

test('a finished regeneration is inert', () => {
  const r = createRegen(30, 5);
  stepRegen(r, 10);
  assert.equal(regenDone(r), true);
  assert.equal(stepRegen(r, 1), 0);
});

test('every basic spell is reachable by chanting its own name', () => {
  // This is the only way to cast a basic spell, so the rule that must hold is
  // that each spell's own name selects exactly that spell.
  for (const spell of BASIC_SPELLS) {
    if (spell.id === 'heal') continue; // covered below and by the heal tests
    const picked = basicForChant(spell.name);
    assert.ok(picked, `${spell.name} is not chantable by its own name`);
    assert.equal(picked.id, spell.id, `${spell.name} resolved to ${picked.id}`);
  }
});

test('chanting a basic name inside a sentence still selects it', () => {
  const sentences = [
    ['I cast fireball at the dummy', 'fireball'],
    ['let a water ball fly', 'waterball'],
    ['rock throw, now', 'rockthrow'],
    ['send a wind cutter across the field', 'windcutter'],
    ['please heal me', 'heal'],
  ];
  for (const [text, id] of sentences) {
    const picked = basicForChant(text);
    assert.ok(picked, `"${text}" matched nothing`);
    assert.equal(picked.id, id, `"${text}" matched ${picked.id}`);
  }
});

test('the spell words are cases and punctuation insensitive', () => {
  assert.equal(basicForChant('FIREBALL!').id, 'fireball');
  assert.equal(basicForChant('Rock  Throw.').id, 'rockthrow');
  assert.equal(basicForChant('wind-cutter').id, 'windcutter');
});

test('a chant with no spell name selects no basic spell', () => {
  // Free-form chants must fall through to the elemental analyser rather than
  // being mistaken for a named spell.
  for (const text of ['I call the ancient flame', 'let the sea rise', 'a storm gathers']) {
    assert.equal(basicForChant(text), null, text);
  }
});

// ---------------------------------------------------------------- cosmetics
section('Cosmetics');

test('there is a cosmetic group for each body surface', () => {
  const ids = COSMETIC_GROUPS.map((g) => g.id);
  assert.deepEqual(ids, ['robe', 'wand', 'sigil']);
});

test('every group offers a real choice, not a single option', () => {
  for (const group of COSMETIC_GROUPS) {
    const list = COSMETICS[group.id];
    assert.ok(Array.isArray(list), `${group.id} has no list`);
    assert.ok(list.length >= 5, `${group.id} only offers ${list.length}`);
  }
});

test('every cosmetic has a unique id, a name and a blurb', () => {
  for (const group of COSMETIC_GROUPS) {
    const seen = new Set();
    for (const c of COSMETICS[group.id]) {
      assert.ok(c.id, `${group.id} has an entry with no id`);
      assert.ok(!seen.has(c.id), `${group.id} repeats the id ${c.id}`);
      seen.add(c.id);
      assert.ok(c.name && c.name.length > 2, `${group.id}/${c.id} needs a name`);
      assert.ok(c.blurb && c.blurb.length > 10, `${group.id}/${c.id} needs a blurb`);
    }
  }
});

test('the default look names a cosmetic that exists', () => {
  for (const group of COSMETIC_GROUPS) {
    assert.ok(findCosmetic(group.id, DEFAULT_LOOK[group.id]), `${group.id} default is missing`);
  }
});

test('an empty or missing look resolves to the defaults', () => {
  const plain = resolveLook({});
  for (const key of ['robe', 'robeDark', 'trim', 'wood', 'binding', 'sigil']) {
    assert.equal(typeof plain[key], 'number', `resolveLook is missing ${key}`);
  }
  assert.deepEqual(resolveLook(), plain);
  assert.deepEqual(resolveLook(undefined), plain);
});

test('an unknown id falls back rather than leaving a hole', () => {
  const plain = resolveLook({});
  assert.deepEqual(resolveLook({ robe: 'not-a-thing' }), plain);
  assert.deepEqual(resolveLook({ wand: '', sigil: null }), plain);
});

test('groups are independent: a robe choice cannot move the wand', () => {
  const a = resolveLook({ robe: 'ember' });
  const plain = resolveLook({});
  assert.equal(a.robe, findCosmetic('robe', 'ember').robe);
  // Wood and binding come from the wand group, which was not touched.
  assert.equal(a.wood, plain.wood);
  assert.equal(a.binding, plain.binding);
});

test('picking a sigil changes only the sigil colour', () => {
  const plain = resolveLook({});
  const lit = resolveLook({ sigil: 'dawn' });
  assert.equal(lit.sigil, findCosmetic('sigil', 'dawn').sigil);
  assert.equal(lit.robe, plain.robe);
  assert.equal(lit.trim, plain.trim);
  assert.equal(lit.wood, plain.wood);
});

test('every combination of robe and wand resolves to real colours', () => {
  // Guards against a preset that forgot a field: the resolved look must always
  // be complete, whichever pair is chosen.
  for (const robe of COSMETICS.robe) {
    for (const wand of COSMETICS.wand) {
      const look = resolveLook({ robe: robe.id, wand: wand.id, sigil: 'common' });
      for (const key of ['robe', 'robeDark', 'trim', 'wood', 'binding', 'sigil']) {
        assert.equal(typeof look[key], 'number', `${robe.id}+${wand.id} missing ${key}`);
      }
    }
  }
});

test('cosmetics never touch a gameplay number', () => {
  // The whole promise of the cosmetics panel: a different outfit is the same
  // mage. resolveLook returns colours and nothing else.
  const keys = Object.keys(resolveLook({ robe: 'gilded', wand: 'brass', sigil: 'dawn' })).sort();
  assert.deepEqual(keys, ['binding', 'robe', 'robeDark', 'sigil', 'trim', 'wood']);
});

test('swatches are valid css colours', () => {
  for (const group of COSMETIC_GROUPS) {
    for (const c of COSMETICS[group.id]) {
      const s = cosmeticSwatch(group.id, c.id);
      assert.match(s.primary, /^#[0-9a-f]{6}$/, `${group.id}/${c.id} primary`);
      assert.match(s.secondary, /^#[0-9a-f]{6}$/, `${group.id}/${c.id} secondary`);
    }
  }
});

test('an unknown swatch returns something rather than throwing', () => {
  const s = cosmeticSwatch('robe', 'nope');
  assert.ok(s.primary && s.secondary);
  assert.ok(cosmeticSwatch('nonsense', 'x'));
});

// ---------------------------------------------------------------- the guard
section('The shield');

test('the shield blocks exactly half of incoming damage', () => {
  assert.equal(SHIELD_REDUCTION, 0.5);
  assert.equal(damageMultiplier(true), 0.5);
});

test('a lowered shield blocks nothing', () => {
  assert.equal(damageMultiplier(false), 1);
});

test('50% of a hit is taken, 50% is turned aside', () => {
  for (const hit of [12, 40, 137]) {
    const taken = hit * damageMultiplier(true);
    assert.equal(taken, hit / 2);
    assert.equal(taken + hit / 2, hit);
  }
});

test('a basic spell can be filed on the belt and recalled intact', () => {
  const belt = createSlots();
  const a = basicAnalysis(basicById('windcutter'));
  const res = belt.store(a, 'wind cutter');
  assert.equal(res.ok, true);
  const card = belt.get(res.index);
  assert.equal(card.basicId, 'windcutter');
  assert.equal(card.title, 'Wind Cutter');
  assert.equal(card.kind, 'bolt');
});

// ---------------------------------------------------------------------------
console.log(
  `\n\x1b[1m${passed} passed\x1b[0m` +
    (failed ? `, \x1b[31m${failed} failed\x1b[0m` : '') +
    '\n',
);
process.exit(failed ? 1 : 0);
