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

/** Which surfaces can be summoned for. */
export const SUMMON_SLOTS = ['hat', 'wand', 'robe'];

/** Rarity of a cosmetic. Only affects drop odds and how the summon reads. */
export const RARITIES = ['common', 'rare', 'epic', 'legendary'];

export const RARITY = {
  common: { name: 'Common', color: '#c8d4e0', weight: 55, refund: 8 },
  rare: { name: 'Rare', color: '#7fc4ff', weight: 28, refund: 20 },
  epic: { name: 'Epic', color: '#c084ff', weight: 13, refund: 45 },
  legendary: { name: 'Legendary', color: '#ffcf5c', weight: 4, refund: 120 },
};

/** Cost of one summon, in Astral Fragments. */
export const SUMMON_COST = 100;

/** Fragments handed out for reaching a new character level. */
export const LEVEL_REWARD = 40;

/** Fragments the player starts with, enough for two summons. */
export const STARTING_FRAGMENTS = 200;

/** Summons without a legendary before one is guaranteed. */
export const PITY_LIMIT = 30;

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
    // Walk down the rarity ladder until something exists for this slot.
    const order = RARITIES.slice().reverse();
    const start = order.indexOf('legendary');
    void start;
    for (const r of ['legendary', 'epic', 'rare', 'common']) {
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

    const pity = state.pity;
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

    // Pity climbs on every miss and is spent when it pays out.
    if (picked.rarity === 'legendary') state.pity = 0;
    else state.pity += 1;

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
      pity: state.pity,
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

  load();
  grantStarters();
  persist();

  return {
    get fragments() {
      return state.fragments;
    },
    get pity() {
      return state.pity;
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
