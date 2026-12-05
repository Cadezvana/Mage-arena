import assert from 'node:assert/strict';
import { createHonorBoard } from '../src/honor-board.js';
class Element {
  constructor() { this.children = []; this.textContent = ''; this.disabled = false; }
  append(...nodes) { this.children.push(...nodes); }
  replaceChildren(...nodes) { this.children = nodes; }
  addEventListener(type, cb) { this[type] = cb; }
}
globalThis.document = { createElement: () => new Element() };
const list = new Element(), status = new Element(), button = new Element();
let response = { leaderboard: [{ rank: 1, name: '<Mage>', honor: 12, title: 'Magia Vender' }] };
const board = createHonorBoard({ list, status, refreshButton: button, fetcher: async (url, options) => {
  assert.equal(url, '/api/honor'); assert.equal(options.cache, 'no-store');
  if (response instanceof Error) throw response;
  return { ok: true, json: async () => response };
} });
await board.refresh();
assert.equal(list.children.length, 1);
assert.equal(list.children[0].children[1].textContent, '<Mage>', 'names are treated as text');
assert.equal(list.children[0].children[2].textContent, '12');
assert.equal(list.children[0].children[1].children[0].textContent, 'Magia Vender');
response = new Error('offline');
await board.refresh();
assert.match(status.textContent, /last update/);
assert.equal(list.children.length, 1, 'last standings remain available when refresh fails');
response = { leaderboard: [] };
await button.click();
assert.equal(list.children.length, 0); assert.match(status.textContent, /No Honor/);
console.log('Main menu Honor loading, safe names, retry and empty states passed.');
