/**
 * MAGE ARENA — the spellbook overlay.
 *
 * A full-screen reference of every named spell, grouped by element. Opened with
 * Tab (or B) during play, or from the pause menu. Filterable by element and by
 * a free-text search, and clicking a spell copies its incantation into the
 * composer prompt on the start screen (nothing is auto-typed during play).
 */
import { SPELLBOOK, ELEMENTS, ELEMENT_INFO } from './magic.js';

const elementOrder = ELEMENTS;

export function createSpellbook(hud) {
  const root = document.getElementById('spellbook-screen');
  const grid = document.getElementById('spellbook-grid');
  const filters = document.getElementById('spellbook-filters');
  const search = document.getElementById('spellbook-search');
  const closeBtn = document.getElementById('spellbook-close');
  const countEl = document.getElementById('spellbook-count');

  let activeElement = 'all';
  let query = '';
  let open = false;

  // One tab per element plus "All".
  const tabs = [{ key: 'all', label: 'All', css: '#9fe8ff' }].concat(
    elementOrder.map((el) => ({
      key: el,
      label: ELEMENT_INFO[el].name,
      css: ELEMENT_INFO[el].css,
      glyph: ELEMENT_INFO[el].glyph,
    })),
  );

  filters.innerHTML = tabs
    .map(
      (tab) => `
        <button class="sb-tab${tab.key === 'all' ? ' active' : ''}" data-el="${tab.key}"
                style="--tab-css:${tab.css}">
          ${tab.glyph ? `<span class="sb-tab-glyph">${tab.glyph}</span>` : ''}
          <span>${tab.label}</span>
        </button>`,
    )
    .join('');

  const cardHtml = (spell) => {
    const info = ELEMENT_INFO[spell.element];
    return `
      <article class="sb-card" data-el="${spell.element}" style="--el-css:${info.css};--el-accent:${info.cssAccent}">
        <header class="sb-card-head">
          <span class="sb-card-glyph">${info.glyph}</span>
          <h3>${spell.label}</h3>
          <span class="sb-tier">${spell.tier}</span>
        </header>
        <p class="sb-blurb">${spell.blurb}</p>
        <footer class="sb-card-foot">
          <code>${spell.phrase}</code>
          <span class="sb-cost">${spell.cost} <small>mana</small></span>
        </footer>
      </article>`;
  };

  function render() {
    const q = query.trim().toLowerCase();
    let shown = 0;
    const sections = [];

    for (const el of elementOrder) {
      if (activeElement !== 'all' && activeElement !== el) continue;
      const list = SPELLBOOK[el].map((spell) => ({ ...spell, element: el })).filter(
        (s) =>
          !q ||
          s.label.toLowerCase().includes(q) ||
          s.phrase.toLowerCase().includes(q) ||
          s.tier.toLowerCase().includes(q),
      );
      if (!list.length) continue;
      shown += list.length;

      const info = ELEMENT_INFO[el];
      sections.push(`
        <section class="sb-section" data-el="${el}" style="--el-css:${info.css}">
          <h2 class="sb-section-title">
            <span class="sb-glyph">${info.glyph}</span>
            ${info.name}
            <small>${list.length} spell${list.length === 1 ? '' : 's'}</small>
          </h2>
          <div class="sb-cards">${list.map(cardHtml).join('')}</div>
        </section>`);
    }

    grid.innerHTML = sections.length
      ? sections.join('')
      : `<p class="sb-empty">No spell matches “${query}”.</p>`;

    countEl.textContent = `${shown} spell${shown === 1 ? '' : 's'}`;
  }

  function setElement(el) {
    activeElement = el;
    for (const btn of filters.querySelectorAll('.sb-tab')) {
      btn.classList.toggle('active', btn.dataset.el === el);
    }
    render();
  }

  filters.addEventListener('click', (e) => {
    const btn = e.target.closest('.sb-tab');
    if (!btn) return;
    setElement(btn.dataset.el);
  });

  search.addEventListener('input', () => {
    query = search.value;
    render();
  });

  closeBtn.addEventListener('click', () => api.close());

  // Clicking the dimmed backdrop closes the book.
  root.addEventListener('click', (e) => {
    if (e.target === root) api.close();
  });

  const api = {
    get isOpen() {
      return open;
    },

    open() {
      open = true;
      root.classList.remove('hidden');
      document.body.classList.add('reading');
      search.value = '';
      query = '';
      setElement('all');
      render();
      if (hud) hud.setLockHint(false);
    },

    close() {
      open = false;
      root.classList.add('hidden');
      document.body.classList.remove('reading');
      if (hud) hud.onSpellbookClosed?.();
    },

    toggle() {
      if (open) api.close();
      else api.open();
    },
  };

  render();
  return api;
}
