import assert from 'node:assert/strict';
import * as THREE from 'three';
import { basicMatchForChant, basicAnalysis, createRegen, stepRegen } from '../src/basics.js';
import { namedSpellIn, chantNameOutcome, passiveNamedIn } from '../src/spellbook.js';
import { namedStrength, abilityAnalysis, weakenBuff } from '../src/named-casts.js';
import { createSlots, slotEntry } from '../src/slots.js';
import { analyzeChant, isGenericCantrip, namesGenericCantrip, powerTitle } from '../src/magic.js';
import { BUFFS, createBuffs, channelBuffFor } from '../src/status.js';
import { useWalls } from '../src/cover.js';

const close = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} != ${b}`);
for (const [word, id, typo] of [
  ['fireball', 'fireball', false], ['fire ball', 'fireball', false], ['firebolt', 'fireball', false],
  ['firebal', 'fireball', true], ['watre ball', 'waterball', true], ['wind cuttr', 'windcutter', true],
  ['heal', 'heal', false], ['heals', 'heal', false], ['heel', 'heal', true],
]) {
  const found = basicMatchForChant(word);
  assert.equal(found?.spell.id, id, word);
  assert.equal(found.misspelled, typo, word);
}
// Multiple slips in long words and misspelled joined names use the same
// matcher as casting. Nearby exact aliases remain full strength.
for (const [typed, id] of [
  ['fierbal', 'fireball'], ['fierbll', 'fireball'],
  ['watrbll', 'waterball'], ['windcutr', 'windcutter'],
]) {
  const found = basicMatchForChant(typed);
  assert.equal(found?.spell.id, id, typed);
  assert.equal(found.misspelled, true, typed);
}
assert.equal(basicMatchForChant('watre ball of water')?.spell.id, 'waterball');
for (const text of ['fireballing', 'fireballss', 'amanazone', 'the manazoned era']) {
  const catalogue = [{ id: 'guard-fireball', name: 'Fireball' }, { id: 'guard-zone', name: 'Mana Zone' }];
  assert.equal(namedSpellIn(text, catalogue), null, text);
}
const neighbours = [{ id: 'near-1', name: 'Fireball' }, { id: 'near-2', name: 'Firebolt' }];
assert.equal(namedSpellIn('firebolt', neighbours)?.spell.id, 'near-2');
assert.equal(namedSpellIn('firebal', neighbours)?.spell.id, 'near-1');
const gate = { id: 'test-gate', name: "Heaven's Gate", tier: 'ultimate', element: 'light' };
for (const text of ["heaven's gate", 'heavens gate', 'heavensgate']) {
  assert.equal(namedSpellIn(text, [gate])?.misspelled, false, text);
}
for (const text of ['heavans gate', 'heavens gaet', 'hevnsgate', 'heavns gaet']) {
  assert.equal(namedSpellIn(text, [gate])?.misspelled, true, text);
}
const judgment = { id: 'test-judgement', name: 'Judgement' };
assert.equal(namedSpellIn('judgment', [judgment])?.misspelled, false, 'regional spelling is not an error');
const zoneName = { id: 'test-spaced-zone', name: 'Mana Zone' };
assert.equal(namedSpellIn('manazne', [zoneName])?.misspelled, true);
assert.equal(namedSpellIn('manazone', [zoneName])?.misspelled, false);
const keywordName = { id: 'test-burning-shield', name: 'Burning Shield', element: 'fire', damage: 100, tier: 'basic', delivery: 'self' };
const keywordTypo = namedSpellIn('cast burnnigg shiled now', [keywordName]);
assert.equal(keywordTypo.powerText, 'cast burning shield now');
const keywordCorrect = abilityAnalysis(keywordName, 'cast burning shield now');
const keywordWeak = abilityAnalysis(keywordName, keywordTypo.powerText, { misspelled: keywordTypo.misspelled });
close(keywordWeak.strength, keywordCorrect.strength * .9, 'name keywords should not be lost in addition to the 10%');
keywordWeak.powerText = keywordTypo.powerText;
const keywordCard = createSlots().store(keywordWeak, 'cast burnnigg shiled now').card;
assert.equal(keywordCard.text, 'cast burnnigg shiled now');
assert.equal(abilityAnalysis(keywordName, keywordCard.powerText, { misspelled: keywordCard.misspelled }).damage, keywordWeak.damage);
const names = [{ id: 'test-fireball', name: 'Fireball', aliases: ['fire bolt'] }, gate];
assert.equal(chantNameOutcome('firebal', names).state, 'exact', 'Shift accepts a recognised typo');
assert.equal(chantNameOutcome('firebal', names).misspelled, true);
assert.equal(chantNameOutcome('fierbll', names).recognized.spell.id, 'test-fireball');
assert.equal(chantNameOutcome('fierbll', names).misspelled, true);
assert.equal(chantNameOutcome('hevnsgate', names).recognized.spell.id, gate.id);
assert.equal(chantNameOutcome('fire bolt', names).misspelled, false);
assert.equal(chantNameOutcome('heavens gaet', names).recognized.spell.id, gate.id);
assert.notEqual(chantNameOutcome('fireballing', names).state, 'exact');
assert.notEqual(chantNameOutcome('unrecognisable prose', names).state, 'exact');

// Only the generated Cantrip band is removed; other generic tiers and named
// spells using the same tier remain available, across all six elements.
for (const element of ['fire', 'water', 'air', 'earth', 'light', 'dark']) {
  assert.ok(namesGenericCantrip(`${element} cantrip`));
  assert.ok(namesGenericCantrip(`CANTRIP of ${element}`));
  const text = `ancient ${element} ${element}`;
  const analysis = analyzeChant(text);
  assert.equal(analysis.element, element);
  assert.equal(analysis.tier, 'Cantrip');
  assert.equal(analysis.title, 'Unbound chant');
  assert.equal(powerTitle(element, analysis.power), 'Unbound chant');
  assert.ok(isGenericCantrip(analysis));
  assert.equal(slotEntry(analysis, text), null);
  const belt = createSlots();
  assert.equal(belt.store(analysis, text).reason, 'removed-cantrip');
  assert.ok(belt.isEmpty());
  // Legacy serialized cards cannot be recalled or fired as generic cantrips.
  assert.ok(isGenericCantrip({ tier: 'Cantrip', element, title: `${element} Cantrip` }));
}
const beltWithNamed = createSlots();
for (const name of ['fireball', 'waterball', 'rockthrow', 'windcutter', 'heal']) {
  const basic = basicMatchForChant(name).spell;
  const analysis = basicAnalysis(basic, { strength: namedStrength(name) });
  assert.equal(analysis.tier, 'Cantrip');
  assert.equal(isGenericCantrip(analysis), false, `${name} remains castable`);
  const card = beltWithNamed.store(analysis, name).card;
  assert.ok(card);
  assert.equal(isGenericCantrip(card), false, `${name} survives recall`);
}
const basicAbility = { id: 'test-ability-cantrip', name: 'Crystal Wave', element: 'water', tier: 'basic', delivery: 'bolt', damage: 20, mana: 5, cooldown: 1 };
const namedAbility = abilityAnalysis(basicAbility, 'crystal wave');
assert.equal(namedAbility.tier, 'Cantrip');
assert.equal(isGenericCantrip(namedAbility), false);
assert.equal(isGenericCantrip(createSlots().store(namedAbility, 'crystal wave').card), false);
for (const text of ['fire flame', 'flame burns bright']) {
  const other = analyzeChant(text);
  assert.notEqual(other.tier, 'Cantrip');
  assert.ok(createSlots().store(other, text).ok, 'other generic tiers remain unchanged');
}
// The same stored multiplier feeds held projectiles and the special heal-on-recall path.
for (const [correct, typo] of [['fireball', 'firebal'], ['heal', 'heel']]) {
  const spell = basicMatchForChant(correct).spell;
  const full = basicAnalysis(spell, { strength: namedStrength(correct) });
  const weak = basicAnalysis(spell, { strength: namedStrength(typo, { misspelled: true }) });
  close(weak.strength, full.strength * .9);
  assert.equal(weak.damage, Math.round(spell.damage * weak.strength));
  assert.equal(weak.healTotal, Math.round((spell.healTotal || 0) * weak.strength));
  const slots = createSlots();
  const { card } = slots.store(weak, typo);
  assert.equal(card.misspelled, true);
  const receipt = namedStrength(card.text, { misspelled: card.misspelled, bareIsFull: card.bareTaxWaived });
  const reconstructed = basicAnalysis(spell, { strength: receipt });
  assert.equal(reconstructed.strength, weak.strength);
  assert.equal(reconstructed.damage, weak.damage);
  assert.equal(reconstructed.healTotal, weak.healTotal);
  const fired = basicAnalysis(spell, { strength: { multiplier: reconstructed.strength } });
  assert.equal(fired.damage, weak.damage, 'penalty applied once when firing a held card');
  if (spell.healTotal) {
    const regen = createRegen(reconstructed.healTotal, spell.healDuration);
    close(stepRegen(regen, spell.healDuration), weak.healTotal);
  }
}
// Store the corrected power text exactly as submitChant does; reconstruction
// must not add a second penalty or lose the name's chant keywords.
const expandedBasic = basicMatchForChant('cast fierbll now');
const expandedFull = namedStrength('cast fireball now');
const expandedWeak = basicAnalysis(expandedBasic.spell, {
  strength: namedStrength(expandedBasic.powerText, { misspelled: expandedBasic.misspelled }),
});
expandedWeak.powerText = expandedBasic.powerText;
const expandedCard = createSlots().store(expandedWeak, 'cast fierbll now').card;
close(expandedWeak.strength, expandedFull.multiplier * .9);
assert.equal(expandedCard.powerText, 'cast fireball now');
close(namedStrength(expandedCard.powerText, { misspelled: expandedCard.misspelled }).multiplier, expandedWeak.strength);

const zoneStrength = namedStrength('firebal', { misspelled: true, bareIsFull: true });
const storedZoneCard = createSlots().store(basicAnalysis(basicMatchForChant('firebal').spell, { strength: zoneStrength }), 'firebal').card;
assert.equal(storedZoneCard.bareTaxWaived, true);
close(namedStrength(storedZoneCard.text, { misspelled: storedZoneCard.misspelled, bareIsFull: storedZoneCard.bareTaxWaived }).multiplier, zoneStrength.multiplier);

for (const tier of ['basic', 'ultimate']) {
  const spell = { id: `test-${tier}`, name: 'Crystal Wave', element: 'water', tier, type: tier, delivery: 'bolt', damage: 100, heal: 80, mana: 10, cooldown: 2 };
  const proper = abilityAnalysis(spell, 'crystal wave\ncalling water');
  const misspelled = abilityAnalysis(spell, 'crystal waev\ncalling water', { misspelled: true });
  close(misspelled.strength, proper.strength * .9);
  assert.equal(misspelled.damage, Math.round(spell.damage * proper.strength * .9));
  assert.equal(misspelled.healTotal, Math.round(spell.heal * proper.strength * .9));
  const { card } = createSlots().store(misspelled, 'crystal waev\ncalling water');
  const recalled = abilityAnalysis(spell, card.text, { misspelled: card.misspelled });
  assert.equal(recalled.damage, misspelled.damage);
  assert.equal(recalled.healTotal, misspelled.healTotal);
}
const buffs = createBuffs();
buffs.applyDynamic(weakenBuff(BUFFS.focus, true));
close(buffs.powerScale(), 1 + BUFFS.focus.power * .9);
buffs.apply('focus');
close(buffs.powerScale(), 1 + BUFFS.focus.power, 'correct recast replaces weakened definition');
const node = { id: 'test-channel', name: 'Dawnfire', type: 'passive', passive: { damage: 1.2 } };
const passive = passiveNamedIn('dawnfrr', { index: { nodes: new Map([[node.id, node]]) }, isUnlocked: () => true });
assert.equal(passive?.misspelled, true);
const buffName = { id: 'test-tailwind-buff', name: BUFFS.tailwind.name, tier: 'buff' };
assert.equal(namedSpellIn('tailwndd', [buffName])?.misspelled, true);
assert.equal(namedSpellIn('tailwind', [buffName])?.misspelled, false);
close(weakenBuff(BUFFS.tailwind, true).speed, BUFFS.tailwind.speed * .9);
const channel = channelBuffFor(node);
close(weakenBuff(channel, true).channel.damage - 1, (channel.channel.damage - 1) * .9);

// Exercise the actual HUD status and release gate using a small DOM stand-in.
const elements = new Map();
function element() {
  const handlers = {};
  return {
    value: '', style: { setProperty() {}, removeProperty() {} }, textContent: '', innerHTML: '',
    classList: { add() {}, remove() {}, toggle() {} }, scrollHeight: 20, scrollTop: 0,
    addEventListener(type, handler) { handlers[type] = handler; },
    dispatch(type) { handlers[type]?.({}); }, querySelectorAll() { return []; },
    focus() { document.activeElement = this; }, blur() {},
  };
}
globalThis.document = {
  body: element(), activeElement: null,
  querySelector(selector) { if (!elements.has(selector)) elements.set(selector, element()); return elements.get(selector); },
};
globalThis.requestAnimationFrame = () => {};
const { createHud } = await import('../src/hud.js');
const hud = createHud();
hud.setNameSources(names);
hud.setTyping(true);
hud.el.chantInput.value = 'fierbll';
hud.el.chantInput.dispatch('input');
assert.equal(hud.chantOutcome().state, 'exact');
assert.match(hud.el.chantStatus.textContent, /misspelled.*10%/);
hud.el.chantInput.value = 'ancient fire fire';
hud.el.chantInput.dispatch('input');
assert.equal(hud.el.chipTitle.textContent, 'Unbound chant');
assert.match(hud.el.chipMeta.textContent, /Unbound/);
hud.el.chantInput.value = 'fire bolt';
hud.el.chantInput.dispatch('input');
assert.doesNotMatch(hud.el.chantStatus.textContent, /misspelled/);
hud.setTyping(false);

globalThis.document = { createElement: () => ({ getContext: () => ({ createRadialGradient: () => ({ addColorStop() {} }), fillRect() {}, translate() {}, fillText() {} }) }) };
const { createSpellSystem } = await import('../src/spells.js');
useWalls([]);
const sys = createSpellSystem(new THREE.Scene());
const position = new THREE.Vector3();
const normal = sys.raiseZone({ elements: ['fire'], position });
const weak = sys.raiseZone({ elements: ['fire'], position, powerScale: .9 });
close(weak.shape.damageReduction, normal.shape.damageReduction * .9);
close(weak.shape.powerScale - 1, (normal.shape.powerScale - 1) * .9);
close(weak.shape.passiveDps, normal.shape.passiveDps * .9);
assert.equal(weak.shape.radius, normal.shape.radius);
console.log('Misspelled named spells, storage, healing, abilities, buffs and zones passed.');
