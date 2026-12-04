import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { BASE_REGEN, manaRegenStep } from '../src/mana.js';
import { shieldManaCost } from '../src/shield.js';

const state = { lockout: 0 };
assert.equal(manaRegenStep(state, 1, { current: 40, max: 100, shielding: true }), 0);
assert.equal(manaRegenStep(state, 1, { current: 40, max: 100, shielding: false }), BASE_REGEN);
assert.equal(shieldManaCost(1), 2, 'guard still costs mana while held');
assert.equal(shieldManaCost(0, 10), 5, 'blocking still costs mana');

state.lockout = 1.5;
assert.equal(manaRegenStep(state, 1, { shielding: true }), 0);
assert.equal(state.lockout, .5, 'cast lockout continues counting down while guarding');
assert.equal(manaRegenStep(state, 1, { shielding: true }), 0, 'no leftover-frame regen while guarding');
assert.equal(state.lockout, 0);
assert.equal(manaRegenStep(state, .5, { current: 40, max: 100, shielding: false }), BASE_REGEN * .5,
  'regeneration resumes immediately when guard is no longer blocking');
state.lockout = 1;
assert.equal(manaRegenStep(state, .5, { shielding: false }), 0, 'dropping guard does not cancel cast lockout');
assert.equal(state.lockout, .5);
assert.equal(manaRegenStep(state, 1, { shielding: false }), BASE_REGEN * .5,
  'partial-frame lockout behavior is preserved');
assert.equal(manaRegenStep({ lockout: 0 }, 1, { shielding: false, current: 99, max: 100 }), 1);

const main = readFileSync(new URL('../src/main.js', import.meta.url), 'utf8');
assert.match(main, /const shielding = shieldUp \|\| shield\.blocking/);
assert.match(main, /manaRegenStep\(manaState, dt, \{[\s\S]*?shielding,/);
assert.match(main, /setManaLockout\?\.\(manaState\.lockout, shielding\)/);
console.log('Guarded mana regeneration, shield costs and overlapping lockouts passed.');
