/** Profile-only starting build rules. Natural points are granted once, never from levels. */
export const NATURAL_SKILL_POINTS = 7;
export const NATURAL_STATS = Object.freeze({
  health: { label: 'Health', detail: '+15 health per point · minimum +5', value: 15, min: 5 },
  agility: { label: 'Agility', detail: '+10% movement and +4% jump per point · minimum +4%', value: 0.10, min: 0.04 },
  manaOutput: { label: 'Mana output', detail: '+9% spell damage and effect per point · minimum +3%', value: 0.09, min: 0.03 },
  manaCapacity: { label: 'Mana capacity', detail: '+10 maximum mana per point · minimum +5', value: 10, min: 5 },
  regeneration: { label: 'Regeneration', detail: '+8% mana and health regeneration per point · minimum +5%', value: 0.08, min: 0.05 },
  manaControl: { label: 'Mana control', detail: '+10% spell hitbox size and +8% homing per point · minimum +5% hitbox / +4% homing', value: 0.10, min: 0.05 },
});

/** Each natural point starts at its listed base, then its marginal gain falls by 12.5% per rank until it reaches its stat-specific floor; affinities are separate. */
export function naturalStatValue(stat, points) {
  const def = NATURAL_STATS[stat];
  const n = Math.max(0, Math.min(NATURAL_SKILL_POINTS, Math.floor(Number(points) || 0)));
  if (!def) return 0;
  let total = 0;
  for (let i = 0; i < n; i += 1) total += Math.max(def.min, def.value * (0.875 ** i));
  return total;
}

export function normalizeNaturalBuild(raw = {}) {
  const build = {};
  let remaining = NATURAL_SKILL_POINTS;
  for (const key of Object.keys(NATURAL_STATS)) {
    const value = Math.max(0, Math.floor(Number(raw[key]) || 0));
    build[key] = Math.min(value, remaining);
    remaining -= build[key];
  }
  return build;
}

/** Per-spell affinity bonus is attenuated by the number of elements involved. */
export function affinityBonus(affinities = [], spellElements = []) {
  const owned = new Set(affinities);
  const elements = [...new Set(spellElements)].filter(Boolean);
  const count = elements.length;
  if (!count) return 0;
  const matched = elements.filter((element) => owned.has(element)).length;
  return matched ? 0.1 * matched / (count * count) : 0;
}

export const TUTORIAL_STEPS = Object.freeze([
  { id: 'chant', title: 'Chanting', body: 'Hold Shift, speak or type a spell phrase, then release Shift to bind it. Click to cast.' },
  { id: 'shield', title: 'Shielding', body: 'Hold F to raise your shield and block half of damage from attacks in front of you. Attacks from behind bypass it.' },
  { id: 'lines', title: 'Lines of chant', body: 'Use multiple lines to shape a stronger chant. Each line with more than five words costs an extra 1 mana.' },
  { id: 'rhyme', title: 'Rhyming', body: 'End lines with rhyming words to add power to your chant.' },
  { id: 'keywords', title: 'Keywords', body: 'Elemental and spell keywords guide what your chant creates.' },
  { id: 'consecutive', title: 'Consecutive spells', body: 'Add the word “consecutive” to your chant to open seven follow-up echoes over 3.5 seconds; the main attack deals 90% of the normal cast’s damage and each echo deals 40% of the normal cast’s damage (rounded to whole damage). The volley costs twice the spell’s base mana up front, plus any chant-line surcharge.' },
  { id: 'ultimates', title: 'Ultimates', body: 'Ultimate spells are costly, powerful casts; their mana cost and recovery lockout depend on their schools. Their power grows more slowly with ranks and longer chants.' },
  { id: 'mana', title: 'Mana behavior', body: 'Mana regenerates over time. Spending to zero or beyond your capability is allowed, but applies staggered exhaustion penalties.' },
]);

export function profileDefaults() {
  return { naturalBuild: null, affinities: [], tutorialComplete: false };
}
