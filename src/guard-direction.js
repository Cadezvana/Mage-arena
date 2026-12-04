/** Whether a source is in the forward half-plane of a mage looking along -Z at yaw 0. */
export function facesSource(position, yaw, source) {
  if (!position || !source || !Number.isFinite(yaw)) return false;
  const dx = source.x - position.x;
  const dz = source.z - position.z;
  if (!Number.isFinite(dx) || !Number.isFinite(dz) || Math.hypot(dx, dz) < 1e-6) return false;
  return (-Math.sin(yaw) * dx - Math.cos(yaw) * dz) > 0;
}
