/**
 * MAGE ARENA — the six elemental skill trees.
 *
 * Content only. Each school owns four branches of four nodes plus two
 * capstones; every pair of schools owns a hybrid cluster. Requirements are
 * derived rather than written by hand, so the chains can never drift.
 *
 * Combat numbers are deliberately on one scale:
 *   damage    expected hit before passives (a basic bolt is ~30)
 *   range     metres
 *   cooldown  seconds
 *   mana      0..100 scale (the player has 100)
 *   aoe       metres of radius, 0 for single target
 *   duration  seconds, 0 for instant
 */

// ---------------------------------------------------------------------------
// Node constructors
// ---------------------------------------------------------------------------

function active(id, name, desc, { dmg = 0, range = 0, cd = 0, mana = 0, aoe = 0, dur = 0, status = null, scale = null }) {
  return {
    id,
    name,
    type: 'active',
    desc,
    effect: { damage: dmg, range, cooldown: cd, mana, radius: aoe, duration: dur, status, scale },
  };
}

function passive(id, name, desc, bonus) {
  return { id, name, type: 'passive', desc, passive: bonus };
}

function ultimate(id, name, desc, { dmg = 0, range = 0, cd = 0, mana = 0, aoe = 0, dur = 0, status = null }) {
  return {
    id,
    name,
    type: 'ultimate',
    desc,
    effect: { damage: dmg, range, cooldown: cd, mana, radius: aoe, duration: dur, status },
  };
}

function transform(id, name, desc, { dur = 12, cd = 0, mana = 0, passive: bonus = {} }) {
  return {
    id,
    name,
    type: 'transformation',
    desc,
    effect: { damage: 0, range: 0, cooldown: cd, mana, radius: 0, duration: dur, status: 'transformed' },
    passive: bonus,
  };
}

const branch = (id, name, blurb, nodes) => ({ id, name, blurb, nodes });
const TIER_ORDER = ['basic', 'intermediate', 'advanced', 'master'];

// ---------------------------------------------------------------------------
// FIRE — destruction, combustion, explosions
// ---------------------------------------------------------------------------

const fire = {
  id: 'fire',
  branches: [
    branch('ember', 'Ember', 'Set it alight and let it finish the work.', [
      active('fire-cinderlash', 'Cinderlash', 'A lash of flame that keeps burning after the hit.', { dmg: 34, range: 14, cd: 1.2, mana: 8, status: 'burn 4s · 6/s' }),
      passive('fire-emberbrand', 'Emberbrand', 'Your burns tick 30% faster and never fall below 4/s.', { burn: 0.3, damage: 1.06 }),
      active('fire-pyre-rite', 'Pyre Rite', 'Mark the ground; anything standing there burns and cannot flee it.', { dmg: 58, range: 18, cd: 9, mana: 18, aoe: 5, dur: 6, status: 'burning field' }),
      passive('fire-ashen-crown', 'Ashen Crown', 'Burning enemies that die spread their fire to nearby allies.', { damage: 1.12, statusPower: 1.25 }),
    ]),
    branch('inferno', 'Inferno', 'The wide, slow, patient fire.', [
      active('fire-flamebolt', 'Flamebolt', 'A reliable bolt of fire. Cheap, fast, honest.', { dmg: 28, range: 50, cd: 0.8, mana: 6 }),
      active('fire-conflagrate', 'Conflagrate', 'Detonate the air in a short radius around the impact.', { dmg: 66, range: 40, cd: 5, mana: 16, aoe: 4, status: 'stagger' }),
      active('fire-firestorm', 'Firestorm Column', 'Call a column of fire down on one spot. Everything inside burns.', { dmg: 92, range: 45, cd: 13, mana: 28, aoe: 6, dur: 2.5, status: 'burn 6s' }),
      ultimate('fire-sunfall', 'Sunfall', 'A fragment of the sun falls where you point. Almost nothing survives the centre.', { dmg: 190, range: 55, cd: 26, mana: 45, aoe: 9, status: 'burn 8s' }),
    ]),
    branch('blast', 'Blast', 'Force before flame.', [
      active('fire-shockburst', 'Shockburst', 'A concussive pop that knocks enemies back and staggers them.', { dmg: 30, range: 26, cd: 2.4, mana: 9, aoe: 3, status: 'knockback' }),
      passive('fire-chain-reaction', 'Chain Reaction', 'Enemies you kill explode for 40% of the killing blow.', { aoe: 1.15, damage: 1.05 }),
      active('fire-overpressure', 'Overpressure', 'A cone of compressed detonation. Best at close range.', { dmg: 80, range: 12, cd: 7, mana: 20, aoe: 5, status: 'knockback · vuln 3s' }),
      passive('fire-combustion-theory', 'Combustion Theory', 'Hits on burning targets crit 25% of the time.', { crit: 0.25, damage: 1.08 }),
    ]),
    branch('cinder', 'Cinder', 'Momentum, ash, and unkind speed.', [
      active('fire-cinder-step', 'Cinder Step', 'Blink a short distance leaving a burning afterimage.', { dmg: 18, range: 10, cd: 4, mana: 10, aoe: 2, status: 'burn 3s' }),
      passive('fire-flashfire', 'Flashfire', 'Move 18% faster while a chant is forming.', { moveSpeed: 1.18, manaRegen: 1.1 }),
      active('fire-meteor-shower', 'Meteor Shower', 'Six small meteors walk across the target area.', { dmg: 40, range: 48, cd: 16, mana: 30, aoe: 7, dur: 3, status: 'burn' }),
      passive('fire-feast-of-ash', 'Feast of Ash', 'Each kill restores 8 mana and extends your next burn by 1s.', { manaRegen: 1.15, statusPower: 1.15 }),
    ]),
  ],
  capstones: [
    transform('fire-kindling', 'Kindling Ascendance', 'Become living fire: your bolts pierce, your burns double, and fire cannot hurt you.', { dur: 12, cd: 60, mana: 40, passive: { damage: 1.35, burn: 1, moveSpeed: 1.15 } }),
    ultimate('fire-phoenix', 'Phoenix Rebirth', 'Burn to ash and return whole, then leave a ring of fire where you fell.', { dmg: 120, range: 0, cd: 75, mana: 50, aoe: 8, dur: 4, status: 'self-revive · burn ring' }),
  ],
};

// ---------------------------------------------------------------------------
// WATER — healing, ice, pressure, control
// ---------------------------------------------------------------------------

const water = {
  id: 'water',
  branches: [
    branch('tide', 'Tide', 'Pressure applied slowly and without mercy.', [
      active('water-tidal-lash', 'Tidal Lash', 'A crescent of pressurised water that slows what it hits.', { dmg: 30, range: 18, cd: 1.4, mana: 7, aoe: 2, status: 'slow 30% · 3s' }),
      passive('water-deep-current', 'Deep Current', 'Your slows last 40% longer and stack twice.', { statusPower: 1.4, manaCost: 0.95 }),
      active('water-pressure-well', 'Pressure Well', 'A sunken field that drags enemies toward its centre.', { dmg: 54, range: 26, cd: 10, mana: 20, aoe: 5, dur: 3, status: 'pull · slow' }),
      passive('water-abyssal-grip', 'Abyssal Grip', 'Rooted or slowed enemies take 15% more damage from you.', { damage: 1.15, statusPower: 1.2 }),
    ]),
    branch('frost', 'Frost', 'Cold as a decision.', [
      active('water-frost-shard', 'Frost Shard', 'A splinter of ice. Slows; three stacks freeze.', { dmg: 32, range: 45, cd: 1.6, mana: 9, status: 'chill 2s' }),
      active('water-ice-lance', 'Ice Lance', 'A piercing lance that shatters on the first armoured target.', { dmg: 72, range: 42, cd: 6, mana: 18, status: 'pierce · chill' }),
      passive('water-hoarfrost', 'Hoarfrost', 'Frozen enemies stay frozen 50% longer and shatter for bonus damage.', { statusPower: 1.35, crit: 0.1 }),
      ultimate('water-glacier', 'Glacier', 'Raise a wall of ice that blocks the lane and freezes whoever is inside.', { dmg: 110, range: 40, cd: 24, mana: 40, aoe: 7, dur: 5, status: 'freeze 2.5s' }),
    ]),
    branch('mending', 'Mending', 'The only school that gives life back.', [
      active('water-healing-spring', 'Healing Spring', 'A spring at your feet that heals over time.', { dmg: 0, range: 0, cd: 10, mana: 20, aoe: 4, dur: 6, status: 'heal 9/s' }),
      passive('water-clear-running', 'Clear Running', 'Mana regenerates 25% faster out of combat.', { manaRegen: 1.25, manaCost: 0.96 }),
      active('water-purify', 'Purify', 'Strip curses and burns from yourself and heal a burst.', { dmg: 0, range: 0, cd: 14, mana: 16, aoe: 3, status: 'cleanse · heal 45' }),
      passive('water-springwell', 'Springwell', 'Every heal also restores a little mana and shields for 2s.', { healPower: 1.3, manaRegen: 1.1 }),
    ]),
    branch('riptide', 'Riptide', 'Control is a form of speed.', [
      active('water-undertow', 'Undertow', 'Yank a target toward you and unbalance it.', { dmg: 26, range: 20, cd: 5, mana: 12, status: 'pull · stun 0.8s' }),
      passive('water-tidewalker', 'Tidewalker', 'Move 15% faster and take 10% less damage while chanting.', { moveSpeed: 1.15, damage: 1.04 }),
      active('water-maelstrom', 'Maelstrom', 'A spinning vortex that holds everyone caught in it.', { dmg: 70, range: 30, cd: 15, mana: 26, aoe: 6, dur: 4, status: 'root · slow' }),
      transform('water-leviathan', 'Leviathan Form', 'Take the shape of a leviathan: immense control, heavy damage, slow steps.', { dur: 12, cd: 55, mana: 42, passive: { statusPower: 1.5, damage: 1.3, moveSpeed: 0.9, healPower: 1.2 } }),
    ]),
  ],
  capstones: [
    ultimate('water-world-pulse', 'World Pulse', 'A healing shockwave that purifies allies and freezes enemies.', { dmg: 90, range: 0, cd: 30, mana: 44, aoe: 12, dur: 2, status: 'cleanse · freeze 2s' }),
    transform('water-still-lake', 'Still Lake', 'Become the surface of a lake: nothing reaches you, everything slows.', { dur: 10, cd: 60, mana: 38, passive: { damage: 0.85, statusPower: 1.6, healPower: 1.4 } }),
  ],
};

// ---------------------------------------------------------------------------
// EARTH — defense, minerals, earthquakes
// ---------------------------------------------------------------------------

const earth = {
  id: 'earth',
  branches: [
    branch('bulwark', 'Bulwark', 'The ground, standing in front of you.', [
      active('earth-stone-skin', 'Stone Skin', 'Grow a stone shell that soaks incoming damage for a few seconds.', { dmg: 0, range: 0, cd: 12, mana: 15, dur: 4, status: 'absorb 60' }),
      passive('earth-bedrock', 'Bedrock', 'Take 12% less damage and resist knockback entirely.', { damage: 1.03 }),
      active('earth-wall', 'Rampart', 'Raise a slab of rock that blocks projectiles and bodies.', { dmg: 24, range: 20, cd: 9, mana: 18, aoe: 4, dur: 6, status: 'wall · block' }),
      passive('earth-fortress-mind', 'Fortress Mind', 'Damage you take builds Resolve; at 5 stacks you are immune for 2s.', { damage: 1.06, duration: 1.15 }),
    ]),
    branch('quake', 'Quake', 'Make the floor the enemy.', [
      active('earth-tremor', 'Tremor', 'A short shockwave along the ground that stumbles everything it touches.', { dmg: 36, range: 22, cd: 3.5, mana: 11, aoe: 6, status: 'stagger' }),
      active('earth-earthen-spike', 'Earthen Spike', 'Jagged stone erupts under a target and launches them.', { dmg: 62, range: 28, cd: 6, mana: 17, aoe: 2, status: 'launch · bleed' }),
      passive('earth-resonance', 'Resonance', 'Your quakes echo a second, weaker pulse one second later.', { aoe: 1.2, statusPower: 1.15 }),
      ultimate('earth-cataclysm', 'Cataclysm', 'Split the arena. Cracks run out and everything standing falls.', { dmg: 165, range: 0, cd: 30, mana: 46, aoe: 14, dur: 4, status: 'stun 2s · crack field' }),
    ]),
    branch('mineral', 'Mineral', 'Harder, sharper, worth more.', [
      passive('earth-ore-vein', 'Ore Vein', 'Enemies you kill drop shards that briefly boost your next hit.', { crit: 0.12, damage: 1.05 }),
      active('earth-crystal-barbs', 'Crystal Barbs', 'Fire a fan of crystal shards that bleed.', { dmg: 48, range: 34, cd: 4, mana: 14, aoe: 3, status: 'bleed 5s' }),
      active('earth-monolith', 'Monolith', 'Plant a monolith that taunts enemies and pulses damage.', { dmg: 34, range: 18, cd: 18, mana: 24, aoe: 8, dur: 8, status: 'taunt · pulse' }),
      passive('earth-gemcraft', 'Gemcraft', 'Your crystals gain 25% damage and pierce one target.', { damage: 1.2, range: 1.1 }),
    ]),
    branch('gravity', 'Gravity', 'Weight as a weapon.', [
      active('earth-gravity-well', 'Gravity Well', 'Increase gravity in a spot; enemies sink and slow.', { dmg: 30, range: 26, cd: 8, mana: 18, aoe: 5, dur: 3, status: 'root · slow 50%' }),
      passive('earth-mounted-frame', 'Mounted Frame', 'Standing still for 2s grants 20% damage reduction and +15% damage.', { damage: 1.08 }),
      active('earth-fault-line', 'Fault Line', 'A straight fissure that travels forward, breaking everything on the line.', { dmg: 88, range: 40, cd: 12, mana: 26, aoe: 2, dur: 3, status: 'stun 1s' }),
      transform('earth-colossus', 'Colossus', 'Become a walking monolith: enormous health, slow, unstoppable.', { dur: 14, cd: 65, mana: 45, passive: { damage: 1.2, moveSpeed: 0.82, duration: 1.3 } }),
    ]),
  ],
  capstones: [
    ultimate('earth-world-root', 'World Root', 'Root the arena to you: enemies cannot leave, you cannot fall.', { dmg: 100, range: 0, cd: 32, mana: 42, aoe: 12, dur: 5, status: 'root · shield' }),
    transform('earth-mountain', 'Living Mountain', 'Become terrain. Damage taken falls by half; your strikes shatter stone.', { dur: 12, cd: 60, mana: 40, passive: { damage: 1.25, moveSpeed: 0.8 } }),
  ],
};

export const SCHOOL_CONTENT = [fire, water, earth];
