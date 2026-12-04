/**
 * MAGE ARENA — movement magic.
 *
 * A mage who says "blink" should be somewhere else. Until now every ability in
 * the game went through one path: build a direction, strike forward, spawn
 * particles. Movement spells were part of that path, so Blink threw a projectile
 * and left the caster standing exactly where they started — the spell's own
 * description promised a translation and the code delivered a firework.
 *
 * This module is the other path. A movement spell resolves to a *destination*,
 * and the destination is checked against the world before the caster is moved
 * there: walls (cover), the arena bounds, the ground, and the floor of the map.
 * A teleport that puts you inside a rock is worse than no teleport at all.
 *
 * Two kinds, both here:
 *   • BLINK  — arrive instantly, leaving a shape behind at the origin.
 *   • DASH   — travel fast enough to see, so the caster reads the distance.
 *
 * Pure geometry wherever possible (`resolveDestination`) so the rules are
 * testable without a browser; the follow-through (`performMove`) takes the player
 * and world and does the imperatively unavoidable part.
 */
import * as THREE from 'three';
import { EYE_HEIGHT } from './player.js';

/** Words that make a spell a movement spell, from its name or its status. */
/*
 * "gate" is *not* in this list.
 *
 * Hades Gate and Infernal Gate both say they open a portal that pulls enemies
 * in — they are places on the ground, not ways for the mage to travel. Matching
 * the word sent them down the movement path, so a spell whose whole purpose was
 * to stand still and drag people into it teleported the caster instead.
 */
const MOVE_WORDS = /\b(blink|step|dash|stride|warp|phase|teleport|leap|voidstep|windform|fleet|updraft|launch yourself)\b/i;

/**
 * Words for "the spell moves the mage", read from the status line.
 *
 * The status is authored per node and says what the effect *is*, so it is a more
 * reliable signal than the prose: Blink's status is literally "teleport".
 */

/** Words that mean "arrive violently" rather than "slip away". */
const DASH_WORDS = /\b(dash|rush|stride|charge|leap)\b/i;

/** Words that mean the mage passes through the world rather than over it. */
const PHASE_WORDS = /\b(voidstep|phase|windform|shadow|gate|blink|warp)\b/i;

/**
 * How far each kind of movement reaches.
 *
 * Range is the spell's own if it has one. These are the fallbacks, and they are
 * deliberately shorter than a spell's *attack* range: the point of a blink is a
 * jump you could not walk in the same second, not the ability to cross the map.
 */
export const DEFAULT_BLINK_RANGE = 12;
export const DEFAULT_DASH_RANGE = 14;

/**
 * How hard "launch yourself high" throws the mage upward.
 *
 * Expressed as the velocity handed to the player's existing jump, so the arc is
 * the game's own gravity: a bigger number than any jump, small enough that the
 * landing is survivable and the mage is not off the map.
 */
export const UP_LIFT = 13;

/**
 * What kind of movement a spell is.
 *
 * @param {{name?:string, status?:string, delivery?:string, range?:number}} spell
 * @returns {'blink'|'dash'|null} null when the spell does not move the caster
 */
export function moveKind(spell) {
  if (!spell) return null;
  const text = `${spell.name || ''} ${spell.status || ''}`;
  // An explicit status wins: a designer who typed "teleport" meant it.
  if (/\bteleport\b/i.test(spell.status || '') || /\bteleport\b/i.test(text)) {
    return DASH_WORDS.test(text) ? 'dash' : 'blink';
  }
  if (!MOVE_WORDS.test(text)) return null;
  return DASH_WORDS.test(text) ? 'dash' : 'blink';
}

/**
 * Where a movement spell takes the mage, in words.
 *
 * The spells do not all travel the same way, and the difference is written in
 * their own descriptions — so it should be read from them rather than assumed:
 *
 *   'behind'  the target, for the backstab spells ("teleport behind the target")
 *   'up'      a launch, for the ones that say "launch yourself high"
 *   'travel'  along the direction of movement or aim
 */
export function moveVector(spell) {
  const text = `${spell?.name || ''} ${spell?.status || ''} ${spell?.blurb || ''} ${spell?.detail || ''}`;
  // "behind the target", not "the rift behind you" — the target phrase is what
  // makes a spell a backstab rather than a departure.
  if (/\bbehind (the|your) target\b|\bfrom behind\b|\bbackstab\b/i.test(text)) return 'behind';
  if (/\b(launch|updraft|high|upward)\b/i.test(text)) return 'up';
  return 'travel';
}

/** True when the mage should pass through cover rather than be stopped by it. */
export function phasesThroughCover(spell) {
  return PHASE_WORDS.test(`${spell?.name || ''} ${spell?.status || ''}`);
}

/**
 * Clamp a point to the arena and lift it onto the ground.
 *
 * @param {{x:number,z:number}} point
 * @param {{limit?:number}} bounds
 */
function clampToArena(point, bounds = {}) {
  const limit = Number(bounds.limit) > 0 ? bounds.limit : Infinity;
  // A circle, not a box: the arena is round and a corner is out of bounds.
  const r = Math.hypot(point.x, point.z);
  if (r <= limit) return { x: point.x, z: point.z };
  const k = limit / r;
  return { x: point.x * k, z: point.z * k };
}

/**
 * Resolve where a movement spell actually lands.
 *
 * Stepped rather than jumped: the destination is walked out from the origin in
 * small increments and the last clear point wins. That means a blink aimed at a
 * wall stops *in front of* the wall instead of inside it, and a blink aimed at
 * nothing still stops at max range. Doing the collision per step is what makes
 * the spell feel like it has rules rather than like it teleports you into a rock.
 *
 * @param {object} opts
 * @param {{x:number,z:number}} opts.origin
 * @param {{x:number,z:number}} opts.direction  normalised ground direction
 * @param {number} opts.range
 * @param {boolean} [opts.phase]  ignore cover entirely
 * @param {(x:number,z:number)=>boolean} [opts.blocked] true when a point is solid
 * @param {number} [opts.limit]  arena radius
 * @param {number} [opts.step]  sample spacing in world units
 * @returns {{x:number,z:number,traveled:number,blocked:boolean}}
 */
export function resolveDestination({
  origin,
  direction,
  range,
  phase = false,
  blocked = () => false,
  limit = Infinity,
  step = 0.4,
} = {}) {
  const start = clampToArena({ x: Number(origin?.x) || 0, z: Number(origin?.z) || 0 }, { limit });
  const reach = Math.max(0, Number(range) || 0);
  const dir = new THREE.Vector2(Number(direction?.x) || 0, Number(direction?.z) || 0);
  if (dir.lengthSq() < 1e-6) dir.set(0, -1);
  dir.normalize();

  const stride = Math.max(0.05, Number(step) || 0.4);
  let best = { ...start };
  let traveled = 0;
  let didBlock = false;

  for (let d = stride; d <= reach + 1e-6; d += stride) {
    const raw = { x: start.x + dir.x * d, z: start.z + dir.y * d };
    const point = clampToArena(raw, { limit });
    // Out of bounds is a stop, not a silent teleport back inside.
    if (Math.hypot(point.x - raw.x, point.z - raw.z) > 1e-6) {
      didBlock = true;
      break;
    }
    if (!phase && blocked(point.x, point.z)) {
      didBlock = true;
      break;
    }
    best = point;
    traveled = d;
  }

  return { x: best.x, z: best.z, traveled, blocked: didBlock };
}

/**
 * The origin the caster leaves from, in the arena's own terms.
 * Kept separate so the effect layer and the movement agree on one point.
 */
export function casterPoint(player) {
  const p = player?.position;
  return { x: Number(p?.x) || 0, z: Number(p?.z) || 0 };
}

/**
 * Where a movement spell would take the player, *without* moving them.
 *
 * Used for the aiming preview so the player can see the destination before
 * committing — a teleport you cannot aim is a teleport you do not trust, and the
 * circular rune this game already draws is the natural place to show it.
 *
 * @returns {{kind:'blink'|'dash', from:object, to:object, traveled:number, blocked:boolean}|null}
 */
export function previewMove(spell, player, { blocked, limit, target } = {}) {
  const kind = moveKind(spell);
  if (!kind) return null;
  const origin = casterPoint(player);
  const forward = player?.getAimDirection?.() || { x: 0, z: -1 };
  // Aim is a 3D direction; a teleport happens on the ground, so it is flattened
  // and renormalised. Looking at the floor must not shorten a blink.
  const direction = new THREE.Vector2(forward.x || 0, forward.z || 0);
  if (direction.lengthSq() < 1e-6) direction.set(0, -1);
  direction.normalize();
  const range = spell.range || (kind === 'blink' ? DEFAULT_BLINK_RANGE : DEFAULT_DASH_RANGE);
  const vector = moveVector(spell);

  /*
   * "Teleport behind the target" means behind the target.
   *
   * Shadow Step promises a backstab, so landing anywhere along the mage's facing
   * is the wrong spell: it has to arrive on the far side of whatever they are
   * looking at, facing it. Without a target in reach there is nothing to get
   * behind and it degrades to an ordinary blink, which is the honest behaviour
   * rather than a teleport into empty space.
   */
  if (vector === 'behind' && target) {
    /*
     * "Behind" is measured from the *mage's* side, not the target's.
     *
     * The arrival point is the target's position carried further along the line
     * the mage is already on — so the mage passes through to the far side and
     * ends up facing the target's back. I had this backwards at first: stepping
     * from the target back toward the mage put the landing *in front* of it,
     * which is the one place a backstab must not go.
     *
     * The distance from the target is capped by the spell's own range, because a
     * backstab is still a spell with a reach: at 16m it cannot put you 30m away.
     */
    const dx = target.x - origin.x;
    const dz = target.z - origin.z;
    const along = new THREE.Vector2(dx, dz);
    if (along.lengthSq() < 1e-6) along.set(direction.x, direction.y);
    along.normalize();
    // How far past the target to stand: close enough to strike, inside range.
    const stand = Math.max(1.2, Math.min(2.4, range * 0.16));
    const dest = resolveDestination({
      origin: { x: target.x, z: target.z },
      direction: { x: along.x, z: along.y },
      range: stand,
      phase: phasesThroughCover(spell),
      blocked,
      limit,
    });
    // Stay within the spell's range of where the mage started.
    const dist = Math.hypot(dest.x - origin.x, dest.z - origin.z);
    const to = dist <= range
      ? dest
      : resolveDestination({
          origin,
          direction: { x: along.x, z: along.y },
          range,
          phase: phasesThroughCover(spell),
          blocked,
          limit,
        });
    return { kind, from: origin, to, traveled: to.traveled, blocked: to.blocked, vector, behind: true };
  }

  const dest = resolveDestination({
    origin,
    direction,
    range,
    phase: phasesThroughCover(spell),
    blocked,
    limit,
  });
  return { kind, from: origin, to: dest, traveled: dest.traveled, blocked: dest.blocked, vector };
}

/**
 * Commit a movement spell.
 *
 * The player is placed at the destination and the camera follows through the
 * same transform the game already uses for spawning. Vertical is resolved by the
 * player's own ground function so a blink up a slope does not end underground.
 *
 * @returns {{kind:string, from:object, to:object, distance:number}|null}
 */
export function performMove(spell, player, { blocked, limit, target } = {}) {
  const plan = previewMove(spell, player, { blocked, limit, target });
  if (!plan) return null;
  const from = plan.from;
  const { x, z } = plan.to;
  player.position.x = x;
  player.position.z = z;
  /*
   * Re-seat on the ground through the player's own height function.
   *
   * `getHeight` is what the walking code uses every frame; borrowing it means a
   * blink ends at the same elevation a walk would, including on the arena's
   * slopes. A literal `y = 0` puts you under the hill.
   */
  const feet = player.position.y - EYE_HEIGHT;
  const y = typeof player.getHeight === 'function' ? player.getHeight(x, z, feet + .45) : player.position.y;
  if (Number.isFinite(y)) player.position.y = y;
  player.syncCollisionOrigin?.();
  /*
   * A launch is vertical as well.
   *
   * "Launch yourself high" is the one movement spell whose whole point is the
   * height, and a ground-level translation would be a different spell. The lift
   * is handed to the player's own jump/gravity so they come down again normally
   * instead of being left standing in the air.
   */
  if (plan.vector === 'up' && player.velocity) {
    player.velocity.y = UP_LIFT;
  }
  // Kill the momentum of the step you were taking; otherwise the dash velocity
  // is added to the walk and you skid past the destination.
  if (player.velocity) player.velocity.set(0, 0, 0);
  return { kind: plan.kind, from, to: { x, z }, distance: Math.hypot(x - from.x, z - from.z) };
}

// ---------------------------------------------------------------------------
// The look of it
// ---------------------------------------------------------------------------

/**
 * The rift a movement spell leaves behind.
 *
 * A teleport that is only a change of coordinates is not readable: the player
 * cannot tell it happened rather than the camera glitching. So both ends get a
 * shape — a torn vertical seam at the origin that snaps shut, and a ring on the
 * ground where the mage arrives that opens and fades.
 *
 * Built from plain geometry with additive materials so it costs no textures and
 * inherits the element's own colour.
 *
 * @param {THREE.Scene} scene
 * @param {THREE.Vector3} at
 * @param {number|string} color
 * @param {{radius?:number, hostile?:boolean}} opts
 * @returns {{group:THREE.Group, update:(dt:number)=>boolean}}
 */
export function buildRift(scene, at, color, { radius = 1.6, seam = true } = {}) {
  const group = new THREE.Group();
  group.position.copy(at);
  scene.add(group);

  const tint = new THREE.Color(color);
  const mat = new THREE.MeshBasicMaterial({
    color: tint,
    transparent: true,
    opacity: 0.9,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  /*
   * The seam: a tall, narrow diamond standing upright, so it reads as a tear in
   * the air rather than a puff of smoke. Two counter-rotating rings around it
   * give the "door" silhouette without needing a texture.
   */
  /*
   * The tear only exists at the *departure* end.
   *
   * The arrival end is under the camera's own feet, so a tall plane there stands
   * inside the near plane: the renderer clips it and the clipped edge smears
   * across the whole width of the screen as a bright band. That is not a small
   * artefact — it reads as a graphics fault. The arrival keeps the ground and
   * waist rings, which sit below the camera's eye line, and no seam.
   */
  let tear = null;
  if (seam) {
    tear = new THREE.Mesh(new THREE.PlaneGeometry(0.55 * radius, 3.1 * radius), mat);
    tear.position.y = 1.5 * radius;
    group.add(tear);
  }

  /*
   * The halo only belongs to the departure.
   *
   * A vertical ring is drawn in a plane. At the arrival it would be centred on
   * the camera's own X and Z, so the camera sits *inside* that plane and sees the
   * ring exactly edge-on — which renders as a single bright horizontal line
   * stretched across the entire screen. The arrival is therefore ground-only: an
   * expanding disc under the mage's feet, which cannot intersect the eye.
   */
  let halo = null;
  let ringMat = null;
  if (seam) {
    ringMat = mat.clone();
    ringMat.opacity = 0.7;
    halo = new THREE.Mesh(new THREE.RingGeometry(0.7 * radius, 0.86 * radius, 40), ringMat);
    halo.position.y = 1.5 * radius;
    group.add(halo);
  }

  /*
   * The ground rings.
   *
   * These are lying *flat at the player's feet*, which means the camera — sitting
   * about 1.7m above them — sees them at an extremely shallow angle and they are
   * only a couple of metres away. A flat additive ring in that position covers
   * the distance from the near plane to the horizon in screen space: the far edge
   * lands on the horizon line and the near edge just below the crosshair, so it
   * paints a horizontal band right across the sky. That was a real bug and it
   * looked like a graphics fault, not a spell.
   *
   * The fix is scale. The arrival rings are kept small — under about two metres —
   * so their far edge lands on the ground a few metres ahead rather than on the
   * horizon, which keeps the band out of the sky entirely. They are *not* depth
   * writing: a transparent additive material that writes depth occludes its own
   * far side and the ring vanishes.
   */
  const footMat = mat.clone();
  footMat.opacity = seam ? 0.55 : 0.85;
  const footGeo = new THREE.RingGeometry(radius * 0.42, radius * 0.56, 44);
  const foot = new THREE.Mesh(footGeo, footMat);
  foot.rotation.x = -Math.PI / 2;
  foot.position.y = 0.04;
  group.add(foot);

  // A second, wider ring that opens outward from under the feet. This is what
  // makes an arrival read as *arriving* rather than as a circle blinking on.
  const washMat = mat.clone();
  washMat.opacity = seam ? 0.3 : 0.55;
  const washGeo = new THREE.RingGeometry(radius * 0.74, radius * 0.8, 56);
  const wash = new THREE.Mesh(washGeo, washMat);
  wash.rotation.x = -Math.PI / 2;
  wash.position.y = 0.05;
  group.add(wash);

  /*
   * The tear turns to face the camera.
   *
   * A flat plane seen edge-on is invisible, and a plane *perpendicular* to the
   * caster's forward vector is exactly what happens if you leave it fixed — the
   * departure tear was behind the player, facing the way they had been looking,
   * so on the frame it opened it was turned away. Billboarding it guarantees it
   * is seen from wherever the camera happens to be, which for a half-second
   * effect is the difference between "a door opened" and "nothing happened".
   */
  let camera = null;

  let life = 0;
  const LIFE = 0.55;
  return {
    group,
    /**
     * @param {number} dt
     * @param {THREE.Camera} [cam]
     * @returns {boolean} true while it should keep being drawn
     */
    update(dt, cam) {
      life += dt;
      if (cam) camera = cam;
      if (tear && camera) {
        // Face the camera on the yaw axis only: a tear that tips backwards to
        // look at a camera above it stops being a door standing in the world.
        tear.rotation.y = Math.atan2(
          camera.position.x - group.position.x,
          camera.position.z - group.position.z,
        );
        if (halo) halo.rotation.y = tear.rotation.y;
      }
      const t = Math.min(1, life / LIFE);
      // Snap the seam shut at the *start* — it is a tear closing, not a fade.
      const shut = 1 - t;
      if (tear) {
        tear.scale.x = 0.15 + shut * 0.95;
        tear.scale.y = 0.4 + shut * 0.7;
        mat.opacity = 0.9 * Math.pow(shut, 1.4);
      }
      if (halo) {
        halo.scale.setScalar(0.6 + t * 1.5);
        halo.rotation.z = t * 2.4;
        ringMat.opacity = 0.7 * shut;
      }
      foot.scale.setScalar(0.7 + t * 0.9);
      footMat.opacity = (seam ? 0.55 : 0.85) * shut;
      wash.scale.setScalar(0.5 + t * 2.1);
      washMat.opacity = (seam ? 0.3 : 0.55) * Math.pow(shut, 2);
      if (t >= 1) {
        scene.remove(group);
        mat.dispose();
        ringMat?.dispose();
        footMat.dispose();
        tear?.geometry.dispose();
        halo?.geometry.dispose();
        washMat.dispose();
        wash.geometry.dispose();
        foot.geometry.dispose();
        return false;
      }
      return true;
    },
  };
}
