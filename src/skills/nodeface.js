/**
 * MAGE ARENA — how a single ability looks as a circle.
 *
 * Kept apart from the map so the drawing rules are in one place: every node in
 * the tree is built by `buildFace`, and the result is purely structural markup
 * (rings, ticks, a glyph) that CSS paints. Nothing here knows about progression
 * — that is the `paint` pass in canvas.js.
 *
 * The face has layers, centre outward:
 *
 *   core      the filled disc, tinted by the school
 *   glyph     one character telling you what kind of ability this is
 *   ring      a solid rim, thicker for higher tiers
 *   tier-ticks  one tick per tier step, so cost is readable at a glance
 *   halo      an outer ring that only lights when the node is bound
 *
 * Sizes are all expressed in em, driven by `--d` (the node's diameter in world
 * units) so a circle looks the same at every zoom level.
 */

import { buildSigil } from './sigils.js';

const SVG_NS = 'http://www.w3.org/2000/svg';

/** Glyph per ability type. */
export const TYPE_GLYPH = {
  active: '✦',
  passive: '◈',
  ultimate: '✸',
  transformation: '✵',
};

/** How many tier ticks to draw. */
export const TIER_TICKS = {
  basic: 1,
  intermediate: 2,
  advanced: 3,
  master: 4,
  ultimate: 5,
  transformation: 6,
  /*
   * Seven ticks for an Ancient: one more than a transformation and visibly the
   * most of any tier, so a player can read "this is above everything I know"
   * from the circle alone. The dial divides by the tick count, so the number only
   * has to be larger — it does not need to divide 360.
   */
  ancient: 7,
};

/** Short caption used in the tooltip and detail panel. */
export const TYPE_LABEL = {
  active: 'Active',
  passive: 'Passive',
  ultimate: 'Ultimate',
  transformation: 'Transformation',
};

function el(tag, cls, text) {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
}

/**
 * Build the inner markup for one node circle.
 *
 * @param {object} node  a placed node from world.js
 * @returns {HTMLElement} a positioned decoration layer, ready to append
 */
export function buildFace(node) {
  const face = el('span', 'mn-face');
  face.setAttribute('aria-hidden', 'true');

  // Outer halo: a soft ring that only appears once the ability is bound.
  face.append(el('span', 'mn-halo'));

  /*
   * Cores are not abilities, so they get a different face altogether: a pair of
   * slowly counter-rotating etched rings and a plinth. No tier dial, no type
   * glyph — those encode cost and category, both meaningless for a landmark.
   */
  if (node.kind === 'core') {
    face.append(el('span', 'mn-orbit'));
    face.append(el('span', 'mn-orbit inner'));
    face.append(el('span', 'mn-plinth'));
    /*
     * The school's name is its sigil. It lives on the face, not in the label
     * layer, so it inherits the button's scale for free: the mark is sized in
     * --d like every other face layer and grows and shrinks with the circle
     * without any inverse-scaling arithmetic.
     */
    if (node.element) {
      const mark = el('span', 'mn-sigil');
      mark.append(buildSigil(node.element, 24));
      face.append(mark);
    }
    return face;
  }

  // Tier ticks around the rim, like a clock dial.
  const ticks = TIER_TICKS[node.tier] ?? 1;
  if (ticks > 0 && node.kind !== 'core') {
    const dial = el('span', 'mn-dial');
    for (let i = 0; i < ticks; i++) {
      const tick = el('i');
      // Spread the ticks around the circle, starting at the top.
      tick.style.transform = `rotate(${(360 / Math.max(ticks, 1)) * i}deg)`;
      dial.append(tick);
    }
    face.append(dial);
  }

  // The glyph, in the middle.
  const glyph = el('span', 'mn-glyph', TYPE_GLYPH[node.type] || '✦');
  face.append(glyph);

  // Triangular pip at the top for capstones — they are the payoff of a branch.
  if (node.capstone) face.append(el('span', 'mn-crown'));

  return face;
}

/**
 * Build the curved, dotted connector between two placed nodes.
 *
 * Connections are drawn as a quadratic curve bowed away from the straight line,
 * which reads as a vine growing out of the stem rather than a wire. `bow` lets
 * the caller flip the curve side for variety, and `kind` drives the dash
 * pattern in CSS.
 */
export function buildEdge(edge, index) {
  const { from, to } = edge;
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const len = Math.hypot(dx, dy) || 1;

  // A gentle perpendicular bow: enough to read as a growing vine rather than a
  // ruler line, but small enough that long branches do not sweep across the
  // map and cross unrelated circles. Capped in absolute terms so distance does
  // not amplify it.
  /*
   * The cap is much larger than the old 3.2 world units, and that matters
   * because edges are now stroked in screen pixels: at the opening ~2.9x zoom a
   * 3.2-unit bow is 9 screen pixels, which is not enough separation for two
   * edges leaving the same core in nearly the same direction — they overlap and
   * read as one broken line. Bowing along the whole chord keeps neighbours apart
   * at every zoom.
   */
  /*
   * The bow is proportional to the chord, with a cap that only binds on short
   * edges.
   *
   * A flat 7.5-unit cap meant a 130-unit secret spoke bowed by the same 7.5 as a
   * 9-unit chain step — the same sag on a line fourteen times its length, which
   * on screen is a long shallow arc sweeping out past the outer rings. Scaling
   * to the chord keeps every edge's curvature looking alike, and the floor stops
   * the shortest hops from being dead straight.
   */
  const bowAmount = Math.max(0.6, Math.min(len * 0.075, 6)) * (index % 2 === 0 ? 1 : -1);
  const mx = (from.x + to.x) / 2 - (dy / len) * bowAmount;
  const my = (from.y + to.y) / 2 + (dx / len) * bowAmount;

  // Trim the curve so it starts and ends at the circle rims, not the centres.
  const rFrom = from.r ?? 0;
  const rTo = to.r ?? 0;
  const d = `M ${from.x} ${from.y} Q ${mx} ${my} ${to.x} ${to.y}`;

  const path = document.createElementNS(SVG_NS, 'path');
  path.setAttribute('d', d);
  path.setAttribute('class', `me ${edge.kind}`);
  path.dataset.to = to.id;
  path.dataset.from = from.id ?? '';
  path.dataset.len = String(Math.round(len));

  // CSS lengths are in screen pixels thanks to non-scaling-stroke, but dash
  // patterns still scale with the path in world units, so set them here in
  // world terms and let the vector-effect keep the stroke crisp.
  path.dataset.rimFrom = String(rFrom);
  path.dataset.rimTo = String(rTo);

  return path;
}

/**
 * Recolour an edge once we know the state of both endpoints. Called from the
 * paint pass; keeps all the colour decisions in one place.
 */
export function tintEdge(path, { live, kind }) {
  path.classList.toggle('live', live);
  path.classList.toggle(`k-${kind}`, true);
}
