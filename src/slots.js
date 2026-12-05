/**
 * MAGE ARENA — the three-spell belt.
 *
 * Every chant that resolves into a real spell is filed into the first free
 * slot, so a good chant is never lost when you let go of Shift or fire it.
 * Three slots sit along the bottom of the screen as cards; press 1, 2 or 3 to
 * raise one back into the hand without re-typing the words.
 *
 * The store is deliberately separate from the DOM and from Three.js: it is a
 * small pure state machine, which is what the unit tests exercise directly.
 */

import { isGenericCantrip } from './magic.js';

export const SLOT_COUNT = 3;

/**
 * A compact, serialisable summary of a chant. The full analysis object is
 * large and holds colours and breakdown tables; a slot only needs enough to
 * redraw the card and to re-fire the spell, and it must survive a save.
 */
export function slotEntry(analysis, text = '') {
  if (!analysis || isGenericCantrip(analysis)) return null;
  // A basic spell carries its own element even when the chant around it did not,
  // so it is filed on the strength of the spell rather than the words.
  const element =
    analysis.element && analysis.element !== 'arcane'
      ? analysis.element
      : analysis.basic
        ? analysis.element
        : null;
  if (!element) return null;
  if (!analysis.wordCount && !analysis.basic) return null;
  return {
    misspelled: Boolean(analysis.misspelled || analysis.chantStrength?.misspelled),
    powerText: analysis.powerText || null,
    bareTaxWaived: Boolean(analysis.chantStrength?.bareTaxWaived),
    basicId: analysis.basic ? analysis.basicId || null : null,
    kind: analysis.basic ? analysis.kind || null : null,
    title: analysis.title,
    element,
    power: analysis.power,
    damage: analysis.damage,
    // Heals carry their whole payload in healTotal rather than damage, so a heal
    // filed without it reads as a zero-damage blank on the belt. Kept so the card
    // can state the amount it will actually restore.
    healTotal: analysis.healTotal || 0,
    // An ability bound in the skill tree keeps its identity through the belt so
    // recalling it fires the same spell, with the same shape, that the chant
    // named.
    ability: analysis.ability ? analysis.abilityId || null : null,
    delivery: analysis.delivery || null,
    radius: analysis.radius || 0,
    range: analysis.range || 0,
    duration: analysis.duration || 0,
    status: analysis.status || null,
    tier: analysis.tier,
    wordCount: analysis.wordCount,
    rhymePairs: analysis.rhymePairs || 0,
    // The original words, kept so the card can show them and the spell can be
    // re-analysed if the numbers ever need recomputing (e.g. after new passives).
    text: String(text || '').trim(),
  };
}

export function createSlots({ count = SLOT_COUNT, now = () => Date.now() } = {}) {
  /** One entry per slot, null when empty. */
  let cards = new Array(count).fill(null);

  // A stable identity per card lets the DOM know a slot genuinely changed
  // rather than being redrawn with identical content every frame.
  let serial = 1;

  function firstFree() {
    for (let i = 0; i < count; i++) if (!cards[i]) return i;
    return -1;
  }

  /**
   * File a chant into the belt.
   *
   * Filling the first free slot is what the player expects: early on the three
   * cards fill left to right, and after that the belt is full. When it is full
   * the oldest card is replaced, which is the least destructive choice — the
   * spell you just worked for is the one you want to keep.
   */
  function store(analysis, text = '') {
    if (isGenericCantrip(analysis)) return { ok: false, index: -1, replaced: false, reason: 'removed-cantrip' };
    const entry = slotEntry(analysis, text);
    if (!entry) return { ok: false, index: -1, replaced: false, reason: 'no-element' };

    const card = { ...entry, id: serial++, born: now() };
    const free = firstFree();
    if (free !== -1) {
      cards = cards.slice();
      cards[free] = card;
      return { ok: true, index: free, replaced: false, card };
    }

    // Full belt: evict the oldest, and give it a brief `spent` flag so the UI
    // can play the swap rather than silently rewriting a card in place.
    let oldest = 0;
    for (let i = 1; i < count; i++) if (cards[i].born < cards[oldest].born) oldest = i;
    cards = cards.slice();
    cards[oldest] = card;
    return { ok: true, index: oldest, replaced: true, card };
  }

  function get(index) {
    return cards[index] || null;
  }

  /** Remove a card and return it. Used when a slot is cast and consumed. */
  function take(index) {
    const card = cards[index];
    if (!card) return null;
    cards = cards.slice();
    cards[index] = null;
    return card;
  }

  function clear(index) {
    if (index === undefined) {
      cards = new Array(count).fill(null);
      return;
    }
    if (cards[index]) {
      cards = cards.slice();
      cards[index] = null;
    }
  }

  function all() {
    return cards.slice();
  }

  function isEmpty() {
    return cards.every((c) => !c);
  }

  function full() {
    return firstFree() === -1;
  }

  return { store, get, take, clear, all, isEmpty, full, count, firstFree };
}

/**
 * Which slot a keypress means, or -1.
 *
 * Accepts both the digit row and the numpad, and `event.code` rather than
 * `event.key` so it works the same regardless of the active layout.
 */
export function slotForKey(code) {
  switch (code) {
    case 'Digit1':
    case 'Numpad1':
      return 0;
    case 'Digit2':
    case 'Numpad2':
      return 1;
    case 'Digit3':
    case 'Numpad3':
      return 2;
    default:
      return -1;
  }
}
