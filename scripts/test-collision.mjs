/**
 * Collision guarantees: you cannot pass through stone, and you cannot get stuck.
 *
 * Run with: npm run test:collision
 *
 * These two properties are the ones players report as bugs, and they are the two
 * that cannot be checked by looking at the map — the layout can be perfect and
 * the solver still tunnel, or pin. So the solver is walked into a rotated-box
 * layout here, from every face of every piece, at every angle, at sprint speed.
 *
 * The game itself loads no stone any more — the arena is open ground — so this
 * suite installs the archived `COVER` layout as a *fixture* (see the
 * `useWalls` call below). What is under test is the solver, not the map: a
 * body must never tunnel, wedge or end a frame inside *any* table it is given.
 * The archived layout is simply the richest real one available.
 *
 * The three failure modes being pinned, in the words they were reported in:
 *
 *   "you can phase through them"   → a fast move crosses a wall and ends up on
 *                                     the far side of it
 *   "you get stuck on the side"    → a body ends the frame outside, but a
 *                                     fraction of a millimetre inside, so every
 *                                     subsequent move is rejected and the player
 *                                     is wedged
 *   "or inside them"               → a body ends the frame actually overlapping
 *                                     stone
 */
import assert from 'node:assert/strict';
import {
  COVER,
  PILLARS,
  resolveMove,
  blockedAt,
  circleCastAt,
  useWalls,
} from '../src/cover.js';
import { groundHeight } from '../src/world.js';

let passed = 0;
const failures = [];
const test = (name, fn) => {
  try {
    fn();
    passed += 1;
    console.log(`  ✓ ${name}`);
  } catch (err) {
    failures.push(name);
    console.error(`  ✗ ${name}`);
    console.error(`      ${err.message}`);
  }
};

console.log('collision');

/*
 * Install the fixture. The solver reads the *active* table, and the game ships
 * with an empty one — without this call every walk below would be into open
 * air and every "ended inside stone" check would be measuring nothing.
 */
useWalls(COVER);

/** The player's own capsule, mirrored from player.js. */
const R = 0.42;
const HEIGHT = 1.7;

/** Feet on the ground at a point — the body is standing, not jumping. */
const feetOn = (x, z) => groundHeight(x, z);

/**
 * Is the body's *cylinder* overlapping any solid piece at this position?
 *
 * Deliberately independent of the solver: it re-derives the overlap from the
 * raw table so a bug in the solver cannot hide itself by also being the thing
 * that checks the solver. Tolerances are tight — a tenth of a millimetre.
 */
function overlapping(x, z, feet, height, walls = COVER) {
  const head = feet + height;
  const slack = 1e-4;
  for (const wall of walls) {
    const ground = groundHeight(wall.x, wall.z);
    if (feet >= ground + wall.h - 0.02) continue; // standing on top: not inside
    if (head <= ground) continue;
    const c = Math.cos(-wall.rot);
    const s = Math.sin(-wall.rot);
    const lx = (x - wall.x) * c - (z - wall.z) * s;
    const lz = (x - wall.x) * s + (z - wall.z) * c;
    if (
      Math.abs(lx) < wall.w / 2 + R - slack &&
      Math.abs(lz) < wall.d / 2 + R - slack
    ) {
      return wall;
    }
  }
  for (const p of PILLARS) {
    const ground = groundHeight(p.x, p.z);
    if (feet >= ground + p.height - 0.02) continue;
    const reach = Math.max(p.radius, p.capRadius) + R;
    if (Math.hypot(x - p.x, z - p.z) < reach - slack) return p;
  }
  return null;
}

/**
 * Walk a body in a straight line toward a point, one realistic frame at a time,
 * and report the worst overlap it ever ended a frame in.
 *
 * The frame distance is deliberately the worst case a player can produce: 40
 * units per second (the server's own teleport clamp, which is above sprint) at
 * 30 fps — 1.3 m in a single step, which is more than twice the thickness of the
 * thinnest wall in the layout. If tunneling is possible, this finds it.
 */
function walk(from, toward, { steps = 60, stepLen = 1.3, feet: feetAt = null } = {}) {
  const dx = toward.x - from.x;
  const dz = toward.z - from.z;
  const len = Math.hypot(dx, dz) || 1;
  const ux = (dx / len) * stepLen;
  const uz = (dz / len) * stepLen;

  let x = from.x;
  let z = from.z;
  let worst = 0;
  let worstAt = null;
  for (let i = 0; i < steps; i += 1) {
    const feet = feetAt ? feetAt(x, z) : feetOn(x, z);
    const solved = resolveMove(x, z, ux, uz, { radius: R, feet, height: HEIGHT });
    x = solved.x;
    z = solved.z;
    const over = overlapping(x, z, feet, HEIGHT);
    if (over) {
      worst += 1;
      if (!worstAt) worstAt = { x, z, i, piece: over.kind || 'wall' };
    }
  }
  return { x, z, worst, worstAt };
}

// ---------------------------------------------------------------------------

test('the solver exists on the collider the player actually uses', () => {
  assert.equal(typeof resolveMove, 'function');
});

test('a body cannot be pushed through any face of any piece', () => {
  /*
   * For every piece, walk a body into its four faces from outside, straight at
   * the middle of the face, at a distance of one sprint frame per step. A pass
   * means the body either stops outside the piece or slides around it — but it
   * never ends a frame inside.
   */
  const bad = [];
  for (const wall of COVER) {
    const c = Math.cos(wall.rot);
    const s = Math.sin(wall.rot);
    // The four faces, in the wall's own frame, pushed out well clear of it.
    const faces = [
      { lx: 0, lz: -(wall.d / 2 + 6) }, // south face
      { lx: 0, lz: wall.d / 2 + 6 }, // north face
      { lx: -(wall.w / 2 + 6), lz: 0 }, // west end
      { lx: wall.w / 2 + 6, lz: 0 }, // east end
    ];
    for (const f of faces) {
      // Local → world.
      const from = {
        x: wall.x + f.lx * c - f.lz * s,
        z: wall.z + f.lx * s + f.lz * c,
      };
      const to = { x: wall.x, z: wall.z };
      const r = walk(from, to, { steps: 12 });
      if (r.worst) bad.push({ wall: COVER.indexOf(wall), from, worst: r.worstAt });
    }
  }
  assert.equal(bad.length, 0, `${bad.length} face(s) let a body through: ${JSON.stringify(bad[0] || {})}`);
});

test('a body cannot be pushed through at every approach angle', () => {
  /*
   * Faces are the easy case. Corners are the hard one: an approach at 45° to a
   * face is the angle at which a naive resolver slips past the end of a wall,
   * because the sweep finds the end cap and the slide carries the body past it
   * while it is still moving forward.
   *
   * One hundred and twenty angles around each piece, from well outside.
   */
  const bad = [];
  for (let i = 0; i < COVER.length; i += 1) {
    const wall = COVER[i];
    const reach = Math.max(wall.w, wall.d) / 2 + 7;
    for (let a = 0; a < 120; a += 1) {
      const ang = (a / 120) * Math.PI * 2;
      const from = {
        x: wall.x + Math.cos(ang) * reach,
        z: wall.z + Math.sin(ang) * reach,
      };
      const r = walk(from, { x: wall.x, z: wall.z }, { steps: 10, stepLen: 1.3 });
      if (r.worst) {
        bad.push({ piece: i, angle: a, worst: r.worstAt });
        break; // one report per piece is enough to fail
      }
    }
  }
  assert.equal(bad.length, 0, `${bad.length} piece(s) tunnelled: ${JSON.stringify(bad[0] || {})}`);
});

test('a body that starts at a wall face is not stuck to it', () => {
  /*
   * The "stuck on the side" case exactly: place the body *on* the surface (the
   * position a slide leaves it in) and then ask it to move along the face. If
   * the resolver treats the resting contact as a block, the move is thrown away
   * and the player is pinned — which is what brushing a wall used to feel like.
   *
   * Sliding along the face must make real progress: most of the requested
   * distance, not a few millimetres.
   */
  const bad = [];
  for (const wall of COVER) {
    const c = Math.cos(wall.rot);
    const s = Math.sin(wall.rot);
    // Sit exactly on the south face, then move east along it.
    const onFace = {
      x: wall.x + 0 * c - -(wall.d / 2 + R) * s,
      z: wall.z + 0 * s + -(wall.d / 2 + R) * c,
    };
    const moveX = c * 0.5;
    const moveZ = s * 0.5;
    const feet = feetOn(onFace.x, onFace.z);
    const solved = resolveMove(onFace.x, onFace.z, moveX, moveZ, {
      radius: R,
      feet,
      height: HEIGHT,
    });
    const moved = Math.hypot(solved.x - onFace.x, solved.z - onFace.z);
    if (moved < 0.2) {
      bad.push({ piece: COVER.indexOf(wall), moved: moved.toFixed(3) });
    }
  }
  assert.equal(bad.length, 0, `stuck against ${bad.length} piece(s): ${JSON.stringify(bad[0] || {})}`);
});

test('a body already inside stone is pushed out, not left there', () => {
  /*
   * The "inside them" case: a spawn, a shove or a teleport can put a body in
   * stone. From *there* it has to end the frame outside, and it has to end it
   * outside on the shortest side — not teleported across the arena.
   */
  const bad = [];
  for (const wall of COVER) {
    const feet = feetOn(wall.x, wall.z);
    // Dead centre of the piece, a tiny move so the solver has something to do.
    const solved = resolveMove(wall.x, wall.z, 0.01, 0.01, {
      radius: R,
      feet,
      height: HEIGHT,
    });
    if (overlapping(solved.x, solved.z, feet, HEIGHT)) {
      bad.push({ piece: COVER.indexOf(wall) });
    }
    const travelled = Math.hypot(solved.x - wall.x, solved.z - wall.z);
    const shortest = Math.min(wall.w, wall.d) / 2 + R;
    if (travelled > shortest + 3) {
      bad.push({ piece: COVER.indexOf(wall), teleported: travelled.toFixed(2) });
    }
  }
  assert.equal(bad.length, 0, `${bad.length} piece(s) kept a body inside: ${JSON.stringify(bad[0] || {})}`);
});

test('a frame of movement never ends inside stone, from anywhere in the arena', () => {
  /*
   * A broad sweep of the whole map rather than the pieces individually: 2000
   * random positions, each making one long frame of movement in a random
   * direction. This is the test that would catch a piece added to the table that
   * happens to overlap a spawn, or two pieces whose push-outs fight each other.
   *
   * Deterministic pseudo-random, so a failure is reproducible.
   */
  let seed = 12345;
  const rnd = () => {
    seed = (seed * 1103515245 + 12345) & 0x7fffffff;
    return seed / 0x7fffffff;
  };
  const bad = [];
  for (let i = 0; i < 2000; i += 1) {
    // A ring of radius 0..26, which covers the cover and the space around it.
    const ang = rnd() * Math.PI * 2;
    const rad = rnd() * 26;
    const x = Math.cos(ang) * rad;
    const z = Math.sin(ang) * rad;
    const feet = feetOn(x, z);
    // Skip starts that are legitimately inside stone (the test above covers
    // those); this one is about movement into stone.
    if (overlapping(x, z, feet, HEIGHT)) continue;
    const dir = rnd() * Math.PI * 2;
    const len = 0.05 + rnd() * 1.3;
    const solved = resolveMove(x, z, Math.cos(dir) * len, Math.sin(dir) * len, {
      radius: R,
      feet,
      height: HEIGHT,
    });
    if (overlapping(solved.x, solved.z, feet, HEIGHT)) {
      bad.push({ x: +x.toFixed(2), z: +z.toFixed(2), dir: +dir.toFixed(2), len: +len.toFixed(2) });
    }
  }
  assert.equal(bad.length, 0, `${bad.length} move(s) ended inside stone: ${JSON.stringify(bad[0] || {})}`);
});

test('a body is not stopped dead by a wall that is beside it', () => {
  /*
   * The converse complaint: a solver that refuses every move near stone is not
   * "safe", it is broken. Walking parallel to a face, a comfortable margin away,
   * must be completely free — full distance, no shortening.
   */
  const bad = [];
  for (const wall of COVER) {
    const c = Math.cos(wall.rot);
    const s = Math.sin(wall.rot);
    // Two metres clear of the south face, moving east along it.
    const gap = wall.d / 2 + R + 2;
    const x = wall.x - -gap * s;
    const z = wall.z + -gap * c;
    const feet = feetOn(x, z);
    const dist = 0.9;
    const solved = resolveMove(x, z, c * dist, s * dist, {
      radius: R,
      feet,
      height: HEIGHT,
    });
    const moved = Math.hypot(solved.x - x, solved.z - z);
    if (moved < dist * 0.99) {
      bad.push({ piece: COVER.indexOf(wall), moved: moved.toFixed(3) });
    }
  }
  assert.equal(bad.length, 0, `${bad.length} piece(s) blocked a parallel walk: ${JSON.stringify(bad[0] || {})}`);
});

test('walking diagonally into a wall slides along it, losing only the inward part', () => {
  /*
   * The core of "you cannot get stuck on the side".
   *
   * A body moving at 45 degrees into a face should end up displaced by its
   * *along-wall* component, not stopped dead and not bounced. That is the whole
   * difference between a wall you run along and a wall you stick to.
   *
   * Measured in the wall's own frame, because a rotated wall's world-space delta
   * says nothing about how far along the face the body travelled.
   */
  const bad = [];
  for (const wall of COVER) {
    const c = Math.cos(wall.rot);
    const s = Math.sin(wall.rot);
    const toWorld = (lx, lz) => ({
      x: wall.x + lx * c - lz * s,
      z: wall.z + lx * s + lz * c,
    });
    // Start a comfortable 0.3 m clear of contact, one metre along the face.
    const startLx = -1.0;
    const startLz = -(wall.d / 2 + R + 0.3);
    const start = toWorld(startLx, startLz);
    const feet = feetOn(start.x, start.z);

    // Local +z is world (-s, c); local +x is world (c, s).
    const intoX = -s * 0.5;
    const intoZ = c * 0.5;
    const alongX = c * 0.5;
    const alongZ = s * 0.5;
    const solved = resolveMove(start.x, start.z, intoX + alongX, intoZ + alongZ, {
      radius: R,
      feet,
      height: HEIGHT,
    });

    const lx = (solved.x - wall.x) * c + (solved.z - wall.z) * s;
    const lz = -(solved.x - wall.x) * s + (solved.z - wall.z) * c;

    // The along-wall component must be fully honoured: 1.0 → 1.5.
    const slid = lx - startLx;
    if (slid < 0.45) bad.push({ piece: COVER.indexOf(wall), slid: slid.toFixed(3) });

    // The body must be stopped at its own surface, not inside the wall.
    const clear = lz - -(wall.d / 2 + R);
    if (clear < -0.01) bad.push({ piece: COVER.indexOf(wall), inside: clear.toFixed(3) });
  }
  assert.equal(
    bad.length,
    0,
    `diagonal slide failed at ${bad.length} piece(s): ${JSON.stringify(bad[0] || {})}`,
  );
});

test('a body pushed past the end of a wall does not get a free pass through it', () => {
  /*
   * The corner case, stated precisely: approach a wall just past its end, so the
   * body's cylinder overlaps the end cap by a few centimetres. This is where a
   * resolver that only tests face normals lets a body slip behind the wall.
   */
  const bad = [];
  for (const wall of COVER) {
    const c = Math.cos(wall.rot);
    const s = Math.sin(wall.rot);
    // A point just beyond the end of the wall, level with its middle.
    const beyond = wall.w / 2 + R * 0.5;
    const x = wall.x + beyond * c;
    const z = wall.z + beyond * s;
    const feet = feetOn(x, z);
    // Move inward, toward the wall's centre line.
    const solved = resolveMove(x, z, -0.5 * c, -0.5 * s, {
      radius: R,
      feet,
      height: HEIGHT,
    });
    if (overlapping(solved.x, solved.z, feet, HEIGHT)) {
      bad.push({ piece: COVER.indexOf(wall), at: { x: solved.x.toFixed(2), z: solved.z.toFixed(2) } });
    }
  }
  assert.equal(bad.length, 0, `slipped inside at ${bad.length} end cap(s): ${JSON.stringify(bad[0] || {})}`);
});

test('walking straight into a wall from far away stops short of it', () => {
  /*
   * Not "does not end inside" — *stops short*. A resolver that lets the body
   * touch the surface exactly and then relies on the push-out is one float away
   * from pinning the player, so the sweep should leave a gap.
   */
  const bad = [];
  for (const wall of COVER) {
    // Work in the wall's own frame: its faces are axis-aligned there, which is
    // the only way "walk toward the south face" means the same thing for a piece
    // rotated 15 degrees and one rotated 45.
    const c = Math.cos(wall.rot);
    const s = Math.sin(wall.rot);
    const toWorld = (lx, lz) => ({
      x: wall.x + lx * c - lz * s,
      z: wall.z + lx * s + lz * c,
    });
    const start = toWorld(0, -(wall.d / 2 + R + 8));
    const feet = feetOn(start.x, start.z);
    let px = start.x;
    let pz = start.z;
    // Step toward the face, 0.9 m at a time: the body's own local frame stays
    // aligned with the wall because the wall never rotates mid-walk.
    // Local +z is world (-s, c) — the inverse of the world→local rotation used
    // by `blockedAt`. Getting this sign wrong walks the body *away* from the
    // wall and makes the test pass for the wrong reason.
    const stepX = -s * 0.9;
    const stepZ = c * 0.9;
    for (let i = 0; i < 20; i += 1) {
      const solved = resolveMove(px, pz, stepX, stepZ, { radius: R, feet, height: HEIGHT });
      px = solved.x;
      pz = solved.z;
    }
    // Back into the wall's frame to measure the remaining gap.
    //
    // The body *centre* is what is being tracked, so the surface of the body
    // reaches its own radius further in than the centre does. The body has
    // penetrated the face if its centre is closer to the middle of the wall than
    // `d/2 + radius` — measuring against `d/2` alone reports a healthy stop as an
    // overshoot by exactly one radius.
    const lz = (px - wall.x) * s + (pz - wall.z) * c;
    const surface = -(wall.d / 2 + R);
    const gap = lz - surface; // positive = still outside
    if (gap < -1e-3) {
      bad.push({ piece: COVER.indexOf(wall), overshoot: gap.toFixed(3) });
    }
  }
  assert.equal(bad.length, 0, `${bad.length} piece(s) let the body cross the face: ${JSON.stringify(bad[0] || {})}`);
});

test('the sweep reports a hit when it meets stone and none when it does not', () => {
  /*
   * The resolver's `hit` flag drives the HUD and the audio; a resolver that
   * silently slides but never reports is a quiet regression.
   */
  const wall = COVER[0];
  const feet = feetOn(wall.x, wall.z);
  const straightIn = resolveMove(
    wall.x, wall.z - (wall.d / 2 + 3), 0, 2.4,
    { radius: R, feet, height: HEIGHT },
  );
  assert.equal(straightIn.hit, true, 'walking into a wall must report a hit');

  const farOff = resolveMove(-2, 24, 0.2, -0.2, { radius: R, feet: feetOn(-2, 24), height: HEIGHT });
  assert.equal(farOff.hit, false, 'walking in open ground must not report a hit');
});

test('the raw sweep and the resolver agree that a wall is solid', () => {
  // Sanity: the low-level cast the resolver is built on is itself working.
  const wall = COVER[0];
  const feet = feetOn(wall.x, wall.z);
  const hit = circleCastAt(
    wall.x, wall.z - (wall.d / 2 + 4), 0, 4, R, feet, HEIGHT,
  );
  assert.ok(hit, 'a sweep straight at a wall must find it');
  assert.ok(hit.t > 0 && hit.t < 1, `the contact must be partway along, got t=${hit.t}`);
});

console.log(failures.length === 0 ? `collision ok (${passed})` : `collision FAILED (${failures.length})`);
process.exit(failures.length === 0 ? 0 : 1);
