/**
 * MAGE ARENA — chant analysis & spell scoring.
 *
 * Pure JS (no three.js) so it can be unit-tested in Node.
 *
 * Rules implemented:
 *  - Longer chants => stronger spells.
 *  - Element-aligned keywords (fire, flame, ember...) => much stronger.
 *  - Off-key words => only a slight boost (they still add length).
 *  - Rhyming line endings => a big boost.
 *  - Spell names ("I cast fireball") are detected for auto-submit.
 */

import { chantStrength, repeatWeight } from './chant-power.js';

// Order matters: it breaks weight ties, and it is the order the UI lists them.
export const ELEMENTS = ['fire', 'water', 'earth', 'air', 'light', 'dark'];

export const ELEMENT_INFO = {
  fire: {
    name: 'Fire',
    glyph: '△',
    color: 0xff6a2a,
    accent: 0xffcf6b,
    css: '#ff7a3c',
    cssAccent: '#ffd884',
    glow: 'rgba(255, 106, 42, 0.55)',
    ringColor: '#ff8a46',
  },
  water: {
    name: 'Water',
    glyph: '▽',
    color: 0x35b8ff,
    accent: 0xbdf1ff,
    css: '#3ec6ff',
    cssAccent: '#c6f3ff',
    glow: 'rgba(53, 184, 255, 0.55)',
    ringColor: '#5cd6ff',
  },
  air: {
    name: 'Air',
    glyph: '◇',
    color: 0xa9f2ff,
    accent: 0xffffff,
    css: '#aef4ff',
    cssAccent: '#ffffff',
    glow: 'rgba(174, 244, 255, 0.55)',
    ringColor: '#c8fbff',
  },
  earth: {
    name: 'Earth',
    glyph: '⬡',
    color: 0xb8834c,
    accent: 0xe4d798,
    css: '#c08d54',
    cssAccent: '#ecdf9f',
    glow: 'rgba(192, 141, 84, 0.55)',
    ringColor: '#d7a86a',
  },
  light: {
    name: 'Light',
    glyph: '✶',
    color: 0xffe9a8,
    accent: 0xffffff,
    css: '#ffe9a8',
    cssAccent: '#ffffff',
    glow: 'rgba(255, 233, 168, 0.55)',
    ringColor: '#fff3c4',
  },
  dark: {
    name: 'Dark',
    glyph: '◑',
    color: 0xb48cff,
    accent: 0x8a5cff,
    css: '#b48cff',
    cssAccent: '#d9c2ff',
    glow: 'rgba(180, 140, 255, 0.55)',
    ringColor: '#c9a8ff',
  },
  arcane: {
    name: 'Arcane',
    glyph: '✧',
    color: 0xd8c8ff,
    accent: 0xffffff,
    css: '#d8c8ff',
    cssAccent: '#ffffff',
    glow: 'rgba(216, 200, 255, 0.55)',
    ringColor: '#e6dcff',
  },
};

const LEXICON = {
  fire: {
    core: [
      'fire', 'flame', 'flames', 'flaming', 'blaze', 'blazing', 'burn', 'burning',
      'burnt', 'ember', 'embers', 'inferno', 'scorch', 'scorching', 'ignite',
      'ignition', 'pyre', 'magma', 'lava', 'wildfire', 'flare', 'heat', 'fiery',
      'smolder', 'smoulder', 'cinder', 'cinders', 'bonfire', 'pyromancy', 'sear',
      'searing', 'kindle', 'furnace', 'conflagration', 'phoenix', 'dragon', 'solar',
      // Touch, aftermath and the objects that carry a flame.
      'scald', 'scalding', 'singe', 'singed', 'char', 'charred', 'broil', 'roast',
      'melt', 'molten', 'swelter', 'blister', 'cremate', 'incinerate', 'igneous',
      'flicker', 'flickering', 'kindling', 'tinder', 'brand', 'brazier', 'hearth',
      'forge', 'sulfur', 'sulphur', 'brimstone', 'wildfyre', 'flambeau', 'sunfire',
      'starfire', 'hellfire', 'apocalypse', 'infernal', 'volcanic', 'eruption',
      'erupt', 'caldera', 'fumarole', 'burns', 'blazed', 'scorched', 'seared',
      'hotter', 'blazing', 'charcoal', 'soot', 'dingy', 'torrid', 'burner',
      'match', 'lantern', 'beacon', 'watchfire', 'campfire', 'bonfires',
      'firestorm', 'firebrand', 'firelight', 'firework', 'fireworks', 'pyretic',
      'pyrrhic', 'salamander', 'efreet', 'ifrit', 'djinn', 'vulcan', 'hestia',
      'ardor', 'ardent', 'fervency', 'fervid', 'impassioned', 'incendiary',
      'incendiarism', 'flagrant', 'flagration', 'deflagrate', 'combust',
      'combustion', 'combustible', 'flammable', 'inflammable', 'ignitable',
      'cinderous', 'clinker', 'slag', 'scoria', 'coke', 'kiln', 'smelter',
      'smelting', 'crucible', 'cauldron', 'dross', 'furnacelike', 'oven',
      'stoke', 'stoked', 'bellows', 'flue', 'chimney', 'hearthfire', 'firepit',
      'spitfire', 'wildland', 'brushfire', 'crownfire', 'backdraft', 'flashover',
      'pyrolysis', 'exothermic', 'caloric', 'thermal', 'geothermal', 'solstice',
      'sundial', 'sunspot', 'corona', 'flareup', 'sunward', 'daybreak',
    ],
    secondary: [
      'sun', 'sunlight', 'smoke', 'spark', 'sparks', 'glow', 'glowing', 'radiance',
      'radiant', 'warmth', 'hot', 'crimson', 'orange', 'red', 'ash', 'soot',
      'volcano', 'torch', 'candle', 'fever', 'passion', 'rage',
    ],
  },
  water: {
    core: [
      'water', 'wave', 'waves', 'tide', 'tides', 'ocean', 'sea', 'rain', 'river',
      'flood', 'splash', 'aqua', 'liquid', 'ice', 'icy', 'frost', 'frozen', 'freeze',
      'freezing', 'snow', 'hail', 'geyser', 'riptide', 'deluge', 'stream', 'current',
      'torrent', 'waterfall', 'brine', 'lagoon', 'monsoon', 'swell', 'surge', 'azure',
      'hydro', 'neptune', 'kraken', 'abyss',
      'puddle', 'brook', 'creek', 'estuary', 'delta', 'firth', 'inlet', 'cove',
      'bay', 'gulf', 'channel', 'strait', 'harbor', 'whirlpool', 'undertow',
      'backwash', 'seafoam', 'spindrift', 'whitecap', 'breaker', 'splashdown',
      'soak', 'soaking', 'sodden', 'drench', 'drenched', 'submerge', 'immerse',
      'engulf', 'sink', 'sinking', 'sunken', 'maritime', 'nautical', 'tidal',
      'pelagic', 'oceanic', 'marine', 'riverine', 'fluvial', 'rainfall',
      'downpour', 'cloudburst', 'sleet', 'snowfall', 'icicle', 'icicles',
      'permafrost', 'rime', 'floe', 'berg', 'iceberg', 'slush', 'meltwater',
      'spring', 'wellspring', 'cistern', 'aquifer', 'reservoir', 'fountain',
      'spout', 'siphon', 'eddy', 'ripple', 'rippling', 'lapping', 'billow',
      'briny', 'saline', 'brackish', 'freshet', 'rapids', 'cascade', 'cataract',
      'weir', 'sluice', 'millrace', 'millpond', 'oxbow', 'meander', 'braided',
      'braid', 'alluvium', 'alluvial', 'sediment', 'siltstone', 'washout',
      'washaway', 'erode', 'erosion', 'abrasion', 'hydraulic', 'hydrated',
      'dehydrate', 'moisture', 'humid', 'humidity', 'clammy', 'dank', 'soggy',
      'squall', 'seaward', 'seaborn', 'breakwater', 'jetty', 'pier', 'wharf',
      'quay', 'anchorage', 'mooring', 'shallows', 'shoal', 'abyssal', 'benthic',
      'pelagic', 'fathom', 'fathomless', 'crest', 'trough', 'seiche', 'swash',
    ],
    secondary: [
      'blue', 'wet', 'damp', 'mist', 'misty', 'dew', 'lake', 'pond', 'droplet',
      'drop', 'drops', 'flow', 'flowing', 'cold', 'cool', 'glacier', 'coral',
      'pearl', 'moon', 'tear', 'tears', 'vapor', 'cloudburst', 'drown', 'deep',
    ],
  },
  air: {
    core: [
      'wind', 'winds', 'windy', 'air', 'gust', 'gusts', 'gale', 'breeze', 'cyclone',
      'tornado', 'thunder', 'lightning', 'storm', 'tempest', 'zephyr', 'squall',
      'whirlwind', 'sky', 'skies', 'hurricane', 'twister', 'vortex', 'breath',
      'thunderbolt', 'thunderclap', 'updraft', 'aether', 'atmosphere', 'turbulence',
      'sirocco', 'electric', 'static', 'voltage',
      'draft', 'draught', 'flurry', 'waft', 'wafting', 'puff', 'gusting',
      'bluster', 'blustery', 'squalling', 'howl', 'howling', 'roar', 'roaring',
      'shriek', 'shrieking', 'wail', 'wailing', 'keening', 'hiss', 'hissing',
      'whistle', 'whistling', 'funnel', 'waterspout', 'mesocyclone', 'vortexes',
      'spiral', 'spiraling', 'swirl', 'swirling', 'twirl', 'twirling', 'eddying',
      'currents', 'airflow', 'crosswind', 'headwind', 'tailwind', 'updrafts',
      'downdraft', 'thermal', 'thermalic', 'barometric', 'stratosphere',
      'ionosphere', 'exosphere', 'aerial', 'aery', 'airy', 'ventus', 'zephyrous',
      'boreal', 'borealis', 'mirage', 'shimmer', 'shimmering', 'flickerless',
      'flit', 'flitting', 'skitter', 'scurry', 'plumage', 'pinion', 'alighting',
      'uplift', 'lifted', 'loft', 'lofted', 'hurtle', 'hurtling', 'swoop',
      'swooping', 'dive', 'diving', 'plunge', 'plunging', 'careen', 'careening',
      'sough', 'soughing', 'susurrus', 'susurration', 'whiffling', 'whiff',
      'breezelet', 'airless', 'stifling', 'clamorous', 'raucous', 'cacophony',
      'cacophonous', 'crescendo', 'diminuendo', 'ostinato', 'cadence', 'refrain',
      'chorus', 'antiphon', 'harmonics', 'resonance', 'resonant', 'reverberate',
      'reverberation', 'sonorous', 'stentorian', 'clarion', 'pealing', 'peal',
      'tolling', 'toll', 'chime', 'chimes', 'carillon', 'bellwether', 'harbinger',
      'presage', 'foreshadow', 'portend', 'augury', 'augur', 'auspice', 'omen',
      'skyward', 'skyscape', 'heavensward', 'zenith', 'meridian', 'solstice',
    ],
    secondary: [
      'cloud', 'clouds', 'cloudy', 'blow', 'blowing', 'swift', 'fast', 'whisper',
      'whispering', 'feather', 'feathers', 'flight', 'fly', 'flying', 'soaring',
      'soar', 'bolt', 'high', 'hollow', 'echo', 'song', 'silence', 'sigh',
      'kite', 'wing', 'wings', 'float', 'floating', 'drift', 'drifting',
    ],
  },
  earth: {
    core: [
      'earth', 'stone', 'stones', 'rock', 'rocks', 'boulder', 'ground', 'soil',
      'mountain', 'quake', 'quakes', 'tremor', 'terra', 'land', 'dirt', 'granite',
      'pebble', 'cliff', 'roots', 'root', 'iron', 'ore', 'steel', 'crystal',
      'geode', 'obsidian', 'basalt', 'quarry', 'cavern', 'cave', 'adamant',
      'titan', 'golem', 'bedrock', 'sandstone',
      'sand', 'sands', 'silt', 'clay', 'loam', 'peat', 'chalk', 'flint', 'shale',
      'slate', 'marble', 'feldspar', 'quartz', 'amethyst', 'onyx', 'jade',
      'emerald', 'ruby', 'sapphire', 'topaz', 'opal', 'meteorite', 'meteor',
      'asteroid', 'geological', 'tectonic', 'fault', 'faultline', 'crevasse',
      'chasm', 'gorge', 'ravine', 'canyon', 'mesa', 'butte', 'plateau', 'summit',
      'ridge', 'crag', 'bluff', 'outcrop', 'moraine', 'scree', 'talus', 'gravel',
      'grit', 'cobble', 'cobblestone', 'paving', 'masonry', 'foundation',
      'keystone', 'arch', 'column', 'obelisk', 'monolith', 'menhir', 'dolmen',
      'tumulus', 'burrow', 'warren', 'den', 'lair', 'grotto', 'catacomb',
      'sepulcher', 'cairn', 'barrow', 'tundra', 'steppe', 'prairie', 'savanna',
      'desert', 'oasis', 'badlands', 'moor', 'heath', 'glen', 'vale', 'deltaic',
      'geodeheart', 'lode', 'seam', 'vein', 'strata', 'stratified', 'foliation',
      'cleavage', 'fissure', 'fissured', 'fracture', 'fractured', 'shatter',
      'shattered', 'splinter', 'splintered', 'crumbled', 'crumbling', 'toppled',
      'toppling', 'subsidence', 'subsided', 'collapsed', 'collapsing', 'crumble',
      'bedrockborn', 'stoneborn', 'earthborn', 'earthblood', 'telluric',
      'geomancy', 'geomancer', 'dowsing', 'dowser', 'lodestone', 'magnetite',
      'hematite', 'ironstone', 'marl', 'tufa', 'pumice', 'scoria', 'breccia',
      'conglomerate', 'gneiss', 'schist', 'migmatite', 'pluton', 'batholith',
      'sill', 'dike', 'fumarole', 'caldera', 'crater', 'vent', 'lavaflow',
    ],
    secondary: [
      'heavy', 'hard', 'solid', 'deep', 'moss', 'mossy', 'vine', 'vines', 'bloom',
      'forest', 'tree', 'trees', 'grow', 'growth', 'dust', 'dusty', 'brown',
      'gold', 'golden', 'ancient', 'sturdy', 'mighty', 'sand', 'field', 'meadow',
      'thorn', 'thorns', 'bark', 'leaf', 'leaves',
    ],
  },
  light: {
    core: [
      'light', 'lights', 'holy', 'hallowed', 'sacred', 'divine', 'radiance', 'luminous',
      'lumen', 'dawn', 'daybreak', 'sunburst', 'sanctify', 'sanctified', 'bless',
      'blessed', 'blessing', 'consecrate', 'purify', 'pure', 'halo', 'aegis', 'grace',
      'mercy', 'seraph', 'angel', 'heaven', 'celestial', 'golden', 'glimmer', 'glory',
      'glorious', 'faith', 'prayer', 'vigil', 'ward', 'halcyon', 'solstice', 'illumine',
      'beacon', 'lantern', 'starlight', 'moonlight', 'aurora', 'prism', 'judgement',
      'sacrament', 'sanctity', 'saintly', 'beatific', 'ethereal', 'empyrean',
      'celestine', 'cherubic', 'seraphic', 'angelic', 'archangel', 'host',
      'choir', 'hymn', 'canticle', 'psalm', 'litany', 'censer', 'thurible',
      'reliquary', 'icon', 'iconography', 'mosaic', 'fresco', 'stained',
      'rose window', 'sunbeam', 'moonbeam', 'starbeam', 'daystar', 'morningstar',
      'evenstar', 'vespertine', 'matutinal', 'crepuscular', 'gilded', 'gilt',
      'lustrous', 'lucent', 'translucent', 'opalescent', 'iridescent',
      'incandescent', 'fluorescent', 'phosphorescent', 'candescent', 'brilliant',
      'scintillant', 'coruscant', 'fulgent', 'refulgent', 'splendent',
      'clarion', 'clarioncall', 'hallowing', 'consecration', 'benediction',
      'absolution', 'penance', 'piety', 'devotion', 'zeal', 'fervor',
      'devout', 'pious', 'righteous', 'just', 'judicious', 'verity', 'verityful',
      'theurgy', 'theurgic', 'hierophant', 'hieratic', 'sacerdotal', 'clerical',
      'pontifical', 'episcopal', 'pontiff', 'prelate', 'acolyte', 'novice',
      'ordinance', 'ordain', 'ordained', 'votary', 'votarist', 'oblative',
      'oblations', 'tithing', 'offering', 'oblation', 'libation', 'eucharist',
      'viaticum', 'lauds', 'complines', 'compline', 'rosary', 'rosaries',
      'breviary', 'missal', 'lectionary', 'antiphon', 'canticle', 'trisagion',
      'hosanna', 'alleluia', 'hallelujah', 'doxology', 'gloria', 'kyrie',
      'sanctus', 'agnus', 'benedicite', 'magnificat', 'jubilee', 'jubilant',
    ],
    secondary: [
      'bright', 'shine', 'shining', 'radiant', 'glow', 'white', 'silver', 'pale',
      'hope', 'kindness', 'heal', 'healing', 'mend', 'restore', 'cleanse', 'chaste',
      'truth', 'oath', 'vow', 'crown', 'saint', 'martyr', 'cherub', 'vesper',
      'matins', 'lauds', 'candle', 'incense', 'altar', 'temple', 'shrine',
    ],
  },
  dark: {
    core: [
      'dark', 'darkness', 'shadow', 'shadows', 'shade', 'shades', 'night', 'midnight',
      'void', 'abyss', 'abyssal', 'curse', 'cursed', 'hex', 'hexed', 'blight',
      'blighted', 'wither', 'withering', 'rot', 'rotting', 'decay', 'corrupt',
      'corrupted', 'corruption', 'malice', 'malefic', 'dread', 'terror', 'horror',
      'gloom', 'umbra', 'penumbra', 'eclipse', 'oblivion', 'nether', 'infernal',
      'demon', 'devil', 'fiend', 'wraith', 'specter', 'phantom', 'ghoul', 'grave',
      'graveborn', 'necro', 'necromancy', 'soul', 'souls', 'blood', 'sanguine',
      'drain', 'leech', 'hollow', 'sorrow', 'despair', 'doom', 'doomed', 'ruin',
      'shadowed', 'shaded', 'sunless', 'starless', 'moonless', 'lightless',
      'lambentless', 'gloaming', 'gloam', 'nightfall', 'nightshade', 'nightmare',
      'nightmarish', 'horrific', 'gruesome', 'macabre', 'morbid', 'ghastly',
      'grisly', 'baleful', 'baneful', 'malign', 'malignant', 'malevolent',
      'sinister', 'ominous', 'portentous', 'fateful', 'doomful', 'ruinous',
      'withering', 'blighting', 'blighted', 'wasting', 'wizened', 'withered',
      'shrivelled', 'shriveled', 'mummified', 'desiccated', 'desiccation',
      'corpse', 'corpses', 'carrion', 'cadaver', 'cadaverous', 'skeletal',
      'skeleton', 'bonewhite', 'marrow', 'entrails', 'viscera', 'gore', 'gory',
      'bloody', 'bleeding', 'hemorrhage', 'exsanguine', 'sanguinary', 'cruor',
      'ichor', 'effigy', 'hexes', 'hexing', 'cursing', 'curses', 'spellbind',
      'bewitch', 'bewitched', 'ensorcel', 'occult', 'esoteric', 'eldritch',
      'chthonic', 'telluric', 'sepulchral', 'funereal', 'funerary', 'mortuary',
      'obituary', 'requiem', 'dirge', 'elegy', 'threnody', 'lament', 'lamentation',
      'nocturne', 'nocturnal', 'nocturn', 'darkling', 'darksome', 'dusky',
      'duskward', 'twilit', 'crepuscle', 'shadowlands', 'shadowplay', 'umbral',
      'umbrage', 'umbrageous', 'adumbration', 'adumbrate', 'obfuscate',
      'obscuration', 'obscurant', 'occultation', 'eclipsed', 'eclipsing',
      'ecliptic', 'penumbral', 'antumbra', 'vespertine', 'vespers', 'matins',
      'vigilkeeping', 'dirgeful', 'threnodial', 'elegiac', 'epitaph', 'epitaphs',
      'sepulture', 'interment', 'inhume', 'inhumed', 'entomb', 'entombed',
      'interred', 'mortis', 'rigor', 'rigormortis', 'skeletal', 'ossific',
      'ossuary', 'charnel', 'necropolis', 'catacombal', 'cryptic', 'undercroft',
    ],
    secondary: [
      'black', 'blackened', 'deep', 'cold', 'quiet', 'still', 'silent', 'creep',
      'crawl', 'creeping', 'biting', 'bitter', 'hunger', 'hungry', 'thirst',
      'famine', 'plague', 'pestilence', 'miasma', 'smog', 'fog', 'mist', 'dusk',
      'twilight', 'moon', 'raven', 'crow', 'serpent', 'spider', 'wolf', 'coffin',
      'tomb', 'crypt', 'ossuary', 'bone', 'bones', 'skull', 'ash', 'thorn',
    ],
  },
};

const INTENSIFIERS = new Set([
  'great', 'greater', 'grand', 'mighty', 'ancient', 'eternal', 'sacred', 'divine',
  'almighty', 'boundless', 'limitless', 'ultimate', 'supreme', 'cosmic', 'primal',
  'pure', 'true', 'vast', 'endless', 'undying', 'furious', 'wrathful', 'royal',
  'savage', 'violent', 'powerful', 'unstoppable', 'cataclysmic', 'world',
  'shattering', 'roaring', 'howling', 'searing', 'terrible', 'dread',
  'legendary', 'mythic', 'titanic', 'colossal', 'ruinous', 'absolute',
]);

const STOPWORDS = new Set([
  'i', 'a', 'an', 'the', 'and', 'or', 'but', 'to', 'of', 'with', 'without', 'my',
  'me', 'you', 'your', 'it', 'its', 'is', 'are', 'was', 'be', 'been', 'being',
  'by', 'from', 'in', 'on', 'at', 'as', 'so', 'that', 'this', 'these', 'those',
  'for', 'am', 'cast', 'casting', 'spell', 'chant', 'will', 'shall', 'let',
  'oh', 'o', 'upon', 'into', 'through', 'we', 'us', 'our', 'all', 'then', 'than',
  'now', 'here', 'there', 'where', 'when', 'who', 'what', 'do', 'does', 'did',
  'have', 'has', 'had', 'not', 'no', 'yes', 'if', 'else', 'out', 'up',
  'down', 'over', 'under', 'again', 'once', 'come', 'forth', 'rise', 'rising',
  'call', 'bring', 'give', 'take', 'make', 'command', 'commanding',
  'hear', 'see', 'feel', 'know', 'like', 'just', 'very', 'too', 'more', 'most',
]);

// ---------------------------------------------------------------------------
// Word utilities
// ---------------------------------------------------------------------------

const WORD_RE = /[A-Za-z][A-Za-z']*/g;

export function normalizeWord(raw) {
  return String(raw).toLowerCase().replace(/'s$/g, '').replace(/[^a-z]/g, '');
}

/** Build fast lookup tables: word -> { element, tier, weight }. */
const WORD_LOOKUP = (() => {
  const map = new Map();
  for (const el of ELEMENTS) {
    for (const w of LEXICON[el].core) {
      if (!map.has(w)) map.set(w, { lexicon: w, element: el, tier: 'core', weight: 1 });
    }
  }
  for (const el of ELEMENTS) {
    for (const w of LEXICON[el].secondary) {
      if (!map.has(w)) map.set(w, { lexicon: w, element: el, tier: 'secondary', weight: 0.5 });
    }
  }
  return map;
})();

/**
 * Resolve a typed word to a lexicon entry, forgiving small typos.
 * Exact matches always win; typo'd matches are cached because analysis runs on
 * every keystroke and this scan is over a few hundred words.
 */
const FUZZY_CACHE = new Map();

function commonPrefix(a, b) {
  let i = 0;
  while (i < a.length && i < b.length && a[i] === b[i]) i++;
  return i;
}

/** Distance between two words for keyword matching (single slip only). */
function keywordDistance(a, b) {
  return editDistance(a, b, 1);
}

/*
 * Word families.
 *
 * "If a keyword is heaven then heavenly should work." The lexicon already lists
 * many inflections by hand — flame/flames/flaming, burn/burning/burnt — but that
 * is a list someone has to remember to extend, and it never keeps up: `heaven`
 * was in it while `heavenly`, `heavens` and `heavenward` were not, so the same
 * element was reachable by one form of a word and invisible in the others.
 *
 * Rather than enumerate more forms, the stem is recognised. A typed word that is
 * a lexicon word plus a common derivational ending resolves to that word: -ly,
 * -ed, -ing, -s, -en, -er, -est, -ness, -ful, -less, -ment, -al, -ic, -ish,
 * -y. The stem has to be in the lexicon already and to be long enough that the
 * ending is really an ending — `ice` must not become `ic`, and `air` must not
 * lose its `r` to a suffix.
 *
 * This only ever *adds* reach: an exact hit still wins, and a word resolves
 * through at most one suffix, so "heavenliness" is not chased down three levels.
 */
/*
 * Longest first, and that ordering is load-bearing: `s` is a suffix of almost
 * everything, so a shortest-first scan strips "heavenliness" to "heavenlines"
 * and stops. Sorting by length also keeps the nested rebuild from being reached
 * through a one-letter ending that was never the real one.
 */
const FAMILY_SUFFIXES = [
  'lessness', 'fulness', 'ness', 'ment', 'less', 'ful', 'ing', 'est', 'ish',
  'ed', 'en', 'er', 'ly', 'al', 'ic', 'y', 's',
].sort((a, b) => b.length - a.length);

function familyLookup(word, depth = 0) {
  if (depth > 2) return null;
  // A rebuilt stem is one syllable shorter than a word straight from the chant,
  // so the length floor relaxes with depth rather than rejecting "heavenli".
  /*
   * Four letters is enough at the top level.
   *
   * Five was the first guess and it silently excluded the shortest and most
   * common plurals — "reds", "suns", "airs" — which then fell through to the typo
   * pass and were charged a slip for being grammatically correct. A four-letter
   * word with a one-letter ending still leaves a three-letter stem, which is as
   * short as any lexicon word gets.
   */
  if (word.length < (depth === 0 ? 4 : 4)) return null;
  for (const suffix of FAMILY_SUFFIXES) {
    if (!word.endsWith(suffix)) continue;
    /*
     * The stem has to be substantial enough to be a word in its own right —
     * three letters minimum — but not so much that a legitimate two-suffix
     * derivation is refused for being long. The earlier guard compared the
     * *word* length to the suffix and rejected "heavenliness" -> "heavenli"
     * before the rebuild could reach "heaven".
     */
    if (word.length - suffix.length < 3) continue;
    const stem = word.slice(0, -suffix.length);
    const entry = WORD_LOOKUP.get(stem);
    if (entry) return entry;
    /*
     * The `y`/`i` alternation, checked on the stem *here* rather than only at the
     * end of the function.
     *
     * English turns a final `y` into `i` before a vowel ending: heavenly ->
     * heavenliness, holy -> holiness, happy -> happiness. So a stripped stem
     * ending in `i` came from a word ending in `y`, and putting that back is
     * what makes the long derivations reach their element.
     *
     * This has to happen *inside* the loop and *before* recursing. The first
     * attempt did it after the loop, which only ever ran for a word that already
     * matched some suffix — and "heavenli", having had both its endings eaten,
     * matches nothing, so the function returned before reaching the check. That
     * is why "holiness" (one strip, one restore) worked while "heavenliness"
     * (two strips) did not.
     */
    if (stem.endsWith('i')) {
      const restored = `${stem.slice(0, -1)}y`;
      const asY = WORD_LOOKUP.get(restored) || (depth < 2 ? familyLookup(restored, depth + 1) : null);
      if (asY) return asY;
    }
    /*
     * One rebuild.
     *
     * "heavenliness" is `heaven` + `ly` + `ness`, so the first strip leaves
     * "heavenli", which is not a word. Rather than enumerate stacked endings
     * (there are dozens), the stripped stem is offered back to this function
     * once — which is enough for the ordinary two-suffix derivations and stops
     * well short of chasing arbitrary word salad. The depth cap is what keeps it
     * from re-entering forever.
     */
    if (depth < 2) {
      const nested = familyLookup(stem, depth + 1);
      if (nested) return nested;
    }
    /*
     * A doubled consonant before the ending: "flaming" -> "flam", "burned" ->
     * "burn" is direct, but "stunned" -> "stun" is not, and neither is
     * "flitted" -> "flit". Dropping the doubled letter finds the real stem.
     */
    if (stem.length > 3 && stem[stem.length - 1] === stem[stem.length - 2]) {
      const single = WORD_LOOKUP.get(stem.slice(0, -1));
      if (single) return single;
    }
    /*
     * A silent `e` the ending swallowed: "blazing" -> "blaz" -> "blaze",
     * "shining" -> "shin" -> "shine". Restoring it is what makes every -ing form
     * of an -e verb reach its own element instead of falling to a typo guess.
     */
    const restored = WORD_LOOKUP.get(`${stem}e`);
    if (restored) return restored;
  }
  return null;
}

function lookupWord(word) {
  const exact = WORD_LOOKUP.get(word);
  if (exact) return { ...exact, typo: 0 };

  const cached = FUZZY_CACHE.get(word);
  if (cached !== undefined) return cached;

  /*
   * Families are checked before the typo pass and scored as *correct*, not as
   * slips. A player who writes "heavenly" spelled it right; charging them the
   * typo penalty would mean the same word counted for less depending on its
   * grammar, which is the opposite of what was asked for.
   */
  const family = familyLookup(word);
  if (family) {
    const hit = { ...family, typo: 0, inflected: word };
    if (FUZZY_CACHE.size > 4000) FUZZY_CACHE.clear();
    FUZZY_CACHE.set(word, hit);
    return hit;
  }

  // Never "correct" a short function word onto a keyword — "cast" is one edit
  // from "gust" but obviously isn't a spell component.
  // Keyword matching stays conservative: only a single slip is forgiven.
  // Looser matching here would let ordinary prose ("hello" -> "hollow",
  // "friend" -> "thorns") accidentally summon an element.
  let best = null;
  if (!STOPWORDS.has(word) && word.length >= 4) {
    let bestDist = 2;
    for (const [candidate, entry] of WORD_LOOKUP) {
      if (Math.abs(candidate.length - word.length) > 1) continue;
      const dist = keywordDistance(word, candidate);
      if (dist >= bestDist) continue;
      // Only forgive slips that keep the word recognisable. Requiring a shared
      // opening keeps real typos ("shadwo", "curze", "firebal") and rejects
      // ordinary words that happen to sit one edit away ("friend" -> "fiend",
      // "bless" -> "bliss"), which would otherwise summon an element from prose.
      if (dist === 1 && commonPrefix(word, candidate) < Math.min(3, Math.floor(word.length * 0.6))) {
        continue;
      }
      bestDist = dist;
      best = entry;
    }
    // `lexicon` is the dictionary spelling, so a caller can say what the slip
    // was read as ("burnning" -> "burning") instead of echoing the typo back.
    if (best) best = { ...best, typo: bestDist };
  }

  if (FUZZY_CACHE.size > 4000) FUZZY_CACHE.clear();
  FUZZY_CACHE.set(word, best);
  return best;
}

/**
 * Damerau-Levenshtein distance (optimal string alignment).
 * Small, dependency-free, and good enough for catching a mistyped spell name.
 */
export function editDistance(a, b, max = 99) {
  const s1 = String(a);
  const s2 = String(b);
  if (s1 === s2) return 0;
  if (Math.abs(s1.length - s2.length) > max) return max + 1;
  const n = s1.length;
  const m = s2.length;
  if (n === 0) return m;
  if (m === 0) return n;

  let prevPrev = null;
  let prev = new Array(m + 1);
  let curr = new Array(m + 1);
  for (let j = 0; j <= m; j++) prev[j] = j;

  for (let i = 1; i <= n; i++) {
    curr[0] = i;
    let rowMin = curr[0];
    for (let j = 1; j <= m; j++) {
      const cost = s1[i - 1] === s2[j - 1] ? 0 : 1;
      let value = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
      // transposition (teh -> the, frieball -> fireball)
      if (
        prevPrev &&
        i > 1 &&
        j > 1 &&
        s1[i - 1] === s2[j - 2] &&
        s1[i - 2] === s2[j - 1]
      ) {
        value = Math.min(value, prevPrev[j - 2] + 1);
      }
      curr[j] = value;
      if (value < rowMin) rowMin = value;
    }
    prevPrev = prev;
    prev = curr;
    curr = new Array(m + 1);
    if (rowMin > max) return max + 1;
  }
  return prev[m];
}

/** How many typos a word of this length may contain and still be recognised. */
export function typoBudget(word) {
  const len = String(word).length;
  if (len <= 3) return 0; // too short to guess safely
  if (len <= 5) return 1;
  return 2;
}

/** True when every edit is a single slip (not one 2+ character rewrite). */
export function isSpreadTypo(got, want, budget) {
  if (budget < 2) return true;
  // Removing each single character must leave something within `budget - 1`
  // of the target; otherwise the words merely look similar (fireball/waterball).
  for (let i = 0; i < got.length; i++) {
    const shorter = got.slice(0, i) + got.slice(i + 1);
    if (editDistance(shorter, want, budget - 1) <= budget - 1) return true;
  }
  return false;
}

/**
 * Canonical spelling of a word, used for rhyme matching. Normalises common
 * English digraphs, silent final e, and final y-as-vowel so that pairs like
 * "tree"/"sea", "fire"/"desire" and "light"/"night" compare correctly.
 */
export function phoneticWord(rawWord) {
  let w = normalizeWord(rawWord);
  if (!w) return '';
  w = w
    .replace(/eigh/g, 'ei')
    .replace(/igh/g, 'i')
    .replace(/ough/g, 'o')
    .replace(/augh/g, 'a')
    .replace(/ph/g, 'f')
    .replace(/ck/g, 'k')
    .replace(/qu/g, 'kw')
    .replace(/x/g, 'ks')
    .replace(/wh/g, 'w')
    .replace(/gh/g, '')
    .replace(/dg/g, 'j')
    .replace(/tch/g, 'ch')
    .replace(/c(?=[ei])/g, 's')
    .replace(/c/g, 'k')
    .replace(/z/g, 's');
  // Silent final e, but keep doubled vowels like "tree" or "blue".
  if (w.length > 3 && w.endsWith('e') && !/[aeiou]e$/.test(w.slice(-3))) {
    w = w.slice(0, -1);
  }
  // Final y acts as a vowel: sky -> ski, destiny -> destini.
  if (w.length > 2 && w.endsWith('y')) w = w.slice(0, -1) + 'i';
  return w;
}

const VOWELS = 'aeiou';

/** Map a written vowel group to a rough sound class. */
export function vowelClass(rawVowel, atWordEnd = false) {
  // Normalise case and treat "y" as the vowel "i". The caller may append the
  // "w" of an ow/aw diphthong, so this string can be "ow" or "aw".
  const v = String(rawVowel).toLowerCase().replace(/y/g, 'i');

  // --- diphthongs and long vowels (check the raw spelling before rewriting) --
  // /aʊ/: down, town, ground, sound. "ou" before a consonant is the same sound.
  if (v === 'ow') return 'O';
  if (v === 'ou') return atWordEnd ? 'U' : 'O';
  // /uː/: you, through, true, blue, moon
  if (v === 'oo' || v === 'ue' || v === 'ew' || v === 'ui' || v === 'u') return 'U';
  // /iː/: tree, sea, beat, sky
  if (v === 'ee' || v === 'ea' || v === 'ie' || v === 'ey' || v === 'i') return 'I';
  // /eɪ/: rain, day, flame
  if (v === 'ai' || v === 'ay' || v === 'ei' || v === 'a') return 'A';
  // /oʊ/: stone, bone, hold
  if (v === 'oa' || v === 'oe' || v === 'o') return 'O';
  // /ɔɪ/: coin, boy
  if (v === 'oi' || v === 'oy') return 'Y';
  // /ɔː/: dawn, fall
  if (v === 'au' || v === 'aw' || v === 'al') return 'W';
  // /ɛ/: bed, flame (after the silent e is stripped)
  if (v === 'e') return 'E';
  // Fall back to the first letter so anything unrecognised is at least stable.
  return v.slice(0, 1).toUpperCase();
}


/**
 * Reduce a trailing consonant cluster to something comparable.
 * Plurals and final clusters often differ on paper while still rhyming aloud
 * ("deep" / "sleeps", "ground" / "downs").
 */
function consonantKey(consonants) {
  let c = consonants.replace(/w/g, '');
  // sibilant plural / third person: p+s, k+s behave like p, k
  c = c.replace(/^(s|z)$/, '');
  c = c.replace(/(s|z)$/, '');
  // Common equivalent clusters.
  c = c.replace(/^d$/, 'd').replace(/^t$/, 't');
  c = c.replace(/ght$/, 't');
  return c;
}

/**
 * Rhyme signature of a word: its final vowel sound class plus the consonants
 * that follow it. Two words rhyme best when both match.
 */
export function rhymeSignature(rawWord) {
  const w = phoneticWord(rawWord);
  if (!w) return null;
  let i = w.length - 1;
  while (i >= 0 && !VOWELS.includes(w[i])) i--;
  if (i < 0) return null;
  let start = i;
  while (start > 0 && VOWELS.includes(w[start - 1])) start--;
  let vowel = w.slice(start, i + 1);
  let consonants = w.slice(i + 1);
  // A trailing "w" belongs to the vowel sound (down -> dow + n).
  if (consonants.startsWith('w')) {
    vowel += 'w';
    consonants = consonants.slice(1);
  }
  // "ou" is /uː/ at the end of a word (you, through) but /aʊ/ before a
  // consonant (ground, sound), so pass that distinction through.
  const atWordEnd = consonants.length === 0;
  const cls = vowelClass(vowel, atWordEnd);
  const cKey = consonantKey(consonants);
  return {
    key: cls + cKey,
    rawKey: cls + consonants,
    vowelClass: cls,
    consonants,
    consonantKey: cKey,
  };
}

/** Backwards-compatible key for display/debug. */
export function rhymeKey(rawWord) {
  const sig = rhymeSignature(rawWord);
  return sig ? sig.key : '';
}

/** Strength of a rhyme between two words: 0 (none) .. 1 (perfect). */
export function rhymeStrength(wordA, wordB) {
  const a = normalizeWord(wordA);
  const b = normalizeWord(wordB);
  if (!a || !b) return 0;
  if (a === b) return 0.6; // repeating the exact same word is a weak rhyme
  const sa = rhymeSignature(a);
  const sb = rhymeSignature(b);
  if (!sa || !sb) return 0;

  // Identical full signature => true rhyme. Very short signatures are a touch
  // weaker because they match a lot of words.
  if (sa.rawKey === sb.rawKey) {
    return Math.min(1, 0.84 + Math.min(2, sa.rawKey.length) * 0.05);
  }
  // Same vowel + equivalent consonants after plural/normalisation
  // (deep / sleeps, ground / downs).
  if (sa.key === sb.key && sa.key.length > 1) {
    return 0.8;
  }
  // One ending inside the other: desire / fire, thorn / born, moon / spoon.
  const minLen = Math.min(sa.rawKey.length, sb.rawKey.length);
  if (minLen >= 2 && (sa.rawKey.endsWith(sb.rawKey) || sb.rawKey.endsWith(sa.rawKey))) {
    return 0.86;
  }
  // Same vowel sound, and one consonant cluster starts the same way as the
  // other: ground / down, storm / warm.
  const firstA = sa.consonantKey.slice(0, 1);
  const firstB = sb.consonantKey.slice(0, 1);
  if (sa.vowelClass === sb.vowelClass && firstA && firstA === firstB) {
    return 0.72;
  }
  // Same vowel sound and the same final consonant: stone / own.
  const lastA = sa.consonantKey.slice(-1);
  const lastB = sb.consonantKey.slice(-1);
  if (sa.vowelClass === sb.vowelClass && lastA && lastA === lastB) {
    return 0.7;
  }
  // Assonance: same vowel sound, different consonants (blaze / wave).
  if (sa.vowelClass === sb.vowelClass) return 0.36;
  // Consonance: same ending cluster, different vowel (stone / mine).
  const minC = Math.min(sa.consonants.length, sb.consonants.length);
  if (minC >= 2 && sa.consonants === sb.consonants) return 0.3;
  return 0;
}

// ---------------------------------------------------------------------------
// Chant analysis
// ---------------------------------------------------------------------------

function emptyAnalysis() {
  return {
    power: 1,
    charge: 0,
    damage: 0,
    element: 'arcane',
    elementInfo: ELEMENT_INFO.arcane,
    title: 'Arcane Flicker',
    tier: 'Flicker',
    tokens: [],
    words: [],
    wordCount: 0,
    keywordCount: 0,
    lines: [],
    lineCount: 0,
    elementStrength: 0,
    elementPts: 0,
    lengthStrength: 0,
    lengthPts: 0,
    rhymeStrength: 0,
    rhymePts: 0,
    rhymePairs: 0,
    rhymeScore: 0,
    offStrength: 0,
    offPts: 0,
    namedBonus: 0,
    elementRaw: 0,
    elementScores: Object.fromEntries(ELEMENTS.map((el) => [el, 0])),
    breakdown: { length: 0, element: 0, rhyme: 0, offkey: 0, name: 0 },
  };
}

const TIERS = ['Flicker', 'Cantrip', 'Rite', 'Greater Rite', 'Grand Rite', 'Cataclysm', 'Worldbreaker'];

export function powerTier(power) {
  if (power < 1.35) return 'Flicker';
  if (power < 1.75) return 'Cantrip';
  if (power < 2.35) return 'Rite';
  if (power < 3.1) return 'Greater Rite';
  if (power < 4.0) return 'Grand Rite';
  if (power < 5.4) return 'Cataclysm';
  return 'Worldbreaker';
}

/** The old generated name must not turn into a different generic spell. */
export function namesGenericCantrip(text) {
  const words = String(text || '').toLowerCase().match(/[a-z]+/g) || [];
  return words.includes('cantrip') && words.some((word) => ELEMENTS.includes(word));
}

/** Generic cantrips are no longer castable; named basic spells are unaffected. */
export function isGenericCantrip(analysis) {
  return Boolean(analysis && analysis.tier === 'Cantrip' && !analysis.basic && !analysis.basicId && !analysis.ability && !analysis.abilityId && !analysis.spellbookSpell);
}

export function powerTitle(element, power) {
  const tier = powerTier(power);
  if (tier === 'Cantrip') return 'Unbound chant';
  const name = (ELEMENT_INFO[element] || ELEMENT_INFO.arcane).name;
  return `${name} ${tier}`;
}

/** Tokenize text into words with positions. */
function tokenize(text) {
  const tokens = [];
  WORD_RE.lastIndex = 0;
  let m;
  while ((m = WORD_RE.exec(text))) {
    tokens.push({
      raw: m[0],
      word: normalizeWord(m[0]),
      start: m.index,
      end: m.index + m[0].length,
    });
  }
  return tokens;
}

/**
 * Analyze a chant.
 * @param {string} text
 * @returns {object} analysis
 */
export function analyzeChant(text, { named = false, bareIsFull = false } = {}) {
  const raw = String(text || '');
  const analysis = emptyAnalysis();
  const tokens = tokenize(raw);
  if (!tokens.length) return analysis;

  const elementScores = Object.fromEntries(ELEMENTS.map((el) => [el, 0]));
  const classified = [];

  /*
   * Repeating a word is not repeating a spell.
   *
   * Every word is counted as it is spoken, and each use after the first pays
   * geometrically less until it pays nothing at all (see `repeatWeight`). Saying
   * "fire fire fire" is one idea said three times, so it should be worth one
   * idea — not three. This is tracked per word across the whole chant, because
   * the point is the *vocabulary*, not the position.
   */
  const wordUses = new Map();
  tokens.forEach((t, i) => {
    let type = 'neutral';
    let element = null;
    let weight = 0.1;
    let typo = 0;
    let lexicon = null;

    const uses = (wordUses.get(t.word) || 0) + 1;
    wordUses.set(t.word, uses);
    const repeat = repeatWeight(uses);

    const hit = lookupWord(t.word);
    if (hit) {
      type = hit.tier;
      element = hit.element;
      typo = hit.typo || 0;
      lexicon = hit.lexicon || t.word;
      // A guessed word is worth a little less than a correctly spelled one.
      weight = (typo ? Math.max(0.15, hit.weight * 0.75) : hit.weight) * repeat;
      elementScores[element] += weight;
    } else if (INTENSIFIERS.has(t.word)) {
      type = 'intensify';
      weight = 0.35 * repeat;
    } else if (STOPWORDS.has(t.word)) {
      type = 'stop';
      weight = 0.04 * repeat;
    } else {
      // A real, unrelated word: slight boost only.
      type = 'foreign';
      weight = 0.12;
    }

    classified.push({
      raw: t.raw,
      word: t.word,
      start: t.start,
      end: t.end,
      type,
      element,
      weight,
      typo,
      // The dictionary spelling this word resolved to (only meaningful when
      // `typo` is set), so the composer can name the correction.
      lexicon,
      // How much of this word's value survived the repeat rule (1 for the first
      // use, decaying after). Everything downstream scales by this.
      repeat,
    });
  });

  // Choose element purely from aligned keyword weight. There are no named
  // spells any more: a chant is whatever its words make it.
  let element = 'arcane';
  let best = 0;
  for (const el of ELEMENTS) {
    if (elementScores[el] > best + 0.0001) {
      best = elementScores[el];
      element = el;
    }
  }
  const hasElement = element !== 'arcane';
  const info = ELEMENT_INFO[element];

  // Mark alignment for highlighting.
  for (const t of classified) {
    t.aligned = hasElement && t.element === element;
    t.foreign = hasElement ? !!t.element && t.element !== element : !!t.element;
  }

  let alignedRaw = 0;
  let foreignRaw = 0;
  let neutralRaw = 0;
  let keywordCount = 0;

  /*
   * Every contribution is scaled by its repeat weight, so a word said five times
   * contributes what one word is worth, not five. The keyword *count* is what
   * drives the receipt and the mastery curve, so it counts fresh words only.
   */
  for (const t of classified) {
    if (!t.weight) continue;
    const fresh = t.type === 'name' || t.element ? t.repeat === 1 : t.repeat > 0.01;
    if (t.type === 'stop') {
      neutralRaw += 0.03 * t.repeat;
      continue;
    }
    if (t.type === 'name') {
      if (t.element === element) alignedRaw += t.weight;
      else foreignRaw += 1.1 * t.repeat;
      if (fresh) keywordCount++;
      continue;
    }
    if (t.element) {
      /*
       * Every elemental word is a keyword, not only the winning one.
       *
       * `keywordCount` used to rise only for words matching the chant's single
       * dominant element, which is right for the damage receipt — a fire chant
       * is not made stronger by saying "water" — and wrong for anything that
       * judges *vocabulary*. MANA ZONE asks for five keywords and names six
       * elements in a line; under the old rule a verse that named fire, water,
       * air, earth, light and dark scored three, because only the three fire
       * words matched the element it happened to pick. The spell was asking for
       * breadth and being handed a contest.
       *
       * So the count is vocabulary: each distinct elemental word counts once
       * wherever it points. Damage still comes from `alignedRaw`, which is
       * unchanged — a broader chant raises more signatures, not a bigger one.
       */
      if (fresh) keywordCount++;
      if (t.element === element) {
        alignedRaw += t.weight;
      } else {
        foreignRaw += t.weight * 0.7;
      }
      continue;
    }
    if (t.type === 'intensify') neutralRaw += 0.5 * t.repeat;
    else neutralRaw += 0.1 * t.repeat;
  }

  /*
   * Length counts *distinct* words, not keystrokes.
   *
   * If raw token count paid, "flame flame flame" would beat "flame": three words
   * is more length. But it is one word of vocabulary, and saying it three times
   * is not a longer chant — it is the same chant, louder. Distinct vocabulary is
   * the honest measure of how much a chant has to say.
   */
  const wordCount = tokens.length;
  const distinctWords = new Set(tokens.map((t) => t.word)).size;

  // ----- Length -----------------------------------------------------------
  const lengthStrength = Math.min(1, Math.pow(distinctWords / 20, 0.8));
  const lengthPts = 0.95 * lengthStrength;

  // ----- Element alignment ------------------------------------------------
  const elementStrength = hasElement ? 1 - Math.exp(-alignedRaw / 3.2) : 0;
  const elementPts = 1.85 * elementStrength;

  // ----- Off-key / filler words (slight) ---------------------------------
  const offStrength = 1 - Math.exp(-(foreignRaw * 0.55 + neutralRaw * 0.35) / 6);
  const offPts = 0.42 * offStrength;

  // ----- Lines & rhyme ----------------------------------------------------
  const rawLines = raw.split('\n');
  const lines = [];
  for (const line of rawLines) {
    const lineTokens = tokenize(line);
    if (!lineTokens.length) continue;
    const last = lineTokens[lineTokens.length - 1];
    lines.push({
      text: line.trim(),
      lastWord: last.raw,
      key: rhymeKey(last.raw),
      tokenCount: lineTokens.length,
    });
  }

  const pairs = [];
  for (let i = 0; i < lines.length; i++) {
    for (let j = i + 1; j < lines.length; j++) {
      let strength = rhymeStrength(lines[i].lastWord, lines[j].lastWord);
      if (strength <= 0) continue;
      // Adjacent lines are worth more than distant ones.
      const distance = j - i;
      if (distance > 1) strength *= 0.7 / distance;
      // Only true rhymes are "rhymes"; assonance counts for a little.
      strength = strength < 0.5 ? strength * 0.5 : strength;
      pairs.push({ a: i, b: j, strength });
    }
  }
  const rhymeScore = pairs.reduce((sum, p) => sum + p.strength * p.strength, 0);
  const rhymeFactor = pairs.length ? 1 - Math.exp(-rhymeScore / 0.85) : 0;
  const rhymePts = 1.4 * rhymeFactor;

  /*
   * Chant craft: a bare name is half a spell, one line makes it whole, and every
   * line and word of power after that compounds. `rawPower` is what the words
   * themselves scored; `power` is what the arena actually deals.
   */
  const rawPower = 1 + lengthPts + elementPts + offPts + rhymePts;
  const strength = chantStrength(raw, { named, bareIsFull });
  // The half-power case scales the scored power rather than replacing it, so a
  // bare name is still a spell — just a weak one.
  let power = rawPower * strength.multiplier;
  power = Math.min(8.5, Math.round(power * 100) / 100);

  const tier = powerTier(power);
  const title = powerTitle(element, power);

  analysis.power = power;
  analysis.rawPower = Math.round(rawPower * 100) / 100;
  analysis.chantStrength = strength;
  analysis.charge = Math.min(1, (power - 1) / 6.2);
  analysis.damage = Math.round(12 * Math.pow(power, 1.7));
  analysis.element = element;
  analysis.elementInfo = info;
  analysis.tier = tier;
  analysis.title = title;

  analysis.tokens = classified;
  analysis.words = classified.map((t) => t.word);
  analysis.wordCount = wordCount;
  analysis.keywordCount = keywordCount;
  analysis.lines = lines;
  analysis.lineCount = lines.length;
  analysis.elementStrength = elementStrength;
  analysis.elementPts = elementPts;
  analysis.lengthStrength = lengthStrength;
  analysis.lengthPts = lengthPts;
  analysis.rhymeStrength = rhymeFactor;
  analysis.rhymePts = rhymePts;
  analysis.rhymePairs = pairs.length;
  analysis.rhymeScore = rhymeScore;
  analysis.offStrength = offStrength;
  analysis.offPts = offPts;
  analysis.elementRaw = alignedRaw;
  analysis.elementScores = elementScores;
  analysis.breakdown = {
    length: lengthPts,
    element: elementPts,
    rhyme: rhymePts,
    offkey: offPts,
    name: 0,
  };
  return analysis;
}

export { TIERS };
