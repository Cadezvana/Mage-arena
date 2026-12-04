import * as THREE from 'three';

export const HOMING_TURN = 3.6; // radians/sec, scaled by Mana Control
export const HOMING_TTL = 2.8;
export const HOMING_CONE = 0.14; // a visible but deliberate lock around the reticle

/** Pick a living target near the reticle; a shot outside the cone stays unguided. */
export function selectHomingTarget(origin, direction, targets, maxDistance = 90) {
  const forward = direction.clone().normalize();
  let best = null, bestScore = Infinity;
  for (const target of targets) {
    if (!target || target.alive === false || !target.position) continue;
    const to = target.position.clone().add(new THREE.Vector3(0, 1.2, 0)).sub(origin);
    const distance = to.length();
    if (distance < .01 || distance > maxDistance) continue;
    const angle = forward.angleTo(to.divideScalar(distance));
    if (angle > HOMING_CONE) continue;
    const score = angle + distance * .0005;
    if (score < bestScore) { bestScore = score; best = target; }
  }
  return best;
}
