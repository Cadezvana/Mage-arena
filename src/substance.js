/**
 * MAGE ARENA — what a spell is made of.
 *
 * Kept apart from the renderer so the *data* (a spell is frost) and the
 * *picture* (frost is jagged and pale blue) can be reasoned about separately,
 * and so the spellbook can tag a spell with its substance without importing
 * Three.js and a WebGL scene.
 */

// ---------------------------------------------------------------------------
// Spell substances: what a spell is made of, read from its own name
// ---------------------------------------------------------------------------

/**
 * A spell is a *shape* and a *substance*.
 *
 * The element alone is too coarse to make a spell look like its name. Every air
 * spell was a pale ringed orb, so "Vacuum Lance" and "Gust" and "Death Gale" all
 * arrived as the same puff of blue — the name said one thing and the screen said
 * another. The substance table below keys off the words in the spell's own name,
 * and each entry carries the colours, material treatment, and the extra
 * geometry that makes that substance legible: frost gets jagged ice, magma gets
 * glowing cracks, void gets a light-swallowing core.
 *
 * Order matters. The first match wins, so `magma` sits before `fire` (a "Magma
 * Bolt" is molten rock, not flame) and `frost` before `water` ("Frozen Tide" is
 * ice). Anything unmatched falls back to its element.
 */
export const SUBSTANCES = [
  {
    id: 'void',
    words: ['void', 'shadow', 'dark', 'night', 'eclipse', 'abyss', 'hollow', 'black', 'umbra', 'penumbra', 'twilight', 'oblivion'],
    core: 0x1a0f2e, glow: 0x6a3fb0, accent: 0xc9a0ff,
    emissive: 0x3a1f66, metalness: 0.2, roughness: 0.5, jagged: true,
  },
  {
    id: 'blood',
    words: ['blood', 'soul', 'gore', 'sacrifice', 'sanguine', 'lifesteal'],
    core: 0x6b0f16, glow: 0xc02030, accent: 0xff6b7a,
    emissive: 0x4a0810, metalness: 0.05, roughness: 0.6,
  },
  {
    id: 'frost',
    words: ['frost', 'ice', 'frozen', 'glacial', 'blizzard', 'snow', 'hail', 'freeze', 'winter', 'crystal', 'glacier'],
    core: 0xbfe9ff, glow: 0x66c8ff, accent: 0xeafaff,
    emissive: 0x2a6f9e, metalness: 0.35, roughness: 0.12, shards: true,
  },
  {
    id: 'magma',
    words: ['magma', 'lava', 'volcan', 'molten', 'caldera', 'brimstone', 'ember', 'inferno', 'cinder', 'infernal'],
    core: 0xffb03a, glow: 0xff4a00, accent: 0xffe08a,
    emissive: 0xff3d00, metalness: 0.1, roughness: 0.85, rocky: true,
  },
  {
    id: 'lightning',
    /*
     * `storm` used to be here, and it is the wrong word to key on: a storm is a
     * *weather pattern*, and fire, ice and sand all have storms. "Firestorm"
     * became a lightning spell. Only words that name the electric substance
     * itself belong in this list; anything shaped like a storm is caught by the
     * zone delivery instead.
     */
    words: ['lightning', 'thunder', 'static', 'tempest', 'ionis', 'ioniz', 'supercell', 'superconductor', 'electro'],
    core: 0xffffff, glow: 0x7fd0ff, accent: 0xfff3a8,
    emissive: 0x9fd8ff, metalness: 0.1, roughness: 0.3, arcs: true,
  },
  {
    id: 'light',
    words: ['holy', 'radiant', 'solar', 'sun', 'dawn', 'light', 'luminous', 'seraph', 'celestial', 'halo', 'stellar', 'star'],
    core: 0xfffdf0, glow: 0xffd06a, accent: 0xfff6c4,
    emissive: 0xffc247, metalness: 0.4, roughness: 0.15, halo: true,
  },
  {
    id: 'nature',
    words: ['thorn', 'vine', 'bramble', 'root', 'bloom', 'verdant', 'moss', 'bark', 'leaf', 'wood', 'green'],
    core: 0x4e8a3a, glow: 0x8fe05a, accent: 0xd8ff9f,
    emissive: 0x2f5a20, metalness: 0.02, roughness: 0.95, leafy: true,
  },
  {
    id: 'steel',
    words: ['blade', 'iron', 'steel', 'edge', 'scythe', 'lance of steel', 'glaive'],
    core: 0xc8d4de, glow: 0x8fb4d0, accent: 0xffffff,
    emissive: 0x30465a, metalness: 0.9, roughness: 0.18, jagged: true,
  },
  {
    id: 'water',
    /*
     * `rain` is not here for the same reason `storm` left the lightning list:
     * fire rains, ash rains, and "Infernal Rain" is a fire spell. A spell that
     * is actually made of water says so with water, tide, ocean or torrent.
     */
    words: ['water', 'tide', 'wave', 'ocean', 'sea', 'deep', 'lake', 'river', 'monsoon', 'torrent', 'deluge', 'mire', 'mist', 'drown', 'flood', 'riptide', 'maelstrom'],
    core: 0x9fe0ff, glow: 0x2b9fe0, accent: 0xd8f6ff,
    emissive: 0x1a5c8a, metalness: 0.3, roughness: 0.1,
  },
  {
    id: 'earth',
    words: ['stone', 'rock', 'earth', 'ground', 'quake', 'seismic', 'sand', 'dune', 'cairn', 'ossuary', 'grave', 'grave', 'monolith', 'trench'],
    core: 0xa87c48, glow: 0xd8a860, accent: 0xf0d2a0,
    emissive: 0x4a3010, metalness: 0.05, roughness: 1, rocky: true,
  },
  {
    id: 'fire',
    words: ['fire', 'flame', 'burn', 'blaze', 'heat', 'sear', 'scorch', 'ember', 'phoenix', 'ash', 'smoke', 'steam', 'boil'],
    core: 0xffe0a0, glow: 0xff5a1e, accent: 0xffb060,
    emissive: 0xff4000, metalness: 0.02, roughness: 0.7,
  },
  {
    id: 'wind',
    words: ['wind', 'gale', 'air', 'gust', 'zephyr', 'cyclone', 'twister', 'tornado', 'breath', 'vacuum', 'sky', 'cloud', 'hurricane', 'whirl'],
    core: 0xffffff, glow: 0xb8f6ff, accent: 0xe9fdff,
    emissive: 0x5a9ab0, metalness: 0, roughness: 0.4,
  },
];

/**
 * How a substance *breaks*.
 *
 * A substance's `glow` and `accent` say what it looks like in flight; they do
 * not say what it looks like when it lands. An explosion is not a bigger bolt:
 * it throws a ring, a flash, debris and a body of light, and each of those wants
 * a different point on the same palette so the burst has depth instead of being
 * one flat colour at four opacities.
 *
 * Before this table every impact drew hardcoded literals — `impactFire` was
 * `0xff7a20` whatever had hit the ground — so a frost bolt shattered in fire
 * orange and a void lance detonated in cheerful yellow. The shape of the burst
 * came from the element and the colour came from nowhere, and the two disagreed.
 *
 * `motif` is the second half of the same problem. Substance was only ever given
 * to the *body in flight*; the burst ignored it. A shard of ice and a lump of
 * magma both ended in the same generic pop because the impact only knew the
 * element. The motif tells the burst how this stuff comes apart: ice shatters,
 * lava spits, void inhales, lightning forks.
 *
 *   ring   — the flat ground shockwave; the widest, dimmest layer
 *   flash  — the point light at the centre; the brightest, shortest layer
 *   debris — thrown matter; the layer that carries the silhouette
 *   body   — the standing column of light left behind for a moment
 *   rim    — an accent used on the *edges* only, which is what stops a burst
 *            reading as a uniform disc
 *
 * Values are read as sRGB hex, matching the rest of the spell renderer.
 */
export const IMPACT_PALETTES = {
  void:     { ring: 0x5a2f9e, flash: 0xb98aff, debris: 0x2a1444, body: 0x6a3fb0, rim: 0xd9bcff, motif: 'inhale' },
  blood:    { ring: 0xa01428, flash: 0xff6b7a, debris: 0x5a0a14, body: 0xc02030, rim: 0xff9aa6, motif: 'spatter' },
  frost:    { ring: 0x5db6e8, flash: 0xeafaff, debris: 0x9fdcff, body: 0x3d86b8, rim: 0xffffff, motif: 'shatter' },
  magma:    { ring: 0xff5a10, flash: 0xffd98a, debris: 0xff8a2a, body: 0xa02a00, rim: 0xfff0b0, motif: 'spit' },
  lightning:{ ring: 0x6fb8ff, flash: 0xffffff, debris: 0xc9e8ff, body: 0x4a86d8, rim: 0xfff3a8, motif: 'fork' },
  light:    { ring: 0xffd06a, flash: 0xffffff, debris: 0xfff2c0, body: 0xd8a02a, rim: 0xfffbe8, motif: 'bloom' },
  nature:   { ring: 0x5aa03a, flash: 0xd8ff9f, debris: 0x8fe05a, body: 0x2f6a20, rim: 0xf0ffd0, motif: 'sprout' },
  steel:    { ring: 0x8fb4d0, flash: 0xffffff, debris: 0xc8d4de, body: 0x4a6278, rim: 0xeaf4ff, motif: 'shatter' },
  water:    { ring: 0x2b9fe0, flash: 0xd8f6ff, debris: 0x6fcfff, body: 0x1a5c8a, rim: 0xffffff, motif: 'spatter' },
  earth:    { ring: 0xb08a5c, flash: 0xf0d2a0, debris: 0x8a6034, body: 0x5a3f1e, rim: 0xe4d798, motif: 'crumble' },
  fire:     { ring: 0xff6a1e, flash: 0xffd27a, debris: 0xff8a3c, body: 0xb02800, rim: 0xffe9b0, motif: 'lick' },
  wind:     { ring: 0x9fe4f5, flash: 0xffffff, debris: 0xd8f8ff, body: 0x6aa8c0, rim: 0xffffff, motif: 'gust' },
};

/**
 * The burst palette for a spell.
 *
 * Falls back to the element's own substance, so a spell that names nothing
 * still explodes in the colour of the school it belongs to. The returned object
 * always has every key, because an impact that reads `palette.rim` should not
 * have to care which branch produced it.
 */
export function impactPaletteFor(substance, element) {
  const sub = substance || SUBSTANCES.find((s) => s.id === ELEMENT_SUBSTANCE[element]);
  const base = (sub && IMPACT_PALETTES[sub.id]) || IMPACT_PALETTES.fire;
  // Carry the substance's own accent through as the rim when it has one, so a
  // hand-authored substance still gets a say in how its burst is edged.
  return sub ? { ...base, rim: base.rim ?? sub.accent, core: sub.core, glow: sub.glow, accent: sub.accent } : base;
}

/** Element fallbacks, for a spell whose name names no substance at all. */
export const ELEMENT_SUBSTANCE = {
  fire: 'fire', water: 'water', air: 'wind', earth: 'earth', light: 'light', dark: 'void',
};

/**
 * Work out what a spell is made of.
 *
 * Longest matching word wins, so "Superheated Cataclysm" (fire) does not lose to
 * "cataclysm" and "Frozen Tide" (frost) does not lose to "tide". The element is
 * only consulted when no word in the name or description matches.
 */
export function substanceOf(name, element, detail = '') {
  const nameText = String(name || '').toLowerCase();
  const detailText = String(detail || '').toLowerCase();

  /*
   * The name is searched on its own, and only if it names nothing is the
   * description consulted.
   *
   * Scoring the two together does not work, and the failures are exactly the
   * spells a player would notice: "Firestorm" contains both "fire" (4) and
   * "storm" (5), so the storm wins and a fire spell flies in as lightning;
   * "Infernal Rain" contains "rain", so a rain of fire becomes water. Weighting
   * the name higher is not enough either — a longer word in the description
   * still outranks a shorter one in the name.
   *
   * Two passes instead of one score: a word in the *name* ends the search, and
   * a word in the description is only a fallback.
   */
  const find = (text) => {
    if (!text) return null;
    let best = null;
    for (const sub of SUBSTANCES) {
      for (const w of sub.words) {
        if (!new RegExp(`\\b${w}`).test(text)) continue;
        // Within one text, the longest word still wins: "volcanic" beats "fire"
        // in a sentence, and "lightning" beats "storm".
        if (!best || w.length > best.len) best = { sub, len: w.length };
      }
    }
    return best ? best.sub : null;
  };

  const byName = find(nameText);
  if (byName) return byName;

  const byDetail = find(detailText);
  if (byDetail) return byDetail;

  return SUBSTANCES.find((s) => s.id === ELEMENT_SUBSTANCE[element]) || null;
}

