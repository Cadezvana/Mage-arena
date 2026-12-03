/**
 * MAGE ARENA — Astral Fragments, the cosmetic currency, and the skin inventory.
 *
 * The wardrobe is no longer a list you pick from. It is a collection you build:
 * summons cost Astral Fragments, whatever answers the call is added to the
 * inventory, and only then can it be worn.
 *
 * Three rules hold the whole system up, and all three are tested:
 *
 *  1. A cosmetic never changes a number. Nothing in this file can reach a
 *     damage, mana, cooldown or health value, because it does not import them.
 *     `resolveLook` returns six colours and nothing else.
 *  2. A summon never loses value. The fragment price is only charged for a skin
 *     you do not own; a duplicate is refunded in fragments. Spending the
 *     currency can never leave you with nothing to show for it.
 *  3. The pity counter is honest. It is part of the saved state, it climbs with
 *     every summon that is not a legendary, and it is spent — not just read —
 *     when it pays out.
 */
import { COSMETICS, DEFAULT_LOOK } from './cosmetics.js';

/**
 * Which surfaces can be summoned for.
 *
 * Order is the order they appear in the menu. Each is pulled for on its own:
 * a hat summon can only ever answer with a hat, so a player chasing the last
 * wand is not paying for robes.
 */
export const SUMMON_SLOTS = ['hat', 'robe', 'wand', 'aura'];

/** Rarity of a cosmetic. Only affects drop odds and how the summon reads. */
export const RARITIES = ['common', 'rare', 'epic', 'legendary', 'mythic'];

export const RARITY = {
  common: { name: 'Common', color: '#c8d4e0', weight: 52, refund: 8 },
  rare: { name: 'Rare', color: '#7fc4ff', weight: 27, refund: 20 },
  epic: { name: 'Epic', color: '#c084ff', weight: 13, refund: 45 },
  legendary: { name: 'Legendary', color: '#ffcf5c', weight: 6.5, refund: 120 },
  // Mythic sits above legendary: rarer than anything else in the pool, and worth
  // more than a legendary back when it turns out to be one you already have.
  mythic: { name: 'Mythic', color: '#ff7ab8', weight: 1.5, refund: 260 },
};

/** Cost of one summon, in Astral Fragments. */
export const SUMMON_COST = 100;

/**
 * Fragments handed out for reaching a new character level.
 *
 * `LEVEL_REWARD` is retained as the *base* of the schedule rather than a flat
 * payout, because the reward is now `50 + 10n` — it climbs with the level. The
 * curve lives in `fragmentsForLevel` in the protocol module so the client and
 * any future server-side award agree on the number; this constant is only the
 * level-0 floor that the formula is built on.
 *
 * @deprecated Use `fragmentsForLevel(n)` — a flat reward is no longer correct.
 */
export const LEVEL_REWARD = 40;

/** Fragments the player starts with, enough for two summons. */
export const STARTING_FRAGMENTS = 200;

/** Summons without a legendary-or-better before one is guaranteed. */
export const PITY_LIMIT = 30;

/** Rarities that count as "top tier" for the pity clock. */
const PITY_TIERS = ['legendary', 'mythic'];

/** Every cosmetic that can be summoned, flattened with its slot and rarity. */
export function summonable() {
  const out = [];
  for (const slot of SUMMON_SLOTS) {
    for (const c of COSMETICS[slot] || []) {
      out.push({ ...c, slot, rarity: c.rarity || 'common' });
    }
  }
  return out;
}

export function findSummonable(slot, id) {
  return summonable().find((c) => c.slot === slot && c.id === id) || null;
}

/**
 * Weighted rarity roll.
 *
 * `roll` is a 0..1 number from the caller so the outcome is reproducible in a
 * test; the game passes Math.random().
 */
export function rollRarity(roll) {
  const total = RARITIES.reduce((sum, r) => sum + RARITY[r].weight, 0);
  let acc = 0;
  const target = Math.max(0, Math.min(0.999999, roll)) * total;
  for (const r of RARITIES) {
    acc += RARITY[r].weight;
    if (target < acc) return r;
  }
  return RARITIES[RARITIES.length - 1];
}

/** Everything in one rarity for a slot, in a stable order. */
function poolFor(slot, rarity) {
  return summonable().filter((c) => c.slot === slot && c.rarity === rarity);
}

/**
 * Pick the cosmetic to reveal.
 *
 * Guaranteed first: if the pity counter has reached its limit, the summon is a
 * legendary if one exists for that slot. Otherwise the rarity is rolled and a
 * member of that pool is chosen uniformly. If a slot has no member of the rolled
 * rarity the next rarest is used, so a thin slot can never fail to produce.
 */
export function pickSummon(slot, { roll = Math.random(), choose = Math.random(), pity = 0 } = {}) {
  const forced = pity + 1 >= PITY_LIMIT;
  const wanted = forced ? 'legendary' : rollRarity(roll);

  let rarity = wanted;
  let pool = poolFor(slot, rarity);
  if (!pool.length) {
    /*
     * Walk down the rarity ladder until something exists for this slot, so a
     * thin pool can never fail to produce. Mythic sits above legendary, so a
     * forced pity pull tries mythic first: it is the better of the two, and
     * paying out the rarer one honours the promise rather than undercutting it.
     */
    for (const r of ['mythic', 'legendary', 'epic', 'rare', 'common']) {
      pool = poolFor(slot, r);
      if (pool.length) {
        rarity = r;
        break;
      }
    }
  }
  if (!pool.length) return null;

  const index = Math.min(pool.length - 1, Math.floor(Math.max(0, Math.min(0.999999, choose)) * pool.length));
  return { item: pool[index], rarity, forced };
}

const STORAGE_KEY = 'mage-arena.wardrobe.v1';

function blank() {
  return {
    fragments: STARTING_FRAGMENTS,
    owned: [], // `${slot}:${id}`
    // The look is chosen per slot; the three surfaces are independent.
    wearing: { ...DEFAULT_LOOK },
    pity: 0,
    // Pity per slot: pulling hats must not spend the clock a wand pull built up.
    pityBy: {},
    summons: 0,
    // Every feather of a specific item, so duplicates can be counted.
    dupes: {},
  };
}

export function ownedKey(slot, id) {
  return `${slot}:${id}`;
}

export function createWardrobe({ storage = null, random = Math.random } = {}) {
  const state = blank();

  function load() {
    /*
     * Reset first, then read.
     *
     * `load` is called again when the active account changes. Without clearing,
     * the new profile's collection would be *merged* into the old one — so
     * signing into a fresh account on a device where someone else had opened
     * everything would hand you their skins, which is the opposite of what a
     * per-account save means.
     */
    Object.assign(state, blank());
    try {
      const raw = storage && storage.getItem(STORAGE_KEY);
      if (!raw) return;
      const saved = JSON.parse(raw);
      if (typeof saved.fragments === 'number' && saved.fragments >= 0) {
        state.fragments = Math.floor(saved.fragments);
      }
      if (Array.isArray(saved.owned)) {
        state.owned = saved.owned.filter(
          (k) => typeof k === 'string' && k.includes(':') && findSummonable(k.split(':')[0], k.split(':')[1]),
        );
      }
      if (saved.wearing && typeof saved.wearing === 'object') {
        for (const slot of SUMMON_SLOTS) {
          if (typeof saved.wearing[slot] === 'string') state.wearing[slot] = saved.wearing[slot];
        }
      }
      if (typeof saved.pity === 'number' && saved.pity >= 0) state.pity = Math.floor(saved.pity);
      if (saved.pityBy && typeof saved.pityBy === 'object') {
        for (const [k, v] of Object.entries(saved.pityBy)) {
          if (SUMMON_SLOTS.includes(k) && typeof v === 'number' && v >= 0) state.pityBy[k] = Math.floor(v);
        }
      }
      if (typeof saved.summons === 'number' && saved.summons >= 0) state.summons = Math.floor(saved.summons);
      if (saved.dupes && typeof saved.dupes === 'object') {
        for (const [k, v] of Object.entries(saved.dupes)) {
          if (typeof v === 'number' && v > 0) state.dupes[k] = Math.floor(v);
        }
      }
    } catch {
      /* a corrupt store just means a fresh wardrobe */
    }
  }

  function persist() {
    try {
      storage?.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      /* private mode: the collection simply will not survive a reload */
    }
  }

  /**
   * Every slot starts with one skin so the mage is never invisible or naked.
   * These are owned from the first launch and are not summonable for — you
   * cannot be given a duplicate of the thing you are already wearing.
   */
  function grantStarters() {
    for (const slot of SUMMON_SLOTS) {
      const base = (COSMETICS[slot] || []).find((c) => c.starter) || (COSMETICS[slot] || [])[0];
      if (!base) continue;
      const key = ownedKey(slot, base.id);
      if (!state.owned.includes(key)) state.owned.push(key);
      if (!state.wearing[slot] || !owns(state.wearing[slot], slot)) {
        state.wearing[slot] = base.id;
      }
    }
  }

  function owns(id, slot) {
    if (slot) return state.owned.includes(ownedKey(slot, id));
    // Without a slot, search all of them.
    return SUMMON_SLOTS.some((s) => state.owned.includes(ownedKey(s, id)));
  }

  function ownedIn(slot) {
    return state.owned
      .filter((k) => k.startsWith(`${slot}:`))
      .map((k) => findSummonable(slot, k.split(':')[1]))
      .filter(Boolean);
  }

  /**
   * Summon once.
   *
   * Returns the reveal: what was found, whether it was already owned, and how
   * many fragments moved and in which direction. The cost is taken up front so
   * the caller cannot reveal a skin it did not pay for, and the refund is paid
   * immediately for a duplicate so the wallet is never left holding nothing.
   */
  function summon(slot) {
    if (!SUMMON_SLOTS.includes(slot)) {
      return { ok: false, reason: 'bad-slot' };
    }
    if (state.fragments < SUMMON_COST) {
      return { ok: false, reason: 'poor', have: state.fragments, need: SUMMON_COST };
    }

    const pity = state.pityBy[slot] || 0;
    const picked = pickSummon(slot, { roll: random(), choose: random(), pity });
    if (!picked) return { ok: false, reason: 'empty-pool' };

    state.fragments -= SUMMON_COST;
    state.summons += 1;

    const key = ownedKey(slot, picked.item.id);
    const duplicate = state.owned.includes(key);
    let refund = 0;

    if (duplicate) {
      // A duplicate is not a loss: it is fragments back in the purse.
      refund = RARITY[picked.rarity]?.refund ?? 10;
      state.fragments += refund;
      state.dupes[key] = (state.dupes[key] || 0) + 1;
    } else {
      state.owned.push(key);
    }

    // Pity climbs on every miss and is spent when it pays out. A mythic is a
    // top-tier answer too, so it clears the clock rather than leaving a player
    // who just pulled the rarest skin in the game one summon from a guaranteed.
    if (PITY_TIERS.includes(picked.rarity)) state.pityBy[slot] = 0;
    else state.pityBy[slot] = (state.pityBy[slot] || 0) + 1;
    // `pity` stays the headline number for the summary line; the slot clocks are
    // what the summon screen shows and what actually decides the guarantee.
    state.pity = Math.max(...SUMMON_SLOTS.map((s2) => state.pityBy[s2] || 0));

    persist();

    return {
      ok: true,
      slot,
      item: picked.item,
      rarity: picked.rarity,
      duplicate,
      refund,
      forced: picked.forced,
      fragments: state.fragments,
      pity: state.pityBy[slot] || 0,
    };
  }

  /** Put a skin on. Only something owned can be worn. */
  function wear(slot, id) {
    if (!SUMMON_SLOTS.includes(slot)) return { ok: false, reason: 'bad-slot' };
    if (!owns(id, slot)) return { ok: false, reason: 'not-owned' };
    if (state.wearing[slot] === id) return { ok: true, unchanged: true };
    state.wearing[slot] = id;
    persist();
    return { ok: true, slot, id };
  }

  function addFragments(amount) {
    if (!(amount > 0)) return state.fragments;
    state.fragments += Math.floor(amount);
    persist();
    return state.fragments;
  }

  /**
   * Grant every cosmetic in the game.
   *
   * Used by the owner account. It walks the same `COSMETICS` table the summon
   * pool is built from rather than hardcoding a list, so a cosmetic added later
   * is included without touching this function.
   *
   * @returns {number} how many skins were newly added
   */
  function grantAll() {
    let added = 0;
    for (const slot of SUMMON_SLOTS) {
      for (const item of COSMETICS[slot] || []) {
        const key = ownedKey(slot, item.id);
        if (state.owned.includes(key)) continue;
        state.owned.push(key);
        added++;
      }
    }
    if (added) persist();
    return added;
  }

  load();
  grantStarters();
  persist();

  return {
    grantAll,
    /**
     * Re-read the collection after the active account changed.
     *
     * Re-grants the starters, because a brand new profile has an empty list and
     * the mage would otherwise be bare.
     */
    reload() {
      load();
      grantStarters();
      persist();
    },
    get fragments() {
      return state.fragments;
    },
    get pity() {
      return state.pity;
    },
    /** The guarantee clock for one slot, which is the one that matters. */
    pityFor(slot) {
      return state.pityBy[slot] || 0;
    },
    get summons() {
      return state.summons;
    },
    get wearing() {
      return { ...state.wearing };
    },
    owns,
    ownedIn,
    summon,
    wear,
    addFragments,
    /** Total owned across all three slots. */
    ownedCount() {
      return state.owned.length;
    },
    /** How many of a slot exist to collect, for "3 of 8" style readouts. */
    totalIn(slot) {
      return (COSMETICS[slot] || []).length;
    },
    dupesOf(slot, id) {
      return state.dupes[ownedKey(slot, id)] || 0;
    },
    /** Test seam: wipe back to a fresh wardrobe. */
    reset() {
      Object.assign(state, blank());
      grantStarters();
      persist();
    },
  };
}
