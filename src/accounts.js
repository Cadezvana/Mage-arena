/**
 * MAGE ARENA — accounts.
 *
 * A save that is only `localStorage` is one save for the machine, shared by
 * everyone who plays on it, and impossible to tell apart from someone else's
 * when two people use the same browser. This adds the missing concept: a named
 * profile, bound to the device, that owns all of the game's saved state.
 *
 * What "account" means here, deliberately:
 *
 *   - **Bound to the device.** Your progress is stored on the machine you played
 *     on, not on a server. There is no password and no email, because there is
 *     nothing to authenticate against and pretending otherwise would be a lie
 *     about what happens to the data.
 *   - **Named.** Multiple profiles can exist on one device; the game always
 *     knows which one is active, so progress never bleeds between them.
 *   - **Portable by hand.** An account can be exported to a block of text and
 *     imported on another machine. That is the honest version of "sync" for a
 *     local-only game, and it means a wiped browser is not a lost account.
 *
 * Every other module keeps using a plain `storage` object with `getItem` and
 * `setItem`. The account simply hands them a namespaced view of localStorage, so
 * nothing downstream has to know accounts exist at all.
 */

const ACCOUNTS_KEY = 'mage-arena.accounts.v1';
const ACTIVE_KEY = 'mage-arena.active.v1';
/** Prefix every per-account key with this, plus the profile id. */
const SAVE_PREFIX = 'mage-arena.save.';

import { MAX_NAME_LENGTH } from './net/protocol.js';

/** Names are what people type; ids are what keys are built from. */
const normalize = (name) => String(name || '').trim().toLowerCase();

/** A short, stable, filename-safe token derived from a name. */
function slugOf(name) {
  const base = normalize(name)
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, MAX_NAME_LENGTH);
  // Names that are entirely punctuation still need to produce a usable id.
  return base || 'mage';
}

/**
 * Everything the account system knows, read once and kept in memory.
 * Shape: `{ version, accounts: { [id]: { id, name, createdAt, lastSeenAt } }, active }`
 */
function readRegistry(storage) {
  try {
    const raw = storage?.getItem(ACCOUNTS_KEY);
    if (!raw) return { version: 1, accounts: {}, active: null };
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || !parsed.accounts) {
      return { version: 1, accounts: {}, active: null };
    }
    return { version: 1, accounts: parsed.accounts, active: parsed.active || null };
  } catch {
    // A corrupt registry must not brick the game — a fresh one is strictly
    // better than a crash on a save file the player cannot see or edit.
    return { version: 1, accounts: {}, active: null };
  }
}

function writeRegistry(storage, registry) {
  try {
    storage?.setItem(ACCOUNTS_KEY, JSON.stringify(registry));
  } catch {
    /* a full or blocked store is not worth crashing over */
  }
}

/**
 * A storage view scoped to one account.
 *
 * This is the whole trick: the rest of the game asks for `mage-arena.wardrobe.v1`
 * and gets back the value that belongs to the active profile, without knowing
 * that the real key is `mage-arena.save.<id>.mage-arena.wardrobe.v1`.
 */
function scopedStorage(storage, accountId) {
  if (!storage || !accountId) return storage;
  const prefix = `${SAVE_PREFIX}${accountId}.`;
  return {
    getItem(key) {
      try {
        return storage.getItem(prefix + key);
      } catch {
        return null;
      }
    },
    setItem(key, value) {
      try {
        storage.setItem(prefix + key, value);
      } catch {
        /* ignore quota errors: the game should keep running */
      }
    },
    removeItem(key) {
      try {
        storage.removeItem(prefix + key);
      } catch {
        /* ignore */
      }
    },
    /** Escape hatch for export/import, which needs to see every key. */
    _raw: storage,
    _prefix: prefix,
  };
}

export function createAccounts({ storage = null, adminName = 'MonochromeButterfly' } = {}) {
  let registry = readRegistry(storage);

  const accounts = {
    /** The admin's reserved name, for comparisons elsewhere. */
    adminName,

    /** All profiles on this device, newest last. */
    list() {
      return Object.values(registry.accounts).sort(
        (a, b) => (a.createdAt || 0) - (b.createdAt || 0),
      );
    },

    /** The profile currently being played, or null before one is chosen. */
    get active() {
      const id = registry.active;
      return id && registry.accounts[id] ? registry.accounts[id] : null;
    },

    /** Does a profile with this display name already exist? */
    has(name) {
      const id = slugOf(name);
      return Boolean(registry.accounts[id]);
    },

    /**
     * Create a profile and make it active.
     *
     * Names are matched case-insensitively, because "Amelia" and "amelia" are the
     * same person and having both would be a trap: the second one silently gets
     * an empty save.
     */
    create(name) {
      const clean = String(name || '').trim().slice(0, MAX_NAME_LENGTH);
      if (!clean) return { ok: false, reason: 'empty' };
      const id = slugOf(clean);
      if (typeof registry.accounts[id] !== 'undefined') {
        // Already exists: sign in rather than refuse, which is what a person
        // typing their own name again actually means.
        accounts.signIn(clean);
        return { ok: true, account: registry.accounts[id], existing: true };
      }
      const now = Date.now();
      registry.accounts[id] = {
        id,
        name: clean,
        createdAt: now,
        lastSeenAt: now,
      };
      registry.active = id;
      writeRegistry(storage, registry);
      return { ok: true, account: registry.accounts[id], existing: false };
    },

    /** Switch to an existing profile by name. */
    signIn(name) {
      const id = slugOf(name);
      const account = registry.accounts[id];
      if (!account) return { ok: false, reason: 'missing' };
      account.lastSeenAt = Date.now();
      registry.active = id;
      writeRegistry(storage, registry);
      return { ok: true, account };
    },

    /** Sign out without deleting anything. */
    signOut() {
      registry.active = null;
      writeRegistry(storage, registry);
    },

    /**
     * Delete a profile and everything it saved.
     *
     * Deliberately destructive and deliberately not undoable: a delete button
     * that keeps the data around is a delete button that lies. The UI asks twice.
     */
    remove(name) {
      const id = slugOf(name);
      if (!registry.accounts[id]) return false;
      delete registry.accounts[id];
      if (registry.active === id) registry.active = null;
      writeRegistry(storage, registry);
      // Sweep every key belonging to the profile.
      try {
        const prefix = `${SAVE_PREFIX}${id}.`;
        const doomed = [];
        for (let i = 0; i < storage.length; i++) {
          const key = storage.key(i);
          if (key && key.startsWith(prefix)) doomed.push(key);
        }
        for (const key of doomed) storage.removeItem(key);
      } catch {
        /* nothing else we can do */
      }
      return true;
    },

    /**
     * Is the active profile the admin?
     *
     * Two ways to be the owner, and both are deliberate:
     *
     *   the name   the profile is called `MonochromeButterfly`, which is how the
     *              owner's own device has always worked
     *   the code   this profile typed the owner code on the title screen, which
     *              is the only way to unlock commands while playing under any
     *              other name
     *
     * The flag is stored on the profile, so unlocking survives a reload and the
     * code only has to be typed once.
     */
    isAdmin() {
      const a = accounts.active;
      if (!a) return false;
      if (a.owner === true) return true;
      return normalize(a.name) === normalize(adminName);
    },

    /**
     * Unlock the owner powers on the active profile.
     *
     * Compared case-insensitively and with whitespace trimmed, because a code is
     * typed by a person: "MonochromeButterfly " with a trailing space is the same
     * code, and refusing it would read as the code being wrong.
     *
     * @returns {{ ok: boolean, reason?: string }}
     */
    unlockOwner(code) {
      const a = accounts.active;
      if (!a) return { ok: false, reason: 'no-profile' };
      if (String(code || '').trim().toLowerCase() !== normalize(adminName)) {
        return { ok: false, reason: 'wrong-code' };
      }
      a.owner = true;
      writeRegistry(storage, registry);
      return { ok: true };
    },

    /** Drop the owner flag without touching saves or the name. */
    revokeOwner() {
      const a = accounts.active;
      if (!a) return false;
      a.owner = false;
      writeRegistry(storage, registry);
      return true;
    },

    /**
     * The storage view everything else should use.
     *
     * Falls back to the raw store when no profile is active, so a game that has
     * not yet asked for a name still runs — it just does not save per-profile.
     */
    storage() {
      const a = accounts.active;
      return a ? scopedStorage(storage, a.id) : storage;
    },

    /** Look at a scoped store's keys, for export. */
    _scoped() {
      const a = accounts.active;
      return a ? scopedStorage(storage, a.id) : storage;
    },

    /** Everything in the active profile, as a plain object, for export. */
    exportActive() {
      const a = accounts.active;
      if (!a) return null;
      const prefix = `${SAVE_PREFIX}${a.id}.`;
      const data = {};
      try {
        for (let i = 0; i < storage.length; i++) {
          const key = storage.key(i);
          if (!key || !key.startsWith(prefix)) continue;
          data[key.slice(prefix.length)] = storage.getItem(key);
        }
      } catch {
        return null;
      }
      return { name: a.name, createdAt: a.createdAt, data };
    },

    /**
     * Restore a profile from `exportActive` output.
     *
     * Refuses to overwrite an existing profile unless `overwrite` is set, because
     * importing over a save you meant to keep is the one unrecoverable mistake in
     * this whole file.
     */
    importProfile(payload, { overwrite = false } = {}) {
      if (!payload || typeof payload !== 'object' || !payload.name) {
        return { ok: false, reason: 'malformed' };
      }
      const id = slugOf(payload.name);
      const exists = Boolean(registry.accounts[id]);
      if (exists && !overwrite) return { ok: false, reason: 'exists' };

      const now = Date.now();
      registry.accounts[id] = registry.accounts[id] || { id, name: payload.name, createdAt: now };
      registry.active = id;
      writeRegistry(storage, registry);

      const prefix = `${SAVE_PREFIX}${id}.`;
      const data = payload.data || {};
      try {
        for (const [key, value] of Object.entries(data)) {
          if (typeof value === 'string') storage.setItem(prefix + key, value);
        }
      } catch {
        return { ok: false, reason: 'quota' };
      }
      return { ok: true, account: registry.accounts[id], existed: exists };
    },

    /** Raw registry access, for tests. */
    _registry: () => registry,
  };

  return accounts;
}

/**
 * The list of admin powers.
 *
 * Kept as data rather than as scattered `if (isAdmin)` checks so the same list
 * can drive the chat command help and the account screen — an admin should be
 * able to see what they can do without reading the source.
 */
export const ADMIN_POWERS = [
  { command: '/kick <name>', blurb: 'Remove a player from the room' },
  { command: '/ban <name>', blurb: 'Remove them and block them rejoining' },
  { command: '/unban <name>', blurb: 'Let a banned player back in' },
  { command: '/bans', blurb: 'List who is currently banned' },
  { command: '/grant', blurb: 'Own every cosmetic and spell (automatic)' },
];

/**
 * Parse a chat line into a command.
 *
 * Only the shapes the game actually implements are recognised; anything else is
 * returned as `{ kind: 'chat' }` unchanged so an unknown slash command shows up
 * as ordinary text rather than vanishing silently.
 */
export function parseChatLine(raw) {
  const text = String(raw || '').trim();
  if (!text) return { kind: 'empty' };
  if (!text.startsWith('/')) return { kind: 'chat', text };

  const [word, ...rest] = text.slice(1).split(/\s+/);
  const arg = rest.join(' ').trim();
  const command = word.toLowerCase();

  if (command === 'ban' || command === 'kick' || command === 'unban') {
    if (!arg) return { kind: 'error', error: `/${command} needs a player name` };
    // Strip a leading @ so "/kick @sam" works as naturally as "/kick sam".
    return { kind: command, name: arg.replace(/^@/, '').slice(0, MAX_NAME_LENGTH) };
  }
  if (command === 'bans') return { kind: 'bans' };
  if (command === 'help' || command === 'commands') return { kind: 'help' };
  if (command === 'who' || command === 'players') return { kind: 'who' };
  return { kind: 'chat', text };
}
