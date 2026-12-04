/**
 * MAGE ARENA — cosmetics.
 *
 * The things you wear, not the things you can do. A cosmetic never changes a
 * single number: same damage, same mana, same cooldown. That is the whole point
 * of separating it from the skill tree, which is where power lives.
 *
 * Four surfaces are summonable, and each is pulled for on its own:
 *   hat    headwear. Every entry is a wizard hat — pointed, brimmed or crowned.
 *   robe   the cloth, its darker underside, and the trim
 *   wand   the silhouette, wood and binding
 *   aura   shifting light and drifting motes
 *
 * Everything is a named preset rather than a colour picker, so every combination
 * is one somebody deliberately designed and the menu can render it as a swatch.
 *
 * Rarity runs common, rare, epic, legendary, mythic. A mythic is the top of the
 * ladder: rarer than a legendary and counted by the same pity clock, so it is
 * reachable rather than a lottery.
 *
 * @typedef {{ id: string, name: string, blurb: string, rarity: string,
 *             starter?: boolean, robe: number, robeDark: number, trim: number,
 *             wood: number, binding: number, sigil: number,
 *             hat?: string, hatColor?: number, hatAccent?: number, shape?: string,
 *             aura?: string, auraColor?: number, auraAccent?: number }} Cosmetic
 */

/** @type {Record<string, Cosmetic[]>} */
export const COSMETICS = {
  hat: [
    {
      id: "hood", name: "Scholar Hood",
      blurb: "The plain pointed hood every student is issued, and most keep for life.",
      rarity: "common", starter: true,
      robe: 0x2f4a63, robeDark: 0x22374a, trim: 0xc9a86a,
      wood: 0x5b3a26, binding: 0x2e1d14, sigil: 0x9a7cff,
      hat: "hood", hatColor: 0x22374a, hatAccent: 0xc9a86a,
    },
    {
      id: "brim", name: "Wanderer's Brim",
      blurb: "A traveller's brim with a crooked point. Good for sun and for hiding a face.",
      rarity: "common",
      robe: 0x2f4a63, robeDark: 0x22374a, trim: 0xc9a86a,
      wood: 0x5b3a26, binding: 0x2e1d14, sigil: 0x9a7cff,
      hat: "brim", hatColor: 0x3b3020, hatAccent: 0xc9a86a,
    },
    {
      id: "conical", name: "Apprentice Cone",
      blurb: "A tall plain cone, slightly too big. It marks you as someone still learning.",
      rarity: "common",
      robe: 0x2f4a63, robeDark: 0x22374a, trim: 0xc9a86a,
      wood: 0x5b3a26, binding: 0x2e1d14, sigil: 0x9a7cff,
      hat: "conical", hatColor: 0x2b3a4a, hatAccent: 0xb9a173,
    },
    {
      id: "benttip", name: "Crooked Cap",
      blurb: "A soft cap whose point has given up on standing straight.",
      rarity: "common",
      robe: 0x2f4a63, robeDark: 0x22374a, trim: 0xc9a86a,
      wood: 0x5b3a26, binding: 0x2e1d14, sigil: 0x9a7cff,
      hat: "benttip", hatColor: 0x2f3b2e, hatAccent: 0xa8b08a,
    },
    {
      id: "satchel", name: "Field Cap",
      blurb: "A short hat for weather, meant to be ruined and replaced.",
      rarity: "common",
      robe: 0x2f4a63, robeDark: 0x22374a, trim: 0xc9a86a,
      wood: 0x5b3a26, binding: 0x2e1d14, sigil: 0x9a7cff,
      hat: "satchel", hatColor: 0x453726, hatAccent: 0xc2a877,
    },
    {
      id: "circlet", name: "Silver Circlet",
      blurb: "Thin silver under a thin point. Ceremony, not armour.",
      rarity: "rare",
      robe: 0x2f4a63, robeDark: 0x22374a, trim: 0xc9a86a,
      wood: 0x5b3a26, binding: 0x2e1d14, sigil: 0x9a7cff,
      hat: "circlet", hatColor: 0xc9d4de, hatAccent: 0x6fd4ff,
    },
    {
      id: "horned", name: "Horned Cowl",
      blurb: "Two curved horns rising from a dark pointed cowl. Honest about its intentions.",
      rarity: "rare",
      robe: 0x2f4a63, robeDark: 0x22374a, trim: 0xc9a86a,
      wood: 0x5b3a26, binding: 0x2e1d14, sigil: 0x9a7cff,
      hat: "horned", hatColor: 0x2a2230, hatAccent: 0x8f5ce0,
    },
    {
      id: "starfall", name: "Starfall Peak",
      blurb: "A deep blue point scattered with points of frozen light.",
      rarity: "rare",
      robe: 0x2f4a63, robeDark: 0x22374a, trim: 0xc9a86a,
      wood: 0x5b3a26, binding: 0x2e1d14, sigil: 0x9a7cff,
      hat: "starfall", hatColor: 0x1e2a52, hatAccent: 0x9fe8ff,
    },
    {
      id: "tidecap", name: "Tidecaller's Point",
      blurb: "Sea-green cloth that stays wet no matter the weather.",
      rarity: "rare",
      robe: 0x2f4a63, robeDark: 0x22374a, trim: 0xc9a86a,
      wood: 0x5b3a26, binding: 0x2e1d14, sigil: 0x9a7cff,
      hat: "tidecap", hatColor: 0x1f4a55, hatAccent: 0x8fe4ff,
    },
    {
      id: "embertip", name: "Ember Tip",
      blurb: "Charred at the peak, warm all the way down.",
      rarity: "rare",
      robe: 0x2f4a63, robeDark: 0x22374a, trim: 0xc9a86a,
      wood: 0x5b3a26, binding: 0x2e1d14, sigil: 0x9a7cff,
      hat: "embertip", hatColor: 0x4a2a20, hatAccent: 0xff9a4a,
    },
    {
      id: "crown", name: "Gilded Crown",
      blurb: "Seven points, all of them gold, none of them earned.",
      rarity: "epic",
      robe: 0x2f4a63, robeDark: 0x22374a, trim: 0xc9a86a,
      wood: 0x5b3a26, binding: 0x2e1d14, sigil: 0x9a7cff,
      hat: "crown", hatColor: 0xffd984, hatAccent: 0xff9a1e,
    },
    {
      id: "grand", name: "Grand Highhat",
      blurb: "The tall, wide-brimmed hat of a mage who expects to be listened to.",
      rarity: "epic",
      robe: 0x2f4a63, robeDark: 0x22374a, trim: 0xc9a86a,
      wood: 0x5b3a26, binding: 0x2e1d14, sigil: 0x9a7cff,
      hat: "grand", hatColor: 0x241d33, hatAccent: 0xc8a8ff,
    },
    {
      id: "thorn", name: "Thornwreath",
      blurb: "Woven from something that is still, technically, alive.",
      rarity: "epic",
      robe: 0x2f4a63, robeDark: 0x22374a, trim: 0xc9a86a,
      wood: 0x5b3a26, binding: 0x2e1d14, sigil: 0x9a7cff,
      hat: "thorn", hatColor: 0x2c3a24, hatAccent: 0x9be27a,
    },
    {
      id: "stormhelm", name: "Stormpeak",
      blurb: "A point that carries its own weather in miniature.",
      rarity: "epic",
      robe: 0x2f4a63, robeDark: 0x22374a, trim: 0xc9a86a,
      wood: 0x5b3a26, binding: 0x2e1d14, sigil: 0x9a7cff,
      hat: "stormhelm", hatColor: 0x2a3345, hatAccent: 0x7fc4ff,
    },
    {
      id: "stellar", name: "Stellar Coronet",
      blurb: "A tall point ringed with stars, each one a fragment that stopped falling.",
      rarity: "legendary",
      robe: 0x2f4a63, robeDark: 0x22374a, trim: 0xc9a86a,
      wood: 0x5b3a26, binding: 0x2e1d14, sigil: 0x9a7cff,
      hat: "stellar", hatColor: 0x2a3a6b, hatAccent: 0x9fe8ff,
    },
    {
      id: "voidcrown", name: "Voidspire",
      blurb: "A spire of black glass that does not reflect the room it stands in.",
      rarity: "legendary",
      robe: 0x2f4a63, robeDark: 0x22374a, trim: 0xc9a86a,
      wood: 0x5b3a26, binding: 0x2e1d14, sigil: 0x9a7cff,
      hat: "voidspire", hatColor: 0x16121f, hatAccent: 0xb98cff,
    },
    {
      id: "mythic_dawn", name: "Halo of First Light",
      blurb: "Mythic. Worn once at the opening of the arena, and not since.",
      rarity: "mythic",
      robe: 0x2f4a63, robeDark: 0x22374a, trim: 0xc9a86a,
      wood: 0x5b3a26, binding: 0x2e1d14, sigil: 0x9a7cff,
      hat: "halospire", hatColor: 0xfff0c4, hatAccent: 0xffb43c,
    },
    {
      id: "mythic_world", name: "The Worldspire",
      blurb: "Mythic. Every school's colour at once, and somehow still a hat.",
      rarity: "mythic",
      robe: 0x2f4a63, robeDark: 0x22374a, trim: 0xc9a86a,
      wood: 0x5b3a26, binding: 0x2e1d14, sigil: 0x9a7cff,
      hat: "worldspire", hatColor: 0xe8f4ff, hatAccent: 0x8fd0ff,
    },
  ],
  robe: [
    {
      id: "scholar", name: "Arena Scholar",
      blurb: "The blue of a student who has not yet chosen a school.",
      rarity: "common", starter: true,
      robe: 0x2f4a63, robeDark: 0x22374a, trim: 0xc9a86a,
      wood: 0x5b3a26, binding: 0x2e1d14, sigil: 0x9a7cff,
    },
    {
      id: "moss", name: "Stonewright",
      blurb: "Moss, clay and patience.",
      rarity: "common",
      robe: 0x3f5230, robeDark: 0x2c3a22, trim: 0xd7b87a,
      wood: 0x5b3a26, binding: 0x2e1d14, sigil: 0x9a7cff,
    },
    {
      id: "linen", name: "Plain Linen",
      blurb: "Undyed, unremarkable, and the most comfortable thing you own.",
      rarity: "common",
      robe: 0x8a8272, robeDark: 0x655e50, trim: 0xb9a173,
      wood: 0x5b3a26, binding: 0x2e1d14, sigil: 0x9a7cff,
    },
    {
      id: "ash", name: "Ashweave",
      blurb: "Grey cloth that never quite lost the smell of smoke.",
      rarity: "common",
      robe: 0x4a4a4e, robeDark: 0x333338, trim: 0x9aa0a6,
      wood: 0x5b3a26, binding: 0x2e1d14, sigil: 0x9a7cff,
    },
    {
      id: "saffron", name: "Saffron Road",
      blurb: "Dust-coloured, sun-bleached, walked a long way.",
      rarity: "common",
      robe: 0x8a6a32, robeDark: 0x634b22, trim: 0xd7b87a,
      wood: 0x5b3a26, binding: 0x2e1d14, sigil: 0x9a7cff,
    },
    {
      id: "ember", name: "Ember Ward",
      blurb: "Dyed in the ash of a fire that never quite went out.",
      rarity: "rare",
      robe: 0x6b2a22, robeDark: 0x4a1c17, trim: 0xffb066,
      wood: 0x5b3a26, binding: 0x2e1d14, sigil: 0x9a7cff,
    },
    {
      id: "tide", name: "Tidecaller",
      blurb: "Deep water held in cloth. It never dries.",
      rarity: "rare",
      robe: 0x1f4a63, robeDark: 0x14303f, trim: 0x8fe4ff,
      wood: 0x5b3a26, binding: 0x2e1d14, sigil: 0x9a7cff,
    },
    {
      id: "gale", name: "Skywalker",
      blurb: "Pale as the underside of a cloud.",
      rarity: "rare",
      robe: 0x9fb8c9, robeDark: 0x76899a, trim: 0xffffff,
      wood: 0x5b3a26, binding: 0x2e1d14, sigil: 0x9a7cff,
    },
    {
      id: "nightfall", name: "Nightfall",
      blurb: "Indigo deepening to black at the hem, like a sky doing the same.",
      rarity: "rare",
      robe: 0x232744, robeDark: 0x15182b, trim: 0x8fa8ff,
      wood: 0x5b3a26, binding: 0x2e1d14, sigil: 0x9a7cff,
    },
    {
      id: "pale", name: "Bone Chapel",
      blurb: "The colour of old chalk and older promises.",
      rarity: "rare",
      robe: 0xa89f8a, robeDark: 0x7d7564, trim: 0x6b5f4c,
      wood: 0x5b3a26, binding: 0x2e1d14, sigil: 0x9a7cff,
    },
    {
      id: "vigil", name: "Vigil",
      blurb: "A white robe kept for ceremonies and for grief.",
      rarity: "epic",
      robe: 0xd8d2c4, robeDark: 0xb0a99a, trim: 0xe8cd94,
      wood: 0x5b3a26, binding: 0x2e1d14, sigil: 0x9a7cff,
    },
    {
      id: "hollow", name: "Hollow",
      blurb: "Black cloth that swallows the light of its own trim.",
      rarity: "epic",
      robe: 0x1c1a22, robeDark: 0x121016, trim: 0x8f5ce0,
      wood: 0x5b3a26, binding: 0x2e1d14, sigil: 0x9a7cff,
    },
    {
      id: "verdant", name: "Verdant Order",
      blurb: "Green so deep it looks black until the light catches it.",
      rarity: "epic",
      robe: 0x24452c, robeDark: 0x173020, trim: 0x9be27a,
      wood: 0x5b3a26, binding: 0x2e1d14, sigil: 0x9a7cff,
    },
    {
      id: "frostbound", name: "Frostbound",
      blurb: "Pale blue with a rime that never melts.",
      rarity: "epic",
      robe: 0x8fb6d4, robeDark: 0x63879f, trim: 0xe8f8ff,
      wood: 0x5b3a26, binding: 0x2e1d14, sigil: 0x9a7cff,
    },
    {
      id: "gilded", name: "Gilded",
      blurb: "Absurd, expensive, and entirely impractical.",
      rarity: "legendary",
      robe: 0x5c4420, robeDark: 0x3f2e15, trim: 0xffd984,
      wood: 0x5b3a26, binding: 0x2e1d14, sigil: 0x9a7cff,
    },
    {
      id: "cataclysm", name: "Cataclysm",
      blurb: "Red at the seams, as if the cloth is holding something in.",
      rarity: "legendary",
      robe: 0x3a1414, robeDark: 0x240c0c, trim: 0xff5c3c,
      wood: 0x5b3a26, binding: 0x2e1d14, sigil: 0x9a7cff,
    },
    {
      id: "mythic_star", name: "Cerement of Stars",
      blurb: "Mythic. Cloth cut from a night that has not ended yet.",
      rarity: "mythic",
      robe: 0x0e1226, robeDark: 0x070a14, trim: 0xbfe4ff,
      wood: 0x5b3a26, binding: 0x2e1d14, sigil: 0x9a7cff,
    },
    {
      id: "mythic_gold", name: "The Unspent Dawn",
      blurb: "Mythic. Gold worn only by mages who have already won something.",
      rarity: "mythic",
      robe: 0x6b4a14, robeDark: 0x3d2a08, trim: 0xfff0a3,
      wood: 0x5b3a26, binding: 0x2e1d14, sigil: 0x9a7cff,
    },
  ],
  wand: [
    {
      id: "oak", shape: "classic", name: "Oaken",
      blurb: "Dark oak and plain leather.",
      rarity: "common", starter: true,
      robe: 0x2f4a63, robeDark: 0x22374a, trim: 0xc9a86a,
      wood: 0x5b3a26, binding: 0x2e1d14, sigil: 0x9a7cff,
    },
    {
      id: "pale", shape: "long", name: "Pale Ash",
      blurb: "Bleached ash with a linen wrap.",
      rarity: "common",
      robe: 0x2f4a63, robeDark: 0x22374a, trim: 0xc9a86a,
      wood: 0xb8ab92, binding: 0x8a7a63, sigil: 0x9a7cff,
    },
    {
      id: "birch", shape: "twig", name: "Birchwood",
      blurb: "Pale birch, and a grip you can still see the bark on.",
      rarity: "common",
      robe: 0x2f4a63, robeDark: 0x22374a, trim: 0xc9a86a,
      wood: 0xc9bda4, binding: 0x7d6a52, sigil: 0x9a7cff,
    },
    {
      id: "hazel", shape: "short", name: "Hazel Switch",
      blurb: "A thin hazel switch with a notched grip.",
      rarity: "common",
      robe: 0x2f4a63, robeDark: 0x22374a, trim: 0xc9a86a,
      wood: 0x7a5a34, binding: 0x4a3620, sigil: 0x9a7cff,
    },
    {
      id: "ironwood", shape: "scepter", name: "Ironwood",
      blurb: "Dense, dark, and heavier than it looks.",
      rarity: "common",
      robe: 0x2f4a63, robeDark: 0x22374a, trim: 0xc9a86a,
      wood: 0x3a2c22, binding: 0x22190f, sigil: 0x9a7cff,
    },
    {
      id: "blackthorn", shape: "twig", name: "Blackthorn",
      blurb: "A dark thornwood wand with a blackened binding.",
      rarity: "rare",
      robe: 0x2f4a63, robeDark: 0x22374a, trim: 0xc9a86a,
      wood: 0x2a2226, binding: 0x171214, sigil: 0x9a7cff,
    },
    {
      id: "coral", shape: "fork", name: "Coralwood",
      blurb: "Warm red wood, wrapped in a pale sea cord.",
      rarity: "rare",
      robe: 0x2f4a63, robeDark: 0x22374a, trim: 0xc9a86a,
      wood: 0xa0563c, binding: 0xd8b89a, sigil: 0x9a7cff,
    },
    {
      id: "frost", shape: "blade", name: "Frostwork",
      blurb: "White wood with a binding of frozen thread.",
      rarity: "rare",
      robe: 0x2f4a63, robeDark: 0x22374a, trim: 0xc9a86a,
      wood: 0xc9d8e2, binding: 0x8fb6d4, sigil: 0x9a7cff,
    },
    {
      id: "reed", shape: "long", name: "Reedpipe",
      blurb: "A pale reed with a braided cord. It whistles when you cast.",
      rarity: "rare",
      robe: 0x2f4a63, robeDark: 0x22374a, trim: 0xc9a86a,
      wood: 0xa89860, binding: 0x6b5f3c, sigil: 0x9a7cff,
    },
    {
      id: "jet", shape: "short", name: "Jetglass",
      blurb: "Black glass over a copper binding, warm to the touch.",
      rarity: "rare",
      robe: 0x2f4a63, robeDark: 0x22374a, trim: 0xc9a86a,
      wood: 0x1f2028, binding: 0x8a5a30, sigil: 0x9a7cff,
    },
    {
      id: "brassbound", shape: "scepter", name: "Brassbound",
      blurb: "Oak cored with brass, and a binding to match.",
      rarity: "epic",
      robe: 0x2f4a63, robeDark: 0x22374a, trim: 0xc9a86a,
      wood: 0x7a5a30, binding: 0xdcae5a, sigil: 0x9a7cff,
    },
    {
      id: "stormiron", shape: "trident", name: "Stormiron",
      blurb: "Iron and blue glass, still faintly charged.",
      rarity: "epic",
      robe: 0x2f4a63, robeDark: 0x22374a, trim: 0xc9a86a,
      wood: 0x3c4658, binding: 0x7fc4ff, sigil: 0x9a7cff,
    },
    {
      id: "vinewrapped", shape: "spiral", name: "Vinewrapped",
      blurb: "Wand and binding are the same plant, and it is still growing.",
      rarity: "epic",
      robe: 0x2f4a63, robeDark: 0x22374a, trim: 0xc9a86a,
      wood: 0x3d5a2e, binding: 0x8ac25c, sigil: 0x9a7cff,
    },
    {
      id: "amberheld", shape: "orb", name: "Amberheld",
      blurb: "An amber that holds something older than the arena.",
      rarity: "epic",
      robe: 0x2f4a63, robeDark: 0x22374a, trim: 0xc9a86a,
      wood: 0x8a5a1c, binding: 0xe8a83c, sigil: 0x9a7cff,
    },
    {
      id: "starheart", shape: "crescent", name: "Starheart",
      blurb: "A wand of pale wood with a heart that has not stopped burning.",
      rarity: "legendary",
      robe: 0x2f4a63, robeDark: 0x22374a, trim: 0xc9a86a,
      wood: 0xd8cbb0, binding: 0xffd166, sigil: 0x9a7cff,
    },
    {
      id: "voidstem", shape: "crook", name: "Voidstem",
      blurb: "A stem of something that was never wood, bound in nothing.",
      rarity: "legendary",
      robe: 0x2f4a63, robeDark: 0x22374a, trim: 0xc9a86a,
      wood: 0x1a1622, binding: 0xb98cff, sigil: 0x9a7cff,
    },
    {
      id: "mythic_worldtree", shape: "fork", name: "Bough of the Worldtree",
      blurb: "Mythic. A cutting from something you are not allowed to visit.",
      rarity: "mythic",
      robe: 0x2f4a63, robeDark: 0x22374a, trim: 0xc9a86a,
      wood: 0xcfe8c8, binding: 0x7bd88a, sigil: 0x9a7cff,
    },
    {
      id: "mythic_sun", shape: "orb", name: "Sunspindle",
      blurb: "Mythic. Daylight, held in a shape a hand can close around.",
      rarity: "mythic",
      robe: 0x2f4a63, robeDark: 0x22374a, trim: 0xc9a86a,
      wood: 0xfff4d0, binding: 0xffa41e, sigil: 0x9a7cff,
    },
    { id: "wayfarer_staff", name: "Wayfarer Staff", shape: "staff",
      blurb: "A distinctive staff focus, shaped for spellcasting.", rarity: "common",
      wood: 0x6a4931, binding: 0xb39565 },
    { id: "crooked_ash", name: "Crooked Ash", shape: "crook",
      blurb: "A distinctive crook focus, shaped for spellcasting.", rarity: "common",
      wood: 0x83755a, binding: 0x6d5142 },
    { id: "starlit_rod", name: "Starlit Rod", shape: "long",
      blurb: "A distinctive long focus, shaped for spellcasting.", rarity: "common",
      wood: 0x49395b, binding: 0xb7a0d6 },
    { id: "twilight_switch", name: "Twilight Switch", shape: "short",
      blurb: "A distinctive short focus, shaped for spellcasting.", rarity: "common",
      wood: 0x47345a, binding: 0x9c80c0 },
    { id: "runed_staff", name: "Runed Staff", shape: "staff",
      blurb: "A distinctive staff focus, shaped for spellcasting.", rarity: "rare",
      wood: 0x43556a, binding: 0xb4d6ed },
    { id: "moon_crook", name: "Moon Crook", shape: "crescent",
      blurb: "A distinctive crescent focus, shaped for spellcasting.", rarity: "rare",
      wood: 0x3b4267, binding: 0xc4d9f1 },
    { id: "antler_fork", name: "Antler Fork", shape: "fork",
      blurb: "A distinctive fork focus, shaped for spellcasting.", rarity: "rare",
      wood: 0x796143, binding: 0xd8c7a0 },
    { id: "tide_orb", name: "Tide Orb Staff", shape: "orb",
      blurb: "A distinctive orb focus, shaped for spellcasting.", rarity: "rare",
      wood: 0x2f6570, binding: 0x83d8e4 },
    { id: "thorn_switch", name: "Thorn Switch", shape: "twig",
      blurb: "A distinctive twig focus, shaped for spellcasting.", rarity: "rare",
      wood: 0x354c2d, binding: 0x8ca864 },
    { id: "storm_trident", name: "Storm Trident", shape: "trident",
      blurb: "A distinctive trident focus, shaped for spellcasting.", rarity: "epic",
      wood: 0x354357, binding: 0x80bcfa },
    { id: "spiral_flame", name: "Spiral Flame", shape: "spiral",
      blurb: "A distinctive spiral focus, shaped for spellcasting.", rarity: "epic",
      wood: 0x733a28, binding: 0xf3aa52 },
    { id: "astral_scepter", name: "Astral Scepter", shape: "scepter",
      blurb: "A distinctive scepter focus, shaped for spellcasting.", rarity: "epic",
      wood: 0x594a76, binding: 0xe5c274 },
    { id: "prism_blade", name: "Prism Wandblade", shape: "blade",
      blurb: "A distinctive blade focus, shaped for spellcasting.", rarity: "epic",
      wood: 0x5e7b8a, binding: 0xb1edff },
    { id: "eclipse_staff", name: "Eclipse Staff", shape: "crescent",
      blurb: "A distinctive crescent focus, shaped for spellcasting.", rarity: "legendary",
      wood: 0x211c30, binding: 0xb291ed },
    { id: "world_bough", name: "World Bough Staff", shape: "fork",
      blurb: "A distinctive fork focus, shaped for spellcasting.", rarity: "legendary",
      wood: 0x436143, binding: 0xd2ec9d },
    { id: "sun_orb", name: "Sun Orb Staff", shape: "orb",
      blurb: "A distinctive orb focus, shaped for spellcasting.", rarity: "legendary",
      wood: 0x997349, binding: 0xffdd92 },
  ],
  aura: [
    {
      id: "none", name: "No Aura",
      blurb: "Wear nothing at all. Some mages prefer to be seen plainly.",
      rarity: "common", starter: true,
      robe: 0x2f4a63, robeDark: 0x22374a, trim: 0xc9a86a,
      wood: 0x5b3a26, binding: 0x2e1d14, sigil: 0x9a7cff,
      aura: "none", auraColor: 0xd8c8ff, auraAccent: 0x8a7ab0,
    },
    {
      id: "emberdrift", name: "Ember Drift",
      blurb: "Slow sparks circling at hip height.",
      rarity: "common",
      robe: 0x2f4a63, robeDark: 0x22374a, trim: 0xc9a86a,
      wood: 0x5b3a26, binding: 0x2e1d14, sigil: 0x9a7cff,
      aura: "emberdrift", auraColor: 0xff8a4a, auraAccent: 0xffcf8a,
    },
    {
      id: "mothlight", name: "Mothlight",
      blurb: "Pale dust motes, turning like moths around a lamp.",
      rarity: "common",
      robe: 0x2f4a63, robeDark: 0x22374a, trim: 0xc9a86a,
      wood: 0x5b3a26, binding: 0x2e1d14, sigil: 0x9a7cff,
      aura: "mothlight", auraColor: 0xd8e8ff, auraAccent: 0x9fb8d8,
    },
    {
      id: "tidehalo", name: "Tide Halo",
      blurb: "Blue mist and light drifting like a slow tide.",
      rarity: "rare",
      robe: 0x2f4a63, robeDark: 0x22374a, trim: 0xc9a86a,
      wood: 0x5b3a26, binding: 0x2e1d14, sigil: 0x9a7cff,
      aura: "tidehalo", auraColor: 0x5cd0ff, auraAccent: 0xa8ecff,
    },
    {
      id: "verdancle", name: "Verdant Cleave",
      blurb: "Green motes rising like the ground is quietly taking you back.",
      rarity: "rare",
      robe: 0x2f4a63, robeDark: 0x22374a, trim: 0xc9a86a,
      wood: 0x5b3a26, binding: 0x2e1d14, sigil: 0x9a7cff,
      aura: "verdancle", auraColor: 0x7bd88a, auraAccent: 0xd4f5b0,
    },
    {
      id: "stormring", name: "Stormring",
      blurb: "A faint crackle of blue-white, never quite resolving into lightning.",
      rarity: "epic",
      robe: 0x2f4a63, robeDark: 0x22374a, trim: 0xc9a86a,
      wood: 0x5b3a26, binding: 0x2e1d14, sigil: 0x9a7cff,
      aura: "stormring", auraColor: 0xa8d8ff, auraAccent: 0xffffff,
    },
    {
      id: "solar", name: "Solar Wind",
      blurb: "A warm halo that lifts and settles with your breathing.",
      rarity: "epic",
      robe: 0x2f4a63, robeDark: 0x22374a, trim: 0xc9a86a,
      wood: 0x5b3a26, binding: 0x2e1d14, sigil: 0x9a7cff,
      aura: "solar", auraColor: 0xffc35c, auraAccent: 0xfff0a3,
    },
    {
      id: "voidwake", name: "Void Wake",
      blurb: "A violet wake of shifting light and drifting motes.",
      rarity: "legendary",
      robe: 0x2f4a63, robeDark: 0x22374a, trim: 0xc9a86a,
      wood: 0x5b3a26, binding: 0x2e1d14, sigil: 0x9a7cff,
      aura: "voidwake", auraColor: 0x8a5ce0, auraAccent: 0xd8c4ff,
    },
    {
      id: "mythic_aether", name: "Aether Loops",
      blurb: "Mythic. Interwoven streams of pale aether that never settle.",
      rarity: "mythic",
      robe: 0x2f4a63, robeDark: 0x22374a, trim: 0xc9a86a,
      wood: 0x5b3a26, binding: 0x2e1d14, sigil: 0x9a7cff,
      aura: "aetherloop", auraColor: 0x9fe8ff, auraAccent: 0xffffff,
    },
    {
      id: "mythic_sunhaze", name: "Sun Haze",
      blurb: "Mythic. Light without a source, following you everywhere.",
      rarity: "mythic",
      robe: 0x2f4a63, robeDark: 0x22374a, trim: 0xc9a86a,
      wood: 0x5b3a26, binding: 0x2e1d14, sigil: 0x9a7cff,
      aura: "sunhaze", auraColor: 0xffe49a, auraAccent: 0xffffff,
    },
  ],
};

/**
 * The four summonable surfaces.
 *
 * A hat is a shape as well as a colour — `hat` names which wizard hat is built,
 * so a wide brim and a tall spire are genuinely different models rather than the
 * same cone in two paints. An aura names its ring pattern in the same way.
 */
export const COSMETIC_GROUPS = [
  { id: 'hat', name: 'Hat', hint: 'Wizard hats, every one of them. Pointed, brimmed or crowned.' },
  { id: 'robe', name: 'Robe', hint: 'The cloth, and the colour it throws when you look down.' },
  { id: 'wand', name: 'Wand', hint: 'What you are holding. Nobody else will notice, and you will.' },
  { id: 'aura', name: 'Aura', hint: 'Light that turns with you. Always on, never in the way.' },
];

/** Kept for the wardrobe default; sigils ride along with the robe now. */
export const DEFAULT_LOOK = {
  hat: 'hood',
  robe: 'scholar',
  wand: 'oak',
  aura: 'none',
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
 * supplies the wood and the binding, the aura supplies its two ring colours.
 * Anything missing or unrecognised falls back to the default for that group, so
 * a half-written save can never leave the mage invisible or uncoloured.
 *
 * Every value returned is a colour or a model name. Nothing here can produce a
 * number the game reads as damage, mana, health or a cooldown.
 */
export function resolveLook(look = {}) {
  const hat = findCosmetic('hat', look.hat) || findCosmetic('hat', DEFAULT_LOOK.hat);
  const robe = findCosmetic('robe', look.robe) || findCosmetic('robe', DEFAULT_LOOK.robe);
  const wand = findCosmetic('wand', look.wand) || findCosmetic('wand', DEFAULT_LOOK.wand);
  const aura = findCosmetic('aura', look.aura) || findCosmetic('aura', DEFAULT_LOOK.aura);
  return {
    // Which model to build for the head, and its two colours.
    hat: hat.hat || 'hood',
    hatColor: hat.hatColor ?? hat.robe,
    hatAccent: hat.hatAccent ?? hat.trim,
    robe: robe.robe,
    robeDark: robe.robeDark,
    trim: robe.trim,
    wood: wand.wood,
    binding: wand.binding,
    wandShape: wand.shape || 'classic',
    // 'none' is a real aura — a mage may choose to wear nothing.
    aura: aura.aura || 'none',
    auraColor: aura.auraColor ?? aura.trim,
    auraAccent: aura.auraAccent ?? aura.trim,
    // The sigil is not a summonable surface; it follows the robe's trim so the
    // circle always agrees with the cloth rather than needing its own economy.
    sigil: robe.trim,
  };
}

/** CSS colours for swatches and previews. */
export function cosmeticSwatch(group, id) {
  const c = findCosmetic(group, id);
  if (!c) return { primary: '#888', secondary: '#555' };
  if (group === 'hat') return { primary: hexToCss(c.hatColor ?? c.robe), secondary: hexToCss(c.hatAccent ?? c.trim) };
  if (group === 'robe') return { primary: hexToCss(c.robe), secondary: hexToCss(c.trim) };
  if (group === 'wand') return { primary: hexToCss(c.wood), secondary: hexToCss(c.binding) };
  if (group === 'aura') return { primary: hexToCss(c.auraColor ?? c.trim), secondary: hexToCss(c.auraAccent ?? c.trim) };
  return { primary: hexToCss(c.sigil), secondary: hexToCss(c.trim) };
}

export { hexToCss };
