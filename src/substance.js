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

