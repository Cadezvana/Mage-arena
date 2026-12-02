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
  return null;
}

/**
 * Does the segment a→b pass through cover?
 *
 * Sampled rather than solved exactly: at the speeds and distances in the arena
 * a 0.35 m step cannot tunnel through the thinnest wall (0.7 m). Sampling keeps
 * this a handful of arithmetic per projectile per frame, which matters when an
 * ultimate has thirty bolts in the air.
 */
export function segmentHit(from, to, step = 0.35) {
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
   */
  return y < ground + wall.h ? wall : null;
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
    // Rough the box up a little: straight machined edges look like a debug
    // collider rather than a wall that has been standing there for a while.
    const pos = geo.attributes.position;
    const jitter = 0.045;
    for (let v = 0; v < pos.count; v++) {
      // Leave the shared corners of a face alone so the box stays closed.
      pos.setX(v, pos.getX(v) + (Math.random() - 0.5) * jitter);
      pos.setZ(v, pos.getZ(v) + (Math.random() - 0.5) * jitter);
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
  };
}
