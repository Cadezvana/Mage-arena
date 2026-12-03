/**
 * Assertions for the (now absent) arena cover.
 *
 * The arena is open ground: the ruined walls and the stone circle came down, in
 * every mode. What is worth pinning down is the *absence* — that the game
 * starts with nothing solid anywhere, that nothing sneaks back in by default,
 * and that the collision machinery, which is kept intact, still works when a
 * caller explicitly hands it a table. The old layout invariants (spawns clear
 * of stone, lanes open) are trivially true on an empty field and are asserted
 * as such rather than against data the game never loads.
 *
 * Run with: npm run test:cover
 */
import { COVER, PILLARS, blockedAt, useWalls, activeWalls, circleCast } from '../src/cover.js';
import { spawnPoint } from '../src/net/protocol.js';

const PLAYER_RADIUS = 0.4;
let failures = 0;
const fail = (msg) => {
  failures += 1;
  console.error(`  ✗ ${msg}`);
};
const pass = (msg) => console.log(`  ✓ ${msg}`);

console.log('cover layout');

// 1. The game loads no stone: both tables export nothing, and the live
//    collision table starts empty — not with the authored `COVER` layout.
if (PILLARS.length !== 0) fail(`the pillar table still holds ${PILLARS.length} columns`);
else pass('the stone circle is gone — no pillars');

if (activeWalls().length !== 0) {
  fail(`the game starts with ${activeWalls().length} walls in force — the arena is not open`);
} else {
  pass('the arena starts with no walls in force');
}

// 2. Nothing anywhere on the field is solid, by default. Sample the middle,
//    the old rim of columns, and every point the authored layout used to make
//    solid — if any of them registers, invisible cover is back.
{
  const samples = [
    { x: 0, z: 0 },
    { x: 10, z: -6 },
    { x: -18, z: 12 },
  ];
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    samples.push({ x: Math.cos(a) * 28.8, z: Math.sin(a) * 28.8 });
  }
  for (const c of COVER) samples.push({ x: c.x, z: c.z });
  let hit = null;
  for (const s of samples) {
    if (blockedAt(s.x, s.z, PLAYER_RADIUS)) {
      hit = s;
      break;
    }
  }
  if (hit) fail(`a point in open ground is solid: ${hit.x},${hit.z}`);
  else pass(`${samples.length} sampled points across the field are all open ground`);
}

// 3. Every spawn is clear — trivially true on an empty field, and still worth
//    asserting so a future scenery pass cannot drop a spawn inside a wall.
for (let count = 2; count <= 8; count += 1) {
  for (let slot = 0; slot < count; slot += 1) {
    const { x, z } = spawnPoint(slot, count);
    if (blockedAt(x, z, PLAYER_RADIUS)) {
      fail(`spawn ${slot} of ${count} is inside stone at ${x.toFixed(1)}, ${z.toFixed(1)}`);
    }
  }
}
pass('all spawns clear of stone');

// 4. The machinery is intact: a caller can still hand the solvers a table and
//    get solidity, and can take it away again. This is the half of the old
//    contract that must NOT rot just because the game itself loads nothing.
{
  const stone = COVER[0];
  const restored = useWalls(COVER);
  if (restored.length !== COVER.length) fail('useWalls(COVER) did not install the layout');
  else if (!blockedAt(stone.x, stone.z, PLAYER_RADIUS)) {
    fail('a point inside the installed layout is not solid');
  } else {
    const cast = circleCast(stone.x - 6, stone.z, 12, 0, PLAYER_RADIUS);
    if (!cast) fail('a cast at installed cover passes through it');
    else pass('an explicitly installed wall is solid and stops a cast');
  }

  const emptied = useWalls([]);
  if (emptied.length !== 0) fail('useWalls([]) left walls in the table');
  else if (blockedAt(stone.x, stone.z, PLAYER_RADIUS)) {
    fail('a point inside a wall is still blocked after emptying the table');
  } else {
    pass('emptying the table makes the ground walkable again');
  }

  // Garbage in, open ground out — never a stale table.
  useWalls(null);
  if (activeWalls().length !== 0) fail('a non-array table resurrected walls');
  else pass('a non-array table falls back to open ground');
}

console.log(failures === 0 ? 'cover layout ok' : `cover layout FAILED (${failures})`);
process.exit(failures === 0 ? 0 : 1);