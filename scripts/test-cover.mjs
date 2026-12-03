/**
 * Layout assertions for the arena cover.
 *
 * These are the invariants that are expensive to notice by eye and cheap to
 * assert: spawns that start inside a wall, lanes to the middle that are closed,
 * and gaps too narrow to fight through. The map has been quietly broken in each
 * of those ways at least once, so they are pinned here rather than trusted to a
 * screenshot.
 */
import { COVER, PILLARS, blockedAt, useWalls, activeWalls } from '../src/cover.js';
import { spawnPoint } from '../src/net/protocol.js';

const PLAYER_RADIUS = 0.4;
let failures = 0;
const fail = (msg) => {
  failures += 1;
  console.error(`  ✗ ${msg}`);
};
const pass = (msg) => console.log(`  ✓ ${msg}`);

console.log('cover layout');

if (COVER.length === 0) fail('COVER is empty — the arena has no cover at all');
else pass(`${COVER.length} cover pieces, ${PILLARS.length} pillars`);

// 1. Nothing may spawn inside stone.
for (let count = 2; count <= 4; count += 1) {
  for (let slot = 0; slot < count; slot += 1) {
    const { x, z } = spawnPoint(slot, count);
    if (blockedAt(x, z, PLAYER_RADIUS)) {
      fail(`spawn ${slot} of ${count} is inside cover at ${x.toFixed(1)}, ${z.toFixed(1)}`);
    }
  }
}
pass('all spawns clear of cover');

// 2. Every spawn must have an unobstructed approach to the middle. Without this
//    a player can be walled out of the arena they are supposed to fight in.
for (let slot = 0; slot < 4; slot += 1) {
  const { x, z } = spawnPoint(slot, 4);
  let blockedAtT = null;
  for (let t = 0; t <= 1; t += 0.01) {
    if (blockedAt(x * t, z * t, PLAYER_RADIUS)) {
      blockedAtT = t;
      break;
    }
  }
  if (blockedAtT !== null) {
    fail(`spawn ${slot} → centre lane blocked ${(blockedAtT * 100).toFixed(0)}% of the way in`);
  }
}
pass('all four spawn → centre lanes open');

// 3. Pieces must not overlap each other. A pair closer than 1.5 m becomes a
//    seam the collision solver has to resolve and a spot players get stuck.
let minGap = Infinity;
let worst = '';
for (let i = 0; i < COVER.length; i += 1) {
  for (let j = i + 1; j < COVER.length; j += 1) {
    const a = COVER[i];
    const b = COVER[j];
    const gap =
      Math.hypot(a.x - b.x, a.z - b.z) -
      (Math.max(a.w, a.d) / 2 + Math.max(b.w, b.d) / 2);
    if (gap < minGap) {
      minGap = gap;
      worst = `${i}/${j}`;
    }
  }
}
if (minGap < 1.5) fail(`pieces ${worst} are only ${minGap.toFixed(2)} m apart`);
else pass(`closest pair of pieces is ${minGap.toFixed(2)} m apart`);

// 4. Cover must be spread out. All 18 pieces bunched into one quadrant leaves
//    three spawns with nothing to fight around.
const quadrants = new Set();
for (const c of COVER) quadrants.add(`${c.x >= 0 ? 'E' : 'W'}${c.z >= 0 ? 'S' : 'N'}`);
if (quadrants.size < 4) fail(`cover only occupies ${quadrants.size} quadrant(s)`);
else pass('cover reaches all four quadrants');

// 5. Online mode: no walls at all.
//
//    A duel is fought on open ground. The trap here is doing only half the job —
//    hiding the stones while the collision table still holds them, so a mage
//    walks into a wall that is not drawn. Both halves are asserted, because the
//    half that breaks is invisible on screen.
{
  const before = COVER.length;

  // Note the order: solidity is read *before* the table is emptied, or the
  // control case is measured in the state it is meant to contrast against.
  const stone = COVER[0];
  if (!blockedAt(stone.x, stone.z, PLAYER_RADIUS)) {
    fail(`cover piece 0 at ${stone.x},${stone.z} is not solid offline — test is meaningless`);
  } else {
    pass('the test point is solid stone in the authored layout');
  }

  const emptied = useWalls([]);
  if (emptied.length !== 0) fail('useWalls([]) left walls in the table');
  else pass('online mode empties the wall table');

  if (activeWalls().length !== 0) fail('activeWalls() still reports walls online');
  else pass('activeWalls() agrees there is no cover');

  if (blockedAt(stone.x, stone.z, PLAYER_RADIUS)) {
    fail('a point inside a wall is still blocked with cover switched off');
  } else {
    pass('ground where a wall stood is walkable in online mode');
  }

  useWalls(COVER);
  if (activeWalls().length !== before) fail('restoring cover did not restore the layout');
  else pass('leaving online mode restores all cover');
  if (!blockedAt(stone.x, stone.z, PLAYER_RADIUS)) fail('cover did not become solid again');
  else pass('restored cover is solid again');
}

console.log(failures === 0 ? 'cover layout ok' : `cover layout FAILED (${failures})`);
process.exit(failures === 0 ? 0 : 1);
