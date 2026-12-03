/**
 * MAGE ARENA — how an Ancient spell is judged.
 *
 * This module is the *rules* of MANA ZONE, kept pure and away from the renderer
 * and the combat loop, for the same reason `chant-rules.js` is pure: a refusal
 * that a player reads has to be generated from the same numbers the rule
 * checked, or the message can describe a rule the game is not enforcing.
 *
 * It answers three questions and nothing else:
 *
 *   1. Does this chant earn a zone, and with which elements?
 *   2. What are that zone's numbers?
 *   3. While I am standing in it, what changes?
 *
 * Everything here takes plain data in and plain data out. No Three.js, no DOM.
 */

import { MANA_ZONE, MANA_ZONE_CHANT } from './data/ancients.js';

const ELEMENT_ORDER = ['fire', 'water', 'air', 'earth', 'light', 'dark'];

/**
 * Judge a chant for MANA ZONE.
 *
 * The rule the player was promised: five keywords, five lines. Both. A chant
 * that names five elements in one line has the vocabulary but not the verse, and
 * a chant of five lines that names nothing has the verse but no substance; the
 * refusal distinguishes the two because they are different edits to make.
 *
 * @param {{ keywordCount?: number, lineCount?: number, elementScores?: Record<string, number> }} analysis
 * @returns {{ ok: boolean, reason: string | null, need: object }}
 */
export function judgeZoneChant(analysis) {
  const a = analysis || {};
  const keywordCount = Math.max(0, Number(a.keywordCount) || 0);
  const lineCount = Math.max(0, Number(a.lineCount) || 0);

  /*
   * Which elements the chant actually named, strongest first.
   *
   * Only schools the analyser scored are counted, and ties keep the ritual
   * order rather than whatever order `Object.keys` happens to produce — the
   * zone's colour must not depend on the order a player typed two equally
   * weighted words in the same sentence.
   */
  const scores = a.elementScores || {};
  const named = ELEMENT_ORDER
    .filter((el) => Number(scores[el]) > 0)
    .sort((x, y) => (Number(scores[y]) || 0) - (Number(scores[x]) || 0));

  const elements = named.slice(0, MANA_ZONE_CHANT.maxElements);

  const need = {
    keywords: { have: keywordCount, want: MANA_ZONE_CHANT.keywords },
    lines: { have: lineCount, want: MANA_ZONE_CHANT.lines },
    elements: { have: elements.length, want: MANA_ZONE_CHANT.minElements },
  };

  if (elements.length < MANA_ZONE_CHANT.minElements) {
    return {
      ok: false,
      reason: 'A Mana Zone needs an element. Name one — fire, water, air, earth, light or dark.',
      need,
    };
  }
  if (keywordCount < MANA_ZONE_CHANT.keywords) {
    const short = MANA_ZONE_CHANT.keywords - keywordCount;
    return {
      ok: false,
      reason: `The zone is not yet shaped: ${keywordCount} of ${MANA_ZONE_CHANT.keywords} keywords (${short} more).`,
      need,
    };
  }
  if (lineCount < MANA_ZONE_CHANT.lines) {
    const short = MANA_ZONE_CHANT.lines - lineCount;
    return {
      ok: false,
      reason: `The zone is not yet bound: ${lineCount} of ${MANA_ZONE_CHANT.lines} lines (${short} more).`,
      need,
    };
  }
  return { ok: true, reason: null, need, elements };
}

/**
 * The numbers for a zone of these elements.
 *
 * Radius grows with breadth — three elements make a wider place than one — and
 * the passive damage is the mean of the parts, so a broader chant spreads the
 * same identity over more ground instead of stacking every element's numbers.
 */
export function zoneShape(elements) {
  const els = (Array.isArray(elements) ? elements : []).filter(Boolean);
  const { base, perElement, max } = MANA_ZONE.radius;
  const radius = Math.min(max, base + Math.max(0, els.length - 1) * perElement);

  const passes = els.map((el) => MANA_ZONE.passive[el]).filter(Boolean);
  const dps = passes.length
    ? passes.reduce((sum, p) => sum + p.dps, 0) / passes.length
    : 0;

  return {
    elements: els,
    radius,
    duration: MANA_ZONE.duration,
    damageReduction: MANA_ZONE.damageReduction,
    powerScale: MANA_ZONE.powerScale,
    grantInterval: MANA_ZONE.grantInterval,
    grantMaxTier: MANA_ZONE.grantMaxTier,
    // One entry per element, for the per-element passive and for the visuals.
    passives: passes.map((p, i) => ({ element: els[i], ...p })),
    passiveDps: dps,
  };
}

/**
 * Where the zone's sphere sits above the floor, as a fraction of its radius.
 *
 * The domain is a *sphere*, not a disc: `fieldfx.js` draws a full shell whose
 * centre is this far above the ground plane and whose equator bulges out to the
 * zone's full radius before the shell curves back in to meet the floor. The
 * rules use the same fraction, so the ground the rim is drawn on is exactly the
 * ground the sphere touches, and a target on a hill above the zone can stand
 * inside it. Change this number and change the one in `fieldfx.js` with it —
 * `scripts/test-sphere-alignment.mjs` fails if the two drift apart.
 */
export const ZONE_SPHERE_LIFT = 0.42;

/**
 * What a zone does to one thing at one place.
 *
 * Both the caster and an enemy are just points; the zone does not care which is
 * which, so the caller asks for the half it wants. `distance` is taken as a
 * number rather than a vector so this stays testable without a scene graph.
 *
 * The area is a sphere: when the caller knows the target's height above the
 * zone's floor plane (`height`), the test is the true 3D distance from the
 * sphere's centre — `distance` across the floor and `height - LIFT*radius`
 * vertically. Without a height the old flat disc is measured, which keeps every
 * two-argument call — and every test written before the sphere — honest.
 *
 * @param {object} shape     from `zoneShape`
 * @param {number} distance  metres across the floor from the zone centre
 * @param {number} [height]  metres above the zone's floor plane
 * @returns {{ inside: boolean, damageScale: number, powerScale: number, passiveDps: number }}
 */
export function zoneEffectAt(shape, distance, height = null) {
  if (!shape) {
    return { inside: false, damageScale: 1, powerScale: 1, passiveDps: 0 };
  }
  let d = Number(distance);
  if (height !== null && height !== undefined) {
    const dy = Number(height) - ZONE_SPHERE_LIFT * shape.radius;
    d = Math.hypot(d, dy);
  }
  const inside = d <= shape.radius;
  if (!inside) {
    return { inside: false, damageScale: 1, powerScale: 1, passiveDps: 0 };
  }
  return {
    inside: true,
    // 30% less taken; expressed as the scale actually multiplied in, so callers
    // never have to remember whether they were given a reduction or a scale.
    damageScale: 1 - shape.damageReduction,
    powerScale: shape.powerScale,
    passiveDps: shape.passiveDps,
  };
}

/**
 * The chance a zone hands out a spell at all, and which.
 *
 * Kept pure so "every five seconds" is testable as arithmetic rather than as a
 * timer someone watched in a browser. The caller passes the elapsed seconds and
 * the pool of candidate spells; this decides how many grants are due and picks
 * them deterministically from the zone's own element ordering.
 *
 * @param {object} shape
 * @param {number} elapsed        seconds the zone has stood
 * @param {number} alreadyGranted grants already handed out
 * @param {object[]} pool         spells the player may be given
 * @returns {object[]} the spells due now, in the order they were granted
 */
export function dueGrants(shape, elapsed, alreadyGranted, pool) {
  if (!shape || !Array.isArray(pool) || !pool.length) return [];
  const interval = shape.grantInterval || MANA_ZONE.grantInterval;
  if (!(interval > 0)) return [];
  const due = Math.floor(Math.max(0, elapsed) / interval) - Math.max(0, alreadyGranted);
  if (due <= 0) return [];

  /*
   * Only spells of the zone's own elements, and never above the ceiling.
   *
   * The grant is the zone's identity paying out, so handing over a spell the
   * zone has nothing to do with would be a different ability wearing its name.
   */
  const eligible = pool.filter(
    (spell) => spell && tierAllowed(spell.tier, shape.grantMaxTier) &&
      schoolsOf(spell).some((s) => shape.elements.includes(s)),
  );
  if (!eligible.length) return [];

  const out = [];
  const start = Math.max(0, alreadyGranted);
  for (let i = 0; i < due; i++) {
    // Rotate through the pool rather than randomising, so a player standing in
    // one zone does not get the same spell seven times in a row by luck.
    out.push(eligible[(start + i) % eligible.length]);
  }
  return out;
}

const TIER_RANK = {
  basic: 0,
  intermediate: 1,
  advanced: 2,
  master: 3,
  ultimate: 4,
  transformation: 5,
  ancient: 6,
};

/** Is a tier at or below the ceiling the zone will hand out? */
export function tierAllowed(tier, ceiling) {
  const t = TIER_RANK[tier];
  const c = TIER_RANK[ceiling];
  if (t === undefined || c === undefined) return false;
  return t <= c;
}

/** The schools a spell draws on, whatever shape it stores them in. */
export function schoolsOf(spell) {
  if (!spell) return [];
  const raw = spell.schools || spell.elements || (spell.element ? [spell.element] : []);
  return [...new Set(raw.filter(Boolean))];
}

/**
 * The colour of a zone, from its elements.
 *
 * Averaging hex in sRGB is not colourimetrically correct, but it is what the
 * rest of this game's mixing does and, more importantly, it is *stable*: a fire
 * zone is always the same orange whether it was chanted as fire or fire+light.
 * A three-element zone lands between its parts, which is the honest picture of
 * "a zone of the elements you named".
 */
export function zoneColor(elements) {
  const HEX = {
    fire: 0xff6a2a, water: 0x35b8ff, air: 0xa9f2ff,
    earth: 0xb8834c, light: 0xffe9a8, dark: 0xb48cff,
  };
  const els = (Array.isArray(elements) ? elements : []).filter((e) => HEX[e] !== undefined);
  if (!els.length) return 0xcfd8ff;
  let r = 0; let g = 0; let b = 0;
  for (const el of els) {
    const c = HEX[el];
    r += (c >> 16) & 255;
    g += (c >> 8) & 255;
    b += c & 255;
  }
  r = Math.round(r / els.length);
  g = Math.round(g / els.length);
  b = Math.round(b / els.length);
  return (r << 16) | (g << 8) | b;
}

export { MANA_ZONE, MANA_ZONE_CHANT };
