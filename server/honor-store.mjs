/** Server-owned Honor standings. One atomic file per arena server. */
import { existsSync, mkdirSync, readFileSync, renameSync, unlinkSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { MAX_NAME_LENGTH, sanitizeName } from '../src/net/protocol.js';

export const HONOR_PER_KILL = 10;
export const HONOR_PER_WIN = 50;
export const LEADERBOARD_SIZE = 10;
export const CHAMPION_TITLE = 'Magia Vender';
export const honorKey = (name) => String(name || '').trim().toLowerCase();

export function createHonorStore(filePath) {
  const file = filePath === ':memory:' ? null : resolve(filePath);
  const records = new Map();
  if (file && existsSync(file)) {
    // Do not silently replace a corrupt file with an empty leaderboard.
    const data = JSON.parse(readFileSync(file, 'utf8'));
    if (data.version !== 1 || !Array.isArray(data.players)) throw new Error(`Invalid Honor data: ${file}`);
    for (const p of data.players) {
      if (typeof p?.name !== 'string' || p.name.length > MAX_NAME_LENGTH || sanitizeName(p.name, '') !== p.name ||
          !Number.isSafeInteger(p.honor) || p.honor <= 0 || !Number.isSafeInteger(p.kills) || p.kills < 0 ||
          !Number.isSafeInteger(p.wins) || p.wins < 0 || records.has(honorKey(p.name))) {
        throw new Error(`Invalid Honor record in ${file}`);
      }
      records.set(honorKey(p.name), { name: p.name, honor: p.honor, kills: p.kills, wins: p.wins });
    }
  }
  function persist() {
    if (!file) return;
    mkdirSync(dirname(file), { recursive: true });
    const tmp = `${file}.${process.pid}.tmp`;
    try {
      writeFileSync(tmp, JSON.stringify({ version: 1, players: [...records.values()] }), 'utf8');
      renameSync(tmp, file);
    } catch (err) {
      try { unlinkSync(tmp); } catch { /* no temporary file */ }
      // Keep the current session working, but make persistence failures visible.
      console.error('[honor] could not save leaderboard:', err.message);
    }
  }
  function award(name, kind) {
    if (kind !== 'kill' && kind !== 'win') throw new Error('Unknown Honor award');
    const clean = sanitizeName(name, '').slice(0, MAX_NAME_LENGTH);
    if (!clean) throw new Error('Honor needs a player name');
    const key = honorKey(clean);
    const entry = records.get(key) || { name: clean, honor: 0, kills: 0, wins: 0 };
    entry.honor += kind === 'kill' ? HONOR_PER_KILL : HONOR_PER_WIN;
    entry[kind === 'kill' ? 'kills' : 'wins']++;
    records.set(key, entry);
    persist();
    return { ...entry };
  }
  function rankings() {
    // A stable case-insensitive name tie-break yields exactly one title holder.
    return [...records.values()].sort((a, b) => b.honor - a.honor ||
      (honorKey(a.name) < honorKey(b.name) ? -1 : honorKey(a.name) > honorKey(b.name) ? 1 : 0));
  }
  return {
    award,
    get(name) { const entry = records.get(honorKey(name)); return entry ? { ...entry } : null; },
    leaderboard() { return rankings().slice(0, LEADERBOARD_SIZE).map((p, i) => ({ ...p, rank: i + 1, title: i === 0 ? CHAMPION_TITLE : null })); },
  };
}
