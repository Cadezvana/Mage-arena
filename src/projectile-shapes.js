/** Silhouettes are chosen from the title, independent of element or damage. */
const RULES = [
  [/\b(?:hammer|maul|mallet)\b/, 'hammer'],
  [/\b(?:serpent|snake|wyrm|dragon|leviathan)\b/, 'serpent'],
  [/\b(?:orbit|orbital|planet|black hole|gravity well)\b/, 'orbit'],
  [/\b(?:lance|spear|javelin|dart|harpoon|arrow)\b|bolt of/, 'lance'],
  [/\b(?:sun|solar|sunfall|sunfire|sunburst|corona)\b/, 'sun'],
  [/\b(?:meteor|comet|falling star|firestorm)\b/, 'meteor'],
  [/\b(?:blade|sword|saber|sabre|dagger)\b/, 'sword'],
  [/\b(?:flower|blossom|bloom|lotus)\b/, 'blossom'],
  [/hurricane|tornado|cyclone|twister|maelstrom|whirlwind|vortex|whirl|storm|tempest|blizzard|gale|supercell/, 'vortex'],
  [/gate|portal|rift|maw/, 'portal'],
  [/moon|lunar|eclipse|crescent|sickle|penumbra|umbra|night/, 'crescent'],
  [/nova|supernova|star|flare|radiance|constellation|stell|judgement|judgment|zenith/, 'star'],
  [/tid|wave|surge|torrent|deluge|flood|riptide|tsunami/, 'wave'],
  [/whip|lash|chain|cascade/, 'chainshot'],
  [/crystal|prism|geode|glass|diamond|mirror|obsidian|gem/, 'crystals'],
  [/spike|fang|barb|thorn|needle|quake|tremor|seismic|fault|fissure|orogeny/, 'spikes'],
  [/swarm|mote|spark|hail|locust|moth|spore/, 'swarm'],
  [/ward|shield|veil|aegis|barrier|bulwark|canopy|rampart|fortress|sanctuary|shell|wall|cage|prison|screen|mantle|shroud|cloak|hide|skin/, 'wardplate'],
  [/pulse|heart|resonance|clap|boom|pressure|drain|siphon/, 'pulse'],
  [/wing|feather|plume|seraph|angel|ascend|rebirth|phoenix/, 'wings'],
  [/bone|skull|skeleton|ossuary|fossil|cairn|grave|tomb|relic|wither|rot|blight|hex|ruin/, 'bones'],
  [/eye|gaze|vigil|overseer/, 'eye'],
  [/hourglass|eternal|aeon|chrono|time|moment/, 'hourglass'],
  [/lightning|thunder|static|arc|jolt|ionis|ioniz|electro/, 'arc'],
  [/shard|splinter|slash|cut|edge/, 'shard'],
];

export function projectileShapeFor(name, substance = null) {
  const title = String(name || '').toLowerCase();
  for (const [pattern, shape] of RULES) if (pattern.test(title)) return shape;
  if (substance?.rocky || substance?.id === 'earth') return 'rock';
  if (substance?.shards) return 'shard';
  return 'orb';
}
