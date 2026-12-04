import assert from 'node:assert/strict';
import { NATURAL_SKILL_POINTS, naturalStatValue, normalizeNaturalBuild, affinityBonus } from '../src/player-profile.js';

assert.equal(NATURAL_SKILL_POINTS, 7);
assert.equal(naturalStatValue('health', 1), 15);
assert.equal(naturalStatValue('health', 2), 15 + 15 * 0.875);
assert.ok(Math.abs(naturalStatValue('health', 4) - 15 * (1 + 0.875 + 0.875 ** 2 + 0.875 ** 3)) < 1e-10);
assert.ok(Math.abs(naturalStatValue('health', 7) - 15 * (1 + 0.875 + 0.875 ** 2 + 0.875 ** 3 + 0.875 ** 4 + 0.875 ** 5 + 0.875 ** 6)) < 1e-10);
assert.equal(naturalStatValue('agility', 1), 0.1);
assert.ok(Math.abs(naturalStatValue('agility', 7) - 0.1 * (1 + 0.875 + 0.875 ** 2 + 0.875 ** 3 + 0.875 ** 4 + 0.875 ** 5 + 0.875 ** 6)) < 1e-10);
assert.equal(naturalStatValue('manaOutput', 1), 0.09);
assert.equal(naturalStatValue('manaCapacity', 1), 10);
assert.equal(naturalStatValue('regeneration', 1), 0.08);
assert.equal(naturalStatValue('manaControl', 1), 0.10);
assert.ok(Math.abs(naturalStatValue('manaControl', 7) - (0.1 + 0.0875 + 0.0765625 + 0.0669921875 + 0.0586181640625 + 0.0512908935546875 + 0.05)) < 1e-10);
assert.equal(naturalStatValue('manaCapacity', 0), 0);
assert.equal(naturalStatValue('unknown', 3), 0);
assert.deepEqual(normalizeNaturalBuild({ health: 5, agility: 5, manaOutput: -1 }), {
  health: 5, agility: 2, manaOutput: 0, manaCapacity: 0, regeneration: 0, manaControl: 0,
});
assert.equal(affinityBonus(['fire'], ['fire']), 0.1);
assert.equal(affinityBonus(['fire', 'water'], ['fire', 'water']), 0.05);
assert.equal(affinityBonus(['fire'], ['fire', 'water']), 0.025);
console.log('Natural profile rules passed.');
