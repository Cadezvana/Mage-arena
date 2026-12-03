/**
 * MAGE ARENA — the remaining three schools: Air, Light, Dark.
 *
 * Same schema as tree.js. Light and Dark deliberately carry the two most
 * transformative capstones in the game: Light can return the dead to full, and
 * Dark can trade its own health for overwhelming damage.
 */

const active = (id, name, desc, o) => ({
  id,
  name,
  type: 'active',
  desc,
  effect: {
    damage: o.dmg ?? 0,
    range: o.range ?? 0,
    cooldown: o.cd ?? 0,
    mana: o.mana ?? 0,
    radius: o.aoe ?? 0,
    duration: o.dur ?? 0,
    status: o.status ?? null,
    scale: o.scale ?? null,
  },
});

const passive = (id, name, desc, bonus) => ({ id, name, type: 'passive', desc, passive: bonus });

const ultimate = (id, name, desc, o) => ({
  id,
  name,
  type: 'ultimate',
  desc,
  effect: {
    damage: o.dmg ?? 0,
    range: o.range ?? 0,
    cooldown: o.cd ?? 0,
    mana: o.mana ?? 0,
    radius: o.aoe ?? 0,
    duration: o.dur ?? 0,
    status: o.status ?? null,
  },
});

const transform = (id, name, desc, o) => ({
  id,
  name,
  type: 'transformation',
  desc,
  effect: { damage: 0, range: 0, cooldown: o.cd ?? 0, mana: o.mana ?? 0, radius: 0, duration: o.dur ?? 12, status: 'transformed' },
  passive: o.passive ?? {},
});

const branch = (id, name, blurb, nodes) => ({ id, name, blurb, nodes });

// ---------------------------------------------------------------------------
// AIR — wind, lightning, speed, mobility
// ---------------------------------------------------------------------------

const air = {
  id: 'air',
  branches: [
    branch('gale', 'Gale', 'Push, pull, and never be where they aimed.', [
      active('air-cutting-wind', 'Cutting Wind', 'A blade of wind that ignores armour.', { dmg: 26, range: 30, cd: 1, mana: 5, status: 'bleed 3s' }),
      passive('air-slipstream', 'Slipstream', 'Move 20% faster and your wind spells cost 15% less.', { moveSpeed: 1.2, manaCost: 0.85 }),
      active('air-updraft', 'Updraft', 'Launch yourself or an enemy into the air.', { dmg: 30, range: 16, cd: 6, mana: 12, status: 'launch · slow-fall' }),
      active('air-vacuum-lance', 'Vacuum Lance', 'A spear of nothing that punches clean through a line of enemies.', { dmg: 84, range: 46, cd: 9, mana: 22, status: 'pierce · silence 2s' }),
    ]),
    branch('storm', 'Storm', 'Charge, arc, and the smell before rain.', [
      active('air-static-jolt', 'Static Jolt', 'A quick arc that chains to the nearest second target.', { dmg: 30, range: 32, cd: 1.8, mana: 8, status: 'chain · shock' }),
      active('air-thunderclap', 'Thunderclap', 'A deafening burst that stuns in a radius and stuns harder at the centre.', { dmg: 48, range: 14, cd: 8, mana: 18, aoe: 5, status: 'stun 1.2s' }),
      passive('air-conductive', 'Conductive', 'Your lightning chains one extra target and ignores 15% resist.', { damage: 1.12, aoe: 1.1 }),
      ultimate('air-tempest', 'Tempest', 'A storm you can walk inside. Constant strikes, constant noise.', { dmg: 130, range: 0, cd: 28, mana: 44, aoe: 11, dur: 6, status: 'chain · blind' }),
    ]),
    branch('motion', 'Motion', 'Arrive first, decide later.', [
      active('air-blink', 'Blink', 'A short instant translation in any direction. No damage.', { dmg: 0, range: 12, cd: 5, mana: 10, status: 'teleport' }),
      passive('air-lightfoot', 'Lightfoot', 'Gain a second air-hop and 10% cooldown reduction.', { moveSpeed: 1.1, cooldown: 0.9 }),
      active('air-hurricane-dash', 'Hurricane Dash', 'Dash forward, dragging everyone you pass with you.', { dmg: 46, range: 14, cd: 9, mana: 16, aoe: 3, status: 'pull · stagger' }),
      passive('air-shearwind', 'Shearwind', 'Moving builds Momentum; at 5 stacks your next cast costs half mana.', { damage: 1.1, cooldown: 0.92 }),
    ]),
    branch('cyclone', 'Cyclone', 'Make them orbit.', [
      active('air-twister', 'Twister', 'A small vortex that follows the nearest enemy.', { dmg: 40, range: 24, cd: 7, mana: 16, aoe: 3, dur: 4, status: 'lift · slow' }),
      active('air-breathless', 'Breathless', 'Vacuum a sphere: enemies inside cannot cast, and suffocate slowly.', { dmg: 28, range: 22, cd: 14, mana: 24, aoe: 4, dur: 3, status: 'silence · suffocate' }),
      passive('air-eye-of-the-storm', 'Eye of the Storm', 'You are immune to knockback and gain 15% damage inside your own storms.', { damage: 1.15, moveSpeed: 1.05 }),
      transform('air-stormbound', 'Stormbound Form', 'Become the weather: near-permanent chain lightning, huge speed.', { dur: 12, cd: 58, mana: 42, passive: { damage: 1.3, moveSpeed: 1.25, cooldown: 0.8 } }),
    ]),
  ],
  capstones: [
    ultimate('air-skybreak', 'Skybreak', 'A falling column of pressure from a clear sky.', { dmg: 155, range: 40, cd: 26, mana: 40, aoe: 8, status: 'launch · stun 1.5s' }),
    transform('air-windform', 'Windform', 'Turn to wind: untouchable for a moment, and fast as a cut.', { dur: 10, cd: 62, mana: 36, passive: { moveSpeed: 1.4, cooldown: 0.85 } }),
  ],
};

// ---------------------------------------------------------------------------
// LIGHT — holy energy, purification, healing, protection
// ---------------------------------------------------------------------------

const light = {
  id: 'light',
  branches: [
    branch('radiance', 'Radiance', 'Burn the unclean.', [
      active('light-searing-ray', 'Searing Ray', 'A beam of sunlight. Extra damage to cursed or undead targets.', { dmg: 34, range: 40, cd: 1.3, mana: 8, status: 'reveal · burn 3s' }),
      passive('light-dawn-ward', 'Dawn Ward', 'You take 10% less damage from Dark and heal 5 on every kill.', { damage: 1.05, healPower: 1.15 }),
      active('light-judgement', 'Judgement', 'A pillar of light that marks a target; marked targets take +20% damage.', { dmg: 76, range: 34, cd: 10, mana: 22, status: 'mark 8s' }),
      passive('light-inner-sun', 'Inner Sun', 'Your light spells gain 20% range and pierce one enemy.', { range: 1.2, damage: 1.1 }),
    ]),
    branch('consecration', 'Consecration', 'Ground that refuses the dark.', [
      active('light-blessed-ground', 'Blessed Ground', 'Consecrate an area: allies inside heal, enemies inside burn.', { dmg: 26, range: 20, cd: 12, mana: 20, aoe: 5, dur: 6, status: 'holy field · heal 6/s' }),
      passive('light-sanctified', 'Sanctified', 'You heal 2% of max health per second inside your own consecrations.', { healPower: 1.2, duration: 1.1 }),
      active('light-aegis', 'Aegis', 'A gold shield that absorbs damage and reflects a portion as radiant.', { dmg: 14, range: 0, cd: 16, mana: 18, dur: 5, status: 'shield 40 · reflect' }),
      active('light-sunburst', 'Sunburst', 'A blind flash that stuns and reveals every enemy in the radius.', { dmg: 40, range: 14, cd: 13, mana: 20, aoe: 6, dur: 2, status: 'blind · stun 1s' }),
    ]),
    branch('grace', 'Grace', 'Healing is a weapon if you do it to the right person.', [
      active('light-mercy', 'Mercy', 'A strong instant heal.', { dmg: 0, range: 0, cd: 9, mana: 18, status: 'heal 55' }),
      passive('light-abundance', 'Abundance', 'All your healing is 25% stronger and costs 10% less mana.', { healPower: 1.25, manaCost: 0.9 }),
      active('light-benediction', 'Benediction', 'Heal over time that lingers and cleanses one debuff.', { dmg: 0, range: 0, cd: 15, mana: 22, dur: 6, status: 'cleanse · regen 8/s' }),
      passive('light-halo', 'Halo', 'You are permanently warded: 6% damage reduction, plus 10% more below half health.', { damage: 1.02, healPower: 1.15 }),
    ]),
    branch('zeroth', 'Zeroth Dawn', 'The last light is the one that brings you back.', [
      passive('light-quickening', 'Quickening', 'Cooldowns tick 12% faster while you are above 80% health.', { cooldown: 0.88 }),
      active('light-ray-of-day', 'Ray of Day', 'A sweeping beam that heals you for the damage it deals.', { dmg: 58, range: 36, cd: 11, mana: 24, status: 'lifesteal 20%' }),
      passive('light-evensong', 'Evensong', 'Your next heal after a kill is doubled.', { healPower: 1.3, damage: 1.08 }),
      ultimate('light-dawnbreak', 'Dawnbreak', 'A rising sun that heals you fully and burns everything else.', { dmg: 120, range: 0, cd: 34, mana: 40, aoe: 10, dur: 4, status: 'heal 60 · burn' }),
    ]),
  ],
  capstones: [
    ultimate('light-resurrection', 'Resurrection', 'Return from death once, at full health, in a column of light.', { dmg: 90, range: 0, cd: 90, mana: 30, aoe: 6, dur: 3, status: 'self-revive · blind' }),
    transform('light-ascendant', 'Ascendant', 'Take a holy form: half damage taken, healing doubled, wings.', { dur: 14, cd: 66, mana: 46, passive: { damage: 1.2, healPower: 2, moveSpeed: 1.1 } }),
  ],
};

// ---------------------------------------------------------------------------
// DARK — shadows, curses, corruption, lifesteal
// ---------------------------------------------------------------------------

const dark = {
  id: 'dark',
  branches: [
    branch('umbra', 'Umbra', 'Where the light does not follow.', [
      active('dark-shadow-bolt', 'Shadow Bolt', 'A bolt that ignores armour and leaves a chilling mark.', { dmg: 30, range: 42, cd: 1.2, mana: 7, status: 'curse 4s' }),
      passive('dark-nightfall', 'Nightfall', 'You move 15% faster in shadow and your Dark spells cost 10% less.', { moveSpeed: 1.15, manaCost: 0.9 }),
      active('dark-your-in-shadow', 'Your Shadow', 'Your shadow detaches and attacks what you look at.', { dmg: 56, range: 28, cd: 11, mana: 20, dur: 6, status: 'pet · taunt' }),
      active('dark-eclipse', 'Eclipse', 'Extinguish the light in a wide area: enemies blinded, you unseen.', { dmg: 44, range: 20, cd: 16, mana: 24, aoe: 7, dur: 4, status: 'blind · stealth' }),
    ]),
    branch('hex', 'Hex', 'Slow, sad, contagious.', [
      active('dark-wither', 'Wither', 'A lingering curse that reduces damage dealt by 20%.', { dmg: 22, range: 30, cd: 3, mana: 9, status: 'weaken 6s' }),
      passive('dark-contagion', 'Contagion', 'Curses spread to one nearby enemy on death.', { statusPower: 1.3, aoe: 1.15 }),
      active('dark-hollowing', 'Hollowing', 'Reduce a target to half armour and prevent its healing.', { dmg: 40, range: 26, cd: 9, mana: 18, status: 'sunder · antiheal 5s' }),
      active('dark-mark-of-rot', 'Mark of Rot', 'Mark up to three targets; each takes stacking decay damage.', { dmg: 66, range: 34, cd: 14, mana: 24, aoe: 5, dur: 8, status: 'decay · spread' }),
    ]),
    branch('sanguine', 'Sanguine', 'Your blood buys the spell.', [
      active('dark-drain', 'Drain', 'A tether that pulls health from the target into you.', { dmg: 34, range: 18, cd: 2.5, mana: 8, status: 'lifesteal 35% · tether' }),
      passive('dark-leechcraft', 'Leechcraft', 'Gain 6% lifesteal on everything you cast.', { lifesteal: 0.06, damage: 1.03 }),
      active('dark-blood-offering', 'Blood Offering', 'Spend 15 health for a huge burst of mana and 30% damage.', { dmg: 0, range: 0, cd: 12, mana: 0, dur: 6, status: 'cost 15 hp · +30% damage' }),
      ultimate('dark-heart-of-night', 'Heart of Night', 'Drain everything nearby at once and heal for the total.', { dmg: 115, range: 0, cd: 30, mana: 40, aoe: 10, dur: 4, status: 'lifesteal 60% · root' }),
    ]),
    branch('void', 'Void', 'The space where a decision used to be.', [
      active('dark-voidstep', 'Voidstep', 'Step through the dark to where you are looking.', { dmg: 20, range: 14, cd: 7, mana: 12, aoe: 2, status: 'teleport · slow' }),
      passive('dark-whisper', 'Whisper', 'Your spells cost 12% less mana but cost 1 health each.', { manaCost: 0.88, damage: 1.05 }),
      active('dark-oblivion', 'Oblivion', 'A collapsing point that damages and silences everything near it.', { dmg: 92, range: 30, cd: 18, mana: 30, aoe: 5, dur: 3, status: 'silence · pull' }),
      transform('dark-devil-pact', 'Devil Pact', 'Sign the pact: +60% damage, but all healing you receive is halved.', { dur: 15, cd: 70, mana: 30, passive: { damage: 1.6, healPower: 0.5, lifesteal: 0.15 } }),
    ]),
  ],
  capstones: [
    ultimate('dark-black-hole', 'Black Hole', 'Hold the arena in place. Everything inside takes damage and cannot leave.', { dmg: 170, range: 35, cd: 34, mana: 48, aoe: 9, dur: 4, status: 'root · silence' }),
    transform('dark-lich', 'Lichdom', 'Trade your heartbeat for unstoppable death: dark damage, no mana costs.', { dur: 16, cd: 80, mana: 40, passive: { damage: 1.5, manaCost: 0.4, lifesteal: 0.2 } }),
  ],
};

export const SCHOOL_CONTENT_2 = [air, light, dark];
