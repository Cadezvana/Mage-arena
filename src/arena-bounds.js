/** Shared physical boundary for movement, movement spells and server poses. */
export const ARENA_BOUNDARY_RADIUS = 40;
export const PLAYER_COLLISION_RADIUS = 0.42;
export const PLAYER_BOUNDARY_RADIUS = ARENA_BOUNDARY_RADIUS - PLAYER_COLLISION_RADIUS;

export function clampArenaPosition(x, z, radius = PLAYER_BOUNDARY_RADIUS) {
  const distance = Math.hypot(x, z);
  if (distance <= radius || distance === 0) return { x, z };
  const scale = radius / distance;
  return { x: x * scale, z: z * scale };
}
