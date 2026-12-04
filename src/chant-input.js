/** A repeated keydown is not another physical Shift press. */
export function ignoreShiftPress(event, shiftDown) {
  return Boolean(event?.repeat || shiftDown);
}
