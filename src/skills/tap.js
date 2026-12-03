/**
 * MAGE ARENA — deciding whether a pointer gesture was a tap or a pan.
 *
 * The map is both draggable and clickable, so "did the user mean to click?"
 * cannot be answered by an event flag: it has to be measured from where the
 * press started to where it ended.
 *
 * This was a real bug. The check used to consult a global `moved` flag that any
 * pointer movement over three pixels set, and that only cleared on a zero-delay
 * timeout racing the synthesized click. Two pixels of hand drift while clicking
 * was enough to swallow the click, and once the flag stuck it swallowed every
 * later click too — which presented as "clicking a skill does nothing".
 *
 * Kept out of canvas.js so the threshold is testable without a DOM, and so the
 * number has one home.
 */

/**
 * Movement below this many screen pixels still counts as a tap.
 *
 * Chosen for real hands, not for synthetic ones: a mouse commonly drifts 2-3px
 * during a press and a touch pointer more, while a deliberate pan always runs
 * far past this. Lowering it briefly still swallowed ordinary clicks.
 */
export const TAP_SLOP = 12;

/** Distance, in screen pixels, between the press origin and its release. */
export function pressTravel(from, to) {
  if (!from || !to) return 0;
  const dx = (to.x ?? to.clientX ?? 0) - (from.x ?? from.clientX ?? 0);
  const dy = (to.y ?? to.clientY ?? 0) - (from.y ?? from.clientY ?? 0);
  return Math.hypot(dx, dy);
}

/**
 * True when a release position should be treated as a pan rather than a tap.
 * Any missing coordinate is treated as "no travel", so a gesture that never
 * reported a position still selects.
 */
export function isDrag(from, to, slop = TAP_SLOP) {
  return pressTravel(from, to) > slop;
}
