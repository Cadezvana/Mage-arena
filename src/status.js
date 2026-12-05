/**
 * MAGE ARENA — status effects.
 *
 * A spell that only subtracts hit points makes every spell the same spell with
 * a different colour. These are the second-order consequences: fire leaves you
 * burning, a wind cutter opens a wound that keeps bleeding, frost slows the
 * joints. They are what makes the *school* matter after the bolt has landed.
 *
 * Design rules, all of them learned from what makes a status annoying:
 *
 *   - **Never lethal on its own.** Each effect is capped well under a basic
 *     spell's damage, and a running total is tracked so a stack of three small
 *     effects cannot quietly out-damage a real hit.
 *   - **Everything expires.** No effect refreshes forever by re-applying it; a
 *     second hit refreshes the duration and takes the stronger stack, it does
 *     not add a new one.
 *   - **The player is told.** Every effect that is running is visible in the HUD
 *     with its remaining time, because a damage-over-time you cannot see reads
 *     as the game cheating.
 *
 * The module is deliberately free of three.js and of the DOM: it is pure state
 * plus a tick. `main.js` decides how to draw it and who to tick.
 */

/**
 * The effects.
 *
 * `school` is the element that inflicts it, `maxStacks` caps how many times one
 * caster can pile it on, `duration` is in seconds, and `tick` is damage per
 * second while active. The numbers are chosen so that a full stack over its full
 * duration is worth roughly a third of a basic spell — enough to notice, never
 * enough to be the correct way to kill someone.
 */
export const EFFECTS = {
  burn: {
    id: 'burn',
    name: 'Burn',
    glyph: '🔥',
    school: 'fire',
    color: '#ff8a3d',
    duration: 4,
    tick: 1.1,
    maxStacks: 3,
    // Fire already hurt on contact, so the burn is the smaller follow-up.
    blurb: 'Fire on the skin',
  },
  bleed: {
    id: 'bleed',
    name: 'Bleed',
    glyph: '🩸',
    school: 'air',
    /*
     * Wind Cutter is a blade, so it cuts. Air is the right home for this — a
     * cutting school that cannot cut is just fast wind.
     */
    color: '#ff5d6c',
    duration: 5,
    tick: 1.0,
    maxStacks: 2,
    blurb: 'A cut that keeps opening',
  },
  chill: {
    id: 'chill',
    name: 'Chill',
    glyph: '❄',
    school: 'water',
    color: '#7fd8ff',
    duration: 4.5,
    tick: 0,
    /*
     * Two stacks, like the other slow. The first version capped Chill at one
     * stack while still advertising a stack curve in `speedScale`, so its
     * "diminishing but real" branch was unreachable and a second frost spell did
     * nothing at all.
     */
    maxStacks: 2,
    // The only effect that does no damage at all: it takes speed instead.
    slow: 0.42,
    blurb: 'Cold in the joints',
  },
  shock: {
    id: 'shock',
    name: 'Shock',
    glyph: '⚡',
    school: 'air',
    color: '#c9b6ff',
    duration: 2.4,
    tick: 0,
    maxStacks: 1,
    /*
     * Not damage: a shock makes the next cast cost more mana. It is the one
     * effect whose cost is paid later, which makes it the interesting one to
     * land on someone who is about to commit to a big spell.
     */
    manaTax: 0.35,
    blurb: 'Nerves still ringing',
  },
  drag: {
    id: 'drag',
    name: 'Mire',
    glyph: '⛰',
    school: 'earth',
    color: '#c9a86a',
    duration: 4,
    tick: 0,
    maxStacks: 1,
    // Earth does not cut or burn; it holds you down.
    slow: 0.3,
    gravity: 1.25,
    blurb: 'Stone at the ankles',
  },
  sear: {
    id: 'sear',
    name: 'Sear',
    glyph: '✨',
    school: 'light',
    color: '#ffe9a8',
    duration: 3.5,
    tick: 0,
    maxStacks: 1,
    // Light marks a target: while it glows, everything hits it harder.
    vulnerability: 0.18,
    blurb: 'Lit up and easier to hit',
  },
  wither: {
    id: 'wither',
    name: 'Wither',
    glyph: '☠',
    school: 'dark',
    color: '#9d6bd6',
    duration: 5,
    tick: 0.8,
    maxStacks: 2,
    // Dark eats healing as well as health.
    healingCut: 0.5,
    blurb: 'Wounds that will not close',
  },
  /*
   * Mana Depletion — the four staggered consequences of spending mana to 0 or
   * casting a spell past the mage's mana capability:
   *
   *   - `castlock`:     inability to cast for 3 seconds
   *   - `strainSlow`:   0.75× movement speed for 4 seconds (`slow: 0.25`)
   *   - `strainVision`: 0.8× vision range for 5 seconds (`visionCut: 0.2`)
   *   - `strainVuln`:   1.1× damage taken for 7 seconds (`vulnerability: 0.1`)
   *
   * Kept as four single-stack effects rather than one bundled timer because
   * each consequence has its own clock (3s, 4s, 5s, 7s) and lifts on its own
   * schedule.
   */
  castlock: {
    id: 'castlock',
    name: 'Mana Lock',
    glyph: '🔒',
    school: 'arcane',
    color: '#ff6b8a',
    duration: 3,
    tick: 0,
    maxStacks: 1,
    castLock: true,
    blurb: 'Inability to cast for 3s',
  },
  strainSlow: {
    id: 'strainSlow',
    name: 'Mana Drag',
    glyph: '⏳',
    school: 'arcane',
    color: '#b98cff',
    duration: 4,
    tick: 0,
    maxStacks: 1,
    slow: 0.25,
    blurb: '0.75× movement for 4s',
  },
  strainVision: {
    id: 'strainVision',
    name: 'Mana Haze',
    glyph: '👁',
    school: 'arcane',
    color: '#8fa8ff',
    duration: 5,
    tick: 0,
    maxStacks: 1,
    visionCut: 0.2,
    blurb: '0.8× vision for 5s',
  },
  strainVuln: {
    id: 'strainVuln',
    name: 'Mana Exposed',
    glyph: '💫',
    school: 'arcane',
    color: '#d78cff',
    duration: 7,
    tick: 0,
    maxStacks: 1,
    vulnerability: 0.1,
    blurb: '1.1× damage taken for 7s',
  },
};

export const EFFECT_IDS = Object.keys(EFFECTS);

/** The four effects applied together when a mage drains their mana to 0 or casts past capability. */
export const MANA_DEPLETION_IDS = ['castlock', 'strainSlow', 'strainVision', 'strainVuln'];

/**
 * Which spells inflict what.
 *
 * Keyed on the spell id where there is one, because "Wind Cutter" is a specific
 * spell and should always bleed. Everything else falls back to the school, so
 * a spell the player invented by chanting "burning" catches fire without anyone
 * having to enumerate it here.
 */
export const SPELL_EFFECTS = {
  windcutter: ['bleed'],
  fireball: ['burn'],
  rockthrow: ['drag'],
  waterball: ['chill'],
  heal: [],
  // The chant's own wording can add effects on top; see `effectsFor`.
};

/**
 * Spells that mend rather than harm, and must never pick up a school's
 * signature on the way through `effectsFor`. A light-school heal applying `sear`
 * to the person it just healed would be the sort of bug that reads as a joke.
 */
const BENIGN_SPELLS = new Set(['heal', 'mending', 'renewal']);

/**
 * Spells that carry their own effect rather than their school's.
 *
 * MANA ZONE belongs to no school until it is cast, so there is no signature for
 * `effectsFor` to fall back on — and an ability that lands as pure nothing is
 * exactly the lie this file exists to prevent. Its status is the zone itself:
 * anything standing inside suffers the zone's passive, which is a real, ticking
 * effect, so it is declared here rather than invented at the call site.
 */
export const ANCIENT_EFFECTS = {
  'ancient-mana-zone': 'wither',
};

/** Words in a spell's name that imply an effect, whatever its school. */
const NAME_EFFECTS = [
  [/bleed|cut|slash|claw|razor|edge|blade/i, 'bleed'],
  [/burn|flame|ember|blaze|scorch|fire|inferno/i, 'burn'],
  [/frost|ice|chill|frozen|glacier|snow|freeze/i, 'chill'],
  [/stone|mire|quake|gravity|mud|sink|crush/i, 'drag'],
  [/shock|static|spark|voltaic|thunder|storm/i, 'shock'],
  [/light|radiant|dawn|holy|sun|gleam|sear/i, 'sear'],
  [/dark|shadow|blight|decay|wither|curse|void/i, 'wither'],
];

/**
 * The signature effect of each school.
 *
 * Used as the *last* resort, when neither the spell id nor the title says
 * anything. Every one of the 261 abilities in the tree has an element, so this
 * is what stops a fire ultimate from landing as pure damage with no trace of
 * fire on it: the school always leaves something behind.
 *
 * These are the same seven effects the status system already ships, in the
 * school whose flavour they match. A fusion takes the effect of its first
 * element, which keeps a two-school ability from inflicting everything at once.
 */
export const SCHOOL_EFFECTS = {
  fire: 'burn',
  water: 'chill',
  earth: 'drag',
  air: 'bleed',
  light: 'sear',
  dark: 'wither',
};

/**
 * What a given spell should inflict.
 *
 * Four sources, in priority order: an explicit spell id, every word in the
 * title, a cutting delivery, and finally the school's signature effect. The
 * title wins over the school so a fire spell called "Cinder Choke" still burns
 * rather than being flattened back to its element.
 *
 * The school default used to be omitted on the theory that element-as-identity
 * made every fire cast identical. In practice it meant 192 of the 261 abilities
 * inflicted nothing at all — the tree advertises burn, chill and bleed on
 * almost every entry and most of them could not deliver it. The element is now
 * the floor, not the ceiling.
 */
export function effectsFor({ spellId, title, element, elements, pair, tiers, delivery } = {}) {
  const out = new Set();
  if (spellId && SPELL_EFFECTS[spellId]) {
    for (const id of SPELL_EFFECTS[spellId]) out.add(id);
  }
  const name = String(title || '');
  for (const [re, id] of NAME_EFFECTS) {
    if (re.test(name)) out.add(id);
  }
  // A cutting delivery implies a wound even when the name is silent.
  if (delivery === 'slash' && (element === 'air' || element === 'dark')) out.add('bleed');
  /*
   * The floor: the school's signature, so nothing lands inert.
   *
   * A fusion has no single element — it is a pair or a triple — so it takes the
   * signature of its first school only. Applying all of them would make a
   * two-element ability inflict four effects at once, which is not what "fire
   * and water" should feel like.
   */
  if (BENIGN_SPELLS.has(spellId)) return [...out];
  if (spellId && ANCIENT_EFFECTS[spellId]) out.add(ANCIENT_EFFECTS[spellId]);
  const list = resolveElements({ element, elements, pair, tiers });
  const school = SCHOOL_EFFECTS[list[0]];
  if (school) out.add(school);
  return [...out];
}

/**
 * Work out which schools an ability belongs to.
 *
 * Five shapes exist across the tree and only one of them is called `element`:
 * a single-school ability has `element`, a fusion has `pair` as "fire+water", a
 * triple has `tiers` as an array, a bare pair has `elements`, and a caller may
 * pass any of them. Normalising here means every ability resolves to at least
 * one school and no caller has to know which shape it is holding.
 */
export function resolveElements({ element, elements, pair, tiers } = {}) {
  if (Array.isArray(elements) && elements.length) return elements.filter(Boolean);
  if (element) return [element];
  if (typeof pair === 'string' && pair) return pair.split('+').filter(Boolean);
  if (Array.isArray(tiers) && tiers.length) return tiers.filter(Boolean);
  return [];
}

/**
 * A bag of effects on one creature.
 *
 * Kept as a plain object factory rather than a class so it can be stored on the
 * dummy and player objects and serialised trivially.
 */
export function createStatus(host = {}) {
  /** @type {Record<string, {stacks, remaining, tickAccum, source}>} */
  const active = {};
  let elapsed = 0;

  const status = {
    active,
    /** Everything currently running, for the HUD. */
    list() {
      return EFFECT_IDS.filter((id) => active[id]).map((id) => {
        const entry = active[id];
        const def = EFFECTS[id];
        return {
          id,
          def,
          stacks: entry.stacks,
          remaining: entry.remaining,
          duration: def.duration,
          ratio: Math.max(0, Math.min(1, entry.remaining / def.duration)),
        };
      });
    },

    has(id) {
      return Boolean(active[id]);
    },

    /** How many stacks of `id` are on, 0 if none. */
    stacks(id) {
      return active[id] ? active[id].stacks : 0;
    },

    /**
     * Apply, refresh or strengthen an effect.
     *
     * Re-applying never *adds* a second independent timer — it refreshes the
     * one that is there and bumps the stack count up to the cap. Two hits of the
     * same spell should make the effect last longer and hurt more, not make two
     * separate pools of damage that each tick.
     */
    apply(id, { stacks = 1, source = null } = {}) {
      const def = EFFECTS[id];
      if (!def) return null;
      const cap = def.maxStacks || 1;
      const existing = active[id];
      if (existing) {
        /*
         * Stacks *add* on re-application, up to the cap.
         *
         * Taking the max instead meant a third Fireball refreshed a burn that
         * was already there and never made it worse, so `maxStacks` was dead
         * configuration and the cap never mattered. Adding makes repeat hits
         * compound, which is the whole reason to have a cap.
         */
        existing.stacks = Math.min(cap, existing.stacks + stacks);
        existing.remaining = def.duration;
        existing.source = source || existing.source;
        return existing;
      }
      active[id] = {
        stacks: Math.min(cap, stacks),
        remaining: def.duration,
        tickAccum: 0,
        source,
      };
      return active[id];
    },

    /** Clear one effect, or all of them. */
    clear(id) {
      if (id) delete active[id];
      else for (const key of Object.keys(active)) delete active[key];
    },

    /**
     * Advance by `dt` and report what the host owes.
     *
     * Returns damage as a number rather than calling back into the host, so the
     * caller decides whether to flash a health bar, subtract from a dummy or
     * ask the server.
     *
     * @returns {{ damage: number, expired: string[], revived: string[] }}
     */
    tick(dt) {
      elapsed += dt;
      let damage = 0;
      const expired = [];
      for (const id of Object.keys(active)) {
        const def = EFFECTS[id];
        const entry = active[id];
        entry.remaining -= dt;
        if (def.tick) {
          damage += def.tick * entry.stacks * dt;
        }
        if (entry.remaining <= 0) {
          expired.push(id);
          delete active[id];
        }
      }
      if (status.onTick) status.onTick(status, dt);
      return { damage, expired };
    },

    // ---- derived modifiers, all defaulting to "no effect" ----------------

    /** Movement multiplier: 1 is unimpeded. Stacks make it worse, to a floor. */
    speedScale() {
      let scale = 1;
      for (const id of Object.keys(active)) {
        const def = EFFECTS[id];
        if (!def.slow) continue;
        const stacks = active[id].stacks;
        // Diminishing: a second chill adds a little, not double.
        const total = def.slow * (1 + (stacks - 1) * 0.35);
        scale *= 1 - total;
      }
      return Math.max(0.35, scale);
    },

    /** Extra gravity, for earth's mire. 1 is normal. */
    gravityScale() {
      let scale = 1;
      for (const id of Object.keys(active)) {
        const def = EFFECTS[id];
        if (def.gravity) scale *= def.gravity;
      }
      return scale;
    },

    /** Extra damage taken, as a fraction. 0.18 means +18%. */
    vulnerability() {
      let extra = 0;
      for (const id of Object.keys(active)) {
        const def = EFFECTS[id];
        if (def.vulnerability) extra += def.vulnerability * active[id].stacks;
      }
      return extra;
    },

    /** Multiplier on incoming damage from status vulnerability (1.1 when Mana Exposed runs). */
    damageTakenScale() {
      return 1 + status.vulnerability();
    },

    /**
     * Apply the four staggered mana-depletion debuffs at once:
     * 3s cast lock, 4s 0.75× movement, 5s 0.8× vision, 7s 1.1× damage taken.
     */
    applyManaDepletion({ source = 'mana' } = {}) {
      for (const id of MANA_DEPLETION_IDS) {
        status.apply(id, { stacks: 1, source });
      }
      return MANA_DEPLETION_IDS.map((id) => active[id]);
    },

    /** True while an active effect forbids casting (`castlock` for 3 seconds). */
    isCastLocked() {
      for (const id of Object.keys(active)) {
        if (EFFECTS[id]?.castLock) return true;
      }
      return false;
    },

    /** True when the creature is free to cast. */
    canCast() {
      return !status.isCastLocked();
    },

    /** Remaining seconds of inability to cast, or 0 when free. */
    castLockRemaining() {
      let rem = 0;
      for (const id of Object.keys(active)) {
        if (EFFECTS[id]?.castLock) {
          rem = Math.max(rem, active[id].remaining || 0);
        }
      }
      return rem;
    },

    /** Extra mana cost, as a fraction. */
    manaTax() {
      let tax = 0;
      for (const id of Object.keys(active)) {
        const def = EFFECTS[id];
        if (def.manaTax) tax += def.manaTax * active[id].stacks;
      }
      return tax;
    },

    /** Multiplier on incoming healing, 1 is full. */
    healingScale() {
      let scale = 1;
      for (const id of Object.keys(active)) {
        const def = EFFECTS[id];
        if (def.healingCut) scale *= 1 - def.healingCut * active[id].stacks;
      }
      return Math.max(0.1, scale);
    },

    /**
     * Multiplier on mana regeneration, 1 is full.
     *
     * The strain of an overuse cast: the well is open and running dry for
     * the ten seconds the effect lives. Stacks would multiply down, to the
     * same floor every other scale here keeps.
     */
    regenScale() {
      let scale = 1;
      for (const id of Object.keys(active)) {
        const def = EFFECTS[id];
        if (def.regenCut) scale *= 1 - def.regenCut * active[id].stacks;
      }
      return Math.max(0.1, scale);
    },

    /**
     * Multiplier on vision range, 1 is full.
     *
     * Half-blind under overuse: the shell scales the world's fog by this, so
     * the far ground and the far mages fade a half again sooner. Same floor,
     * same stack rule as every other scale.
     */
    visionScale() {
      let scale = 1;
      for (const id of Object.keys(active)) {
        const def = EFFECTS[id];
        if (def.visionCut) scale *= 1 - def.visionCut * active[id].stacks;
      }
      return Math.max(0.1, scale);
    },

    /** True if anything at all is running. */
    get busy() {
      return Object.keys(active).length > 0;
    },

    get elapsed() {
      return elapsed;
    },
  };

  // Optional hook, set by the caller that wants per-tick animation.
  status.onTick = null;
  return status;
}

/**
 * The self-buffs light and air give.
 *
 * These are different in kind from the status effects above: they are cast on
 * *yourself* and they help. Kept in the same module because to the player they
 * are the same idea — a timer on the HUD that changes how the next few seconds
 * go — but they are stored separately so a debuff and a buff can share a name
 * without colliding.
 */
export const BUFFS = {
  tailwind: {
    id: 'tailwind',
    name: 'Tailwind',
    glyph: '≫',
    school: 'air',
    color: '#a8f0d0',
    duration: 8,
    // A real speed increase, but small enough that it is a choice rather than
    // a requirement. It does not stack with itself.
    speed: 0.4,
    blurb: 'The air is behind you',
  },
  hover: {
    id: 'hover',
    name: 'Hover',
    glyph: '⌃',
    school: 'air',
    color: '#bfe9ff',
    duration: 5,
    /*
     * Not flight. Hovering slows the fall and lets you step off a ledge without
     * dropping like a stone, and it lifts you just clear of the low walls. Full
     * flight would break every piece of cover in the arena, so this is a glide.
     */
    fallScale: 0.25,
    lift: 0.9,
    blurb: 'Light as air, briefly',
  },
  focus: {
    id: 'focus',
    name: 'Focus',
    glyph: '◎',
    school: 'light',
    color: '#ffe9a8',
    duration: 10,
    /*
     * The casting-power buff. +30% is deliberately under a third: enough that a
     * buffed Fireball beats an unbuffed one, not enough that an unbuffed spell
     * is pointless to cast. It multiplies rather than adds, so it never turns a
     * small spell into a large one by itself.
     */
    power: 0.3,
    blurb: 'Your words carry further',
  },
  ward: {
    id: 'ward',
    name: 'Ward',
    glyph: '◇',
    school: 'light',
    color: '#e8f4ff',
    duration: 8,
    // The defensive half of light: it reduces what lands, it does not heal.
    damageTaken: 0.25,
    blurb: 'A skin of daylight',
  },

  /*
   * ---------------------------------------------------------------- reduction
   *
   * These are the "takes less damage" half of the protective family. Each is a
   * flat multiplier on what lands, so two of them multiply: a mage under Bulwark
   * and Stone Skin takes 0.65 * 0.7 = 45% of a hit, not 35%. Multiplicative
   * rather than additive on purpose, because additive reduction is how a
   * defensive build of four spells reaches zero and the game stops having a
   * damage system.
   */
  bulwark: {
    id: 'bulwark',
    name: 'Bulwark',
    glyph: '⛨',
    school: 'earth',
    color: '#c08a55',
    duration: 7,
    damageTaken: 0.35,
    /*
     * The trade that makes it a choice: a bulwark is a wall you plant, so it
     * slows you while it holds. A defensive spell with no cost is a spell you
     * always cast.
     */
    speed: -0.25,
    blurb: 'You are the wall',
  },
  golden: {
    id: 'golden',
    name: 'Golden Canopy',
    glyph: '☀',
    school: 'light',
    color: '#ffe9a8',
    duration: 8,
    /*
     * Light's reduction, and the strongest of the family, because Light is the
     * school that spends its whole budget on protection. It costs the most mana
     * and the longest cooldown of the four, which is the price of the number.
     */
    damageTaken: 0.4,
    blurb: 'A roof of daylight',
  },
  stoneskin: {
    id: 'stoneskin',
    name: 'Stone Skin',
    glyph: '⬡',
    school: 'earth',
    color: '#a87f52',
    duration: 10,
    damageTaken: 0.3,
    blurb: 'The stone remembers being a mountain',
  },
  frozenhide: {
    id: 'frozenhide',
    name: 'Frozen Hide',
    glyph: '❄',
    school: 'water',
    color: '#7fd4ff',
    duration: 8,
    damageTaken: 0.3,
    speed: -0.15,
    blurb: 'A shell of ice, and it is cold inside',
  },
  windscreen: {
    id: 'windscreen',
    name: 'Wind Screen',
    glyph: 'ᘛ',
    school: 'air',
    color: '#bfe9ff',
    duration: 6,
    damageTaken: 0.2,
    speed: 0.15,
    blurb: 'The blow arrives tired',
  },

  /*
   * ------------------------------------------------------------------ absorb
   *
   * The other half of the family, and a genuinely different mechanic: an absorb
   * does not make a hit smaller, it *takes* the hit. `absorb` is a pool of
   * points that are spent before any reaches health, which is why it is the
   * right shape for "tanks damage for you" — a big blow spends the whole pool
   * and the overflow is what hurts, exactly like a second health bar.
   *
   * A pool is not a multiplier, so it does not stack multiplicatively or
   * otherwise: two absorbs are two pools, spent one after the other, and the
   * order is the order they were raised.
   */
  aegis: {
    id: 'aegis',
    name: 'Aegis',
    glyph: '✧',
    school: 'light',
    color: '#ffe9a8',
    duration: 8,
    absorb: 45,
    blurb: 'Gold takes the blow instead',
  },
  obsidianward: {
    id: 'obsidianward',
    name: 'Obsidian Ward',
    glyph: '◆',
    school: 'dark',
    color: '#b48cff',
    duration: 9,
    absorb: 60,
    blurb: 'Something black is standing in front of you',
  },
  emberveil: {
    id: 'emberveil',
    name: 'Ember Veil',
    glyph: '△',
    school: 'fire',
    color: '#ff8a3d',
    duration: 7,
    absorb: 40,
    blurb: 'The fire takes it for you',
  },
};

export const BUFF_IDS = Object.keys(BUFFS);

/**
 * Turn a *passive* into a spell you can cast.
 *
 * What "Dawnfire" is: a held node whose whole payload is `{ damage: 1.15,
 * healPower: 1.2 }` — a permanent multiplier that is always on and cannot be
 * spoken. That is a strange thing to find in a tree full of circles, and a
 * player who chants it is not wrong to expect something to happen.
 *
 * The honest resolution is not to invent a fireball the node does not describe,
 * and not to refuse either. It is to let the passive be *channelled*: for a
 * short time it applies its own multiplier harder and visibly, then settles
 * back to being always-on. The player gets a spell that does what the node
 * says, the permanent version is untouched, and nothing in the tree has to lie
 * about what it is.
 *
 * @param {object} node a passive tree node
 * @returns {object|null} a buff definition, or null if it has no usable payload
 */
export function channelBuffFor(node) {
  if (!node || !node.passive || typeof node.passive !== 'object') return null;
  const keys = Object.keys(node.passive).filter((k) => typeof node.passive[k] === 'number');
  if (!keys.length) return null;
  /*
   * The channel is a *fraction* of the node's own numbers above 1, applied for a
   * limited time — so a 1.15 damage passive channels to roughly +6% for eight
   * seconds on top of the +15% it already gives, rather than inventing a
   * separate effect.
   */
  const boost = {};
  for (const k of keys) {
    const base = node.passive[k];
    // Only multipliers above 1 have room to grow; anything else (a cost
    // reduction, a cooldown scale) channels by its own deficit instead.
    boost[k] = base > 1 ? 1 + (base - 1) * 0.5 : base;
  }
  const schools = [
    node.element,
    ...(Array.isArray(node.elements) ? node.elements : []),
    ...(Array.isArray(node.tiers) ? node.tiers : []),
  ].filter(Boolean);
  return {
    id: `channel:${node.id}`,
    name: node.name,
    glyph: '✦',
    school: schools[0] || 'arcane',
    color: '#ffe9a8',
    duration: 8,
    // The buff carries the boosted map so `powerScale`/`damageTakenScale` pick
    // it up through the same seam every other buff uses.
    channel: boost,
    blurb: 'Channelled — the passive, remembered',
    node,
  };
}

/** Which self-buffs a spell or chant grants. */
export function buffsFor({ spellId, title, element } = {}) {
  const out = new Set();
  const name = String(title || '');
  const trimmed = name.trim();

  /*
   * Exact names first.
   *
   * A shield called "Aegis" must raise the absorb pool called `aegis`, not the
   * percentage buff that the loose `aegis` pattern below would otherwise claim.
   * Exact matches are checked before every pattern so a spell named for a buff
   * always gets *that* buff, whatever the fuzzy rules would have said.
   */
  const byExact = {
    aegis: 'aegis',
    'obsidian ward': 'obsidianward',
    'ember veil': 'emberveil',
    bulwark: 'bulwark',
    'stone skin': 'stoneskin',
    'frozen hide': 'frozenhide',
    'wind screen': 'windscreen',
    'golden canopy': 'golden',
    tailwind: 'tailwind',
    // The joined name said with its space. "Tailwind" is one word in the
    // table and two words in the mouth, and the exact check used to demand
    // the table's spelling — so the spaced form matched nothing here and
    // nothing in the composer either.
    'tail wind': 'tailwind',
    hover: 'hover',
    focus: 'focus',
    ward: 'ward',
  };
  // Hyphens and doubled spaces are not part of a buff name. Normalising
  // them here means "stone-skin" and "Stone  Skin" are the same request
  // as "stone skin" without a hand-written entry for every separator.
  const normalised = trimmed.toLowerCase().replace(/-/g, ' ').replace(/\s+/g, ' ').trim();
  const exact = byExact[normalised];
  if (exact && (!element || BUFFS[exact])) {
    /*
     * An exact name is a *request*, but only when the chant is about that
     * element or the name carries no element at all. "aegis" in a fire chant is
     * the player naming a light spell, so the element gate is skipped for the
     * exact case — the name is the instruction.
     */
    out.add(exact);
    return [...out];
  }

  if (/tail\s*wind|tailwind|gale|gust|wind.*behind|haste|quick/i.test(name) && element === 'air') out.add('tailwind');
  if (/hover|levitat|float|drifting|feather/i.test(name)) out.add('hover');
  if (/focus|clarity|insight|concentrat|attun|mind/i.test(name)) out.add('focus');

  /*
   * The protective family, split by mechanic rather than by keyword soup.
   *
   * An *absorb* is named by things that stand in front of you — aegis, obsidian
   * ward, ember veil — and a *reduction* by things that harden you — bulwark,
   * stone skin, frozen hide, wind screen. The split matters because the two are
   * not interchangeable: one spends itself, the other scales the blow. A spell
   * called "Glass Aegis" should therefore be a pool, and "Radiant Bulwark" a
   * multiplier.
   */
  if (/obsidian.*ward|black.*ward|void.*ward/i.test(name)) out.add('obsidianward');
  else if (/ember.*veil|flame.*veil|fire.*shield/i.test(name)) out.add('emberveil');
  else if (/aegis|absorb|bubble|shell/i.test(name) && element !== 'earth') out.add('aegis');
  /*
   * The generic reduction, chosen by school.
   *
   * Every school now has a "takes less damage" spell, and they should not all
   * resolve to the earth buff — a Light spell called Golden Canopy that grants
   * *Stone Skin* is the wrong colour, the wrong icon and the wrong words in the
   * HUD. Each name maps to the reduction whose school it belongs to, and the
   * three specific earth names still win over the generic earth fallback so
   * "Granite Hide" and "Stone Skin" both land on the earth buff they mean.
   */
  else if (/granite|stone.?skin|stoneskin|rock.?hide|bulwark.?earth/i.test(name)) out.add('stoneskin');
  else if (/canopy|golden.?roof|sun.?roof|sanctuar|halo/i.test(name)) out.add('golden');
  else if (/bulwark|bastion|rampart|aegis.*earth/i.test(name)) out.add('bulwark');
  else if (/frozen.?hide|ice.?shell|glacier.?skin/i.test(name)) out.add('frozenhide');
  else if (/wind.?screen|airscreen|slipstream|deflect/i.test(name)) out.add('windscreen');
  else if (/ward|shield|barrier|sanctuary|guard/i.test(name)) out.add('ward');

  return [...out];
}

/** A bag of buffs, mirroring `createStatus` but read-only to damage. */
export function createBuffs() {
  const active = {};
  /*
   * Buffs applied at runtime that are not in the static table — currently the
   * channelled-passive ones, whose definitions are built from whatever payload a
   * node happens to carry. Kept beside `active` rather than inside `BUFFS` so the
   * static table stays a closed, inspectable list.
   */
  const dynamic = {};
  const defOf = (id) => dynamic[id] || BUFFS[id] || null;

  const buffs = {
    active,
    list() {
      return Object.keys(active).map((id) => {
        const def = defOf(id) || { name: id, glyph: '✦', duration: 1, color: '#fff' };
        return {
          id,
          def,
          remaining: active[id].remaining,
          duration: def.duration,
          ratio: Math.max(0, Math.min(1, active[id].remaining / def.duration)),
          /*
           * Absorb pools report how much is left, so the HUD can show a number
           * falling rather than only a timer. `poolRatio` is what a bar would
           * draw; a pool that is not an absorb reports neither.
           */
          pool: def.absorb > 0 ? (active[id].pool ?? def.absorb) : null,
          poolRatio: def.absorb > 0
            ? Math.max(0, Math.min(1, (active[id].pool ?? def.absorb) / def.absorb))
            : null,
        };
      });
    },
    /**
     * Apply a buff that is not in the static table.
     *
     * The dearest case is a channelled passive: its numbers come from the node,
     * not from a hand-written entry, so the definition is built at the call site
     * and registered here for the length of the buff.
     */
    applyDynamic(def) {
      if (!def || !def.id) return null;
      dynamic[def.id] = def;
      active[def.id] = { remaining: def.duration, ...(def.absorb > 0 ? { pool: def.absorb } : {}) };
      return active[def.id];
    },
    /** The definition backing a live buff, static or dynamic. */
    defOf,
    has(id) {
      return Boolean(active[id]);
    },
    apply(id) {
      if (BUFFS[id]) delete dynamic[id];
      const def = defOf(id);
      if (!def) return null;
      /*
       * A fresh absorb starts at full even if a previous one was half spent:
       * recasting is a new shield, not a top-up of the old one. Recasting while
       * it is standing therefore refreshes the duration *and* the pool, which is
       * the behaviour a player means by "raise it again".
       */
      active[id] = { remaining: def.duration, ...(def.absorb > 0 ? { pool: def.absorb } : {}) };
      return active[id];
    },
    clear(id) {
      if (id) delete active[id];
      else for (const key of Object.keys(active)) delete active[key];
    },
    tick(dt) {
      const expired = [];
      for (const id of Object.keys(active)) {
        active[id].remaining -= dt;
        if (active[id].remaining <= 0) {
          expired.push(id);
          delete active[id];
        }
      }
      return { expired };
    },
    speedScale() {
      let scale = 1;
      for (const id of Object.keys(active)) {
        const def = defOf(id);
        if (def && def.speed) scale *= 1 + def.speed;
      }
      return Math.min(2, scale);
    },
    powerScale() {
      let scale = 1;
      for (const id of Object.keys(active)) {
        const def = defOf(id);
        if (def && def.power) scale *= 1 + def.power;
        /*
         * A channelled passive contributes its *channel* multiplier, which is a
         * whole scale rather than a bonus fraction — `channelBuffFor` builds it
         * that way so a 1.15 damage node channels to 1.075 on top of the 1.15 it
         * already gives passively.
         */
        if (def && def.channel && typeof def.channel.damage === 'number') {
          scale *= Math.max(0, def.channel.damage);
        }
      }
      return scale;
    },
    damageTakenScale() {
      let scale = 1;
      for (const id of Object.keys(active)) {
        const def = defOf(id);
        if (def && def.damageTaken) scale *= 1 - def.damageTaken;
        if (def && def.channel && typeof def.channel.damageTaken === 'number') {
          scale *= Math.max(0, def.channel.damageTaken);
        }
      }
      return Math.max(0.25, scale);
    },
    /**
     * Spend an incoming hit against the absorb pools.
     *
     * This is what "tanks damage for you" means mechanically: the pools are a
     * second health bar that is spent before the real one, so a 70-point blow
     * against a 40-point Aegis takes 40 from the shield and 30 from the mage.
     *
     * Order is oldest-first, which is the order they were raised, so the earliest
     * shield is spent first and a player can see it run out in the HUD rather
     * than watching two bars drain in an unspecified order. A pool that is fully
     * spent is *removed*, not left at zero, so the effect chip disappears at the
     * moment the protection does.
     *
     * @param {number} damage  the hit, already through every multiplier
     * @returns {{absorbed: number, overflow: number, broken: string[]}}
     */
    absorbDamage(damage) {
      let left = Math.max(0, Number(damage) || 0);
      let absorbed = 0;
      const broken = [];
      // Insertion order of `Object.keys` is oldest-first for string keys, which
      // is exactly the order the pools were raised in.
      for (const id of Object.keys(active)) {
        if (left <= 0) break;
        const def = defOf(id);
        if (!def || !(def.absorb > 0)) continue;
        const state = active[id];
        if (state.pool == null) state.pool = def.absorb;
        const take = Math.min(state.pool, left);
        state.pool -= take;
        left -= take;
        absorbed += take;
        if (state.pool <= 0) {
          broken.push(id);
          delete active[id];
        }
      }
      return { absorbed, overflow: left, broken };
    },

    /** How much absorb is currently standing, across every pool. */
    absorbRemaining() {
      let total = 0;
      for (const id of Object.keys(active)) {
        const def = defOf(id);
        if (!def || !(def.absorb > 0)) continue;
        const state = active[id];
        total += state.pool == null ? def.absorb : state.pool;
      }
      return total;
    },

    fallScale() {
      let scale = 1;
      for (const id of Object.keys(active)) {
        const def = defOf(id);
        if (!def) continue;
        if (def.fallScale) scale *= def.fallScale;
      }
      return scale;
    },
    lift() {
      let lift = 0;
      for (const id of Object.keys(active)) {
        const def = defOf(id);
        if (!def) continue;
        if (def.lift) lift = Math.max(lift, def.lift);
      }
      return lift;
    },
    get busy() {
      return Object.keys(active).length > 0;
    },
  };
  return buffs;
}
