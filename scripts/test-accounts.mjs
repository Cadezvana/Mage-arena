/**
 * Accounts, chat input and the owner commands.
 *
 * The account system is the one part of this game that can quietly destroy
 * someone's progress, so these tests lean hard on isolation: two names on one
 * device must never see each other's unlock lists, and signing back in must
 * restore exactly what was there before. The chat parser is tested against the
 * shapes people actually type (with and without an @, in any case, with extra
 * spaces) because a command that silently fails to parse looks identical to a
 * command that was refused.
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { createAccounts, parseChatLine, ADMIN_POWERS } from '../src/accounts.js';

import { MAX_NAME_LENGTH, sanitizeName } from '../src/net/protocol.js';

/** A localStorage stand-in: only the bits the account layer uses. */
function memoryStorage(seed = {}) {
  const map = new Map(Object.entries(seed));
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
    get length() {
      return map.size;
    },
    key: (i) => [...map.keys()][i] ?? null,
    _map: map,
  };
}

// ---------------------------------------------------------------------------
// Accounts
// ---------------------------------------------------------------------------

test('an account is created and becomes active', () => {
  const accounts = createAccounts({ storage: memoryStorage() });
  const result = accounts.create('Amelia');
  assert.equal(result.ok, true);
  assert.equal(accounts.active.name, 'Amelia');
});

test('a second device starts with no accounts', () => {
  createAccounts({ storage: memoryStorage() }).create('Amelia');
  const second = createAccounts({ storage: memoryStorage() });
  assert.equal(second.list().length, 0);
  assert.equal(second.active, null);
});

test('signing in is case-insensitive and keeps the typed spelling', () => {
  const accounts = createAccounts({ storage: memoryStorage() });
  accounts.create('Amelia');
  const again = accounts.signIn('AMELIA');
  assert.equal(again.ok, true);
  assert.equal(accounts.active.name, 'Amelia');
  assert.equal(accounts.list().length, 1, 'AMELIA must not create a second profile');
});

test('signing in to a name that does not exist fails rather than creating', () => {
  const accounts = createAccounts({ storage: memoryStorage() });
  const result = accounts.signIn('Nobody');
  assert.equal(result.ok, false);
  assert.ok(!accounts.has('Nobody'));
});

test('each profile stores under its own prefix', () => {
  const storage = memoryStorage();
  const accounts = createAccounts({ storage });
  accounts.create('Amelia');
  const amelia = accounts.storage();
  amelia.setItem('unlocks', 'fire');

  accounts.create('Sam');
  const sam = accounts.storage();
  sam.setItem('unlocks', 'water');

  assert.equal(accounts.signIn('Amelia').ok, true);
  assert.equal(accounts.storage().getItem('unlocks'), 'fire');
  assert.equal(accounts.signIn('Sam').ok, true);
  assert.equal(accounts.storage().getItem('unlocks'), 'water');
});

test('a new profile does not inherit the previous profile saves', () => {
  const storage = memoryStorage();
  const accounts = createAccounts({ storage });
  accounts.create('Amelia');
  accounts.storage().setItem('owned', '64');
  accounts.create('Sam');
  assert.equal(accounts.storage().getItem('owned'), null);
});

test('signing out leaves no active profile', () => {
  const accounts = createAccounts({ storage: memoryStorage() });
  accounts.create('Amelia');
  accounts.signOut();
  assert.equal(accounts.active, null);
});

test('the active profile survives a reload of the page', () => {
  const storage = memoryStorage();
  createAccounts({ storage }).create('Amelia');
  const reloaded = createAccounts({ storage });
  assert.equal(reloaded.active.name, 'Amelia');
});

test('names are trimmed and blank names are refused', () => {
  const accounts = createAccounts({ storage: memoryStorage() });
  assert.equal(accounts.create('   ').ok, false);
  assert.equal(accounts.create('  Amelia  ').ok, true);
  assert.equal(accounts.active.name, 'Amelia');
});

test('the owner command list covers kick, ban and the grant', () => {
  const commands = ADMIN_POWERS.map((p) => p.command).join(' ');
  assert.match(commands, /\/kick/);
  assert.match(commands, /\/ban/);
  assert.match(commands, /\/unban/);
  assert.match(commands, /\/grant/);
});

test('only the active owner profile is admin, in any casing', () => {
  const storage = memoryStorage();
  const accounts = createAccounts({ storage });
  accounts.create('MonochromeButterfly');
  assert.equal(accounts.isAdmin(), true);
  accounts.create('MONOCHROMEBUTTERFLY');
  assert.equal(accounts.isAdmin(), true);
  accounts.create('monochromebutterfly');
  assert.equal(accounts.isAdmin(), true);
  accounts.create('Monochrome');
  assert.equal(accounts.isAdmin(), false);
  accounts.create('Sam');
  assert.equal(accounts.isAdmin(), false);
  accounts.signOut();
  assert.equal(accounts.isAdmin(), false, 'no profile means no admin');
});

test('the owner name fits inside the shared name limit', () => {
  // This is the bug that made /ban silently unavailable: the owner name is
  // longer than the old 16-character wire cap, so the server never saw it and
  // treated the owner as an ordinary player.
  const accounts = createAccounts({ storage: memoryStorage({}) });
  assert.equal(accounts.create('MonochromeButterfly').ok, true);
  assert.equal(accounts.active.name.length, 19);
  assert.equal(accounts.active.name, 'MonochromeButterfly');
  assert.equal(accounts.isAdmin(), true);
  assert.ok(19 <= MAX_NAME_LENGTH, `limit ${MAX_NAME_LENGTH} is too short for the owner name`);
  assert.equal(sanitizeName('MonochromeButterfly'), 'MonochromeButterfly');
});

test('sanitizeName strips control and markup characters but keeps length', () => {
  assert.equal(sanitizeName('  MonochromeButterfly  '), 'MonochromeButterfly');
  assert.equal(sanitizeName('Mono\u0000chrome'), 'Monochrome');
  assert.equal(sanitizeName('<script>'), 'script');
  assert.equal(sanitizeName(''), 'Mage', 'an empty name falls back rather than empty');
});

test('an export carries only the active profile', () => {
  const accounts = createAccounts({ storage: memoryStorage() });
  accounts.create('Amelia');
  accounts.storage().setItem('k', 'v');
  accounts.create('Sam');
  const dump = accounts.exportActive();
  assert.equal(dump.name, 'Sam');
  assert.ok(!JSON.stringify(dump).includes('"k"'), 'Amelia data must not leak into Sam export');
});

// ---------------------------------------------------------------------------
// The owner code
// ---------------------------------------------------------------------------

test('the owner code unlocks admin on a profile with an ordinary name', () => {
  /*
   * The title screen has a separate line for the code, so the owner can play
   * under any name and still have commands. Renaming the profile to get admin
   * would mean losing that profile's saves, which is not a trade anyone wants.
   */
  const accounts = createAccounts({ storage: memoryStorage() });
  accounts.create('Amelia');
  assert.equal(accounts.isAdmin(), false, 'a normal name is not the owner');
  assert.deepEqual(accounts.unlockOwner('MonochromeButterfly'), { ok: true });
  assert.equal(accounts.isAdmin(), true);
});

test('the owner code is case-insensitive and ignores padding', () => {
  const accounts = createAccounts({ storage: memoryStorage() });
  accounts.create('Amelia');
  assert.equal(accounts.unlockOwner('monochromebutterfly').ok, true);
  accounts.create('Sam');
  assert.equal(accounts.unlockOwner('  MONOCHROMEBUTTERFLY ').ok, true);
});

test('a wrong owner code changes nothing', () => {
  const accounts = createAccounts({ storage: memoryStorage() });
  accounts.create('Amelia');
  const bad = accounts.unlockOwner('MonochromeButterfl');
  assert.equal(bad.ok, false);
  assert.equal(bad.reason, 'wrong-code');
  assert.equal(accounts.isAdmin(), false);
});

test('the owner code needs a profile to unlock', () => {
  const accounts = createAccounts({ storage: memoryStorage() });
  const result = accounts.unlockOwner('MonochromeButterfly');
  assert.equal(result.ok, false);
  assert.equal(result.reason, 'no-profile');
});

test('an unlocked owner stays unlocked across a reload', () => {
  const storage = memoryStorage();
  const first = createAccounts({ storage });
  first.create('Amelia');
  first.unlockOwner('MonochromeButterfly');
  const reopened = createAccounts({ storage });
  assert.equal(reopened.active.name, 'Amelia');
  assert.equal(reopened.isAdmin(), true, 'the flag is saved with the profile');
});

test('unlocking is per profile, not per device', () => {
  const storage = memoryStorage();
  const accounts = createAccounts({ storage });
  accounts.create('Amelia');
  accounts.unlockOwner('MonochromeButterfly');
  accounts.create('Sam');
  assert.equal(accounts.isAdmin(), false, 'a second profile does not inherit the flag');
  accounts.signIn('Amelia');
  assert.equal(accounts.isAdmin(), true);
});

// ---------------------------------------------------------------------------
// Resetting an account
// ---------------------------------------------------------------------------

test('removing a profile deletes its saves, not just its name', () => {
  /*
   * The reset button goes through here. A delete that leaves the save keys
   * behind is a delete that lies: the next profile of the same name would
   * inherit the old unlocks, which is exactly the bug this guard is for.
   */
  const storage = memoryStorage();
  const accounts = createAccounts({ storage });
  accounts.create('Amelia');
  accounts.storage().setItem('mage-arena.skills.v1', '{"unlocked":["a"]}');
  accounts.storage().setItem('mage-arena.wardrobe.v1', '{"owned":["hat:one"]}');

  const savedKeys = () => [...storage._map.keys()].filter((k) => k.startsWith('mage-arena.save.'));
  assert.equal(savedKeys().length, 2, 'the profile saved something to delete');

  assert.equal(accounts.remove('Amelia'), true);
  assert.equal(accounts.active, null, 'the deleted profile is no longer active');
  assert.deepEqual(savedKeys(), [], 'every save key belonging to the profile is gone');
});

test('a deleted profile does not come back on reload', () => {
  const storage = memoryStorage();
  const first = createAccounts({ storage });
  first.create('Amelia');
  first.remove('Amelia');
  const reopened = createAccounts({ storage });
  assert.equal(reopened.active, null);
  assert.equal(reopened.isAdmin(), false, 'the owner flag went with it');
});

test('removing a profile that is not there is a no-op', () => {
  const accounts = createAccounts({ storage: memoryStorage() });
  accounts.create('Amelia');
  assert.equal(accounts.remove('Nobody'), false);
  assert.equal(accounts.active.name, 'Amelia', 'an unknown name must not clear the session');
});

// ---------------------------------------------------------------------------
// Chat input
// ---------------------------------------------------------------------------

test('plain text is chat', () => {
  assert.deepEqual(parseChatLine('hello there'), { kind: 'chat', text: 'hello there' });
});

test('a leading slash makes a command', () => {
  assert.equal(parseChatLine('/kick Sam').kind, 'kick');
  assert.equal(parseChatLine('/ban Sam').kind, 'ban');
  assert.equal(parseChatLine('/unban Sam').kind, 'unban');
  assert.equal(parseChatLine('/bans').kind, 'bans');
});

test('commands parse the player name with or without an @', () => {
  assert.equal(parseChatLine('/kick Sam').name, 'Sam');
  assert.equal(parseChatLine('/kick @Sam').name, 'Sam');
  assert.equal(parseChatLine('/ban   @Sam  ').name, 'Sam');
});

test('commands are case-insensitive', () => {
  assert.equal(parseChatLine('/KICK Sam').kind, 'kick');
  assert.equal(parseChatLine('/Ban Sam').kind, 'ban');
});

test('a command with no name is an error, not a kick of nobody', () => {
  assert.equal(parseChatLine('/kick').kind, 'error');
  assert.equal(parseChatLine('/ban   ').kind, 'error');
});

test('an unknown command stays visible as chat rather than vanishing', () => {
  const line = parseChatLine('/teleport Sam');
  assert.equal(line.kind, 'chat');
  assert.equal(line.text, '/teleport Sam');
});

test('an empty line is empty', () => {
  assert.equal(parseChatLine('').kind, 'empty');
  assert.equal(parseChatLine('   ').kind, 'empty');
});

test('a slash inside a sentence is not a command', () => {
  const line = parseChatLine('I like fire/ice builds');
  assert.equal(line.kind, 'chat');
});

test('a name can contain an inner space', () => {
  assert.equal(parseChatLine('/kick Sam the Mage').name, 'Sam the Mage');
});

// ---------------------------------------------------------------------------
// Storage scoping
// ---------------------------------------------------------------------------

test('account storage writes under the account prefix, never bare', () => {
  const base = memoryStorage();
  const accounts = createAccounts({ storage: base });
  accounts.create('Amelia');
  accounts.storage().setItem('mage-arena.wardrobe.v1', 'owned');
  assert.equal(base.getItem('mage-arena.wardrobe.v1'), null, 'keys are never written unscoped');
  const id = accounts.active.id;
  assert.equal(base.getItem(`mage-arena.save.${id}.mage-arena.wardrobe.v1`), 'owned');
});

test('removing a profile removes its data', () => {
  const storage = memoryStorage();
  const accounts = createAccounts({ storage });
  accounts.create('Amelia');
  accounts.storage().setItem('x', '1');
  const id = accounts.active.id;
  accounts.remove('Amelia');
  assert.equal(accounts.signIn('Amelia').ok, false);
  assert.equal(storage.getItem(`mage-arena.save.${id}.x`), null);
});
