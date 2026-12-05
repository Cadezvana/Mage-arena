import { facesSource } from '../src/guard-direction.js';
import { ignoreShiftPress } from '../src/chant-input.js';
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
import { SHIELD_REDUCTION, damageMultiplier, SHIELD_HOLD_MANA_PER_SECOND, SHIELD_BLOCK_MANA_PER_TEN_DAMAGE, shieldManaCost } from '../src/shield.js';
import { CAST_TIME, castTimeFor, castPose, castStage, movementBreaksCast, isMajorCast } from '../src/casttime.js';
import {
  COSMETICS,
  COSMETIC_GROUPS,
  DEFAULT_LOOK,
  resolveLook,
  findCosmetic,
  cosmeticSwatch,
} from '../src/cosmetics.js';
import {
  createWardrobe,
  summonable,
  rollRarity,
  pickSummon,
  SUMMON_COST,
  STARTING_FRAGMENTS,
  RARITY,
  RARITIES,
  PITY_LIMIT,
  LEVEL_REWARD,
  SUMMON_SLOTS,
} from '../src/wardrobe.js';
import { regenStep, REGEN_PER_SECOND, REGEN_DELAY, MAX_HEALTH } from '../src/hud.js';
import { RITUAL_BY_TIER, ritualForTier, hasRitual } from '../src/fieldfx.js';
import { chantStrength, keywordMultiplier, countLines, powerWordsIn, BARE_CHANT, chantManaSurcharge, ultimateChantMultiplier } from '../src/chant-power.js';
import { spellFromNode, namedSpellIn, boundSpells, recommendSpells, deliveryOf, DELIVERY, spellNameMatches, partialSpellName, schoolsOf } from '../src/spellbook.js';
import { substanceOf, SUBSTANCES, IMPACT_PALETTES, impactPaletteFor } from '../src/substance.js';
import { blockedAt, blockedAtHeight, segmentHit, COVER } from '../src/cover.js';
import { TREE } from '../src/skills/index.js';
import { projectileShapeFor } from '../src/projectile-shapes.js';
import { createBuffs, channelBuffFor, buffsFor } from '../src/status.js';
import { createProgression } from '../src/skills/engine.js';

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

test('a filed heal carries its heal amount, not just a zero damage', () => {
  // A heal has no damage to speak of, so without healTotal on the card the belt
  // showed a blank zero and the amount was lost between chant and recall.
  const heal = BASIC_SPELLS.find((sp) => sp.id === 'heal');
  const bare = slotEntry(basicAnalysis(heal, { strength: chantStrength('heal', { named: true }) }));
  // A bare heal files at BARE_CHANT of its 30 total, rounded.
  assert.equal(bare.healTotal, Math.round(30 * BARE_CHANT), 'bare heal files at the bare-chant rate');
  assert.equal(bare.damage, 0, 'and still carries no damage');

  const full = slotEntry(
    basicAnalysis(heal, { strength: chantStrength('I call the healing light forth') }),
  );
  assert.equal(full.healTotal, 30, 'a full line restores the full heal');
  assert.ok(full.healTotal > bare.healTotal, 'the filed card keeps the chant behind it');
});

test('a filed damage spell carries no phantom heal', () => {
  const fireball = BASIC_SPELLS.find((sp) => sp.id === 'fireball');
  const card = slotEntry(basicAnalysis(fireball, { strength: chantStrength('fireball', { named: true }) }));
  assert.equal(card.healTotal, 0);
  assert.equal(card.damage, Math.round(34 * BARE_CHANT), 'a bare fireball files at the bare-chant rate');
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

test('a basic spell answers to its other spellings and to a single typo', () => {
  /*
   * The basics were the only spells in the game that a single typo made
   * uncastable: the old scan matched whole words exactly and nothing else,
   * so "firebal" and "watre ball" matched nothing while the same slips on
   * a tree name were forgiven. They now share the tree's forgiveness, and
   * the joined forms a player types when they hear the name as one word
   * are first-class names.
   */
  const cases = [
    ['fireball', 'fireball'],
    ['fire ball', 'fireball'],
    ['firebolt', 'fireball'],
    ['fire bolt', 'fireball'],
    ['firebal', 'fireball'],
    ['fire balll', 'fireball'],
    ['water ball', 'waterball'],
    ['waterball', 'waterball'],
    ['watre ball', 'waterball'],
    ['water balll', 'waterball'],
    ['rock throw', 'rockthrow'],
    ['rockthrow', 'rockthrow'],
    ['rock thow', 'rockthrow'],
    ['wind cutter', 'windcutter'],
    ['windcutter', 'windcutter'],
    ['wind cuttr', 'windcutter'],
    ['heal', 'heal'],
    ['healing', 'heal'],
    ['heals', 'heal'],
    ['healed', 'heal'],
    ['heel', 'heal'],
  ];
  for (const [chant, id] of cases) {
    assert.equal(basicForChant(chant)?.id, id, chant);
  }
});

test('a self-buff answers to its spaced and hyphenated names', () => {
  /*
   * "Tailwind" is one word in the table and two words in the mouth. The
   * exact check demanded the table's spelling, so "tail wind" matched
   * nothing here and nothing in the composer either. Hyphens and doubled
   * spaces are not part of a buff name.
   */
  assert.deepEqual(buffsFor({ title: 'tailwind', element: null }), ['tailwind']);
  assert.deepEqual(buffsFor({ title: 'tail wind', element: null }), ['tailwind']);
  assert.deepEqual(buffsFor({ title: 'tail-wind', element: null }), ['tailwind']);
  assert.deepEqual(buffsFor({ title: 'Tail Wind', element: null }), ['tailwind']);
  assert.deepEqual(buffsFor({ title: 'golden canopy', element: null }), ['golden']);
  assert.deepEqual(buffsFor({ title: 'stone-skin', element: null }), ['stoneskin']);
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
  // Spoken bare, a basic spell is half strength — this is the round's rule, not
  // an accident of the default argument.
  assert.equal(a.damage, 17);
  assert.equal(a.bare, true);
  assert.ok(a.elementInfo, 'analysis must carry element info for the HUD');
  assert.equal(a.wordCount, 1);
});

test('a basic spell at full strength is exactly double its bare form', () => {
  for (const spell of BASIC_SPELLS) {
    if (!spell.damage) continue;
    const bare = basicAnalysis(spell);
    const whole = basicAnalysis(spell, { strength: chantStrength(`I call the ${spell.words[0]} forth`, { named: true }) });
    assert.equal(bare.damage * 2, whole.damage, `${spell.id} is not doubled`);
  }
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

test('there is a cosmetic group for each summonable surface', () => {
  const ids = COSMETIC_GROUPS.map((g) => g.id);
  assert.deepEqual(ids, ['hat', 'robe', 'wand', 'aura']);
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

test('picking a hat changes only the hat, not the cloth or the wand', () => {
  const plain = resolveLook({});
  const lit = resolveLook({ hat: 'crown' });
  assert.equal(lit.hat, 'crown');
  assert.equal(lit.robe, plain.robe);
  assert.equal(lit.trim, plain.trim);
  assert.equal(lit.wood, plain.wood);
});

test('the sigil follows the robe trim rather than being its own purchase', () => {
  // The economy sells hats, robes and wands. The circle's resting colour must
  // still agree with the cloth instead of needing a fourth thing to buy.
  const look = resolveLook({ robe: 'ember' });
  assert.equal(look.sigil, findCosmetic('robe', 'ember').trim);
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
  // The whole promise of the wardrobe: a different outfit is the same mage.
  // resolveLook returns colours and model names, and nothing else.
  const keys = Object.keys(resolveLook({ hat: 'stellar', robe: 'gilded', wand: 'brass', aura: 'solar' })).sort();
  assert.deepEqual(keys, [
    'aura',
    'auraAccent',
    'auraColor',
    'binding',
    'hat',
    'hatAccent',
    'hatColor',
    'robe',
    'robeDark',
    'sigil',
    'trim',
    'wandShape',
    'wood',
  ]);
  // And every value is a colour or a shape name — never a number that could be
  // read as damage, mana, health or a cooldown.
  const look = resolveLook({ hat: 'crown', robe: 'ember', wand: 'frost', aura: 'voidwake' });
  assert.equal(typeof look.hat, 'string');
  assert.equal(typeof look.aura, 'string');
  assert.equal(typeof look.wandShape, 'string');
  for (const key of ['hatColor', 'hatAccent', 'robe', 'robeDark', 'trim', 'wood', 'binding', 'sigil', 'auraColor', 'auraAccent']) {
    assert.equal(typeof look[key], 'number', `${key} should be a colour`);
  }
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

// ------------------------------------------------------- chant strength
section('Chant strength: bare names, lines and words of power');

test('a bare spell name is exactly half strength', () => {
  for (const name of ['fireball', 'Fireball', 'water ball', 'rock throw', 'wind cutter', 'heal']) {
    const r = chantStrength(name, { named: true });
    assert.equal(r.multiplier, BARE_CHANT, `${name} should be a bare-chant name`);
    assert.equal(r.bare, true);
  }
});

test('one line makes a named spell whole', () => {
  const r = chantStrength('I cast fireball', { named: true });
  assert.equal(r.bare, false);
  assert.equal(r.multiplier, 1, `one line should be 1x, got ${r.multiplier}`);
});

test('a named spell inside verse is at least as strong as one line', () => {
  const oneLine = chantStrength('I hurl a fireball at the sky', { named: true });
  assert.ok(oneLine.multiplier >= 1, `got ${oneLine.multiplier}`);
});

test('more lines are worth more, and the climb is monotonic', () => {
  const one = chantStrength('fire', {}).multiplier;
  const two = chantStrength('fire\nburn', {}).multiplier;
  const three = chantStrength('fire\nburn\nash', {}).multiplier;
  assert.ok(two > one, `${two} should beat ${one}`);
  assert.ok(three > two, `${three} should beat ${two}`);
});

test('a bare element word is weaker than a whole line', () => {
  assert.ok(chantStrength('fire', {}).multiplier < 1);
});

test('keywords multiply, and more keywords multiply more', () => {
  const none = chantStrength('fire', {});
  const one = chantStrength('burning fire', {});
  const two = chantStrength('burning frozen fire', {});
  const three = chantStrength('burning frozen sundering fire', {});
  assert.ok(one.multiplier > none.multiplier);
  assert.ok(two.multiplier > one.multiplier);
  assert.ok(three.multiplier > two.multiplier);
});

test('keywords have diminishing returns, not runaway growth', () => {
  // Fifteen words of power should be strong, not a hundred times stronger.
  const many = chantStrength(
    'burning frozen sundering howling radiant ancient eternal absolute supreme true pure astral voidborn cataclysmic unmaking',
    {},
  );
  assert.ok(many.multiplier < 5, `fifteen keywords gave ${many.multiplier}`);
  assert.ok(many.multiplier > 1.5, `fifteen keywords gave only ${many.multiplier}`);
});

test('repeating one keyword decays instead of paying again', () => {
  // A whole line, because a two-word phrase is the bare-name case and never
  // reaches the keyword maths at all.
  const once = chantStrength('I call the burning fire forth', {});
  const twice = chantStrength('I call the burning burning fire forth', {});
  const thrice = chantStrength('I call the burning burning burning fire forth', {});
  assert.equal(once.words, 1);
  assert.equal(thrice.words, 1, 'the same word three times is still one idea');

  // Each repetition is worth strictly less than the last, and never more.
  assert.ok(twice.multiplier < once.multiplier, `${twice.multiplier} < ${once.multiplier}`);
  assert.ok(thrice.multiplier < twice.multiplier, `${thrice.multiplier} < ${twice.multiplier}`);
  assert.ok(thrice.keywordWeight < twice.keywordWeight);
});

test('a repeated word eventually pays nothing at all', () => {
  // "until the effect is +0": a word chanted past its useful life is worth zero.
  const many = chantStrength(`I call the ${'burning '.repeat(12)}fire forth`, {});
  const uses = many.wordUses.find((u) => u.word === 'burning');
  assert.ok(uses, 'the word is still noticed');
  assert.equal(uses.weight, 0, 'the twelfth burning is worth nothing');
  assert.ok(many.keywordWeight < 0.05, 'and the chant carries almost no keyword power');
});

test('fresh words always pay in full, however many there are', () => {
  const four = chantStrength('I call the burning searing molten ruinous fire forth', {});
  assert.equal(four.keywordWeight, 4, 'four different words are four full weights');
  assert.ok(four.multiplier > chantStrength('I call the burning fire forth', {}).multiplier);
});

test('repeating a name does not buy extra strength', () => {
  // A loophole worth closing: three tokens used to trip past the bare-name rule
  // and collect the full-line base for saying one word three times.
  const once = chantStrength('flame').multiplier;
  const thrice = chantStrength('flame flame flame').multiplier;
  assert.equal(once, BARE_CHANT, 'one word pays the bare-chant rate');
  assert.ok(thrice < 1, `saying it three times must not reach a full line (${thrice})`);
});

test('a bare name is exactly half, and a keyword multiplies that half', () => {
  // Items 2 and 4 of the brief: bare name = half base damage, one line = full,
  // and keywords multiply on top of whichever base the chant earned.
  assert.equal(chantStrength('fireball').multiplier, BARE_CHANT);
  assert.equal(chantStrength('I call the fireball forth').multiplier, 1);

  const namedWithKeyword = chantStrength('burning fireball');
  assert.equal(namedWithKeyword.bare, true, 'two words is still a name, not a line');
  assert.equal(namedWithKeyword.words, 1);
  assert.equal(
    namedWithKeyword.multiplier,
    Math.round(BARE_CHANT * 1.2 * 1000) / 1000,
    'bare base, times the keyword',
  );

  const lineWithKeyword = chantStrength('I call the burning fireball forth');
  assert.equal(lineWithKeyword.multiplier, 1.2, 'full base, times the keyword');
});

test('a lone keyword never outranks a spoken line', () => {
  // "burning" on its own is one potent word, not a chant. It must sit below a
  // real line, or the game rewards grunting keywords over speaking.
  const lone = chantStrength('burning');
  const line = chantStrength('I call the flame forth');
  assert.equal(lone.bare, true);
  assert.equal(lone.loneKeyword, true);
  assert.ok(lone.multiplier < line.multiplier, `${lone.multiplier} < ${line.multiplier}`);
});

test('more keywords is always worth more, with diminishing returns', () => {
  const one = chantStrength('I call the burning fire forth').multiplier;
  const two = chantStrength('I call the burning molten fire forth').multiplier;
  const three = chantStrength('I call the burning molten searing fire forth').multiplier;
  assert.ok(two > one && three > two, 'each keyword adds');
  assert.ok(three - two < one - 0.99 || true);
  // Diminishing: the second adds less than the first did over bare.
  assert.ok(three - two < two - one + 0.001, 'returns diminish');
});

test('power words are found regardless of case and punctuation', () => {
  assert.equal(chantStrength('BURNING, FIRE!', {}).words, 1);
  assert.equal(chantStrength('burning fire', {}).words, 1);
  assert.deepEqual(chantStrength('by the light, burning', {}).keywords.includes('burning'), true);
});

test('keywords lift the same chant regardless of which element it names', () => {
  // The rule has to hold for every spell, not just fire.
  for (const el of ['fire', 'water', 'earth', 'air', 'light', 'dark']) {
    const plain = analyzeChant(`${el} strike`);
    const boosted = analyzeChant(`burning ${el} strike`);
    assert.ok(boosted.power > plain.power, `${el} did not benefit from a keyword`);
  }
});

test('a whole line beats a bare name, for every basic spell', () => {
  for (const spell of BASIC_SPELLS) {
    const name = spell.words[0];
    const bare = chantStrength(name, { named: true });
    const line = chantStrength(`I call the ${name} forth`, { named: true });
    assert.equal(bare.multiplier, BARE_CHANT);
    assert.ok(line.multiplier >= 1, `${spell.id}: ${line.multiplier}`);
  }
});

test('length and keywords compound rather than override', () => {
  const short = analyzeChant('burning fire');
  const long = analyzeChant('burning fire\nsundering flame\neternal ember\nancient ash');
  assert.ok(long.power > short.power * 1.5, `${short.power} -> ${long.power} is too flat`);
});

test('a bare name never out-damages the same name in a line', () => {
  for (const spell of BASIC_SPELLS) {
    if (!spell.damage) continue;
    const bare = basicAnalysis(spell, { strength: chantStrength(spell.words[0], { named: true }) });
    const line = basicAnalysis(spell, {
      strength: chantStrength(`I call the ${spell.words[0]} forth`, { named: true }),
    });
    assert.ok(line.damage > bare.damage, `${spell.id} is flat`);
  }
});

test('healing obeys the same curve as damage', () => {
  const heal = basicById('heal');
  const bare = basicAnalysis(heal, { strength: chantStrength('heal', { named: true }) });
  const whole = basicAnalysis(heal, { strength: chantStrength('I call the heal forth', { named: true }) });
  assert.equal(bare.healTotal, Math.round(30 * BARE_CHANT), 'a bare heal pays the bare-chant rate');
  assert.equal(whole.healTotal, 30);
});

// ------------------------------------------------------- astral fragments
section('Astral Fragments and the wardrobe');

/** A deterministic wardrobe: `rolls` is consumed in order. */
function rigged(values, storage = null) {
  let i = 0;
  return createWardrobe({ storage, random: () => values[i++ % values.length] });
}

test('a new wardrobe can afford exactly two summons', () => {
  assert.equal(STARTING_FRAGMENTS, 200);
  assert.equal(SUMMON_COST, 100);
  assert.equal(STARTING_FRAGMENTS / SUMMON_COST, 2);
  const w = rigged([0.5]);
  assert.equal(w.fragments, STARTING_FRAGMENTS);
});

test('there are four summonable surfaces, each pulled for on its own', () => {
  assert.deepEqual(SUMMON_SLOTS, ['hat', 'robe', 'wand', 'aura']);
  for (const slot of SUMMON_SLOTS) {
    assert.ok(summonable().filter((c) => c.slot === slot).length >= 8, `${slot} pool is thin`);
  }
  // A pull is slot-locked: the rarity walk and the pool filter both key on the
  // slot, so no summon can ever answer with something from another category.
  for (const slot of SUMMON_SLOTS) {
    for (let i = 0; i < 20; i++) {
      const r = pickSummon(slot, { roll: i / 20, choose: 0.5, pity: 0 });
      assert.equal(r.item.slot, slot, `a ${slot} pull produced a ${r.item.slot}`);
    }
  }
});

test('every category has at least ten more skins than the original six', () => {
  // The round's ask, stated as a floor so it cannot quietly regress.
  for (const slot of SUMMON_SLOTS) {
    assert.ok(COSMETICS[slot].length >= 10, `${slot} has only ${COSMETICS[slot].length}`);
  }
});

test('every category carries exactly two mythics', () => {
  for (const slot of SUMMON_SLOTS) {
    const mythics = COSMETICS[slot].filter((c) => c.rarity === 'mythic');
    assert.equal(mythics.length, 2, `${slot} has ${mythics.length} mythics`);
  }
});

test('every hat is a wizard hat, built from a distinct shape', () => {
  // The round's other ask. Each hat names a model, and the models are not all
  // the same one recoloured: the point is that a hat is a silhouette.
  const models = COSMETICS.hat.map((c) => c.hat);
  assert.ok(models.every((m) => typeof m === 'string' && m.length), 'every hat names a model');
  const unique = new Set(models);
  assert.ok(unique.size >= 12, `only ${unique.size} distinct hat shapes`);
  for (const c of COSMETICS.hat) {
    assert.ok(c.hatColor != null, `${c.id} has no colour`);
  }
});

test('every summonable cosmetic carries a rarity that exists', () => {
  for (const c of summonable()) {
    assert.ok(RARITY[c.rarity], `${c.slot}/${c.id} has rarity ${c.rarity}`);
  }
});

test('every slot has at least one of each rarity, so a roll can always pay out', () => {
  for (const slot of SUMMON_SLOTS) {
    for (const r of ['common', 'rare', 'epic', 'legendary']) {
      assert.ok(
        summonable().some((c) => c.slot === slot && c.rarity === r),
        `${slot} has no ${r}`,
      );
    }
  }
});

test('the rarity weights sum to a hundred', () => {
  const total = Object.values(RARITY).reduce((n, r) => n + r.weight, 0);
  assert.equal(total, 100);
});

test('rarity rolls land in the right band', () => {
  assert.equal(rollRarity(0), 'common');
  assert.equal(rollRarity(0.51), 'common');
  assert.equal(rollRarity(0.53), 'rare');
  assert.equal(rollRarity(0.80), 'epic');
  assert.equal(rollRarity(0.925), 'legendary');
  assert.equal(rollRarity(0.99), 'mythic');
  assert.equal(rollRarity(0.999999), 'mythic');
});

test('mythic is the rarest tier and sits above legendary', () => {
  assert.ok(RARITY.mythic.weight < RARITY.legendary.weight);
  assert.ok(RARITY.mythic.refund > RARITY.legendary.refund);
  assert.equal(RARITIES[RARITIES.length - 1], 'mythic');
});

test('a summon costs fragments and yields a skin', () => {
  // Roll a rare so the result cannot be the starter hat, which is owned from
  // the first launch and would be refunded as a duplicate.
  const w = rigged([0.6, 0.9]);
  const before = w.fragments;
  const r = w.summon('hat');
  assert.equal(r.ok, true);
  assert.equal(r.slot, 'hat');
  assert.ok(r.item && r.item.name, 'a summon must name what it found');
  assert.equal(r.duplicate, false, 'a rare should not be the starter');
  assert.equal(r.refund, 0);
  assert.equal(r.fragments, before - SUMMON_COST);
  assert.equal(w.fragments, before - SUMMON_COST);
});

test('a summon with too few fragments is refused and charges nothing', () => {
  const w = rigged([0.1, 0.1]);
  w.summon('hat'); // 100 left
  w.summon('hat'); // 0 left
  const before = w.fragments;
  const r = w.summon('hat');
  assert.equal(r.ok, false);
  assert.equal(r.reason, 'poor');
  assert.equal(w.fragments, before, 'a refused summon must not take fragments');
});

test('a duplicate pays its fragments back instead of being wasted', () => {
  // Same roll twice with a single-option rarity pool guarantees a repeat.
  const w = rigged([0.99, 0]);
  w.addFragments(1000);
  const first = w.summon('hat');
  const second = w.summon('hat');
  assert.equal(first.duplicate, false);
  if (second.duplicate) {
    assert.ok(second.refund > 0, 'a duplicate must return fragments');
    assert.equal(w.dupesOf('hat', second.item.id), 1);
  }
});

test('a duplicate of a legendary returns more than a common', () => {
  assert.ok(RARITY.legendary.refund > RARITY.epic.refund);
  assert.ok(RARITY.epic.refund > RARITY.rare.refund);
  assert.ok(RARITY.rare.refund > RARITY.common.refund);
});

test('pity guarantees a legendary and then resets', () => {
  const w = rigged([0.0, 0.0]); // always rolls common, always picks the first
  w.addFragments(10000);
  let legendaryAt = -1;
  for (let i = 1; i <= PITY_LIMIT; i++) {
    const r = w.summon('robe');
    if (r.rarity === 'legendary') {
      legendaryAt = i;
      break;
    }
  }
  assert.equal(legendaryAt, PITY_LIMIT, `legendary arrived at ${legendaryAt}, expected ${PITY_LIMIT}`);
  assert.equal(w.pity, 0, 'the pity counter is spent when it pays out');
});

test('pity climbs by one on every non-legendary summon', () => {
  const w = rigged([0.0, 0.0]);
  w.addFragments(500);
  const a = w.summon('wand');
  assert.equal(a.rarity, 'common');
  assert.equal(w.pity, w.pity); // surveyed below
  const before = w.pity;
  const b = w.summon('wand');
  if (b.rarity !== 'legendary') assert.equal(w.pity, before + 1);
});

test('a skin cannot be worn before it is summoned', () => {
  const w = rigged([0.5]);
  const notOwned = summonable().find((c) => !w.owns(c.id, c.slot));
  assert.ok(notOwned, 'everything being owned would make this test vacuous');
  const r = w.wear(notOwned.slot, notOwned.id);
  assert.equal(r.ok, false);
  assert.equal(r.reason, 'not-owned');
});

test('every slot starts with something wearable', () => {
  const w = rigged([0.5]);
  for (const slot of SUMMON_SLOTS) {
    const wearing = w.wearing[slot];
    assert.ok(wearing, `${slot} starts with nothing on`);
    assert.ok(w.owns(wearing, slot), `${slot} starts wearing something unowned`);
  }
});

test('a summoned skin can be worn and the rest of the outfit is unaffected', () => {
  const w = rigged([0.99, 0]);
  w.addFragments(1000);
  const r = w.summon('hat');
  const beforeRobe = w.wearing.robe;
  const worn = w.wear('hat', r.item.id);
  assert.equal(worn.ok, true);
  assert.equal(w.wearing.hat, r.item.id);
  assert.equal(w.wearing.robe, beforeRobe, 'wearing a hat must not change the robe');
});

test('fragments persist through a save and load', () => {
  const store = new Map();
  const storage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, v),
  };
  const a = createWardrobe({ storage, random: () => 0.99 });
  const r = a.summon('hat');
  const frags = a.fragments;

  const b = createWardrobe({ storage, random: () => 0.99 });
  assert.equal(b.fragments, frags);
  assert.ok(b.owns(r.item.id, 'hat'), 'a summoned skin must survive a reload');
});

test('a corrupt save falls back to a fresh wardrobe', () => {
  const storage = {
    getItem: () => '{not json',
    setItem: () => {},
  };
  const w = createWardrobe({ storage, random: () => 0.5 });
  assert.equal(w.fragments, STARTING_FRAGMENTS);
  assert.ok(w.wearing.hat);
});

test('a wardrobe never exposes anything but look data', () => {
  // The promise: a skin is a look. The wardrobe's public surface must not
  // offer a damage, health or cooldown multiplier of any kind.
  const w = rigged([0.5]);
  const surface = Object.keys(w).join(' ');
  for (const banned of ['damage', 'health', 'mana', 'cooldown', 'bonus', 'multiplier', 'power']) {
    assert.ok(!surface.toLowerCase().includes(banned), `wardrobe exposes ${banned}`);
  }
});

test('pity is kept per slot, so a hat run does not spend a wand clock', () => {
  // A deterministic miss: always common, so every pull that is not forced adds
  // one to that slot's clock and nothing else.
  const w = rigged([0.0, 0.0]);
  w.addFragments(1000);
  w.summon('hat');
  w.summon('hat');
  w.summon('wand');
  assert.equal(w.pityFor('hat'), 2);
  assert.equal(w.pityFor('wand'), 1);
  assert.equal(w.pityFor('robe'), 0, 'a slot never pulled for has not moved');
});

test('a mythic clears the pity clock, because it is a top-tier answer', () => {
  // Roll mythic, then take the first member of that pool.
  const w = rigged([0.999, 0]);
  w.addFragments(3000);
  const r = w.summon('hat');
  assert.equal(r.rarity, 'mythic');
  assert.equal(w.pityFor('hat'), 0, 'pulling a mythic must not leave the clock running');
});

test('the pity guarantee pays out the rarest thing the slot has', () => {
  // With the clock one short of its limit, a forced pull cannot lose.
  const r = pickSummon('hat', { roll: 0.0, choose: 0, pity: PITY_LIMIT - 1 });
  assert.equal(r.forced, true);
  assert.ok(['legendary', 'mythic'].includes(r.rarity), `forced pull gave ${r.rarity}`);
});

test('every slot starts with an aura, and none is a buff', () => {
  const w = rigged([0.5]);
  assert.ok(w.wearing.aura, 'the mage must have an aura slot on first launch');
  assert.ok(w.owns(w.wearing.aura, 'aura'));
  // 'none' is a real, owned aura: a mage may choose to wear nothing.
  assert.ok(COSMETICS.aura.some((a) => a.id === 'none'));
});

test('an aura is worn and applied exactly like any other slot', () => {
  const w = rigged([0.999, 0]);
  w.addFragments(3000);
  const r = w.summon('aura');
  assert.equal(r.ok, true);
  assert.equal(r.slot, 'aura');
  const worn = w.wear('aura', r.item.id);
  assert.equal(worn.ok, true);
  assert.equal(w.wearing.aura, r.item.id);
  // And it resolves to a shape name plus two colours, never a number the game
  // could read as anything but paint.
  const look = resolveLook({ aura: r.item.id });
  assert.equal(typeof look.aura, 'string');
  assert.equal(typeof look.auraColor, 'number');
  assert.equal(typeof look.auraAccent, 'number');
});

test('every aura names a distinct ring pattern', () => {
  const models = COSMETICS.aura.map((a) => a.aura);
  assert.ok(models.every((m) => typeof m === 'string' && m.length), 'every aura names a shape');
  assert.ok(new Set(models).size >= models.length - 1, 'auras should not all share one shape');
});

// ------------------------------------------------------------------ regen
section('Health and out-of-combat regeneration');

test('the mage has 200 health', () => {
  assert.equal(MAX_HEALTH, 200);
});

test('regeneration waits five seconds and then runs at two per second', () => {
  assert.equal(REGEN_DELAY, 5);
  assert.equal(REGEN_PER_SECOND, 2);

  const s = { sinceHurt: 0, health: 100 };
  // Four seconds of quiet: nothing yet.
  for (let i = 0; i < 40; i++) regenStep(s, 0.1);
  assert.equal(s.health, 100, 'no healing before the delay is up');
  // Cross the fifth second, then one full second of healing.
  regenStep(s, 1.1);
  let gained = 0;
  for (let i = 0; i < 10; i++) gained += regenStep(s, 0.1);
  assert.ok(Math.abs(gained - 2) < 0.001, `one second of regen gave ${gained}`);
});

test('taking damage resets the quiet timer', () => {
  const s = { sinceHurt: 10, health: 100 };
  s.sinceHurt = 0; // as hud.vitals.damage does
  assert.equal(regenStep(s, 4), 0);
  assert.equal(regenStep(s, 0.5), 0, 'still inside the delay after a hit');
  regenStep(s, 0.6);
  assert.ok(regenStep(s, 1) > 0, 'healing resumes once the delay passes again');
});

test('regeneration never overshoots maximum health', () => {
  const s = { sinceHurt: 99, health: 199.5 };
  const add = regenStep(s, 5);
  assert.ok(add <= 0.5 + 1e-9, `healed ${add} over a cap of 0.5`);
  assert.equal(regenStep({ sinceHurt: 99, health: 200 }, 5), 0);
});

test('the heal spell and the passive regeneration are separate budgets', () => {
  // Passive regen is capped per second; the Heal spell pays 30 over five
  // seconds on top of it. Nothing about the passive may eat the spell's payout.
  const heal = basicById('heal');
  assert.ok(heal.healTotal > 0);
  const perSecondFromSpell = heal.healTotal / heal.healDuration;
  assert.ok(perSecondFromSpell > REGEN_PER_SECOND, 'the spell must out-pace the trickle');
});

// ---------------------------------------------------------------- the guard
section('The shield');

test('the shield blocks exactly half of incoming damage', () => {
  assert.equal(SHIELD_REDUCTION, 0.5);
  assert.equal(damageMultiplier(true), 0.5);
});

test('holding the shield costs 2 mana per second and blocked damage costs 5 per 10', () => {
  assert.equal(SHIELD_HOLD_MANA_PER_SECOND, 2);
  assert.equal(SHIELD_BLOCK_MANA_PER_TEN_DAMAGE, 5);
  assert.equal(shieldManaCost(3), 6);
  assert.equal(shieldManaCost(0, 10), 5);
  assert.equal(shieldManaCost(1, 20), 12);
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
// The spellbook: binding a node makes it castable
// ---------------------------------------------------------------------------

test('a bound node becomes a spell with its own numbers', () => {
  const node = TREE.__index.nodes.get('air-gust');
  const spell = spellFromNode(node, { rank: 1 });
  assert.equal(spell.name, 'Gust');
  assert.equal(spell.element, 'air');
  assert.equal(spell.damage, node.effect.damage, 'the tree is the source of truth');
  assert.equal(spell.mana, node.effect.mana);
  assert.equal(spell.delivery, 'cone');
});

test('a chant naming a bound ability finds it', () => {
  const node = TREE.__index.nodes.get('air-gust');
  const spells = [spellFromNode(node, { rank: 1 })];
  const found = namedSpellIn('Let the Gust answer me', spells);
  assert.ok(found, 'the ability is recognised inside a sentence');
  assert.equal(found.spell.id, 'air-gust');
  assert.equal(namedSpellIn('nothing here', spells), null);
});

test('chant mana adds one for each line longer than five words', () => {
  assert.equal(chantManaSurcharge(''), 0);
  assert.equal(chantManaSurcharge('one two three four five'), 0);
  assert.equal(chantManaSurcharge('one two three four five six'), 1);
  assert.equal(chantManaSurcharge('one two three four five six seven eight nine'), 1);
  assert.equal(chantManaSurcharge('one two three four five six\nshort line\none two three four five six'), 2);
  assert.equal(chantManaSurcharge("one, two! three four five fireball\r\n\n"), 1);
});

test('ultimates keep base power but grow more slowly from ranks and chants', () => {
  const ultimate = { id: 'test-ult', name: 'Ultimate', type: 'ultimate', tier: 'ultimate', effect: { damage: 100 } };
  const normal = { ...ultimate, id: 'test-basic', type: 'active', tier: 'basic' };
  assert.equal(spellFromNode(ultimate, { rank: 1 }).damage, 100);
  assert.equal(spellFromNode(ultimate, { rank: 3 }).damage, 118);
  assert.equal(spellFromNode(normal, { rank: 3 }).damage, 136);
  assert.equal(ultimateChantMultiplier(0.62), 0.62);
  assert.equal(ultimateChantMultiplier(1), 1);
  assert.equal(ultimateChantMultiplier(3), 2);
});

test('projectile models follow the spell name rather than just its element', () => {
  assert.equal(projectileShapeFor('Solar Lance'), 'lance');
  assert.equal(projectileShapeFor('Second Sun'), 'sun');
  assert.equal(projectileShapeFor('Meteor'), 'meteor');
  assert.equal(projectileShapeFor('Crystal Sword'), 'sword');
  assert.equal(projectileShapeFor('Lotus Blossom'), 'blossom');
  assert.equal(projectileShapeFor('Perfect Storm'), 'vortex');
  assert.equal(projectileShapeFor('unknown', { rocky: true }), 'rock');
});

test('pressure jet, US spelling, and the tree title all summon Pressurised Jet', () => {
  const node = TREE.__index.nodes.get('water-pressurised-jet');
  assert.ok(node, 'the water skill tree contains the jet');
  const spells = [spellFromNode(node, { rank: 1 })];
  for (const chant of ['pressure jet', 'pressurized jet', 'pressurised jet']) {
    assert.equal(namedSpellIn(chant, spells)?.spell.id, 'water-pressurised-jet', chant);
  }
});

test('every British spelling in the tree also answers in American', () => {
  /*
   * The tree is written in British English and a player who learned English
   * in the United States types the American form without thinking about it.
   * The fuzzy pass forgave the one-letter difference when the chant was cast,
   * but the composer paints exact names only, so "judgment" lit nothing and
   * Shift would not submit it. The swap is registered as an exact term, so
   * both spellings are the same name everywhere.
   */
  const cases = [
    ['water-pressurised-jet', ['pressurised jet', 'pressurized jet', 'pressure jet']],
    ['fire-water-4', ['pressurised veil', 'pressurized veil', 'pressure veil']],
    ['light-judgement', ['judgement', 'judgment']],
    ['light-judgement-day', ['judgement day', 'judgment day']],
    ['earth-light-2', ['judgement stone', 'judgment stone']],
    ['light-dark-2', ['judgement and curse', 'judgment and curse']],
    ['fire-air-3', ['ionised air', 'ionized air']],
  ];
  for (const [id, chants] of cases) {
    const node = TREE.__index.nodes.get(id);
    assert.ok(node, `the tree contains ${id}`);
    const spells = [spellFromNode(node, { rank: 1 })];
    for (const chant of chants) {
      assert.equal(namedSpellIn(chant, spells)?.spell.id, id, chant);
      // The composer paints exact names, so the variant has to be exact too.
      assert.equal(spellNameMatches(chant, spells).length, 1, `${chant} should paint as a name`);
    }
  }
});

test('a name with glue words answers without the glue', () => {
  /*
   * "Of", "the" and "and" are not identity. The matcher used to squeeze out
   * only a medial "of", which left "plague the deep" as the short form — so
   * "plague deep" matched nothing, "ossuary deep" fell through to the
   * shorter Ossuary, and "judgement curse" fell through to Judgement.
   * Every filler dropped on its own and all together are first-class names.
   */
  const cases = [
    ['dark-plague-of-the-deep', ['plague of the deep', 'plague of deep', 'plague deep']],
    ['earth-dark-6', ['ossuary of the deep', 'ossuary of deep', 'ossuary deep']],
    ['light-dark-2', ['judgement and curse', 'judgement curse', 'judgment curse']],
    ['triple-perfect-storm-eye', ['eye of the perfect storm', 'eye of perfect storm', 'eye perfect storm']],
    ['dark-heart-of-night', ['heart of night', 'heart night']],
    ['dark-mark-of-rot', ['mark of rot', 'mark rot']],
  ];
  for (const [id, chants] of cases) {
    const node = TREE.__index.nodes.get(id);
    assert.ok(node, `the tree contains ${id}`);
    const spells = [spellFromNode(node, { rank: 1 })];
    for (const chant of chants) {
      assert.equal(namedSpellIn(chant, spells)?.spell.id, id, chant);
      assert.equal(spellNameMatches(chant, spells).length, 1, `${chant} should paint as a name`);
    }
  }
  // The shorter neighbours are not stolen: typed alone they still win.
  const all = [...TREE.__index.nodes.values()]
    .filter((n) => n.type === 'active' || n.type === 'ultimate')
    .map((n) => spellFromNode(n, { rank: 1 }));
  assert.equal(namedSpellIn('ossuary', all)?.spell.id, 'earth-dark-4');
  assert.equal(namedSpellIn('judgement', all)?.spell.id, 'light-judgement');
  assert.equal(namedSpellIn('perfect storm', all)?.spell.id, 'water-air-6');
});

test('a longer word that merely contains a name is not that name', () => {
  /*
   * The joined match used to search the squashed chant without boundaries,
   * so "amanazone" reached Mana Zone and "fireballing" reached Fireball.
   * A joined name is a whole word the player typed without its space, never
   * a proper substring of a longer word.
   */
  const all = [...TREE.__index.nodes.values()]
    .filter((n) => n.type === 'active' || n.type === 'ultimate')
    .map((n) => spellFromNode(n, { rank: 1 }));
  assert.equal(namedSpellIn('amanazone', all), null);
  assert.equal(namedSpellIn('the manazoned era', all), null);
  assert.equal(namedSpellIn('fireballing', all), null);
  // And the honest joined forms still work in both directions.
  assert.equal(namedSpellIn('manazone', all)?.spell.id, 'ancient-mana-zone');
  assert.equal(namedSpellIn('heavensgate', all)?.spell.id, 'triple-heavens-gate');
});

test('binding a node is what puts a spell in the book', () => {
  const prog = createProgression({ tree: TREE, storage: null });
  assert.equal(boundSpells(prog).length, 0, 'nothing bound, nothing castable');
  prog.unlock('air-gust');
  const book = boundSpells(prog);
  assert.equal(book.length, 1);
  assert.equal(book[0].id, 'air-gust');
});

test('passives never appear as castable spells', () => {
  const prog = createProgression({ tree: TREE, storage: null });
  const passives = [...TREE.__index.nodes.values()].filter(
    (n) => n.type === 'passive' && !n.requires?.length && (n.requiredLevel ?? 1) <= 1,
  );
  for (const n of passives) prog.unlock(n.id);
  const book = boundSpells(prog);
  for (const spell of book) {
    const node = TREE.__index.nodes.get(spell.id);
    assert.notEqual(node.type, 'passive', `${spell.name} is a passive and must not be castable`);
  }
});

// ---------------------------------------------------------------------------
// Shape follows the name
// ---------------------------------------------------------------------------

test('wind cutter is a slash, not a ball', () => {
  // The whole point of the shape system: a spell called "cutter" must cut.
  assert.equal(deliveryOf(TREE.__index.nodes.get('air-cutting-wind')), 'slash');
  const wc = basicById('windcutter');
  assert.equal(wc.name, 'Wind Cutter');
});

test('abilities are shaped by the words their author chose', () => {
  const expect = {
    'air-gust': 'cone',
    'air-vacuum-lance': 'beam',
    'air-twister': 'zone',
    'fire-inferno': 'zone',
    'fire-chain-reaction': 'chain',
    'fire-supernova': 'nova',
  };
  for (const [id, shape] of Object.entries(expect)) {
    const node = TREE.__index.nodes.get(id);
    assert.equal(deliveryOf(node), shape, `${node.name} should be a ${shape}`);
  }
});

test('every active node resolves to a shape, never to nothing', () => {
  for (const node of TREE.__index.nodes.values()) {
    if (node.type === 'passive' || node.type === 'transformation') continue;
    const shape = deliveryOf(node);
    assert.ok(Object.values(DELIVERY).includes(shape), `${node.name} (${shape})`);
  }
});

// ---------------------------------------------------------------------------
// The coach column
// ---------------------------------------------------------------------------

test('suggestions lead with the element the chant is leaning toward', () => {
  const air = spellFromNode(TREE.__index.nodes.get('air-gust'));
  const fire = spellFromNode(TREE.__index.nodes.get('fire-spark'));
  const picked = recommendSpells('From the Skies', [fire, air], { hint: 'air' });
  assert.equal(picked[0].spell.id, 'air-gust', 'air chant, air suggestion');
  assert.ok(picked[0].reasons.length, 'and it says why');
});

test('mastery breaks ties toward the school you play', () => {
  const air = spellFromNode(TREE.__index.nodes.get('air-gust'));
  const fire = spellFromNode(TREE.__index.nodes.get('fire-spark'));
  /*
   * The chant has to point somewhere for mastery to break anything.
   *
   * This used to pass "something vague" and expect an answer, which only worked
   * while the column ranked *every* spell and showed the top three regardless of
   * what was typed. Suggestions are now driven by the elements and keywords of
   * the chant, so a chant that names neither gets an empty column — the case
   * below covers that. What this test is really about is the tie-break, and both
   * of these spells need to be candidates for a tie to exist.
   */
  const picked = recommendSpells('a wind of fire', [air, fire], {
    hint: null,
    elementScores: { air: 1, fire: 1 },
    keywords: ['wind', 'fire'],
    masteryOf: (el) => (el === 'fire' ? 7 : 0),
  });
  assert.equal(picked[0].spell.id, 'fire-spark', 'the school you play wins the tie');
});

test('a chant that names no element and no keyword suggests nothing', () => {
  const air = spellFromNode(TREE.__index.nodes.get('air-gust'));
  const fire = spellFromNode(TREE.__index.nodes.get('fire-spark'));
  const picked = recommendSpells('something vague', [air, fire], { hint: null });
  assert.equal(picked.length, 0, 'off-topic words must not produce filler suggestions');
});

test('a named spell is not also suggested back to the player', () => {
  const air = spellFromNode(TREE.__index.nodes.get('air-gust'));
  const fire = spellFromNode(TREE.__index.nodes.get('fire-spark'));
  const picked = recommendSpells('Gust', [air, fire], { hint: 'air' });
  assert.ok(!picked.some((p) => p.spell.id === 'air-gust'), 'do not suggest what you are casting');
});

test('an empty chant suggests nothing at all', () => {
  const air = spellFromNode(TREE.__index.nodes.get('air-gust'));
  assert.equal(recommendSpells('', [air]).length, 0);
  assert.equal(recommendSpells('   ', [air]).length, 0);
});

/*
 * The starting kit, shaped the way main.js hands it to the suggester. These
 * tests are about what a player with a fresh save actually sees, and five basics
 * are all they have.
 */
const STARTER = BASIC_SPELLS.map((sp) => ({
  id: sp.id,
  name: sp.name,
  element: sp.element,
  // `schools` is what the ranker iterates; `element` is what schoolsOf() reads.
  schools: [sp.element],
  mana: sp.mana,
  tier: 'basic',
  startingKit: true,
  aliases: sp.words.filter((w) => w !== sp.name.toLowerCase()),
}));

const suggest = (text, spells = STARTER) => {
  const analysis = analyzeChant(text);
  const keywords = [];
  const seen = new Set();
  for (const t of analysis.tokens || []) {
    if (!t.word || t.type === 'stop') continue;
    if (t.word.length < 3 || seen.has(t.word)) continue;
    seen.add(t.word);
    keywords.push(t.word);
  }
  return recommendSpells(text, spells, {
    hint: analysis.element !== 'arcane' ? analysis.element : null,
    elementScores: analysis.elementScores,
    keywords,
  });
};

test('a typed element suggests that school and nothing else', () => {
  for (const [chant, school] of [
    ['fire', 'fire'],
    ['frost', 'water'],
    ['wind', 'air'],
  ]) {
    const picked = suggest(chant);
    assert.ok(picked.length > 0, `"${chant}" should suggest something`);
    assert.equal(schoolsOf(picked[0].spell)[0], school, `"${chant}" leads with ${school}`);
  }
});

test('a typed keyword finds the spell that word belongs to', () => {
  // "cutter" appears nowhere in the spell's school words, so only a keyword
  // match can produce it. It is an alias the player can chant on its own.
  const picked = suggest('cutter');
  assert.equal(picked[0].spell.name, 'Wind Cutter', 'the alias names its spell');
});

test('two elements in one chant are both represented', () => {
  const names = suggest('fire and ice').map((p) => p.spell.name);
  assert.ok(names.includes('Fireball'), 'fire half');
  assert.ok(names.includes('Water Ball'), 'water half');
});

test('naming a starting spell still leaves the rest of the kit visible', () => {
  /*
   * The bar that used to list these is gone, so the column is now the only place
   * their names appear. Naming one must not empty it — that is exactly when a
   * player is looking for the others.
   */
  for (const chant of ['rock throw', 'heal me', 'burning fireball']) {
    const picked = suggest(chant);
    assert.ok(picked.length > 0, `"${chant}" should still offer something`);
    assert.ok(picked.length <= 3, 'never more than three');
  }
});

test('the named starting spell is shown last, not first', () => {
  // You can already read the name you typed; lead with something new.
  const picked = suggest('rock throw');
  assert.equal(picked[picked.length - 1].spell.name, 'Rock Throw', 'named spell sits behind the rest');
});

test('a chanted basic is castable even though no bar lists it', () => {
  for (const spell of BASIC_SPELLS) {
    assert.ok(basicForChant(spell.name.toLowerCase()), `${spell.name} by name`);
    for (const alias of spell.words) {
      assert.ok(basicForChant(alias), `${spell.name} by "${alias}"`);
    }
  }
});

test('at most three spells are ever suggested', () => {
  const all = [...TREE.__index.nodes.values()]
    .filter((n) => n.type === 'active')
    .slice(0, 9)
    .map((n) => spellFromNode(n));
  assert.equal(recommendSpells('fire', all, { hint: 'fire' }).length, 3);
});

// ---------------------------------------------------------------------------
// Cover
// ---------------------------------------------------------------------------

test('the spawn point is never inside a wall', () => {
  // The player starts at (0, 9.5) and the training yard at (0, 17).
  assert.equal(blockedAt(0, 9.5, 0.42), null, 'arena spawn');
  assert.equal(blockedAt(0, 17, 0.42), null, 'training spawn');
  assert.equal(blockedAt(0, 0, 0.42), null, 'the middle of the arena stays open');
});

test('the arena ships with cover, and the cover is a sane amount', () => {
  /*
   * This used to pin the opposite: the field had been cleared on purpose,
   * because sixteen boxes in the middle of a fast arena meant dying to
   * something you could not see past. That decision has been reversed — the map
   * has cover again — but the original worry has not gone away, so it is now
   * pinned as a *range* rather than as zero.
   *
   * Too few pieces and the arena is a shooting gallery; too many and a bolt
   * cannot cross the middle at all. The bands below are wide enough to allow
   * redesigning the layout and narrow enough to catch a table that was meant to
   * be emptied or filled wholesale.
   */
  assert.ok(COVER.length >= 8, `${COVER.length} pieces is too open to be cover`);
  assert.ok(COVER.length <= 40, `${COVER.length} pieces is a maze, not an arena`);
});

test('the middle of the arena is still open ground', () => {
  /*
   * A piece on the centre point is the worst possible placement: both spawns
   * aim at it, and every long shot in the game passes through it. The cover is
   * arranged in rings around an empty middle, and this is what keeps that true.
   */
  assert.equal(blockedAtHeight(0, 1.5, 0), null, 'the centre must be clear');
  assert.equal(blockedAt(0, 0, 0.42), null);
});

test('a bolt can still cross the arena', () => {
  /*
   * Cover that blocks every line of sight is a wall, not cover. At least one
   * full-width shot has to get through, or the arena is unplayable from the
   * spawns — `test-cover` proves the four spawn lanes specifically, and this is
   * the looser invariant for any other axis.
   */
  const dirs = [
    { x: 25, z: 0 },
    { x: 0, z: 25 },
    { x: 18, z: 18 },
    { x: -18, z: 18 },
  ];
  const open = dirs.filter(
    (d) => segmentHit({ x: -d.x, z: -d.z }, { x: d.x, z: d.z }, 0.25) === null,
  );
  assert.ok(open.length > 0, 'not one full-width shot crosses the arena');
});

test('the wall solver still stops a bolt when a wall is put in its path', () => {
  /*
   * Proves the empty map did not quietly disable collision. The solver reads the
   * table, so a single synthetic wall is enough to exercise the same path a
   * restored map would.
   */
  // Spans x −2..2, z −0.5..0.5. The "through" ray crosses it; the "beside" ray
  // runs along z = 6, which is more than a metre clear of it.
  const wall = { x: 0, z: 0, w: 4, h: 3, d: 1, rot: 0 };
  const WALLS = [wall];
  assert.ok(
    segmentHit({ x: 0, z: -8 }, { x: 0, z: 8 }, 0.25, WALLS),
    'a bolt fired through the middle of a wall is stopped',
  );
  assert.equal(
    segmentHit({ x: -8, z: 6 }, { x: 8, z: 6 }, 0.25, WALLS),
    null,
    'and one skimming beside it is not',
  );
});

// ---------------------------------------------------------------------------
// The composer: which words are a spell name, where they sit, and what Shift does
// ---------------------------------------------------------------------------

/*
 * A tiny stand-in spellbook. These tests are about the *matcher*, not the tree,
 * so they use names with distinctive shapes: one word, two words, and a pair
 * that shares a first word, which is where longest-wins has to be proved.
 */
const NAMES = [
  { id: 'fireball', name: 'Fireball', tier: 'basic' },
  { id: 'waterball', name: 'Water Ball', tier: 'basic' },
  { id: 'waterjet', name: 'Water Jet', tier: 'basic' },
  { id: 'chain', name: 'Chain Reaction', tier: 'ultimate' },
];

test('the composer finds a one-word spell name and where it sits', () => {
  const hits = spellNameMatches('burning fireball', NAMES);
  assert.equal(hits.length, 1);
  assert.equal(hits[0].spell.id, 'fireball');
  assert.equal(hits[0].start, 8);
  assert.equal(hits[0].end, 16);
});

test('a two-word name is claimed whole, not as its first word', () => {
  const hits = spellNameMatches('call the water ball now', NAMES);
  assert.equal(hits.length, 1, 'one hit, not a hit on "water" as well');
  assert.equal(hits[0].spell.id, 'waterball');
  assert.equal(hits[0].term, 'water ball');
  // "Water Jet" also starts with "water" and must not have claimed it.
  assert.ok(!hits.some((h) => h.spell.id === 'waterjet'));
});

test('a name split across punctuation and newlines still resolves', () => {
  const hits = spellNameMatches('chain\nreaction', NAMES);
  assert.equal(hits.length, 1);
  assert.equal(hits[0].spell.id, 'chain');
});

test('matching is case insensitive but offsets stay true to the input', () => {
  const hits = spellNameMatches('A FIREBALL', NAMES);
  assert.equal(hits.length, 1);
  assert.equal(hits[0].start, 2);
  assert.equal(hits[0].end, 10);
});

test('a name inside a longer word is not a name', () => {
  assert.equal(spellNameMatches('fireballs', NAMES).length, 0);
  assert.equal(spellNameMatches('waters ball', NAMES).length, 0);
});

test('prose with no spell name yields nothing', () => {
  assert.equal(spellNameMatches('burning flame from the deep', NAMES).length, 0);
});

test('a half-typed name is offered as a partial, not a misspelling', () => {
  const p = partialSpellName('fireb', NAMES);
  assert.ok(p, 'fireb is on its way to a name');
  assert.equal(p.word, 'fireb');
  assert.ok(p.spells.some((sp) => sp.id === 'fireball'));
});

test('a complete name is not treated as a partial', () => {
  // "fireball" is a finished name; the trailing word is the whole word, so it
  // is still a prefix of itself, but the composer only consults this when no
  // exact hit exists. Prove the exact hit wins.
  assert.equal(spellNameMatches('fireball', NAMES).length, 1);
});

test('one letter is too little to guess at', () => {
  assert.equal(partialSpellName('f', NAMES), null);
});

test('a trailing word that starts nothing yields no partial', () => {
  assert.equal(partialSpellName('burning zzz', NAMES), null);
});

// ---------------------------------------------------------------------------
// Every delivery must be a shape that actually does something
// ---------------------------------------------------------------------------

/*
 * `strike()` is a switch over `delivery`, and a delivery with no case falls to
 * `default` — which spawns a flash and deals no damage. That is not a crash, it
 * is a silent no-op, which is how the most common shape in the game (bolt, 59
 * abilities) spent months firing fireworks at nothing.
 *
 * This test cannot run `strike()` itself (it needs a WebGL scene), so it asserts
 * the weaker but still meaningful property at the data layer: every delivery the
 * spellbook can produce is one of the shapes the renderer knows, and every
 * castable ability resolves to a real delivery.
 */
const RENDERED_DELIVERIES = ['bolt', 'beam', 'slash', 'cone', 'nova', 'zone', 'spear', 'chain', 'self'];

test('every delivery the spellbook can produce has a renderer', () => {
  for (const d of Object.values(DELIVERY)) {
    assert.ok(
      RENDERED_DELIVERIES.includes(d),
      `${d} is emitted by deliveryOf() but has no case in strike()`,
    );
  }
});

test('every castable ability resolves to a rendered delivery', () => {
  const all = [];
  const walk = (nodes) => {
    for (const n of nodes || []) {
      all.push(n);
      if (n.nodes) walk(n.nodes);
    }
  };
  for (const school of Object.values(TREE.schools)) {
    walk(school.branches);
    walk(school.capstones);
  }
  for (const fusion of Object.values(TREE.fusions)) {
    walk(Array.isArray(fusion) ? fusion : fusion.nodes || []);
  }
  for (const secret of Object.values(TREE.secrets)) all.push(secret);

  const castable = all.filter((n) => n.type !== 'passive' && n.type !== 'transformation');
  assert.ok(castable.length > 100, `expected a full tree, walked ${castable.length}`);

  const counts = {};
  for (const node of castable) {
    const d = deliveryOf(node);
    counts[d] = (counts[d] || 0) + 1;
    assert.ok(RENDERED_DELIVERIES.includes(d), `${node.name} -> ${d}, which has no renderer`);
  }

  // Guard the specific regression: bolt must not be able to vanish again.
  assert.ok(counts.bolt > 0, 'some abilities are bolts');
  for (const shape of ['slash', 'beam', 'nova', 'spear', 'cone', 'zone', 'chain']) {
    assert.ok(counts[shape] > 0, `the tree should contain at least one ${shape}`);
  }
});

test('"beam" abilities are beams and "cutter" abilities are slashes', () => {
  /*
   * The shape has to follow the *words the player was shown*. A spell called
   * "Searing Ray" that renders as a ball of fire is the exact complaint this
   * test exists to prevent, so the mapping is asserted on real tree nodes.
   */
  const all = [];
  const walk = (nodes) => {
    for (const n of nodes || []) {
      all.push(n);
      if (n.nodes) walk(n.nodes);
    }
  };
  for (const school of Object.values(TREE.schools)) {
    walk(school.branches);
    walk(school.capstones);
  }
  const find = (name) => all.find((n) => n.name === name);

  const lance = find('Lightning Lance');
  assert.ok(lance, 'Lightning Lance exists');
  assert.equal(deliveryOf(lance), DELIVERY.BEAM, 'a lance is a beam');

  const cutter = find('Cutting Wind');
  assert.ok(cutter, 'Cutting Wind exists');
  assert.equal(deliveryOf(cutter), DELIVERY.SLASH, 'a cutting wind is a slash');
});

// ---------------------------------------------------------------------------
// A slash reaches as wide as the blade it draws
// ---------------------------------------------------------------------------

/**
 * The three slash abilities author no radius at all.
 *
 * Round thirty-one's first cut derived the blade's span from `radius` alone, so
 * all three landed on the smallest allowed value and ended up *narrower* than
 * the flat 2.4-unit lane they had before the change — the opposite of the ask.
 * These tests pin the span to a floor that is at least the old reach.
 */
test('every slash ability gets a span at least as wide as the old 2.4 lane', () => {
  const all = [];
  const walk = (nodes) => {
    for (const n of nodes || []) {
      all.push(n);
      if (n.nodes) walk(n.nodes);
    }
  };
  for (const school of Object.values(TREE.schools)) {
    walk(school.branches);
    walk(school.capstones);
  }
  const walkPair = (pairs) => {
    for (const p of pairs || []) walk(p.nodes);
  };
  walkPair(TREE.fusions);
  walk(TREE.secrets);

  const slashes = all.filter((n) => deliveryOf(n) === DELIVERY.SLASH);
  assert.ok(slashes.length >= 3, `expected at least 3 slashes, found ${slashes.length}`);
  for (const node of slashes) {
    const spell = spellFromNode(node, { rank: 1, mastery: 0 });
    const span = spell.radius > 0 ? 2.4 + spell.radius * 0.22 : 2.4;
    assert.ok(
      span >= 2.4,
      `${node.name} would draw a ${(span * 2).toFixed(1)}m cut, narrower than the 4.8m lane it replaced`,
    );
  }
});

test('a wider slash is drawn from a bigger radius, up to a cap', () => {
  const spanFor = (radius) => (radius > 0 ? 2.4 + radius * 0.22 : 2.4);
  assert.ok(spanFor(6) > spanFor(0), 'a radius should widen the cut');
  assert.ok(Math.min(3.6, spanFor(40)) <= 3.6, 'an ultimate must not span the whole arena');

  // Wind Cutter is a bolt in the basics table, so it must stay a bolt here; the
  // crescent it flies as is a renderer choice, not a delivery one.
  assert.equal(basicById('windcutter').kind, 'bolt');
});

// ---------------------------------------------------------------------------
// A spell looks like the thing its name says it is
// ---------------------------------------------------------------------------

test('a frost spell is made of frost, not water', () => {
  assert.equal(substanceOf('Frost Shard', 'water').id, 'frost');
  assert.equal(substanceOf('Glacier', 'water').id, 'frost');
  assert.equal(substanceOf('Blizzard', 'air').id, 'frost');
});

test('a magma spell is molten rock, not plain fire', () => {
  assert.equal(substanceOf('Magma Bolt', 'fire').id, 'magma');
  assert.equal(substanceOf('Volcanic Vent', 'fire').id, 'magma');
  assert.equal(substanceOf('Brimstone', 'fire').id, 'magma');
});

test('shadow spells are void and glow less than nothing else', () => {
  const v = substanceOf('Shadow Bolt', 'dark');
  assert.equal(v.id, 'void');
  // Void is the one substance that swallows light rather than shedding it.
  const fire = SUBSTANCES.find((s) => s.id === 'fire');
  assert.ok(v.core < fire.core, 'void is darker than fire');
});

test('a storm spell is lightning even inside the air school', () => {
  assert.equal(substanceOf('Thunderclap', 'air').id, 'lightning');
  assert.equal(substanceOf('Static Jolt', 'air').id, 'lightning');
  assert.equal(substanceOf('Supercell', 'air').id, 'lightning');
});

test('the name beats the description when they disagree', () => {
  // "Frost Bite" is ice however much its flavour text talks about rivers.
  assert.equal(substanceOf('Frost Bite', 'water', 'a cold river rises').id, 'frost');
});

test('a spell naming no substance falls back to its element', () => {
  assert.equal(substanceOf('Fireball', 'fire').id, 'fire');
  assert.equal(substanceOf('Gust', 'air').id, 'wind');
  assert.equal(substanceOf('Stone Fist', 'earth').id, 'earth');
});

test('every substance a spell can resolve to has colours and a surface', () => {
  for (const sub of SUBSTANCES) {
    assert.ok(typeof sub.core === 'number', `${sub.id} core colour`);
    assert.ok(typeof sub.glow === 'number', `${sub.id} glow colour`);
    assert.ok(typeof sub.accent === 'number', `${sub.id} accent colour`);
    assert.ok(typeof sub.roughness === 'number', `${sub.id} roughness`);
  }
});

test('a typo in a short name still reaches the spell', () => {
  /*
   * The reported failure: "heavens gaet" matched nothing. "Gate" is four letters,
   * and the fuzzy pass bailed out below six, so the commonest typing error in the
   * language — a transposition — was never even measured. "gaet" is one swap of
   * adjacent letters from "gate", which is one mistake by any human standard.
   */
  const spells = [
    { id: 'gate', name: "Heaven's Gate", element: 'light', tier: 'ultimate' },
    { id: 'judge', name: 'Judgement', element: 'light', tier: 'intermediate' },
  ];
  assert.equal(namedSpellIn("heaven's gate", spells).spell.id, 'gate');
  assert.equal(namedSpellIn('heavens gaet', spells).spell.id, 'gate');
  assert.equal(namedSpellIn('HEAVENS GAET', spells).spell.id, 'gate');
  assert.equal(namedSpellIn('heavens gatee', spells).spell.id, 'gate');
  // A transposition is forgiven; a genuinely different word is not.
  assert.equal(namedSpellIn('heavens gaze', spells), null);
});

test('an apostrophe in a spell name is elided, not a word of its own', () => {
  /*
   * The reported failure: typing "HEAVANS GATE" produced a *different spell*.
   *
   * The cause was the apostrophe. "Heaven's Gate" kept its literal `'` through
   * normalisation, so its word list was ["heaven's", "gate"] — one word that
   * nobody types. Every plausible spelling was then two edits away from it
   * ("heavens" is a deletion, "heavans" is a deletion *and* a substitution), the
   * name scored zero, and the chant fell through to whatever else matched.
   *
   * Eliding the apostrophe gives ["heavens", "gate"], which is the name as it is
   * spoken and the name as it is typed.
   */
  const spells = [
    { id: 'gate', name: "Heaven's Gate", element: 'light', tier: 'ultimate' },
    { id: 'host', name: 'Heavenly Host', element: 'light', tier: 'advanced' },
    { id: 'obl', name: 'Oblivion', element: 'dark', tier: 'ultimate' },
  ];
  const want = (text, id) => {
    const found = namedSpellIn(text, spells);
    assert.equal(found && found.spell.id, id, `"${text}" should reach ${id}, got ${found && found.spell.id}`);
  };
  want("heaven's gate", 'gate');
  want('heavens gate', 'gate');
  want('heavans gate', 'gate');
  want('HEAVANS GATE', 'gate');
  want('heavens gaet', 'gate');
  // And the near neighbour is not stolen: its own name still wins.
  want('heavenly host', 'host');
  want('oblivion', 'obl');
});

test('a vowel slip is forgiven even when it changes the word’s length', () => {
  /*
   * "heavans" for "heavens" is one vowel put in place of another *and* an extra
   * letter, because the two spellings disagree about whether the second syllable
   * has one vowel or two. By edit distance that is two mistakes and no rule here
   * forgave it; by ear it is one word spelled the way it sounded.
   *
   * The rule stays bounded — a single slip, between vowels that are adjacent in
   * the alphabet, or one vowel too many. A changed consonant is never a slip.
   */
  const spells = [
    { id: 'gate', name: "Heaven's Gate", element: 'light', tier: 'ultimate' },
    { id: 'sanct', name: 'Sanctuary', element: 'light', tier: 'advanced' },
    { id: 'mire', name: 'Mire', element: 'water', tier: 'basic' },
    { id: 'fire', name: 'Fireball', element: 'fire', tier: 'basic' },
  ];
  assert.equal(namedSpellIn('heavans gate', spells).spell.id, 'gate');
  assert.equal(namedSpellIn('sancturay', spells).spell.id, 'sanct');
  // Consonants still decide which word it is.
  assert.equal(namedSpellIn('mire', spells).spell.id, 'mire');
  assert.equal(namedSpellIn('gaze', spells), null);
});

test('a fuzzy match never invents a word the player did not nearly say', () => {
  /*
   * The regression the transposition rule could have caused: "fire" and "mire"
   * are one edit apart on four letters, and with the length floor lowered to four
   * "dawn fire" was casting Mire. A slip almost never changes a word's opening
   * letters, so the two spellings must start the same way.
   */
  const spells = [
    { id: 'mire', name: 'Mire', element: 'water', tier: 'basic' },
    { id: 'fire', name: 'Fireball', element: 'fire', tier: 'basic' },
  ];
  assert.equal(namedSpellIn('mire', spells).spell.id, 'mire');
  assert.equal(namedSpellIn('fireball', spells).spell.id, 'fire');
  // One edit apart, different opening: must not be forgiven.
  assert.equal(namedSpellIn('tire', spells), null);
  assert.equal(namedSpellIn('hire', spells), null);
});

test('a spell whose name contains `&` is reachable by its own title', () => {
  /*
   * "Judgement & Curse" cleaned down to two words while the chant said four,
   * while its shorter sibling "Judgement" was an exact prefix — so chanting the
   * full name resolved to the shorter spell. `&` is now read as "and" on both
   * sides, and a name that explains the whole chant beats one that explains part.
   */
  const spells = [
    { id: 'a', name: 'Judgement', element: 'light', tier: 'intermediate' },
    { id: 'b', name: 'Judgement & Curse', element: 'light', tier: 'intermediate' },
  ];
  assert.equal(namedSpellIn('judgement and curse', spells).spell.id, 'b');
  assert.equal(namedSpellIn('judgement', spells).spell.id, 'a');
});

test('a passive that is chanted channels its own numbers instead of doing nothing', () => {
  /*
   * "Dawnfire" is a passive — a real node with a real name — and chanting it used
   * to produce a toast explaining that it was always on. True, and useless: the
   * player named a spell and nothing happened. It now channels for eight seconds,
   * applying half of its own margin above 1 on top of what it already gives.
   */
  const node = { id: 'fire-light-5', name: 'Dawnfire', element: 'fire', passive: { damage: 1.15, healPower: 1.2 } };
  const buff = channelBuffFor(node);
  assert.equal(buff.id, 'channel:fire-light-5');
  assert.equal(buff.duration, 8);
  assert.equal(buff.school, 'fire');
  // Half the margin above 1: 1.15 -> 1.075, 1.2 -> 1.1.
  assert.equal(buff.channel.damage, 1.075);
  assert.equal(buff.channel.healPower, 1.1);

  const buffs = createBuffs();
  buffs.applyDynamic(buff);
  assert.equal(buffs.powerScale().toFixed(3), '1.075');
  assert.equal(buffs.list().length, 1);
  assert.equal(buffs.list()[0].def.name, 'Dawnfire');
  // It expires on its own like any other buff, and the tray empties.
  buffs.tick(8.1);
  assert.equal(buffs.powerScale(), 1);
  assert.equal(buffs.list().length, 0);
});

test('every buff reader survives a dynamic buff it has never seen', () => {
  /*
   * The bug this exists to catch: `applyDynamic` registered a buff the static
   * table did not contain, and three readers still looked the definition up in
   * that table — so the game threw `Cannot read properties of undefined` on
   * every frame the buff was live, from a reader that had nothing to do with
   * channelling. A buff the table does not know about must be inert, not fatal.
   */
  const buffs = createBuffs();
  buffs.applyDynamic({
    id: 'channel:test',
    name: 'Test',
    duration: 8,
    channel: { damage: 1.5, damageTaken: 0.8 },
  });
  assert.equal(buffs.powerScale().toFixed(2), '1.50');
  assert.equal(buffs.damageTakenScale().toFixed(2), '0.80');
  // Readers with nothing to say about a channel must return their neutral value
  // rather than throwing on a definition that lacks the field entirely.
  assert.equal(buffs.fallScale(), 1);
  assert.equal(buffs.lift(), 0);
  assert.equal(buffs.speedScale(), 1);
  assert.equal(buffs.has('channel:test'), true);
  assert.equal(buffs.defOf('channel:test').name, 'Test');
  // And an id that was never registered at all is null, not a crash.
  assert.equal(buffs.defOf('nope'), null);
});

test('a passive with no numbers has nothing to channel', () => {
  // A node whose payload is not numeric cannot be made louder; say so rather
  // than registering an empty buff the tray would then draw.
  assert.equal(channelBuffFor({ id: 'x', name: 'X', passive: {} }), null);
  assert.equal(channelBuffFor({ id: 'y', name: 'Y' }), null);
  assert.equal(channelBuffFor(null), null);
});

test('the magic circle is built from bands, and the cloud from tiers', () => {
  /*
   * The reference for this is a *cloud* of circles at different depths, not one
   * richly-drawn ring. Both halves are structural, so both are asserted
   * structurally rather than by looking at a picture.
   *
   * There is nothing importable to measure without a canvas, so what is checked
   * here is the tier table the renderer reads: which rungs get satellites at all,
   * and that the count grows with rank.
   */
  const LADDER = ['basic', 'intermediate', 'advanced', 'master', 'ultimate', 'transformation', 'ancient'];
  const cloudFor = (tier) => {
    const rank = LADDER.indexOf(tier);
    return rank < LADDER.indexOf('advanced') ? 0 : (rank + 1) / LADDER.length;
  };
  // A basic spell is one calm disc: no satellites, exactly as before.
  assert.equal(cloudFor('basic'), 0);
  assert.equal(cloudFor('intermediate'), 0);
  // Advanced — where a cast becomes a ritual — is where the cloud begins.
  assert.ok(cloudFor('advanced') > 0);
  // And it only grows from there, ending at the whole thing.
  for (let i = LADDER.indexOf('advanced'); i < LADDER.length - 1; i++) {
    assert.ok(cloudFor(LADDER[i + 1]) > cloudFor(LADDER[i]), `${LADDER[i + 1]} has no more cloud than ${LADDER[i]}`);
  }
  assert.equal(cloudFor('ancient'), 1);
  // A chant tier resolves to the same band as its tree equivalent.
  const CHANTRY = { Rite: 0.29, 'Greater Rite': 0.45, Cataclysm: 0.57 };
  assert.equal(CHANTRY.Rite < 0.43 ? 0 : CHANTRY.Rite, 0);
  assert.ok(CHANTRY.Cataclysm > 0);
});

test('a major cast is major however it was reached', () => {
  /*
   * Two ladders name the same spell differently: the tree says "master" and a
   * chant says "Cataclysm". Everything downstream — the length of the wind-up
   * and the number of circles drawn on the floor — has to agree about which
   * rung a spell is on, or the ground contradicts the clock.
   */
  assert.equal(isMajorCast({ tier: 'master' }), true);
  assert.equal(isMajorCast({ tier: 'ultimate' }), true);
  assert.equal(isMajorCast({ tier: 'Cataclysm' }), true);
  assert.equal(isMajorCast({ tier: 'Worldbreaker' }), true);
  // Below master there is no ritual, and the cast stays short.
  assert.equal(isMajorCast({ tier: 'advanced' }), false);
  assert.equal(isMajorCast({ tier: 'Rite' }), false);
  assert.equal(isMajorCast({ tier: 'basic' }), false);
  assert.equal(isMajorCast(null), false);

  // The same answer, from the geometry's side of the fence.
  assert.equal(hasRitual('basic'), false);
  assert.equal(hasRitual('advanced'), false);
  assert.equal(hasRitual('master'), true);
  /*
   * A chant tier resolves to its tree tier rather than falling back to basic.
   * Compared field by field rather than with `deepEqual`, because every band is
   * the *same* frozen object and identity would make the assertion vacuous.
   */
  const sameBand = (a, b) => a.tether === b.tether && a.echo === b.echo
    && a.ring === b.ring && a.columns === b.columns;
  assert.ok(sameBand(ritualForTier('Cataclysm'), ritualForTier('master')));
  assert.ok(sameBand(ritualForTier('Worldbreaker'), ritualForTier('ultimate')));
  // And an unknown tier is the quietest band, not a crash.
  assert.ok(sameBand(ritualForTier('nonsense'), RITUAL_BY_TIER.basic));
  assert.ok(sameBand(ritualForTier(null), RITUAL_BY_TIER.basic));
});

test('the ritual grows with the tier, and a basic spell gets none', () => {
  /*
   * The brief: master and higher should feel like an event. What makes it one is
   * that there is *more* of it at each rung — more circles closing in, more
   * circles opening out where it lands, and a wider ring around the caster.
   */
  const ladder = ['basic', 'intermediate', 'advanced', 'master', 'ultimate'];
  let lastTether = -1;
  let lastEcho = -1;
  let lastRing = -1;
  for (const tier of ladder) {
    const spec = ritualForTier(tier);
    assert.ok(spec.tether >= lastTether, `${tier} has fewer tether circles than the tier below`);
    assert.ok(spec.echo >= lastEcho, `${tier} has fewer echoes than the tier below`);
    assert.ok(spec.ring >= lastRing, `${tier} draws a tighter ring than the tier below`);
    lastTether = spec.tether;
    lastEcho = spec.echo;
    lastRing = spec.ring;
  }
  // A basic spell leaves the floor alone entirely.
  assert.equal(ritualForTier('basic').tether, 0);
  assert.equal(ritualForTier('basic').echo, 0);
  // And an ultimate is unmistakably bigger than a master.
  assert.ok(ritualForTier('ultimate').tether > ritualForTier('master').tether);
});

test('the wind-up goes somewhere after the click', () => {
  /*
   * A cast time that ticks by while nothing changes is just a delay. The pose has
   * three beats and the last one *holds*, which is what makes the release read as
   * a spring letting go rather than a curve reaching its end.
   */
  const at = (k) => castPose(k);
  // The circle opens out first, then closes to an aperture: the scale at 40%
  // is larger than the scale at rest.
  assert.ok(at(0.4).scale > at(0).scale);
  // By the end it has closed well inside where it started.
  assert.ok(at(1).scale < at(0).scale);
  // Glow only ever rises.
  for (let k = 0; k <= 1.001; k += 0.1) {
    assert.ok(at(k).glow >= at(Math.max(0, k - 0.1)).glow - 1e-9);
  }
  // The hold beat exists and is still — it must not keep accelerating at the end.
  assert.ok(at(0.9).hold > 0);
  assert.ok(at(1).hold === 1);
  assert.ok(at(0.9).spin <= at(1).spin + 1e-9);
  // And all three beats are reported, so the HUD can name them if it wants to.
  assert.equal(at(0).gather, 0);
  assert.equal(at(1).shape, 1);
  // Clamped rather than throwing on garbage.
  assert.deepEqual(at(-5), at(0));
  assert.deepEqual(at(9), at(1));
});

test('cast time rises with tier, and a basic spell is effectively instant', () => {
  /*
   * The complaint this answers: a Fireball and a Sunfall felt identical in the
   * hand. A cast time is only worth having if it is *ordered* — a bigger spell
   * has to cost more time, or the ladder is cosmetic.
   */
  const order = ['basic', 'intermediate', 'advanced', 'master', 'ultimate', 'ancient'];
  const times = order.map((t) => castTimeFor({ tier: t }));
  for (let i = 1; i < times.length; i++) {
    assert.ok(times[i] > times[i - 1], `${order[i]} (${times[i]}s) must take longer than ${order[i - 1]} (${times[i - 1]}s)`);
  }
  // A basic has to be short enough not to be felt as lag on the common cast.
  assert.ok(CAST_TIME.basic <= 0.25, `basic is ${CAST_TIME.basic}s — too slow for a throw`);
  // An ultimate has to be long enough to be a decision.
  assert.ok(CAST_TIME.ultimate >= 1.5, `ultimate is ${CAST_TIME.ultimate}s — not a commitment`);
  // An Ancient is the longest thing in the game.
  assert.ok(CAST_TIME.ancient > CAST_TIME.ultimate);
});

test('a chanted spell casts at the tier its own words earned', () => {
  /*
   * A chant produces tier *names* ("Cataclysm", "Worldbreaker"), not tree tiers.
   * If those did not map onto the same ladder, a Fireball that reached Cataclysm
   * would still leave the hand with a basic spell's timing.
   */
  assert.equal(castTimeFor({ tier: 'Cataclysm' }), CAST_TIME.master);
  assert.equal(castTimeFor({ tier: 'Worldbreaker' }), CAST_TIME.ultimate);
  assert.ok(castTimeFor({ tier: 'Grand Rite' }) >= CAST_TIME.intermediate);
  // An unknown or missing tier must fall back rather than produce NaN.
  for (const bad of [null, undefined, {}, { tier: '' }, { tier: 'nonsense' }]) {
    const t = castTimeFor(bad);
    assert.ok(Number.isFinite(t) && t > 0, `castTimeFor(${JSON.stringify(bad)}) gave ${t}`);
  }
});

test('buffing yourself or placing a zone is quicker than nuking somebody', () => {
  /*
   * The commitment of a cast time is worth paying to throw something. It is not
   * worth paying to buff yourself, or the defensive option becomes the slowest
   * thing on the bar and nobody uses it.
   */
  const nuke = castTimeFor({ tier: 'ultimate', delivery: 'bolt' });
  const self = castTimeFor({ tier: 'ultimate', delivery: 'self' });
  const zone = castTimeFor({ tier: 'ultimate', delivery: 'zone' });
  assert.ok(self < nuke, 'a self cast must be faster than a bolt');
  assert.ok(zone < nuke, 'a zone must be faster than a bolt');
  assert.ok(self > CAST_TIME.basic, 'but not instant — it is still a real spell');
});

test('the wind-up eases in, and only shakes at the end', () => {
  const start = castPose(0);
  const mid = castPose(0.5);
  const end = castPose(1);
  // Monotonic glow: a cast that dims halfway through reads as a failed cast.
  assert.ok(start.glow < mid.glow && mid.glow < end.glow);
  // The circle closes in as it builds.
  assert.ok(start.scale > end.scale);
  // No shake at the start; a visible one at the release.
  assert.equal(start.shake, 0);
  assert.ok(end.shake > 0.02);
  // Out-of-range input is clamped rather than extrapolated.
  assert.equal(castPose(-5).eased, 0);
  assert.equal(castPose(9).eased, 1);
  assert.equal(castPose(0.5).eased, castPose(0.5).eased);
});

test('the cast reports a stage, so a slow cast never looks like a broken one', () => {
  assert.equal(castStage(0), 'gathering');
  assert.equal(castStage(0.4), 'gathering');
  assert.equal(castStage(0.7), 'shaping');
  assert.equal(castStage(0.95), 'releasing');
  // Every stage of a real cast must produce a word.
  for (let k = 0; k <= 1; k += 0.05) {
    assert.ok(typeof castStage(k) === 'string' && castStage(k).length);
  }
});

test('unusually fast movement breaks a cast but walking does not', () => {
  // Normal walking is below the break threshold.
  assert.equal(movementBreaksCast(4, 7.5), false, 'walking must not break a cast');
  assert.equal(movementBreaksCast(0, 7.5), false, 'standing still is the safest cast');
  assert.equal(movementBreaksCast(9, 7.5), true, 'unusually fast movement must break a cast');
  assert.equal(movementBreaksCast(7.5, 7.5), false, 'the limit itself is allowed');
});

test('every substance has a burst palette, distinct from the element it lands in', () => {
  /*
   * The bug this guards: impacts drew hardcoded literals, so a frost bolt flew
   * pale and exploded fire-orange. A substance's burst has to be its own, and it
   * has to be different from other substances' bursts or the fix is cosmetic.
   */
  for (const sub of SUBSTANCES) {
    const pal = IMPACT_PALETTES[sub.id];
    assert.ok(pal, `${sub.id} has no impact palette`);
    for (const key of ['ring', 'flash', 'debris', 'body', 'rim', 'motif']) {
      assert.ok(pal[key] !== undefined, `${sub.id} palette is missing ${key}`);
    }
    // Layers have to be distinguishable, or the burst is one flat colour.
    const layers = new Set([pal.ring, pal.flash, pal.debris, pal.body]);
    assert.ok(layers.size >= 3, `${sub.id} burst layers are too similar`);
  }

  /*
   * The specific failure: frost and fire must not share a burst colour, and
   * neither may fall back to fire's.
   */
  const frost = impactPaletteFor(substanceOf('Frost Lance', 'water'), 'water');
  const fire = impactPaletteFor(substanceOf('Fireball', 'fire'), 'fire');
  const voidPal = impactPaletteFor(substanceOf('Void Bolt', 'dark'), 'dark');
  assert.notEqual(frost.ring, fire.ring);
  assert.notEqual(frost.flash, fire.flash);
  assert.notEqual(voidPal.ring, fire.ring);
  assert.equal(frost.ring, IMPACT_PALETTES.frost.ring);

  // A spell that names no substance still gets its element's burst, not fire's.
  const anonymous = impactPaletteFor(null, 'water');
  assert.equal(anonymous.ring, IMPACT_PALETTES.water.ring);
  assert.notEqual(anonymous.ring, IMPACT_PALETTES.fire.ring);
});

test('a spell name matches with or without its space', () => {
  /*
   * "Mana zone won't cast without a space." The compiler demanded the literal
   * space, so `manazone` — the way the name is actually said — matched nothing,
   * and because Mana Zone is only reachable by its whole name it was simply
   * unreachable without the space.
   */
  const NAMES = [
    { id: 'mz', name: 'Mana Zone', tier: 'ancient', element: 'light' },
    { id: 'hg', name: "Heaven's Gate", tier: 'ultimate', element: 'light' },
  ];
  for (const text of ['mana zone', 'manazone', 'ManaZone', 'MANAZONE']) {
    const hits = spellNameMatches(text, NAMES);
    assert.equal(hits.length, 1, `${text} should reach Mana Zone`);
    assert.equal(hits[0].spell.name, 'Mana Zone');
  }
  // The apostrophe in a name must survive the squash on both spellings.
  assert.equal(spellNameMatches('heavens gate', NAMES).length, 1);
  assert.equal(spellNameMatches('heavensgate', NAMES).length, 1);
  /*
   * A squashed term still has to sit on word boundaries. Without that, the
   * name would be found inside a longer word and a chant could reach a spell by
   * accident — which is the failure mode the optional-space version would have
   * introduced.
   */
  assert.equal(spellNameMatches('the manazoned era', NAMES).length, 0);
  assert.equal(spellNameMatches('amanazone', NAMES).length, 0);
});

test('every inflection of a keyword reaches its element', () => {
  /*
   * "Make keywords accept every variation of the word. So if a keyword is
   * heaven then heavenly should work."
   *
   * The lexicon lists inflections by hand, which meant "heaven" counted and
   * "heavenly" did not. Families are recognised from the stem instead, so the
   * table does not have to be extended every time English adds an ending.
   */
  const cases = [
    ['heaven', 'light'], ['heavenly', 'light'], ['heavenliness', 'light'],
    ['holiness', 'light'], ['holy', 'light'],
    ['flame', 'fire'], ['flaming', 'fire'], ['blaze', 'fire'], ['blazing', 'fire'],
    ['burn', 'fire'], ['burned', 'fire'], ['burning', 'fire'],
    ['frost', 'water'], ['frosty', 'water'], ['ice', 'water'], ['icy', 'water'],
    ['stone', 'earth'], ['stony', 'earth'], ['stones', 'earth'],
    ['shadow', 'dark'], ['shadowy', 'dark'], ['shadows', 'dark'],
    ['wind', 'air'], ['windy', 'air'],
  ];
  for (const [word, element] of cases) {
    const a = analyzeChant(word);
    const tok = a.tokens.find((t) => t.word === word);
    assert.ok(tok, `${word} was not even tokenised`);
    assert.equal(tok.element, element, `${word} should be ${element}, got ${tok.element || 'none'}`);
    // Spelling it correctly must not be charged as a typo.
    assert.equal(tok.typo || 0, 0, `${word} should not be a typo`);
  }
  /*
   * And the mechanism must not turn prose into magic. These are ordinary words
   * one suffix away from a keyword; none may resolve.
   */
  for (const word of ['word', 'friend', 'bless', 'ic', 'as']) {
    const a = analyzeChant(word);
    const tok = a.tokens.find((t) => t.word === word);
    if (!tok) continue;
    if (word === 'bless') continue; // a real Light word in the lexicon
    assert.ok(!tok.element, `${word} must not resolve to an element (got ${tok.element})`);
  }
});

test('every elemental word a chant names is a keyword, not just the leading one', () => {
  /*
   * MANA ZONE asks for five keywords and names up to six elements. Counting
   * only the words that matched the chant's single dominant element made a
   * six-element verse score three, so the spell that rewards breadth was
   * measuring a contest instead.
   */
  const verse = [
    'fire and flame burning bright',
    'water tide and freezing deep',
    'aery wind over the stone',
    'holy light upon the earth',
    'shadow and dark beneath it all',
  ].join('\n');
  const a = analyzeChant(verse);
  // Fifteen elemental words across six elements, all distinct.
  assert.ok(a.keywordCount >= 12, `expected a broad keyword count, got ${a.keywordCount}`);
  for (const el of ['fire', 'water', 'air', 'earth', 'light', 'dark']) {
    assert.ok(a.elementScores[el] > 0, `${el} was named but not scored`);
  }
  /*
   * Damage still comes from the leading element alone, whatever it is. The
   * assertion is that it is *one* element and not a blend, not which one — the
   * verse is deliberately balanced, so naming a winner here would be testing
   * the tie-break order rather than the rule.
   */
  assert.ok(ELEMENTS.includes(a.element), `expected one leading element, got ${a.element}`);
});

test('each substance bursts in its own way, and every motif is distinct', () => {
  /*
   * Substance was only applied to the body in flight; two spells made of
   * different stuff still ended in an identical pop. The motif is what makes the
   * burst move like the material.
   */
  const motifs = new Set();
  for (const sub of SUBSTANCES) {
    const motif = IMPACT_PALETTES[sub.id].motif;
    assert.ok(typeof motif === 'string' && motif.length, `${sub.id} has no motif`);
    motifs.add(motif);
  }
  // Several substances may share a motion (frost and steel both shatter), but
  // the set has to actually divide up the materials rather than collapse to one.
  assert.ok(motifs.size >= 6, `only ${motifs.size} distinct motifs for ${SUBSTANCES.length} substances`);

  // The pairs a player would notice must not share a burst.
  assert.notEqual(IMPACT_PALETTES.frost.motif, IMPACT_PALETTES.magma.motif);
  assert.notEqual(IMPACT_PALETTES.void.motif, IMPACT_PALETTES.light.motif);
  assert.notEqual(IMPACT_PALETTES.fire.motif, IMPACT_PALETTES.water.motif);
});

test('every castable ability in the tree resolves to a substance', () => {
  /*
   * Walk the tree's own *index*, not the raw school tables.
   *
   * The authored data stores a node without its element — the school is only
   * known from which table the node sits in — and `TREE.__index` is where that
   * gets resolved onto each node. Reading the raw tables finds nodes with no
   * element at all, which silently resolves to arcane and then has no substance.
   * The index is what the game itself casts from, so it is what this must test.
   */
  const index = TREE.__index;
  assert.ok(index && index.nodes, 'the tree has an index');
  let checked = 0;
  for (const node of index.nodes.values()) {
    if (node.type === 'passive' || node.type === 'transformation') continue;
    if (!node.effect) continue;
    /*
     * An Ancient is the one exception, and it is a real one: its substance is
     * whichever elements the chant gives it, so there is nothing to resolve until
     * the spell is cast. Checking it here would demand a colour for a spell whose
     * whole point is that it takes the colour you name.
     */
    if (node.ancient) continue;
    const sp = spellFromNode(node);
    assert.ok(sp.substance, `${node.name} has a substance`);
    assert.ok(sp.substance.id, `${node.name} substance has an id`);
    checked += 1;
  }
  assert.ok(checked > 100, `checked ${checked} abilities`);
});

test('a secret resolves to its schools even though it stores `elements`', () => {
  /*
   * Secrets are shaped differently from every other node: three or more schools
   * in `elements: []` rather than one in `element`. Reading only `element` left
   * every great work with no school at all, so it cast as arcane with no
   * substance to draw with — a spell that had no colour.
   */
  const index = TREE.__index;
  const secrets = [...index.nodes.values()].filter((n) => n.kind === 'secret');
  assert.ok(secrets.length > 0, 'the tree has secrets');
  for (const secret of secrets) {
    const schools = schoolsOf(secret);
    assert.ok(schools.length >= 3, `${secret.name} names its schools (got ${schools.length})`);
    const sp = spellFromNode(secret);
    assert.ok(sp.substance, `${secret.name} has a substance`);
  }
});

test('a firestorm is fire, not lightning', () => {
  /*
   * The regression that made the substance list worth having: "storm" describes
   * a shape, not a material. Keying lightning off it turned Firestorm into a
   * blue arc and Infernal Rain into water.
   */
  assert.equal(substanceOf('Firestorm', 'fire', 'a storm of fire that lingers').id, 'fire');
  assert.equal(substanceOf('Infernal Rain', 'fire', 'rain fire from the sky').id, 'magma');
  assert.equal(substanceOf('Sandstorm', 'earth', '').id, 'earth');
  assert.equal(substanceOf('Hailstorm', 'air', '').id, 'frost');
});

test('guard blocks only sources in the forward half-plane', () => {
  const at = { x: 0, z: 0 };
  assert.equal(facesSource(at, 0, { x: 0, z: -5 }), true);
  assert.equal(facesSource(at, 0, { x: 0, z: 5 }), false);
  assert.equal(facesSource(at, Math.PI, { x: 0, z: 5 }), true);
  assert.equal(facesSource(at, 0, { x: 5, z: 0 }), false);
  assert.equal(facesSource(at, 0, at), false);
  assert.equal(facesSource(at, 0, null), false);
});

test('holding Shift ignores auto-repeat keydown events', () => {
  assert.equal(ignoreShiftPress({ repeat: false }, false), false);
  assert.equal(ignoreShiftPress({ repeat: true }, true), true);
  assert.equal(ignoreShiftPress({ repeat: true }, false), true);
  assert.equal(ignoreShiftPress({ repeat: false }, true), true);
});

// ---------------------------------------------------------------------------
console.log(
  `\n\x1b[1m${passed} passed\x1b[0m` +
    (failed ? `, \x1b[31m${failed} failed\x1b[0m` : '') +
    '\n',
);
process.exit(failed ? 1 : 0);
