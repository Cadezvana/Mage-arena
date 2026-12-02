/**
 * MAGE ARENA — cosmetics.
 *
 * The things you wear, not the things you can do. A cosmetic never changes a
 * single number: same damage, same mana, same cooldown. That is the whole point
 * of separating it from the skill tree, which is where power lives.
 *
 * Three surfaces are customisable:
 *   robe    the colour of the mage's robe and its darker trim
 *   wand    the wood and the binding of the wand
 *   sigil   the accent the magic circle takes when nothing else defines it
 *
 * Everything is a named preset rather than a colour picker, so every combination
 * is one somebody deliberately designed and the menu can render it as a swatch.
 */

/**
 * @typedef {{ id: string, name: string, blurb: string,
 *             robe: number, robeDark: number, trim: number,
 *             wood: number, binding: number,
 *             sigil: number }} Cosmetic
 */

/** @type {Record<string, Cosmetic[]>} */
export const COSMETICS = {
  robe: [
    {
      id: 'scholar',
      name: 'Arena Scholar',
      blurb: 'The blue of a student who has not yet chosen a school.',
      robe: 0x2f4a63,
      robeDark: 0x22374a,
      trim: 0xc9a86a,
      wood: 0x5b3a26,
      binding: 0x2e1d14,
      sigil: 0x9a7cff,
    },
    {
      id: 'ember',
      name: 'Ember Ward',
      blurb: 'Dyed in the ash of a fire that never quite went out.',
      robe: 0x6b2a22,
      robeDark: 0x4a1c17,
      trim: 0xffb066,
      wood: 0x3f2318,
      binding: 0x8c3a20,
      sigil: 0xff7a3c,
    },
    {
      id: 'tide',
      name: 'Tidecaller',
      blurb: 'Deep water held in cloth. It never dries.',
      robe: 0x1f4a63,
      robeDark: 0x14303f,
      trim: 0x8fe4ff,
      wood: 0x2c3b40,
      binding: 0x2a5c6b,
      sigil: 0x3ec6ff,
    },
    {
      id: 'moss',
      name: 'Stonewright',
      blurb: 'Moss, clay and patience.',
      robe: 0x3f5230,
      robeDark: 0x2c3a22,
      trim: 0xd7b87a,
      wood: 0x5d4a2f,
      binding: 0x4a3a26,
      sigil: 0xd7a86a,
    },
    {
      id: 'gale',
      name: 'Skywalker',
      blurb: 'Pale as the underside of a cloud.',
      robe: 0x9fb8c9,
      robeDark: 0x76899a,
      trim: 0xffffff,
      wood: 0xb8c3c9,
      binding: 0x6e7f8a,
      sigil: 0xd8fbff,
    },
    {
      id: 'vigil',
      name: 'Vigil',
      blurb: 'A white robe kept for ceremonies and for grief.',
      robe: 0xd8d2c4,
      robeDark: 0xb0a99a,
      trim: 0xe8cd94,
      wood: 0x8a7a63,
      binding: 0x6b5f4c,
      sigil: 0xffe6a3,
    },
    {
      id: 'hollow',
      name: 'Hollow',
      blurb: 'Black cloth that swallows the light of its own trim.',
      robe: 0x1c1a22,
      robeDark: 0x121016,
      trim: 0x8f5ce0,
      wood: 0x241c2e,
      binding: 0x3a2a4c,
      sigil: 0xc9a8ff,
    },
    {
      id: 'gilded',
      name: 'Gilded',
      blurb: 'Absurd, expensive, and entirely impractical.',
      robe: 0x5c4420,
      robeDark: 0x3f2e15,
      trim: 0xffd984,
      wood: 0x6b4a20,
      binding: 0xa87a30,
      sigil: 0xffd166,
    },
  ],
  wand: [
    {
      id: 'oak',
      name: 'Oaken',
      blurb: 'Dark oak and plain leather.',
      robe: 0x2f4a63,
      robeDark: 0x22374a,
      trim: 0xc9a86a,
      wood: 0x5b3a26,
      binding: 0x2e1d14,
      sigil: 0x9a7cff,
    },
    {
      id: 'pale',
      name: 'Pale Ash',
      blurb: 'Bleached ash with a linen wrap.',
      robe: 0x2f4a63,
      robeDark: 0x22374a,
      trim: 0xc9a86a,
      wood: 0xc9bda4,
      binding: 0x9a8d76,
      sigil: 0xd8fbff,
    },
    {
      id: 'thorn',
      name: 'Blackthorn',
      blurb: 'Almost black, and it never warms in the hand.',
      robe: 0x2f4a63,
      robeDark: 0x22374a,
      trim: 0xc9a86a,
      wood: 0x241a14,
      binding: 0x161010,
      sigil: 0x8f5ce0,
    },
    {
      id: 'coral',
      name: 'Coralwood',
      blurb: 'Grown in salt water, bound in blue cord.',
      robe: 0x2f4a63,
      robeDark: 0x22374a,
      trim: 0xc9a86a,
      wood: 0xa8574a,
      binding: 0x2a5c6b,
      sigil: 0x3ec6ff,
    },
    {
      id: 'brass',
      name: 'Brassbound',
      blurb: 'A plain shaft in a great deal of brass.',
      robe: 0x2f4a63,
      robeDark: 0x22374a,
      trim: 0xc9a86a,
      wood: 0x6b5a3a,
      binding: 0xc9a86a,
      sigil: 0xffd166,
    },
    {
      id: 'frost',
      name: 'Frostwork',
      blurb: 'Cold enough to leave a mark on the palm.',
      robe: 0x2f4a63,
      robeDark: 0x22374a,
      trim: 0xc9a86a,
      wood: 0xd6ecf5,
      binding: 0x6e9bb0,
      sigil: 0x9fe8ff,
    },
  ],
  sigil: [
    {
      id: 'common',
      name: 'Common Arcana',
      blurb: 'The violet every mage learns first.',
      robe: 0x2f4a63,
      robeDark: 0x22374a,
      trim: 0xc9a86a,
      wood: 0x5b3a26,
      binding: 0x2e1d14,
      sigil: 0x9a7cff,
    },
    {
      id: 'emberlight',
      name: 'Ember Light',
      blurb: 'A circle that burns at the edges.',
      robe: 0x2f4a63,
      robeDark: 0x22374a,
      trim: 0xc9a86a,
      wood: 0x5b3a26,
      binding: 0x2e1d14,
      sigil: 0xff6a2a,
    },
    {
      id: 'tideglass',
      name: 'Tideglass',
      blurb: 'Blue as a lantern under water.',
      robe: 0x2f4a63,
      robeDark: 0x22374a,
      trim: 0xc9a86a,
      wood: 0x5b3a26,
      binding: 0x2e1d14,
      sigil: 0x35b8ff,
    },
    {
      id: 'verdant',
      name: 'Verdant',
      blurb: 'The green of new growth in old stone.',
      robe: 0x2f4a63,
      robeDark: 0x22374a,
      trim: 0xc9a86a,
      wood: 0x5b3a26,
      binding: 0x2e1d14,
      sigil: 0x6ee08a,
    },
    {
      id: 'dawn',
      name: 'Dawn',
      blurb: 'Warm gold, as if cast at first light.',
      robe: 0x2f4a63,
      robeDark: 0x22374a,
      trim: 0xc9a86a,
      wood: 0x5b3a26,
      binding: 0x2e1d14,
      sigil: 0xffd166,
    },
    {
      id: 'hollowlight',
      name: 'Hollowlight',
      blurb: 'A colour that is more an absence than a light.',
      robe: 0x2f4a63,
      robeDark: 0x22374a,
      trim: 0xc9a86a,
      wood: 0x5b3a26,
      binding: 0x2e1d14,
      sigil: 0x8f5ce0,
    },
  ],
};

export const COSMETIC_GROUPS = [
  { id: 'robe', name: 'Robe', hint: 'The cloth, and the colour it throws when you look down.' },
  { id: 'wand', name: 'Wand', hint: 'What you are holding. Nobody else will notice, and you will.' },
  { id: 'sigil', name: 'Sigil', hint: 'The accent your circle takes before a chant colours it.' },
];

export const DEFAULT_LOOK = {
  robe: 'scholar',
  wand: 'oak',
  sigil: 'common',
};

/** Find one cosmetic by its group and id. */
export function findCosmetic(group, id) {
  const list = COSMETICS[group];
  if (!list) return null;
  return list.find((c) => c.id === id) || null;
}

function hexToCss(n) {
  return `#${(n >>> 0).toString(16).padStart(6, '0')}`;
}

/**
 * Resolve a set of chosen ids into the concrete values the game applies.
 *
 * Groups are independent: the robe supplies the cloth and the trim, the wand
 * supplies the wood and the binding, the sigil supplies the accent. Anything
 * missing or unrecognised falls back to the default for that group, so a
 * half-written save can never leave the mage invisible or uncoloured.
 */
export function resolveLook(look = {}) {
  const robe = findCosmetic('robe', look.robe) || findCosmetic('robe', DEFAULT_LOOK.robe);
  const wand = findCosmetic('wand', look.wand) || findCosmetic('wand', DEFAULT_LOOK.wand);
  const sigil = findCosmetic('sigil', look.sigil) || findCosmetic('sigil', DEFAULT_LOOK.sigil);
  return {
    robe: robe.robe,
    robeDark: robe.robeDark,
    trim: robe.trim,
    wood: wand.wood,
    binding: wand.binding,
    sigil: sigil.sigil,
  };
}

/** CSS colours for swatches and previews. */
export function cosmeticSwatch(group, id) {
  const c = findCosmetic(group, id);
  if (!c) return { primary: '#888', secondary: '#555' };
  if (group === 'robe') return { primary: hexToCss(c.robe), secondary: hexToCss(c.trim) };
  if (group === 'wand') return { primary: hexToCss(c.wood), secondary: hexToCss(c.binding) };
  return { primary: hexToCss(c.sigil), secondary: hexToCss(c.trim) };
}

export { hexToCss };
