import * as THREE from 'three';

export const HOMING_TURN = 0.85; // guidance response per second, scaled by Mana Control
// Guidance cannot turn a projectile around: even at maximum Mana Control it
// remains close to the direction originally aimed.
export const HOMING_MAX_DEVIATION = 0.12;
export const HOMING_MAX_SCALE = 1.6;
export const HOMING_TTL = 2.8;
export const HOMING_CONE = 0.24; // deliberate lock near the reticle
export const HOMING_STRAIGHT_TIME = 0.12;

/** Pick a living target near the reticle; a shot outside the cone stays unguided. */
export function selectHomingTarget(origin, direction, targets, maxDistance = 90) {
  if (!direction || direction.lengthSq() < 1e-12) return null;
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

/** Update a projectile's steering without changing its speed. Returns false on lock loss. */
export function steerHoming(lock, position, velocity, dt) {
  if (!lock || !lock.target || lock.target.alive === false || !lock.target.position) return false;
  if (!lock.launchDirection && velocity.lengthSq() > 1e-12) lock.launchDirection = velocity.clone().normalize();
  const previous = lock.t;
  lock.t += dt;
  if (previous >= lock.ttl) return false;
  const activeDt = Math.max(0, Math.min(lock.t, lock.ttl) - Math.max(previous, HOMING_STRAIGHT_TIME));
  if (activeDt <= 0 || !(lock.turn > 0)) return true;
  const speed = velocity.length();
  const desired = lock.target.position.clone().add(new THREE.Vector3(0, 1.2, 0)).sub(position);
  if (speed < 1e-6 || desired.lengthSq() < 1e-12) return true;
  desired.normalize();
  const forward = velocity.clone().divideScalar(speed);
  // A proportional response curves progressively instead of snapping straight
  // at the target. Exponential time scaling makes turn strength frame-rate independent.
  const rotation = new THREE.Quaternion().setFromUnitVectors(forward, desired);
  const fraction = 1 - Math.exp(-lock.turn * activeDt);
  const partial = new THREE.Quaternion().slerp(rotation, fraction);
  const next = forward.applyQuaternion(partial).normalize();
  const launch = lock.launchDirection;
  const limit = HOMING_MAX_DEVIATION * Math.min(HOMING_MAX_SCALE, Math.max(0, lock.turn / HOMING_TURN));
  const deviation = launch ? launch.angleTo(next) : 0;
  if (launch && deviation > limit) {
    const towardNext = new THREE.Quaternion().setFromUnitVectors(launch, next);
    next.copy(launch).applyQuaternion(new THREE.Quaternion().slerp(towardNext, limit / deviation));
  }
  velocity.copy(next).normalize().multiplyScalar(speed);
  return true;
}

/** Move straight for the launch portion of a frame, then steer for the rest. */
export function advanceGuided(lock, position, velocity, dt) {
  const straight = lock ? Math.min(dt, Math.max(0, HOMING_STRAIGHT_TIME - lock.t)) : dt;
  position.addScaledVector(velocity, straight);
  const active = lock ? steerHoming(lock, position, velocity, dt) : false;
  position.addScaledVector(velocity, dt - straight);
  return active;
}

/** Keep travelling skill projectile range consistent on sender and observers. */
export function projectileRange(delivery, authoredRange) {
  const range = authoredRange ?? 24;
  if (delivery === 'bolt') return Math.max(6, Math.min(range, 48));
  if (delivery === 'spear') return Math.min(range || 30, 40);
  return range;
}
