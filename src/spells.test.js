import { test } from 'node:test';
import assert from 'node:assert/strict';
import { analyzeChant, detectAutoSubmit, rhymeKey, rhymes } from './spells.js';

test('rhymeKey finds matching endings', () => {
  assert.equal(rhymeKey('flame'), rhymeKey('name'));
  assert.equal(rhymeKey('fire'), rhymeKey('desire'));
  assert.equal(rhymeKey('light'), rhymeKey('night'));
  assert.notEqual(rhymeKey('fire'), rhymeKey('water'));
  assert.equal(rhymeKey('a'), null);
});

test('rhymes ignores identical words', () => {
  assert.equal(rhymes('fire', 'fire'), false);
  assert.equal(rhymes('fire', 'higher'), false);
  assert.equal(rhymes('fire', 'desire'), true);
});

test('auto submit triggers only when a spell name completes after "cast"', () => {
  assert.equal(detectAutoSubmit('I cast fireball'), true);
  assert.equal(detectAutoSubmit('I cast fireball.'), true);
  assert.equal(detectAutoSubmit('I cast fire'), false);
  assert.equal(detectAutoSubmit('I cast fireballs'), false);
  assert.equal(detectAutoSubmit('rushing water'), false);
  assert.equal(detectAutoSubmit('I cast water'), true);
  assert.equal(detectAutoSubmit('I cast earth'), true);
  assert.equal(detectAutoSubmit('I cast air'), true);
});

test('no spell and no keywords fizzles', () => {
  const a = analyzeChant('hello there friend');
  assert.equal(a.fizzle, true);
  assert.equal(a.element, null);
});

test('named spell picks the element', () => {
  assert.equal(analyzeChant('I cast fireball').element, 'fire');
  assert.equal(analyzeChant('I cast water').element, 'water');
  assert.equal(analyzeChant('I cast air').element, 'air');
  assert.equal(analyzeChant('I cast earth').element, 'earth');
});

test('keywords without a spell name pick the element', () => {
  assert.equal(analyzeChant('rain and waves and tide').element, 'water');
  assert.equal(analyzeChant('stone and boulder').element, 'earth');
});

test('related keywords make the spell much stronger than unrelated words', () => {
  const plain = analyzeChant('I cast fireball');
  const related = analyzeChant('I cast fireball with flame and blaze');
  const unrelated = analyzeChant('I cast fireball with rain and waves');
  assert.ok(related.power > unrelated.power * 1.5, `related ${related.power} vs unrelated ${unrelated.power}`);
  assert.ok(unrelated.power > plain.power, 'unrelated words still add a little');
  // unrelated words should only give a slight bump, not a big one
  assert.ok(unrelated.unrelatedMult < 1.5);
});

test('longer chants are stronger than shorter ones', () => {
  const short = analyzeChant('I cast fireball');
  const long = analyzeChant('I stand here with a steady heart and I cast fireball into the open sky today');
  assert.ok(long.power > short.power);
  assert.ok(analyzeChant('fire').power < short.power + 1);
});

test('rhyming line endings make the spell way stronger', () => {
  const noRhyme = analyzeChant('ember bright and glowing hot\nthe dragon wakes and cast fireball');
  const rhyme = analyzeChant('ember bright and glowing like the flame\nthe dragon wakes and feels no shame\nI cast fireball');
  assert.equal(noRhyme.rhymePairs.length, 0);
  assert.ok(rhyme.rhymePairs.length >= 1);
  assert.ok(rhyme.power > noRhyme.power * 1.5, `rhyme ${rhyme.power} vs ${noRhyme.power}`);
});

test('new lines are counted', () => {
  assert.equal(analyzeChant('flame\nfire\nblaze').lines, 3);
});
