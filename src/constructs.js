/** Explicit spell identities keep cosmetic text from accidentally summoning things. */
export const CONSTRUCTS = {
  'earth-stone-wall': { kind: 'wall', width: 5, height: 2.4, depth: 0.7, color: 0x8b785e },
  'earth-granite-barricade': { kind: 'wall', width: 7, height: 2.8, depth: 0.9, color: 0x777780 },
  'dark-bone-wall': { kind: 'wall', width: 5, height: 2.1, depth: 0.6, color: 0xb9ad90 },
  'dark-raise-skeleton': { kind: 'skeleton', count: 1, hp: 24, speed: 2.9, damage: 9 },
  'dark-raise-zombie': { kind: 'zombie', count: 1, hp: 36, speed: 1.7, damage: 12 },
  'dark-skeleton-pair': { kind: 'skeleton', count: 2, hp: 24, speed: 2.9, damage: 9 },
  'earth-stone-golem': { kind: 'golem', count: 1, hp: 110, speed: 2, damage: 18 },
  'earth-crystal-golem': { kind: 'crystal', count: 1, hp: 130, speed: 2.2, damage: 25 },
  'earth-crystal-guardian': { kind: 'crystal', count: 1, hp: 130, speed: 2.2, damage: 25 },
};
