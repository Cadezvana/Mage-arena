import { CONSTRUCTS } from './constructs.js';
/** Echo visuals retain half of the main circle's power. */
export const CONSECUTIVE_POWER = 0.5;

/** Main attacks in a consecutive volley deal 90% of the normal cast's damage. */
export const CONSECUTIVE_MAIN_DAMAGE = 0.9;

/** Echoes remain at 40% of the normal cast's damage, rounded to whole damage. */
export const CONSECUTIVE_DAMAGE = 0.4;

/** Reduce only the main hit; echoes use the unmodified cast damage as before. */
export function consecutiveDamage(total, echoCount) {
  const n = Math.max(0, Math.floor(Number(echoCount) || 0));
  const value = Number.isFinite(Number(total)) ? Math.max(0, Math.round(Number(total))) : 0;
  const echo = Math.round(value * CONSECUTIVE_DAMAGE);
  return { main: Math.round(value * CONSECUTIVE_MAIN_DAMAGE), echoes: Array.from({ length: n }, () => echo) };
}

/** The whole volley plays out across this many seconds. */
export const CONSECUTIVE_WINDOW = 3.5;

/** Seconds between shots in the stream — faster than the old half-second. */
export const CONSECUTIVE_CADENCE = 0.45;

/**
 * The golden identity of the word.
 *
 * The gold is the *word's*, not the storm's: it is painted on "consecutive" in
 * the chant mirror the moment it is typed, and it is the halo that breathes
 * around the hero circle while the word is being written. The sigils the word
 * opens wear the main circle's base colour instead, and the bolts keep the
 * spell's element — so the word reads as gold from across the arena whatever
 * it is carrying, and everything it summons reads as *the caster's* magic.
 */
export const CONSECUTIVE_GLOW = { color: 0xffd166, accent: 0xfffbe8 };

/** The word that turns this on, and the spellings that count as the same word. */
export const CONSECUTIVE_WORD = 'consecutive';

/**
 * Words that are the same instruction to a player.
 *
 * Only the exact word is *required* to reach the feature — "consecutive" is what
 * the design asks for — but a chant that misses it by a plural would be a
 * miserable thing to refuse, and the analyser treats words by stem anyway.
 */
const ALIASES = new Set(['consecutive', 'consecutively']);

/**
 * Does this chant ask for consecutive casting?
 *
 * Case-insensitive and whole-word: "consecutive" matches, "inconsecutive" does
 * not, and neither does the word buried inside a longer one.
 *
 * @param {string} text
 * @returns {boolean}
 */
export function wantsConsecutive(text) {
  const words = String(text ?? '').toLowerCase().match(/[a-z]+/g);
  if (!words) return false;
  return words.some((w) => ALIASES.has(w));
}

/**
 * What the word costs: double the spell's own mana.
 *
 * `power` and `manaCost` are the *resolved* figures for the main cast — after
 * passives, buffs and the zone the mage is standing in — because the volley is
 * the same spell and should inherit whatever shaped it. The surcharge is the
 * spell's own price again, so `totalCost` is exactly twice the plain cast.
 *
 * @param {{ power: number, manaCost: number }} base
 * @returns {{ cost: number, totalCost: number }}
 */
export function consecutivePlan({ power, manaCost } = {}) {
  const baseCost = Number(manaCost) > 0 ? Number(manaCost) : 0;
  return {
    cost: baseCost,
    totalCost: baseCost * 2,
  };
}

/**
 * The volley schedule: one stream, two sigils, one three-and-a-half-second
 * window.
 *
 * The first bolt leaves 0.45 s after the release (with a hair of jitter so two
 * casts never sync), then another every `CONSECUTIVE_CADENCE` seconds,
 * alternating left and right, until the window is up. That is a stream of
 * seven echoes, each dealing 40% of the normal cast’s damage —
 * and the last one always lands inside the window.
 *
 * @param {{ random?: () => number }} [opts]
 * @returns {Array<{ side: -1 | 1, delay: number }>} sorted by `delay`
 */
export function consecutiveVolley({ random = Math.random } = {}) {
  const shots = [];
  const first = 0.45 + (typeof random === 'function' ? random() * 0.1 : 0);
  let side = -1;
  for (let d = first; d <= CONSECUTIVE_WINDOW + 1e-9; d += CONSECUTIVE_CADENCE) {
    shots.push({ side, delay: Number(d.toFixed(3)) });
    side = -side;
  }
  return shots;
}
/** Self buffs, movement and summons cannot sensibly be fired as attack echoes. */
export function consecutiveEligible(spell) {
  if (!spell || spell.delivery === 'self' || CONSTRUCTS[spell.id]) return false;
  if (/summon|skeleton|zombie|golem|guardian|teleport|blink|dash/i.test(`${spell.id || ''} ${spell.name || ''} ${spell.detail || ''}`)) return false;
  return ['bolt', 'beam', 'spear', 'slash', 'cone', 'nova', 'chain', 'zone'].includes(spell.delivery);
}
