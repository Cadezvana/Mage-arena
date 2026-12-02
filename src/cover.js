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
   * Positions are chosen to leave the four cardinal lanes clear from the centre
   * to the arena edge, because the player spawns at (0, 9.5) and walks in from
   * the south. A wall inside a spawn point is a bug you only find by playing.
   */
  // ---- inner ring: waist-high slices, offset off the cardinal axes ----
  { x: 8, z: 4.5, w: 6, h: 1.4, d: 0.7, rot: 0.35 },
  { x: -8, z: -4.5, w: 6, h: 1.4, d: 0.7, rot: 0.35 },
  { x: -4.5, z: 8, w: 6, h: 1.4, d: 0.7, rot: Math.PI / 2 + 0.2 },
  { x: 4.5, z: -8, w: 6, h: 1.4, d: 0.7, rot: Math.PI / 2 + 0.2 },

  // ---- four tall pillars at the diagonals: full-height cover ----
  { x: 14, z: 14, w: 1.9, h: 4.6, d: 1.9, rot: 0.5 },
  { x: -14, z: 14, w: 1.9, h: 4.6, d: 1.9, rot: -0.5 },
  { x: 14, z: -14, w: 1.9, h: 4.6, d: 1.9, rot: -0.35 },
  { x: -14, z: -14, w: 1.9, h: 4.6, d: 1.9, rot: 0.35 },

  // ---- outer ring: long low walls, angled away from the spawn lanes ----
  { x: 22, z: 7, w: 9, h: 1.2, d: 0.8, rot: 0.95 },
  { x: -22, z: -7, w: 9, h: 1.2, d: 0.8, rot: 0.95 },
  { x: -7, z: 22, w: 9, h: 1.2, d: 0.8, rot: -0.12 },
  { x: 7, z: -22, w: 9, h: 1.2, d: 0.8, rot: -0.12 },

  // ---- a few stubs: one person can hide behind these, two cannot ----
  { x: 7, z: 16, w: 2.6, h: 2.6, d: 1.1, rot: 0.3 },
  { x: -7, z: -16, w: 2.6, h: 2.6, d: 1.1, rot: 0.3 },
  { x: 17, z: -7, w: 2.6, h: 2.0, d: 1.1, rot: -0.7 },
  { x: -17, z: 7, w: 2.6, h: 2.0, d: 1.1, rot: -0.7 },
];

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
export function blockedAt(x, z, pad = 0) {
  for (const wall of COVER) {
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
export function circleCast(x, z, dx, dz, radius) {
  let best = null;

  const consider = (t, nx, nz, wall) => {
    if (t < 0 || t > 1) return;
    if (!best || t < best.t) best = { t, nx, nz, wall };
  };

  // ---- boxes
  for (const wall of COVER) {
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
export function circleCastAt(x, z, dx, dz, radius, feet, height) {
  const head = feet + height;
  let best = null;
  const consider = (t, nx, nz, wall) => {
    if (t < 0 || t > 1) return;
    if (!best || t < best.t) best = { t, nx, nz, wall };
  };

  for (const wall of COVER) {
    const ground = groundHeight(wall.x, wall.z);
    if (feet >= ground + wall.h) continue; // entirely above the stone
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
    if (feet >= ground + pillar.height) continue;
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
export function depenetrateAt(x, z, radius, feet, height) {
  const head = feet + height;
  const solidBox = (wall) => {
    const ground = groundHeight(wall.x, wall.z);
    return feet < ground + wall.h && head > ground;
  };
  for (const wall of COVER) {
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
    if (feet >= ground + pillar.height) continue;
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
export function depenetrate(x, z, radius) {
  let ca = PILLARS[0];
  for (const wall of COVER) {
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
export function segmentHit(from, to, step = 0.25) {
  const dx = to.x - from.x;
  const dz = to.z - from.z;
  const dist = Math.hypot(dx, dz);
  if (dist < 0.001) return null;
  const steps = Math.max(1, Math.ceil(dist / step));
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const wall = blockedAt(from.x + dx * t, from.z + dz * t);
    if (wall) return { wall, t };
  }
  return null;
}

/** Is a point clear of cover at the given height? Used for spawns and shots. */
export function blockedAtHeight(x, y, z) {
  const wall = blockedAt(x, z);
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

  return {
    group,
    pieces,
    /** Exposed so the player controller and spell system share one truth. */
    blockedAt,
    segmentHit,
    blockedAtHeight,
    circleCast,
    circleCastAt,
    depenetrate,
    depenetrateAt,
    /** The pillar colliders, for anything that needs to draw or debug them. */
    pillars: PILLARS,
  };
}
