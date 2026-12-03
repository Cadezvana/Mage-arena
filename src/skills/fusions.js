/**
 * MAGE ARENA — hybrid (fusion) content.
 *
 * Fifteen unordered pairs across the six schools. Every pair carries five
 * nodes, one per tier, so the fusion ladder mirrors the school ladder:
 *
 *   1 basic    the pair's signature effect
 *   2 inter    the pair's identity mechanic
 *   3 advanced the pair at full expression
 *   4 master   a passive that changes how you play the pair
 *   5 ultimate the pair's finisher
 *
 * Stage gates are expressed as `requiresPairStage` and resolved by the engine
 * from mastery plus branch investment, never from a hard-coded counter.
 */

const COLORS = {
  fire: '#ff7a3c',
  water: '#3ec6ff',
  earth: '#c08d54',
  air: '#aef4ff',
  light: '#ffe9a8',
  dark: '#b48cff',
};

function fusionNode(id, name, tier, desc, o, extra = {}) {
  const isPassive = o.passive != null;
  return {
    id,
    name,
    tier,
    desc,
    type: isPassive ? 'passive' : o.ultimate ? 'ultimate' : 'active',
    effect: isPassive
      ? null
      : {
          damage: o.dmg ?? 0,
          range: o.range ?? 0,
          cooldown: o.cd ?? 0,
          mana: o.mana ?? 0,
          radius: o.aoe ?? 0,
          duration: o.dur ?? 0,
          status: o.status ?? null,
        },
    passive: isPassive ? o.passive : null,
    ...extra,
  };
}

/**
 * Build a pair cluster from a compact spec.
 * stages: [basic, intermediate, advanced, master, ultimate]
 */
function pair(id, name, elements, blurb, stages) {
  const [basic, inter, advanced, master, ultimate] = stages;
  const nodes = [
    fusionNode(`${id.replace('+', '-')}-1`, basic.name, 'basic', basic.desc, basic, { requiresPairStage: 2 }),
    fusionNode(`${id.replace('+', '-')}-2`, inter.name, 'intermediate', inter.desc, inter, { requiresPairStage: 3 }),
    fusionNode(`${id.replace('+', '-')}-3`, advanced.name, 'advanced', advanced.desc, advanced, { requiresPairStage: 3 }),
    fusionNode(`${id.replace('+', '-')}-4`, master.name, 'master', master.desc, master, { requiresPairStage: 4 }),
    fusionNode(`${id.replace('+', '-')}-5`, ultimate.name, 'ultimate', ultimate.desc, ultimate, { requiresPairStage: 4 }),
  ];
  // Chain them so a cluster must be taken in order.
  for (let i = 1; i < nodes.length; i++) nodes[i].requires = [nodes[i - 1].id];
  return {
    id,
    name,
    elements,
    blurb,
    css: COLORS[elements[0]],
    secondary: COLORS[elements[1]],
    nodes,
  };
}

export const FUSIONS = [
  // ------------------------------------------------------- Fire + Water ----
  pair('fire+water', 'Steamfire', ['fire', 'water'], 'Scalding pressure, and then the whole room goes.', [
    { name: 'Steam Burst', desc: 'A scalding cloud that blinds and burns in a short radius.', dmg: 44, range: 20, cd: 4, mana: 14, aoe: 4, dur: 2, status: 'scald · blind 1.5s' },
    { name: 'Pressure Cooker', desc: 'Trap a target in a sealed steam shell; it detonates after two seconds.', dmg: 70, range: 24, cd: 9, mana: 22, aoe: 3, dur: 2, status: 'sealed · detonate' },
    { name: 'Flash Boil', desc: 'Instantly boil every liquid in a wide area — enemies included.', dmg: 105, range: 32, cd: 14, mana: 30, aoe: 7, dur: 1, status: 'burn · stagger' },
    { name: 'Thermal Edge', passive: { damage: 1.18, statusPower: 1.25 } , desc: 'Fire burns hotter on soaked targets and water hits harder on burning ones.' },
    { name: 'Firestorm Cascade', desc: 'A wall of scalding steam rolls forward and then ignites behind you.', dmg: 175, range: 45, cd: 27, mana: 44, aoe: 10, dur: 4, status: 'burn · blind' },
  ]),

  // -------------------------------------------------------- Fire + Earth ----
  pair('fire+earth', 'Magma', ['fire', 'earth'], 'The slowest, heaviest, least survivable fire.', [
    { name: 'Magma Bolt', desc: 'A lump of molten rock that sticks where it lands.', dmg: 52, range: 34, cd: 2.6, mana: 12, aoe: 2, status: 'burning ground 4s' },
    { name: 'Furnace Skin', passive: { damage: 1.1 }, desc: 'Molten armour: attackers that strike you take burn damage.', passiveExtra: true },
    { name: 'Volcanic Vent', desc: 'Open a vent that erupts repeatedly in place.', dmg: 88, range: 26, cd: 15, mana: 28, aoe: 5, dur: 6, status: 'eruption pulses' },
    { name: 'Tectonic Heat', passive: { damage: 1.2, aoe: 1.2 }, desc: 'Your quakes leave lava behind and burn 40% longer.' },
    { name: 'Caldera', desc: 'Collapse the ground into a caldera of fire. Enemies inside cannot escape.', dmg: 200, range: 35, cd: 30, mana: 48, aoe: 11, dur: 5, status: 'root · burn · fall' },
  ]),

  // ---------------------------------------------------------- Fire + Air ----
  pair('fire+air', 'Plasma', ['fire', 'air'], 'Fire with nowhere to go but forward.', [
    { name: 'Plasma Spear', desc: 'A rail-thin jet of plasma that pierces and ignites.', dmg: 58, range: 48, cd: 3.2, mana: 14, status: 'pierce · burn' },
    { name: 'Flame Cyclone', desc: 'A burning vortex that follows enemies and lifts them.', dmg: 62, range: 30, cd: 10, mana: 22, aoe: 4, dur: 5, status: 'lift · burn' },
    { name: 'Ionised Air', desc: 'Charge the air; lightning and fire both chain one extra target.', dmg: 90, range: 36, cd: 13, mana: 28, aoe: 6, dur: 3, status: 'chain · burn' },
    { name: 'Plasma Sheath', passive: { damage: 1.15, cooldown: 0.9 }, desc: 'Your body runs hot: 15% damage, 10% faster cooldowns, and you leave a trail of sparks.' },
    { name: 'Solar Flare', desc: 'Burn so bright the arena whitelists for a moment. Massive damage in a line.', dmg: 185, range: 55, cd: 28, mana: 46, aoe: 6, status: 'burn · blind 3s' },
  ]),

  // -------------------------------------------------------- Water + Earth ----
  pair('water+earth', 'Nature', ['water', 'earth'], 'Growth, mud, and things that will not let go.', [
    { name: 'Mire', desc: 'Mud that grips and slows everything standing in it.', dmg: 30, range: 24, cd: 5, mana: 12, aoe: 5, dur: 5, status: 'slow 60% · root' },
    { name: 'Bramble', desc: 'Thorns erupt and root a target, bleeding it.', dmg: 48, range: 28, cd: 8, mana: 18, aoe: 3, dur: 3, status: 'root · bleed' },
    { name: 'Bloom', desc: 'A healing grove that grows over the field; allies standing in it regrow.', dmg: 20, range: 20, cd: 18, mana: 30, aoe: 6, dur: 8, status: 'heal 10/s · cleanse' },
    { name: 'Deeproot', passive: { healPower: 1.3, statusPower: 1.25 }, desc: 'Healing you receive plants roots: +65% armour for 3s after any heal.' },
    { name: 'World Tree', desc: 'Raise a world tree that heals you, roots them, and sheds seeds of damage.', dmg: 140, range: 30, cd: 34, mana: 46, aoe: 12, dur: 8, status: 'root · heal · aura' },
  ]),

  // --------------------------------------------------------- Water + Air ----
  pair('water+air', 'Storm', ['water', 'air'], 'Cold systems, and the weather that follows them.', [
    { name: 'Frostwind', desc: 'A sweeping cold gust that chills in a wide cone.', dmg: 40, range: 32, cd: 3.4, mana: 12, aoe: 5, status: 'chill · push' },
    { name: 'Blizzard', desc: 'A drifting blizzard field that stacks chill into freeze.', dmg: 58, range: 30, cd: 12, mana: 24, aoe: 7, dur: 6, status: 'chill → freeze' },
    { name: 'Hailstorm', desc: 'Ice the size of fists, falling in a chosen area.', dmg: 96, range: 40, cd: 15, mana: 30, aoe: 8, dur: 4, status: 'stagger · freeze' },
    { name: 'Sea Squall', passive: { damage: 1.12, statusPower: 1.3 }, desc: 'Your slows freeze faster: every third slow becomes a root.' },
    { name: 'Perfect Storm', desc: 'A rotating storm system: freeze, lightning, and a healing rain for you.', dmg: 180, range: 40, cd: 32, mana: 48, aoe: 12, dur: 6, status: 'freeze · chain · heal' },
  ]),

  // --------------------------------------------------------- Earth + Air ----
  pair('earth+air', 'Sand & Crystal', ['earth', 'air'], 'Everything the wind can carry, and everything it cuts.', [
    { name: 'Sandblast', desc: 'Abrasive sand that blinds and strips armour.', dmg: 42, range: 26, cd: 4, mana: 12, aoe: 4, status: 'blind 2s · sunder' },
    { name: 'Sandstorm', desc: 'A moving storm of grit. Enemies inside lose track of you.', dmg: 54, range: 30, cd: 13, mana: 24, aoe: 7, dur: 5, status: 'blind · stealth' },
    { name: 'Crystal Spears', desc: 'Grow glass spears from the ground in a line.', dmg: 100, range: 34, cd: 14, mana: 28, aoe: 3, dur: 2, status: 'bleed · pierce' },
    { name: 'Facet', passive: { crit: 0.12, damage: 1.12 }, desc: 'Your crystal attacks refract: +12% crit, and crits shatter for an extra 40%.' },
    { name: 'Prism Cathedral', desc: 'Raise a lattice of crystal and glass; light bends through it and cuts everything.', dmg: 175, range: 36, cd: 33, mana: 46, aoe: 11, dur: 5, status: 'pierce · bleed · reflect' },
  ]),

  // -------------------------------------------------------- Fire + Light ----
  pair('fire+light', 'Radiant Fire', ['fire', 'light'], 'Fire that only burns what deserves it.', [
    { name: 'Ember Halo', desc: 'A ring of holy flame that damages and purifies you.', dmg: 38, range: 12, cd: 4, mana: 12, aoe: 4, dur: 3, status: 'cleanse · burn' },
    { name: 'Solar Lance', desc: 'A lance of concentrated daylight, extra strong against Dark.', dmg: 86, range: 44, cd: 8, mana: 22, status: 'pierce · reveal' },
    { name: 'Purifying Flame', desc: 'Burn a curse off an ally and ignite the caster of it.', dmg: 60, range: 30, cd: 12, mana: 24, aoe: 4, status: 'cleanse · burn backlash' },
    { name: 'Dawnfire', passive: { damage: 1.15, healPower: 1.2 }, desc: 'Your burns heal you for 15% of the damage they deal.' },
    { name: 'Second Sun', desc: 'A second sun rises behind you; holy fire rains for eight seconds.', dmg: 190, range: 50, cd: 30, mana: 48, aoe: 12, dur: 8, status: 'burn · heal · blind Dark' },
  ]),

  // --------------------------------------------------------- Fire + Dark ----
  pair('fire+dark', 'Hellfire', ['fire', 'dark'], 'Fire that feeds on what it kills.', [
    { name: 'Brimstone', desc: 'Sulphur flame that leaves a cursed burn that cannot be healed.', dmg: 46, range: 28, cd: 3.6, mana: 14, aoe: 3, status: 'burn · antiheal' },
    { name: 'Soul Burn', desc: 'Set the target essence alight; every hit you land feeds you.', dmg: 64, range: 26, cd: 9, mana: 20, status: 'lifesteal 30% · curse' },
    { name: 'Infernal Gate', desc: 'Open a gate; something reaches out and drags enemies toward it.', dmg: 92, range: 30, cd: 16, mana: 30, aoe: 6, dur: 4, status: 'pull · burn · fear' },
    { name: 'Pact of Ash', passive: { damage: 1.3, lifesteal: 0.08 }, desc: 'Your damage rises as your health falls: up to +30% at 25% health.' },
    { name: 'Ashen Empire', desc: 'Burn the field to ash and rule what is left.', dmg: 205, range: 36, cd: 32, mana: 50, aoe: 13, dur: 6, status: 'burn · fear · lifesteal' },
  ]),

  // ------------------------------------------------------- Water + Light ----
  pair('water+light', 'Holy Water', ['water', 'light'], 'Mercy, in a shape that can be thrown.', [
    { name: 'Blessed Tide', desc: 'A wave that heals you and damages enemies it passes.', dmg: 36, range: 24, cd: 5, mana: 14, aoe: 5, status: 'heal 20 · cleanse' },
    { name: 'Sanctuary Spring', desc: 'A pool that heals continuously and purifies curses each second.', dmg: 10, range: 16, cd: 16, mana: 26, aoe: 5, dur: 8, status: 'regen · cleanse' },
    { name: 'Blessed Lance', desc: 'A pressurised lance of blessed water that pierces and heals you.', dmg: 88, range: 42, cd: 11, mana: 26, status: 'pierce · heal 25' },
    { name: 'Font of Grace', passive: { healPower: 1.4, manaRegen: 1.2 }, desc: 'Every heal also shields for 25 and restores 6 mana.' },
    { name: 'Deluge of Mercy', desc: 'Flood the arena with blessed water: heal fully, freeze the rest.', dmg: 150, range: 40, cd: 33, mana: 46, aoe: 12, dur: 6, status: 'heal · cleanse · freeze' },
  ]),

  // -------------------------------------------------------- Water + Dark ----
  pair('water+dark', 'Abyssal', ['water', 'dark'], 'The pressure at the bottom of the world.', [
    { name: 'Black Tide', desc: 'Dark water that saps health as it passes through.', dmg: 42, range: 26, cd: 4.2, mana: 13, aoe: 5, status: 'lifesteal 20% · slow' },
    { name: 'Drowning', desc: "Fill a target's lungs: silence, then heavy damage over time.", dmg: 56, range: 24, cd: 10, mana: 20, dur: 4, status: 'silence · suffocate' },
    { name: 'Abyssal Maw', desc: 'Open a mouth in the floor that bites anything held above it.', dmg: 104, range: 30, cd: 17, mana: 32, aoe: 6, dur: 5, status: 'root · crush' },
    { name: 'Deep Cold', passive: { statusPower: 1.35, lifesteal: 0.07 }, desc: 'Your freeze effects also drain: frozen enemies transfer health to you.' },
    { name: 'Trench', desc: 'Collapse everything into a lightless trench of crushing water.', dmg: 195, range: 34, cd: 31, mana: 50, aoe: 11, dur: 6, status: 'root · silence · lifesteal' },
  ]),

  // -------------------------------------------------------- Earth + Light ----
  pair('earth+light', 'Adamant', ['earth', 'light'], 'The shield that will not break, and the light behind it.', [
    { name: 'Bulwark Sigil', desc: 'A gold ward that absorbs damage and blinds the attacker.', dmg: 20, range: 0, cd: 12, mana: 16, dur: 5, status: 'shield 70 · reflect' },
    { name: 'Judgement Stone', desc: 'Drop a weight of light on a target; heavy damage, holy marks.', dmg: 90, range: 30, cd: 10, mana: 24, aoe: 4, status: 'mark · stagger' },
    { name: 'Consecrated Ground', desc: 'Sanctify the floor in stone: enemies burn, you regenerate.', dmg: 44, range: 20, cd: 16, mana: 28, aoe: 7, dur: 8, status: 'holy field · regen' },
    { name: 'Immovable', passive: { damage: 1.12, healPower: 1.2 }, desc: 'Cannot be moved, slowed, or knocked back; take 15% less damage.' },
    { name: 'Fortress of Dawn', desc: 'Raise a fortress of light; it heals you and fires at everything around it.', dmg: 165, range: 30, cd: 34, mana: 48, aoe: 12, dur: 9, status: 'heal · turret · block' },
  ]),

  // --------------------------------------------------------- Earth + Dark ----
  pair('earth+dark', 'Corruption', ['earth', 'dark'], 'Stone that rots, and graves that open on command.', [
    { name: 'Grave Rot', desc: 'A patch of dead ground that decays anything standing on it.', dmg: 44, range: 24, cd: 4.6, mana: 13, aoe: 5, dur: 5, status: 'decay · slow' },
    { name: 'Cairn', desc: 'Raise a cairn that pulls enemies in and buries them.', dmg: 70, range: 24, cd: 12, mana: 24, aoe: 4, dur: 5, status: 'root · crush · fear' },
    { name: 'Fossil Shell', desc: 'Harden your body with fossilised curse; damage you take becomes damage they take.', dmg: 30, range: 0, cd: 15, mana: 22, dur: 5, status: 'armour · thorns 40%' },
    { name: 'Entropy', passive: { damage: 1.22, lifesteal: 0.05 }, desc: 'Everything you damage decays: 12% damage over time, healing you.' },
    { name: 'Ossuary', desc: 'The ground becomes a graveyard. Bones rise, and everything rots.', dmg: 190, range: 34, cd: 33, mana: 49, aoe: 12, dur: 7, status: 'decay · fear · lifesteal' },
  ]),

  // ---------------------------------------------------------- Air + Light ----
  pair('air+light', 'Aether', ['air', 'light'], 'The clear, fast, untouchable place above the fight.', [
    { name: 'Aether Lance', desc: 'A lance of white wind that pierces and marks.', dmg: 42, range: 44, cd: 3, mana: 11, status: 'pierce · mark' },
    { name: 'Zephyr Ward', desc: 'A wind shield that deflects projectiles and blinds what it pushes.', dmg: 22, range: 12, cd: 11, mana: 18, aoe: 4, dur: 4, status: 'deflect · blind' },
    { name: 'Ascension', desc: 'Lift yourself high and rain judgement from above.', dmg: 100, range: 40, cd: 16, mana: 30, aoe: 8, status: 'airborne · stun' },
    { name: 'Halo Wind', passive: { moveSpeed: 1.2, healPower: 1.2 }, desc: 'You never fall: immune to gravity effects, immune to fall damage, +20% speed.' },
    { name: 'Seraph Tempest', desc: 'Wings of white wind; you heal and strike at the same time, everywhere.', dmg: 175, range: 40, cd: 32, mana: 47, aoe: 13, dur: 8, status: 'heal · chain · blind' },
  ]),

  // ----------------------------------------------------------- Air + Dark ----
  pair('air+dark', 'Nightwind', ['air', 'dark'], 'Nothing moves quieter, or arrives sooner.', [
    { name: 'Nightcut', desc: 'A slash of unseen air. Silent, armour-ignoring.', dmg: 40, range: 38, cd: 2.4, mana: 9, status: 'bleed · stealth' },
    { name: 'Shroud', desc: 'Wrap the area in dark wind: you vanish, they are blinded.', dmg: 30, range: 20, cd: 13, mana: 20, aoe: 6, dur: 4, status: 'stealth · blind' },
    { name: 'Death Gale', desc: 'A howling front that fears enemies and pushes them back.', dmg: 96, range: 38, cd: 15, mana: 30, aoe: 8, dur: 3, status: 'fear · knockback · silence' },
    { name: 'Featherfall', passive: { moveSpeed: 1.25, lifesteal: 0.06 }, desc: 'Attacks from behind deal 30% more damage and heal you for the bonus.' },
    { name: 'Long Night', desc: 'The arena goes dark and the wind does the rest.', dmg: 185, range: 40, cd: 31, mana: 48, aoe: 13, dur: 7, status: 'stealth · fear · silence' },
  ]),

  // ------------------------------------------------------- Light + Dark -----
  pair('light+dark', 'Twilight', ['light', 'dark'], 'The exact instant between two absolutes.', [
    { name: 'Penumbra', desc: 'A shadow that heals you and damages what touches it.', dmg: 40, range: 22, cd: 4.4, mana: 13, aoe: 4, dur: 3, status: 'heal · curse' },
    { name: 'Judgement & Curse', desc: 'A double bolt: one heals you, one hollows the target.', dmg: 66, range: 32, cd: 9, mana: 21, status: 'heal 25 · sunder · antiheal' },
    { name: 'Eclipse Contract', desc: 'Bind an area in both halves at once: purify you, corrupt them.', dmg: 88, range: 26, cd: 16, mana: 30, aoe: 7, dur: 6, status: 'cleanse · decay · blind' },
    { name: 'Equinox', passive: { damage: 1.2, healPower: 1.3, lifesteal: 0.05 }, desc: 'Light and Dark feed each other: every heal adds damage, every kill adds healing.' },
    { name: 'Twilight Reign', desc: 'Day and night occupy the same space. Massive healing for you, massive damage for everyone else.', dmg: 200, range: 30, cd: 33, mana: 50, aoe: 12, dur: 8, status: 'heal · decay · fear · blind' },
  ]),
];

// ---------------------------------------------------------------------------
// Triple-element secrets
// ---------------------------------------------------------------------------

/**
 * Secrets are the rarest tier. Each one is a triple element with a condition
 * that cannot be bought with points alone — it has to be discovered by playing
 * a particular way. `condition` receives the progression state.
 */
export const SECRETS = [
  {
    id: 'secret-abyssal-firestorm',
    name: 'Abyssal Firestorm',
    elements: ['fire', 'water', 'air'],
    tier: 'transformation',
    element: null,
    type: 'transformation',
    hint: 'Attune Fire, Water and Air to 6, then bind one hybrid in each of the three pairs.',
    desc: 'Steam, plasma and storm held in one shape. Nothing lands a hit on you while it lasts.',
    requires: ['fire+water-5', 'fire+air-5', 'water+air-5'],
    effect: { damage: 220, range: 45, cooldown: 60, mana: 55, radius: 14, duration: 12, status: 'transformed · pierce · freeze · burn' },
    passive: { damage: 1.3, statusPower: 1.3, moveSpeed: 1.15 },
    condition: (state, { masteryOf, isUnlocked }) =>
      masteryOf('fire') >= 6 &&
      masteryOf('water') >= 6 &&
      masteryOf('air') >= 6 &&
      ['fire+water-1', 'fire+air-1', 'water+air-1'].every((id) => isUnlocked(id)),
  },
  {
    id: 'secret-prime-magma',
    name: 'Primordial Magma',
    elements: ['fire', 'earth', 'dark'],
    tier: 'ultimate',
    element: null,
    type: 'ultimate',
    hint: 'Fire, Earth and Dark at mastery 6, with Hellfire and Magma both started.',
    desc: 'The heat that made the world. A single eruption that ignores armour entirely.',
    requires: ['fire+earth-3', 'fire+dark-3', 'earth+dark-3'],
    effect: { damage: 260, range: 40, cooldown: 70, mana: 60, radius: 13, duration: 6, status: 'melt · fear · lifesteal' },
    condition: (state, { masteryOf, isUnlocked }) =>
      masteryOf('fire') >= 6 &&
      masteryOf('earth') >= 6 &&
      masteryOf('dark') >= 6 &&
      ['fire+earth-1', 'fire+dark-1', 'earth+dark-1'].every((id) => isUnlocked(id)),
  },
  {
    id: 'secret-world-tree',
    name: 'Yggdrasil',
    elements: ['water', 'earth', 'light'],
    tier: 'transformation',
    element: null,
    type: 'transformation',
    hint: 'Water, Earth and Light at mastery 7, with Nature, Holy Water and Adamant begun.',
    desc: 'The tree that holds the world. You cannot die inside it, and nothing escapes it.',
    requires: ['water+earth-2', 'water+light-2', 'earth+light-2'],
    effect: { damage: 150, range: 35, cooldown: 65, mana: 55, radius: 14, duration: 14, status: 'transformed · heal · root' },
    passive: { healPower: 1.6, damage: 1.2, statusPower: 1.3 },
    condition: (state, { masteryOf, isUnlocked }) =>
      masteryOf('water') >= 7 &&
      masteryOf('earth') >= 7 &&
      masteryOf('light') >= 7 &&
      ['water+earth-1', 'water+light-1', 'earth+light-1'].every((id) => isUnlocked(id)),
  },
  {
    id: 'secret-perfect-storm',
    name: 'Eye of the Perfect Storm',
    elements: ['air', 'water', 'dark'],
    tier: 'ultimate',
    element: null,
    type: 'ultimate',
    hint: 'Air, Water and Dark at mastery 7, with Storm, Abyssal and Nightwind begun.',
    desc: 'A hurricane with a will. Freeze, silence and lightning for everything in its path.',
    requires: ['water+air-3', 'water+dark-3', 'air+dark-3'],
    effect: { damage: 240, range: 45, cooldown: 68, mana: 58, radius: 14, duration: 8, status: 'freeze · silence · lifesteal' },
    condition: (state, { masteryOf, isUnlocked }) =>
      masteryOf('air') >= 7 &&
      masteryOf('water') >= 7 &&
      masteryOf('dark') >= 7 &&
      ['water+air-1', 'water+dark-1', 'air+dark-1'].every((id) => isUnlocked(id)),
  },
  {
    id: 'secret-concordance',
    name: 'Concordance of Six',
    elements: ['fire', 'water', 'earth', 'air', 'light', 'dark'],
    tier: 'transformation',
    element: null,
    type: 'transformation',
    hint: 'Hold mastery 5 in every school at once.',
    desc: 'All six schools speaking at once. The arena answers to you for as long as it lasts.',
    requires: ['fire+water-5', 'earth+air-5', 'water+earth-5', 'light+dark-5', 'air+light-5', 'fire+dark-5'],
    effect: { damage: 300, range: 60, cooldown: 120, mana: 70, radius: 20, duration: 15, status: 'transformed · every element' },
    passive: { damage: 1.5, healPower: 1.5, statusPower: 1.5, cooldown: 0.75 },
    condition: (state, { masteryOf }) => ['fire', 'water', 'earth', 'air', 'light', 'dark'].every((el) => masteryOf(el) >= 5),
  },
  {
    id: 'secret-hollow-crown',
    name: 'The Hollow Crown',
    elements: ['light', 'dark', 'earth'],
    tier: 'ultimate',
    element: null,
    type: 'ultimate',
    hint: 'Light and Dark both at mastery 8, and the Adamant pair fully mastered.',
    desc: 'Rule over both absolutes. Damage you deal returns as health; death refuses you once.',
    requires: ['light+dark-4', 'earth+light-4', 'earth+dark-4'],
    effect: { damage: 210, range: 30, cooldown: 75, mana: 60, radius: 12, duration: 10, status: 'invulnerable · decay · heal' },
    condition: (state, { masteryOf, isUnlocked }) =>
      masteryOf('light') >= 8 &&
      masteryOf('dark') >= 8 &&
      isUnlocked('earth+light-3') &&
      isUnlocked('earth+dark-3'),
  },
  {
    id: 'secret-ashfall-memory',
    name: 'Ashfall Memory',
    elements: ['fire', 'dark', 'air'],
    tier: 'ultimate',
    element: null,
    type: 'ultimate',
    hint: 'Fire, Air and Dark at mastery 8, with Hellfire and Nightwind both started.',
    desc: 'Every enemy you have ever burned, remembered at once, and sent back to burn again.',
    requires: ['fire+dark-2', 'air+dark-2', 'fire+air-2'],
    effect: { damage: 230, range: 45, cooldown: 72, mana: 56, radius: 13, duration: 7, status: 'burn · fear · silence' },
    condition: (state, { masteryOf, isUnlocked }) =>
      masteryOf('fire') >= 8 &&
      masteryOf('air') >= 8 &&
      masteryOf('dark') >= 8 &&
      ['fire+dark-1', 'air+dark-1'].every((id) => isUnlocked(id)),
  },
  {
    id: 'secret-frozen-sun',
    name: 'The Frozen Sun',
    elements: ['fire', 'water', 'light'],
    tier: 'ultimate',
    element: null,
    type: 'ultimate',
    hint: 'Fire, Water and Light all at mastery 8, with Holy Fire and Holy Water mastered to the third node.',
    desc: 'A sun kept at absolute zero. Burns and freezes everything at once, then heals you whole.',
    requires: ['fire+light-3', 'water+light-3', 'fire+water-3'],
    effect: { damage: 245, range: 50, cooldown: 74, mana: 60, radius: 14, duration: 8, status: 'burn · freeze · heal' },
    condition: (state, { masteryOf, isUnlocked }) =>
      masteryOf('fire') >= 8 &&
      masteryOf('water') >= 8 &&
      masteryOf('light') >= 8 &&
      ['fire+light-1', 'water+light-1'].every((id) => isUnlocked(id)),
  },
];
