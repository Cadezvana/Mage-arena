import { ELEMENT_INFO } from './magic.js';
import { chantStrength, ultimateChantMultiplier } from './chant-power.js';

export const MISSPELLED_POWER = 0.9;

export function namedStrength(text, { misspelled = false, bareIsFull = false } = {}) {
  const receipt = chantStrength(text, { named: true, bareIsFull });
  return { ...receipt, multiplier: receipt.multiplier * (misspelled ? MISSPELLED_POWER : 1), misspelled };
}

// Scale a buff's benefit (not the neutral baseline or its duration).
export function weakenBuff(def, misspelled) {
  if (!misspelled) return def;
  const scaled = { ...def };
  for (const key of ['speed', 'power', 'damageTaken', 'absorb', 'lift']) {
    if (typeof def[key] === 'number') scaled[key] = def[key] * MISSPELLED_POWER;
  }
  if (typeof def.fallScale === 'number') scaled.fallScale = 1 + (def.fallScale - 1) * MISSPELLED_POWER;
  if (def.channel) scaled.channel = Object.fromEntries(Object.entries(def.channel).map(([key, value]) => [key, 1 + (value - 1) * MISSPELLED_POWER]));
  return scaled;
}

export function abilityAnalysis(spell, text, { misspelled = false } = {}) {
  const strength = namedStrength(text);
  if (spell.type === 'ultimate' || spell.tier === 'ultimate') {
    strength.multiplier = ultimateChantMultiplier(strength.multiplier);
  }
  if (misspelled) strength.multiplier *= MISSPELLED_POWER;
  const info = ELEMENT_INFO[spell.element] || ELEMENT_INFO.arcane;
  const raw = String(text || '').trim();
  return {
    // Recognise it as an ability again at fire time.
    misspelled,
    ability: true,
    abilityId: spell.id,
    // What the spell is made of, so its projectile is drawn as ice, magma,
    // void or what have you rather than as its school's default orb.
    substance: spell.substance || null,
    delivery: spell.delivery,
    radius: spell.radius,
    range: spell.range,
    duration: spell.duration,
    status: spell.status,
    schools: spell.schools,
    basic: false,
    kind: spell.delivery,
    title: spell.name,
    element: spell.element,
    elementInfo: info,
    power: Math.round((0.8 + spell.damage / 90) * (misspelled ? MISSPELLED_POWER : 1) * 100) / 100,
    charge: 0.5,
    damage: Math.round(spell.damage * strength.multiplier),
    healTotal: spell.heal ? Math.round(spell.heal * strength.multiplier) : 0,
    healDuration: spell.heal ? 5 : 0,
    manaCost: spell.mana,
    cooldown: spell.cooldown,
    tier: spell.tier === 'ultimate' ? 'Grand Rite' : spell.tier === 'basic' ? 'Cantrip' : 'Rite',
    wordCount: (raw.match(/[A-Za-z']+/g) || []).length,
    rhymePairs: 0,
    strength: strength.multiplier,
    bare: strength.bare,
    chantStrength: strength,
    spellbookSpell: spell,
  };
}

