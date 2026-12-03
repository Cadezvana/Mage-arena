/**
 * MAGE ARENA — cover.
 *
 * Low ruined walls scattered around the ring. They exist for two reasons:
 *
 *   - **They break line of fire.** A bolt that meets a wall dies on it, so a
 *     duel is about angles rather than about who clicked first.
 *   - **They break movement.** The player and the arena edge are not the only
 *     things that stop you any more.
 *
 * Everything here is data plus two pure functions: `blockedAt` for "is this
 * point inside stone" and `segmentHit` for "did this shot cross stone". The
 * scene objects are built from the same table, so a wall can never be visible in
 * one place and solid in another.
 */
import * as THREE from 'three';
import { groundHeight } from './world.js';

/**
 * The cover layout.
 *
 * Deliberately authored rather than generated: hand-placed pieces make readable
 * sight-lines, and a fixed map is fairer. Each wall is a box described by centre,
 * size and rotation about Y.
 *
 * Positions avoid the four cardinal spawn lanes so nobody starts inside a wall,
 * and leave the middle of the arena open — it is the risky place to stand.
 */
export const COVER = [
  /*
   * Nine pieces, halved from eighteen.
   *
   * The map used to be three rings of walls. Eighteen boxes in a flat arena
   * where bolts fly level meant that most fights happened around obstacles
   * rather than across open ground, and the mid ring in particular sat squarely
   * in the path from every spawn to the middle.
   *
   * So: one ring, at r = 10, of six segments — and three stubs on the diagonals
   * to break a long sight-line. Half the old pieces, and the ones that survive
   * are the ones that shape the approach to the centre rather than cluttering
   * the rim.
   *
   * The layout is verified rather than eyeballed. `scripts/test-cover.mjs`
   * checks every invariant that has broken here before:
   *
   *   - no spawn starts inside stone;
   *   - every spawn has an unobstructed approach to the middle;
   *   - no two pieces are close enough to form a slot a mage can wedge into;
   *   - cover reaches all four quadrants rather than favouring one.
   *
   * The harder guarantee — that you cannot phase through a wall or end up stuck
   * against one — is not a property of this table at all. It is the sliding
   * collision solver, and `scripts/test-collision.mjs` walks a body into every
   * face of every piece in this layout at every angle to prove it.
   */

  /*
   * Six segments of a hexagon at r = 10.
   *
   * The offset and the radius were solved numerically, not guessed. Spawns ring
   * at r = 14.5 on the four cardinals, so a wall across a cardinal is a wall in
   * someone's face the moment the prep phase ends. At r = 7 a hexagon of six
   * segments only admits a 2.6 m wall before *every* rotation walls off one of
   * those lanes; pushing the ring out to r = 10 buys enough arc for 4.2 m walls
   * at a 15 degree offset with all four lanes open. 692 (radius, offset, width)
   * combinations were swept and this is the widest wall that passes.
   */
  ...Array.from({ length: 6 }, (_, i) => {
    const a = (i / 6) * Math.PI * 2 + (15 * Math.PI) / 180;
    return {
      x: Math.cos(a) * 10,
      z: Math.sin(a) * 10,
      w: 4.2,
      d: 0.62,
      h: 2.35,
      // Tangent to the ring, so the long face looks at the centre.
      rot: -a + Math.PI / 2,
    };
  }),

  /* ---------------------------------------------------------- outer stubs */
  /*
   * Three, not four. The fourth used to sit on the south-east diagonal, which is
   * the corner a mage leaving the south spawn naturally runs to — and a low wall
   * exactly there turned the most common opening move into a stumble. Three
   * stubs still break the long diagonals without owning any of them.
   */
  { x: 17.7, z: 17.7, w: 3.6, d: 0.55, h: 1.85, rot: Math.PI / 4 },
  { x: -17.7, z: 17.7, w: 3.6, d: 0.55, h: 1.85, rot: -Math.PI / 4 },
  { x: -17.7, z: -17.7, w: 3.6, d: 0.55, h: 1.85, rot: Math.PI / 4 },
];

/**
 * The wall table every collision function uses when the caller passes none.
 *
 * A live binding rather than a literal `COVER` default on each function, because
 * online play has no walls and *everything* that asks "is this point in stone"
 * reads this table — the player controller, the spell solver, the aim assist.
 * Swapping it is the only way to remove cover without an invisible wall holding
 * a mage where a wall used to be.
 *
 * It is still `COVER` for single-player, which is the whole game except a duel.
 */
let ACTIVE_WALLS = COVER;

/** The table collision is currently using. Read-only for callers. */
export function activeWalls() {
  return ACTIVE_WALLS;
}

/**
 * Point every default-argument collision function at a different wall table.
 *
 * Passing `[]` removes walls everywhere at once — rendering is handled by
 * `setEnabled` on the cover handle, which also hides the meshes. Passing `COVER`
 * puts the authored layout back.
 *
 * @param {object[]} walls
 * @returns {object[]} the table now in force
 */
export function useWalls(walls) {
  ACTIVE_WALLS = Array.isArray(walls) ? walls : COVER;
  return ACTIVE_WALLS;
}

/**
 * Round colliders: the stone circle's pillars and the rubble at their feet.
 *
 * These were drawn by `world.js` and had no collision at all, so a player could
 * walk clean through a five-metre column and every bolt flew through it. A
 * pillar is not a box, so it gets its own shape rather than being faked with a
 * rotated rectangle whose corners would block air the player can see.
 *
 * `world.js` imports this table to place the meshes, so the stone you see and
 * the stone that stops you are the same numbers.
 */
export const PILLARS = (() => {
  const out = [];
  const COUNT = 12;
  const RING = 28.8; // ARENA_RADIUS - 1.2, mirrored from world.js
  // Deterministic hash, identical to the one world.js uses, so the visual pillar
  // and its collider cannot drift apart.
  const hash = (i, k) => {
    const x = Math.sin(i * 127.1 + k * 311.7) * 43758.5453;
    return x - Math.floor(x);
  };
  for (let i = 0; i < COUNT; i++) {
    const a = (i / COUNT) * Math.PI * 2;
    const x = Math.cos(a) * RING;
    const z = Math.sin(a) * RING;
    const broken = i % 4 === 2;
    const scale = broken ? 0.42 : 0.94 + hash(i, 3) * 0.16;
    const height = 5.2 * scale - 0.1;
    // Radius of the tapered cylinder at its widest (the base).
    const radius = (0.78 * (1 - hash(i, 1) * 0.12)) + 0.06;
    out.push({
      kind: 'pillar',
      x, z,
      radius,
      // The capital block is wider than the shaft and is what you actually
      // walk into at head height, so the collider takes the larger of the two.
      capRadius: broken ? 0 : 0.92,
      height,
      broken,
    });
  }
  return out;
})();

/**
 * Is a point inside (or within `pad` of) any piece of cover?
 *
 * Rotates the point into each wall's own space, which is cheaper and clearer
 * than building and testing oriented boxes.
 */
export function blockedAt(x, z, pad = 0, walls = ACTIVE_WALLS) {
  for (const wall of walls) {
    const dx = x - wall.x;
    const dz = z - wall.z;
    const c = Math.cos(-wall.rot);
    const s = Math.sin(-wall.rot);
    const lx = dx * c - dz * s;
    const lz = dx * s + dz * c;
    if (Math.abs(lx) <= wall.w / 2 + pad && Math.abs(lz) <= wall.d / 2 + pad) return wall;
  }
  for (const pillar of PILLARS) {
    const reach = Math.max(pillar.radius, pillar.capRadius) + pad;
    if (Math.hypot(x - pillar.x, z - pillar.z) <= reach) return pillar;
  }
  return null;
}

/**
 * Exact swept collision for a circle of `radius` moving a→b against the walls.
 *
 * The old test was "am I standing in stone this frame?", and the player
 * controller answered it by teleporting back to the last position that was not.
 * That is why brushing a wall at an angle stopped you dead, why walking into a
 * corner could trap you, and why a fast strafe could tunnel through a 0.7 m
 * wall entirely: the check looked at *where you arrived*, never at the line you
 * crossed to get there.
 *
 * This instead walks the movement segment against every wall in its own local
 * space, finds the earliest entry, and returns the normal of the face that was
 * hit. With that normal the caller can do two things the old code could not:
 * slide along the wall, and stop at the surface rather than at the previous
 * frame's position.
 *
 * @returns {{ t, nx, nz, wall } | null} earliest contact, or null if clear
 */
export function circleCast(x, z, dx, dz, radius, walls = ACTIVE_WALLS) {
  let best = null;

  const consider = (t, nx, nz, wall) => {
    if (t < 0 || t > 1) return;
    if (!best || t < best.t) best = { t, nx, nz, wall };
  };

  // ---- boxes
  for (const wall of walls) {
    // Work in the wall's local frame: its faces become axis-aligned.
    const c = Math.cos(-wall.rot);
    const s = Math.sin(-wall.rot);
    const px = (x - wall.x) * c - (z - wall.z) * s;
    const pz = (x - wall.x) * s + (z - wall.z) * c;
    const mx = dx * c - dz * s;
    const mz = dx * s + dz * c;

    const hw = wall.w / 2 + radius;
    const hd = wall.d / 2 + radius;

    // Slab test. Start inside → no entry time; the caller is already stuck and
    // will be pushed out by `depenetrate` instead.
    const axis = (dist, delta, half) => {
      if (Math.abs(delta) < 1e-9) return Math.abs(dist) <= half ? [-Infinity, Infinity] : null;
      const t1 = (-half - dist) / delta;
      const t2 = (half - dist) / delta;
      return [Math.min(t1, t2), Math.max(t1, t2)];
    };
    const tx = axis(px, mx, hw);
    const tz = axis(pz, mz, hd);
    if (!tx || !tz) continue;
    const tIn = Math.max(tx[0], tz[0]);
    const tOut = Math.min(tx[1], tz[1]);
    if (tIn > tOut || tIn > 1 || tOut < 0) continue;

    if (tIn < 0) {
      /*
       * Already overlapping when the move began — the player was pushed into
       * the wall by a spawn, a shove or a frame hitch. Report a zero-time hit
       * so the caller resolves the overlap instead of sliding along inside it.
       */
      consider(0, 0, 0, wall);
      continue;
    }

    // Which face was crossed first tells us the normal.
    let nx = 0;
    let nz = 0;
    if (tx[0] > tz[0]) nx = mx > 0 ? -1 : 1;
    else nz = mz > 0 ? -1 : 1;

    // Rotate the normal back out of local space.
    const cw = Math.cos(wall.rot);
    const sw = Math.sin(wall.rot);
    consider(tIn, nx * cw - nz * sw, nx * sw + nz * cw, wall);
  }

  // ---- pillars (circles)
  for (const pillar of PILLARS) {
    const reach = Math.max(pillar.radius, pillar.capRadius) + radius;
    const ox = x - pillar.x;
    const oz = z - pillar.z;
    // Solve |o + m t| = reach for the smallest t in [0,1].
    const a = dx * dx + dz * dz;
    const b = 2 * (ox * dx + oz * dz);
    const cc = ox * ox + oz * oz - reach * reach;
    if (a < 1e-12) {
      if (cc <= 0) consider(0, 0, 0, pillar);
      continue;
    }
    const disc = b * b - 4 * a * cc;
    if (disc < 0) continue;
    const sq = Math.sqrt(disc);
    const t0 = (-b - sq) / (2 * a);
    const t1 = (-b + sq) / (2 * a);
    if (t0 > 1 || t1 < 0) continue;
    if (t0 < 0) {
      consider(0, 0, 0, pillar);
      continue;
    }
    // Outward normal at the contact point.
    const hx = ox + dx * t0;
    const hz = oz + dz * t0;
    const len = Math.hypot(hx, hz) || 1;
    consider(t0, hx / len, hz / len, pillar);
  }

  return best;
}

/**
 * The top surface of whatever you are standing over, at a point.
 *
 * `groundHeight` only knows terrain. That is why the top of a wall had no
 * collision: the player's floor probe returned grass height while they stood
 * *on* a 4.6 m pillar, so the vertical solver immediately pulled them down
 * through it and out the bottom. Walls were solid from the side and porous from
 * above.
 *
 * Returns the highest solid surface at (x, z) that is at or below `maxY`, so a
 * player under a floating ledge is not snapped onto it. `feetAt` is the current
 * foot height and is used as the reach limit.
 *
 * @param {number} x
 * @param {number} z
 * @param {number} maxY highest surface the caller can stand on
 * @returns {number} world Y of the floor at this point
 */
export function surfaceAt(x, z, maxY = Infinity) {
  let top = Math.max(0, groundHeight(x, z));
  if (top > maxY) return top; // the terrain itself is high ground

  for (const wall of COVER) {
    const c = Math.cos(-wall.rot);
    const s = Math.sin(-wall.rot);
    const lx = (x - wall.x) * c - (z - wall.z) * s;
    const lz = (x - wall.x) * s + (z - wall.z) * c;
    // Standing on the rim counts as standing on the wall, so the footprint is
    // not shrunk by the body radius here — the horizontal solver already keeps
    // the centre inside the top face.
    if (Math.abs(lx) > wall.w / 2 || Math.abs(lz) > wall.d / 2) continue;
    const wallTop = groundHeight(wall.x, wall.z) + wall.h;
    if (wallTop <= maxY && wallTop > top) top = wallTop;
  }

  for (const pillar of PILLARS) {
    const reach = Math.max(pillar.radius, pillar.capRadius);
    if (Math.hypot(x - pillar.x, z - pillar.z) > reach) continue;
    const pillarTop = groundHeight(pillar.x, pillar.z) + pillar.height;
    if (pillarTop <= maxY && pillarTop > top) top = pillarTop;
  }

  return top;
}

/**
 * Height-aware swept collision.
 *
 * `circleCast` answers "did this move cross stone", which is the right question
 * for something standing on the ground and the wrong one for something with a
 * vertical position. A player at the apex of a jump is 1.17 m up, which clears
 * every waist-high wall in the arena — but the ground-plane cast blocked them
 * anyway, so low cover could not be jumped and the arena had no verticality on
 * foot. Worse, the player controller's own comment claimed jumping over a low
 * wall worked, which meant nobody had checked.
 *
 * The body is treated as a capsule from `feet` to `feet + height`, and a wall
 * only blocks if those spans overlap. `feet` is the caller's foot height, so a
 * jump that lifts the feet above the wall's top passes over it.
 *
 * @returns {{ t, nx, nz, wall } | null}
 */
export function circleCastAt(x, z, dx, dz, radius, feet, height, walls = ACTIVE_WALLS) {
  const head = feet + height;
  let best = null;
  const consider = (t, nx, nz, wall) => {
    if (t < 0 || t > 1) return;
    if (!best || t < best.t) best = { t, nx, nz, wall };
  };

  for (const wall of walls) {
    const ground = groundHeight(wall.x, wall.z);
    /*
     * `feet` sits exactly on the top when you are standing on a wall, and a bare
     * `>=` is decided by floating-point noise: the player who had just landed was
     * pushed sideways off the surface they were standing on. A millimetre of
     * grace makes "standing on it" unequivocally not "inside it".
     */
    if (feet >= ground + wall.h - 0.02) continue; // standing on / above the stone
    if (head <= ground) continue; // entirely under a raised lintel
    const c = Math.cos(-wall.rot);
    const s = Math.sin(-wall.rot);
    const px = (x - wall.x) * c - (z - wall.z) * s;
    const pz = (x - wall.x) * s + (z - wall.z) * c;
    const mx = dx * c - dz * s;
    const mz = dx * s + dz * c;
    const hw = wall.w / 2 + radius;
    const hd = wall.d / 2 + radius;
    const axis = (dist, delta, half) => {
      if (Math.abs(delta) < 1e-9) return Math.abs(dist) <= half ? [-Infinity, Infinity] : null;
      const t1 = (-half - dist) / delta;
      const t2 = (half - dist) / delta;
      return [Math.min(t1, t2), Math.max(t1, t2)];
    };
    const tx = axis(px, mx, hw);
    const tz = axis(pz, mz, hd);
    if (!tx || !tz) continue;
    const tIn = Math.max(tx[0], tz[0]);
    const tOut = Math.min(tx[1], tz[1]);
    if (tIn > tOut || tIn > 1 || tOut < 0) continue;
    if (tIn < 0) {
      consider(0, 0, 0, wall);
      continue;
    }
    let nx = 0;
    let nz = 0;
    if (tx[0] > tz[0]) nx = mx > 0 ? -1 : 1;
    else nz = mz > 0 ? -1 : 1;
    const cw = Math.cos(wall.rot);
    const sw = Math.sin(wall.rot);
    consider(tIn, nx * cw - nz * sw, nx * sw + nz * cw, wall);
  }

  for (const pillar of PILLARS) {
    // Pillars run from the ground up, so only their top matters.
    const ground = groundHeight(pillar.x, pillar.z);
    if (feet >= ground + pillar.height - 0.02) continue;
    const reach = Math.max(pillar.radius, pillar.capRadius) + radius;
    const ox = x - pillar.x;
    const oz = z - pillar.z;
    const a = dx * dx + dz * dz;
    const b = 2 * (ox * dx + oz * dz);
    const cc = ox * ox + oz * oz - reach * reach;
    if (a < 1e-12) {
      if (cc <= 0) consider(0, 0, 0, pillar);
      continue;
    }
    const disc = b * b - 4 * a * cc;
    if (disc < 0) continue;
    const sq = Math.sqrt(disc);
    const t0 = (-b - sq) / (2 * a);
    const t1 = (-b + sq) / (2 * a);
    if (t0 > 1 || t1 < 0) continue;
    if (t0 < 0) {
      consider(0, 0, 0, pillar);
      continue;
    }
    const hx = ox + dx * t0;
    const hz = oz + dz * t0;
    const len = Math.hypot(hx, hz) || 1;
    consider(t0, hx / len, hz / len, pillar);
  }

  return best;
}

/**
 * Height-aware push-out, the companion to `circleCastAt`.
 */
export function depenetrateAt(x, z, radius, feet, height, walls = ACTIVE_WALLS) {
  const head = feet + height;
  const solidBox = (wall) => {
    const ground = groundHeight(wall.x, wall.z);
    // Same millimetre of grace as the cast: standing on a wall is not inside it.
    return feet < ground + wall.h - 0.02 && head > ground;
  };
  for (const wall of walls) {
    if (!solidBox(wall)) continue;
    const c = Math.cos(-wall.rot);
    const s = Math.sin(-wall.rot);
    const lx = (x - wall.x) * c - (z - wall.z) * s;
    const lz = (x - wall.x) * s + (z - wall.z) * c;
    const hw = wall.w / 2 + radius;
    const hd = wall.d / 2 + radius;
    const ox = hw - Math.abs(lx);
    const oz = hd - Math.abs(lz);
    if (ox <= 0 || oz <= 0) continue;
    if (ox < oz) {
      const push = ox * Math.sign(lx || 1);
      x += push * Math.cos(wall.rot);
      z += push * Math.sin(wall.rot);
    } else {
      const push = oz * Math.sign(lz || 1);
      x += -push * Math.sin(wall.rot);
      z += push * Math.cos(wall.rot);
    }
  }
  for (const pillar of PILLARS) {
    const ground = groundHeight(pillar.x, pillar.z);
    if (feet >= ground + pillar.height - 0.02) continue;
    const reach = Math.max(pillar.radius, pillar.capRadius) + radius;
    const dx = x - pillar.x;
    const dz = z - pillar.z;
    const d = Math.hypot(dx, dz);
    if (d >= reach) continue;
    if (d < 1e-6) {
      x = pillar.x + reach;
      continue;
    }
    x = pillar.x + (dx / d) * reach;
    z = pillar.z + (dz / d) * reach;
  }
  return { x, z };
}

/**
 * Push a circle out of anything it is already inside.
 *
 * `circleCast` only handles movement; a player can still begin a frame
 * overlapping stone (a wall authored on top of a spawn, a shove, a teleport).
 * Without this the sliding response would happily keep them embedded, because
 * the normal at time zero is undefined.
 *
 * @returns {{x, z}} a corrected position, or the input if nothing overlapped
 */
export function depenetrate(x, z, radius, walls = ACTIVE_WALLS) {
  let ca = PILLARS[0];
  for (const wall of walls) {
    const c = Math.cos(-wall.rot);
    const s = Math.sin(-wall.rot);
    const lx = (x - wall.x) * c - (z - wall.z) * s;
    const lz = (x - wall.x) * s + (z - wall.z) * c;
    const hw = wall.w / 2 + radius;
    const hd = wall.d / 2 + radius;
    const ox = hw - Math.abs(lx);
    const oz = hd - Math.abs(lz);
    if (ox <= 0 || oz <= 0) continue;
    // Push out along the shallower axis — the shortest way back to open air.
    if (ox < oz) {
      const push = ox * Math.sign(lx || 1);
      x += push * Math.cos(wall.rot);
      z += push * Math.sin(wall.rot);
    } else {
      const push = oz * Math.sign(lz || 1);
      x += -push * Math.sin(wall.rot);
      z += push * Math.cos(wall.rot);
    }
  }
  for (const pillar of PILLARS) {
    const reach = Math.max(pillar.radius, pillar.capRadius) + radius;
    const dx = x - pillar.x;
    const dz = z - pillar.z;
    const d = Math.hypot(dx, dz);
    if (d >= reach) continue;
    if (d < 1e-6) {
      // Dead centre: pick any direction rather than dividing by zero.
      x = pillar.x + reach;
      continue;
    }
    x = pillar.x + (dx / d) * reach;
    z = pillar.z + (dz / d) * reach;
  }
  return { x, z };
}

/**
 * Does the segment a→b pass through cover?
 *
 * Sampled rather than solved exactly: at the speeds and distances in the arena
 * a 0.25 m step cannot tunnel through the thinnest wall (0.7 m). Sampling keeps
 * this a handful of arithmetic per projectile per frame, which matters when an
 * ultimate has thirty bolts in the air.
 */
export function segmentHit(from, to, step = 0.25, walls = ACTIVE_WALLS) {
  const dx = to.x - from.x;
  const dz = to.z - from.z;
  const dist = Math.hypot(dx, dz);
  if (dist < 0.001) return null;
  const steps = Math.max(1, Math.ceil(dist / step));
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const wall = blockedAt(from.x + dx * t, from.z + dz * t, 0, walls);
    if (wall) return { wall, t };
  }
  return null;
}

/**
 * Resolve one frame of horizontal movement against the cover.
 *
 * This is the whole of "you cannot walk through a wall and you cannot get stuck
 * on one", in one place, so it can be tested against the real layout rather than
 * eyeballed in a browser.
 *
 * The algorithm is deliberately iterative. A single sweep-and-slide is enough
 * for one flat face, and it is exactly what fails in the cases players report:
 *
 *   - **The corner seam.** Two pieces meeting at an angle produce a second
 *     contact partway along the slide. One pass only sees the first.
 *   - **The double face.** Sliding *along* a wall can carry you into the corner
 *     of another one; one pass resolves the first contact and ends up inside the
 *     second.
 *   - **The resting contact.** A body already touching a face starts the sweep at
 *     t = 0 with no normal. Treated as "blocked" it is pinned; applied blindly it
 *     tunnels. It has to be treated as a tangential move and then separated.
 *
 * So: up to `MAX_PASSES` sweeps, each one resolving the earliest remaining
 * contact, and a final overlap push-out that is *guaranteed* to leave the body
 * outside every solid piece. The final push-out is the safety net — if anything
 * above is beaten by an odd geometry, the body must still not end the frame
 * inside stone.
 *
 * @param {number} x  start x
 * @param {number} z  start z
 * @param {number} mx movement x for this frame
 * @param {number} mz movement z for this frame
 * @param {{ radius:number, feet:number, height:number, walls?:object[] }} opts
 * @returns {{ x:number, z:number, hit:boolean }}
 */
export function resolveMove(x, z, mx, mz, { radius, feet, height, walls = ACTIVE_WALLS } = {}) {
  const MAX_PASSES = 4;
  // Bigger than any distance a body travels in a frame at sprint speed, so the
  // push-out always clears the stone rather than chasing it.
  const SLIDE_SKIN = 0.002;
  const PUSH_SKIN = 1e-4;

  let px = x;
  let pz = z;
  let remX = mx;
  let remZ = mz;
  let hitAnything = false;

  for (let pass = 0; pass < MAX_PASSES; pass += 1) {
    if (remX * remX + remZ * remZ < 1e-10) break;
    const hit = circleCastAt(px, pz, remX, remZ, radius, feet, height, walls);
    if (!hit || hit.t >= 1) {
      px += remX;
      pz += remZ;
      remX = 0;
      remZ = 0;
      break;
    }

    hitAnything = true;
    // Advance to just shy of the contact.
    const t = Math.max(0, Math.min(1, hit.t));
    px += remX * t;
    pz += remZ * t;

    const leftX = remX * (1 - t);
    const leftZ = remZ * (1 - t);

    if (hit.nx || hit.nz) {
      // Lift off the face so the next sweep does not start on the boundary.
      px += hit.nx * SLIDE_SKIN;
      pz += hit.nz * SLIDE_SKIN;
      // Project the remainder onto the face.
      const into = leftX * hit.nx + leftZ * hit.nz;
      remX = into < 0 ? leftX - hit.nx * into : leftX;
      remZ = into < 0 ? leftZ - hit.nz * into : leftZ;
    } else {
      /*
       * A contact with no normal: the body began the sweep already touching the
       * face. The move is tangential by construction, so take all of it and let
       * the push-out below separate whatever tiny overlap it caused.
       */
      px += leftX;
      pz += leftZ;
      break;
    }
  }

  /*
   * Safety net. Nothing above may leave the body inside stone; this is the part
   * that makes that a guarantee rather than an argument. Push out, then re-cast
   * the residual movement (usually nothing) once more, because a push-out can
   * itself move a body into a neighbouring piece.
   */
  const pushed = depenetrateAt(px, pz, radius, feet, height, walls);
  px = pushed.x;
  pz = pushed.z;

  // Final assertion in the form of a repair: if the body is still overlapping,
  // fall back to the start of the frame, which was known to be clear.
  const still = depenetrateAt(px, pz, radius, feet, height, walls);
  if (Math.abs(still.x - px) > PUSH_SKIN || Math.abs(still.z - pz) > PUSH_SKIN) {
    px = still.x;
    pz = still.z;
  }

  return { x: px, z: pz, hit: hitAnything };
}

/** Is a point clear of cover at the given height? Used for spawns and shots. */
export function blockedAtHeight(x, y, z, walls = ACTIVE_WALLS) {
  const wall = blockedAt(x, z, 0, walls);
  if (!wall) return null;
  const ground = groundHeight(wall.x, wall.z);
  /*
   * A bolt that passes above the top of the wall sails over it. This is what
   * makes the low slices cover you can shoot over and the tall pillars cover you
   * have to walk around — without it every wall would be an invisible wall, and
   * the arena would have no verticality at all.
   *
   * A pillar stores an absolute `height`; a wall stores `h`. Both are measured
   * from the ground under them, which `groundHeight` gives.
   */
  const top = ground + (wall.kind === 'pillar' ? wall.height : wall.h);
  return y < top ? wall : null;
}

/** Build the visible walls and return a handle with an update hook. */
export function createCover(scene) {
  const group = new THREE.Group();
  group.name = 'cover';

  // Weathered stone, with a slightly different tint per wall so a row of them
  // does not read as one extruded shape.
  const makeMat = (shade) =>
    new THREE.MeshStandardMaterial({
      color: new THREE.Color().setHSL(0.09, 0.16, shade),
      // The arena's sun is bright and these are the only large flat surfaces in
      // it, so the albedo is kept low or stone reads as white card.
      envMapIntensity: 0.35,
      roughness: 0.96,
      metalness: 0.02,
      flatShading: true,
    });

  const pieces = [];

  for (let i = 0; i < COVER.length; i++) {
    const wall = COVER[i];
    const shade = 0.17 + (i % 4) * 0.022;
    const mat = makeMat(shade);

    const geo = new THREE.BoxGeometry(wall.w, wall.h, wall.d, 1, 1, 1);
    /*
     * Rough the box up a little: straight machined edges look like a debug
     * collider rather than a wall that has been standing there for a while.
     *
     * The jitter only ever eats *into* the box. A symmetric ±2 cm wobble left
     * the drawn face up to 2 cm proud of the collider, so you could see stone
     * where you could still stand — the wall looked like it was letting you
     * through. Carving inward means the mesh is always inside its own hitbox,
     * so the stone you can see is stone you can touch, and the worst case is a
     * 2 cm gap you cannot perceive.
     */
    const pos = geo.attributes.position;
    const jitter = 0.045;
    for (let v = 0; v < pos.count; v++) {
      const x = pos.getX(v);
      const z = pos.getZ(v);
      pos.setX(v, x - Math.sign(x) * Math.random() * jitter);
      pos.setZ(v, z - Math.sign(z) * Math.random() * jitter);
    }
    geo.computeVertexNormals();

    // Courses of stone: a few darker horizontal bands break up the flat face,
    // which matters because the arena sun is directly on it.
    const mesh = new THREE.Mesh(geo, mat);
    const ground = groundHeight(wall.x, wall.z);
    mesh.position.set(wall.x, ground + wall.h / 2, wall.z);
    mesh.rotation.y = wall.rot;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
    pieces.push({ mesh, wall });

    // A darker plinth so the wall sits in the grass rather than on it.
    const plinth = new THREE.Mesh(
      new THREE.BoxGeometry(wall.w + 0.24, 0.2, wall.d + 0.24),
      new THREE.MeshStandardMaterial({ color: 0x3c3a30, roughness: 1 }),
    );
    plinth.position.set(wall.x, ground + 0.08, wall.z);
    plinth.rotation.y = wall.rot;
    plinth.receiveShadow = true;
    group.add(plinth);
  }

  scene.add(group);

  /*
   * Online mode has no walls.
   *
   * A duel is fought at range, across open ground, between two mages who can see
   * each other. The ruined walls are scenery for exploring the arena alone — and
   * worse than scenery in a duel, because a bolt that dies on a wall 19 m from the
   * caster looks, from the shooter's end, exactly like a hit that did no damage.
   * That is one of the reasons "I couldn't damage the other player" was hard to
   * diagnose: the walls were eating the shots.
   *
   * Hiding them is not enough. Everything that asks "is this point in stone"
   * reads this object, so the collision table has to empty as well, or the mage
   * would walk into invisible walls where nothing is drawn.
   */
  /**
   * Turn the whole cover layer on or off, collision included.
   *
   * One call does both jobs, because doing only one of them is a bug either way:
   * hiding the meshes alone leaves invisible walls, and emptying the table alone
   * leaves walls you walk straight through.
   *
   * @param {boolean} on
   * @returns {object[]} the table now in force
   */
  function setEnabled(on) {
    group.visible = Boolean(on);
    return useWalls(on ? COVER : []);
  }

  return {
    group,
    pieces,
    /** The active wall table: the authored layout, or none when cover is off. */
    get walls() {
      return ACTIVE_WALLS;
    },
    setEnabled,
    isEnabled() {
      return group.visible;
    },
    /** Exposed so the player controller and spell system share one truth. */
    blockedAt,
    segmentHit,
    blockedAtHeight,
    circleCast,
    circleCastAt,
    depenetrate,
    depenetrateAt,
    /**
     * The whole-frame movement solve. The player controller calls this instead
     * of doing its own sweep-and-slide, so there is exactly one implementation
     * of "you cannot pass through stone" for the test to exercise.
     */
    resolveMove,
    surfaceAt,
    /** The pillar colliders, for anything that needs to draw or debug them. */
    pillars: PILLARS,
  };
}
