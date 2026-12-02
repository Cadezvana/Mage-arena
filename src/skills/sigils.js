/**
 * MAGE ARENA — the six elemental sigils.
 *
 * The core circles name their school with a drawn mark instead of a word. A
 * word on a circle has to be set in a font, inverse-scaled and re-fitted at
 * every zoom; a sigil is geometry, so it stays crisp and stays legible when you
 * are far enough out that type would be a smudge.
 *
 * Each sigil is a unit-square path: the caller supplies the rect. `viewBox` is
 * always 0 0 24 24, so a mark is authored once and scaled to any core.
 */

const SVG_NS = 'http://www.w3.org/2000/svg';

/**
 * The marks. Each is a small piece of elemental heraldry, built from primitives
 * that stay readable at 20 px:
 *
 *   fire    a lit flame — a tapered body over crossed kindling
 *   water   a falling drop inside a ripple ring
 *   earth   a mountain over a strike of bedrock
 *   air     three nested arcs of moving wind, with a rising mote
 *   light   a radiant sun: disc, long rays, four long diagonals
 *   dark    an eclipse: a disc bitten out of shadow over a crescent
 *
 * `stroke` marks are drawn with the circle's brass hairline; `fill` marks are
 * solid tinted shapes. Mixing both is what keeps the six distinguishable at a
 * glance without turning into clip art.
 */
export const SIGILS = {
  fire: {
    fill: 'M12 3c.4 3.1 2.1 3.9 3.2 5.4A5.6 5.6 0 0 1 16.2 12a5.6 5.6 0 0 1-11.2 0c0-2 .9-3.3 1.8-4.4.3 1.2.9 1.9 1.6 2.2C8 7.7 10 6.3 12 3Z',
    stroke: 'M12 20.4c-1.9 0-3.4-1.4-3.4-3.2 0-1.9 1.6-2.7 2-4.6 1 1 1.4 1.6 2 2.6.6.9 1 1.6 1 2.4 0 1.6-1.2 2.8-1.6 2.8Z',
  },
  water: {
    stroke: 'M12 3.2c2.6 3.6 4.4 6.2 4.4 8.6A4.4 4.4 0 0 1 12 16.2a4.4 4.4 0 0 1-4.4-4.4c0-2.4 1.8-5 4.4-8.6Z',
    extra: [
      'M4.6 18.4a7.4 7.4 0 0 0 14.8 0',
      'M7.8 21a4.2 4.2 0 0 0 8.4 0',
    ],
  },
  earth: {
    fill: 'M12 4.6 20 18.2H4Z',
    stroke: 'M6.4 14.6c2.2-.8 3.6.9 5.6.2 2-.8 3.2-1.4 5.6-.4',
    extra: ['M3.2 20.6h17.6'],
  },
  air: {
    stroke: 'M4.2 9.2c2.6-2.8 7.4-2.8 10 0',
    extra: ['M3 14.2c3.4-3.2 8.6-3.2 12 0', 'M7.4 19.2c2.2-2 5.4-2 7.6 0'],
    dot: { cx: 18.4, cy: 6.4, r: 1.5 },
  },
  light: {
    fill: 'M12 7.4A4.6 4.6 0 1 1 11.99 7.4Z',
    stroke: 'M12 2.6v2.4M12 19v2.4M2.6 12h2.4M19 12h2.4',
    extra: [
      'M5.4 5.4 7.1 7.1M16.9 16.9l1.7 1.7M18.6 5.4 16.9 7.1M7.1 16.9l-1.7 1.7',
      'M12 5.6A6.4 6.4 0 1 1 11.99 5.6Z',
    ],
  },
  dark: {
    fill: 'M13.2 4.2a7.8 7.8 0 1 0 6.6 12.2 6.2 6.2 0 1 1-6.6-12.2Z',
    stroke: 'M8.6 12a3.4 3.4 0 0 1 3.4-3.4',
    extra: ['M17.6 5.2l.7 1.9 1.9.7-1.9.7-.7 1.9-.7-1.9-1.9-.7 1.9-.7Z'],
  },
};

/** Element id → sigil. Falls back to a simple diamond for an unknown school. */
export function sigilFor(element) {
  return SIGILS[element] || { stroke: 'M12 3 21 12l-9 9-9-9Z' };
}

/**
 * Draw one sigil as a DOM node sized to `size` pixels.
 *
 * @param {string} element  element id, e.g. 'fire'
 * @param {number} size     edge length in px
 * @param {string} cls      extra class on the <svg>
 */
export function buildSigil(element, size, cls = '') {
  const sigil = sigilFor(element);
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('width', String(size));
  svg.setAttribute('height', String(size));
  svg.setAttribute('class', `msigil ${cls}`.trim());
  svg.setAttribute('aria-hidden', 'true');

  const draw = (d, mode) => {
    const path = document.createElementNS(SVG_NS, 'path');
    path.setAttribute('d', d);
    path.setAttribute('class', mode === 'fill' ? 'msigil-fill' : 'msigil-line');
    svg.append(path);
    return path;
  };

  if (sigil.fill) draw(sigil.fill, 'fill');
  if (sigil.stroke) draw(sigil.stroke, 'line');
  for (const d of sigil.extra || []) draw(d, 'line');
  if (sigil.dot) {
    const dot = document.createElementNS(SVG_NS, 'circle');
    dot.setAttribute('cx', String(sigil.dot.cx));
    dot.setAttribute('cy', String(sigil.dot.cy));
    dot.setAttribute('r', String(sigil.dot.r));
    dot.setAttribute('class', 'msigil-fill');
    svg.append(dot);
  }
  return svg;
}
