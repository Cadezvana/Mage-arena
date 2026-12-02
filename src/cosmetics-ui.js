/**
 * MAGE ARENA — the cosmetics panel.
 *
 * A drawer on the title page and in the pause menu. It lists the three
 * customisable surfaces as rows of swatches; picking one applies it live, so the
 * change is visible on the mage standing behind the menu.
 *
 * The markup is generated here rather than written out in index.html: there are
 * twenty options across three groups, and hand-writing them would guarantee the
 * day one of them disagreed with src/cosmetics.js.
 */
import {
  COSMETIC_GROUPS,
  COSMETICS,
  DEFAULT_LOOK,
  cosmeticSwatch,
} from './cosmetics.js';

const $ = (sel) => document.querySelector(sel);

export function createCosmeticsUi(settings, { onChange } = {}) {
  const panel = $('#cosmetics-panel');
  const body = $('#cosmetics-body');
  const closeBtn = $('#cosmetics-close');
  const resetBtn = $('#cosmetics-reset');

  const buttons = new Map(); // `${group}:${id}` -> button element
  let open = false;

  // ------------------------------------------------------------- rendering
  function build() {
    if (!body || body.dataset.built === '1') return;
    body.dataset.built = '1';

    for (const group of COSMETIC_GROUPS) {
      const list = COSMETICS[group.id] || [];
      const section = document.createElement('section');
      section.className = 'cos-group';

      const head = document.createElement('div');
      head.className = 'cos-head';
      head.innerHTML =
        `<h3>${group.name}</h3><p>${group.hint}</p>`;
      section.appendChild(head);

      const row = document.createElement('div');
      row.className = 'cos-row';
      row.setAttribute('role', 'radiogroup');
      row.setAttribute('aria-label', group.name);

      for (const item of list) {
        const swatch = cosmeticSwatch(group.id, item.id);
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'cos-swatch';
        btn.dataset.group = group.id;
        btn.dataset.id = item.id;
        btn.setAttribute('role', 'radio');
        btn.setAttribute('aria-checked', 'false');
        btn.title = `${item.name} — ${item.blurb}`;
        btn.innerHTML = `
          <span class="cos-chip" style="--chip-a:${swatch.primary};--chip-b:${swatch.secondary}"></span>
          <span class="cos-name">${item.name}</span>
        `;
        btn.addEventListener('click', () => {
          settings.setCosmetic(group.id, item.id);
          apply();
          if (onChange) onChange(group.id, item.id);
        });
        row.appendChild(btn);
        buttons.set(`${group.id}:${item.id}`, btn);
      }

      section.appendChild(row);

      // Names the current choice, so reading what you wear does not depend on
      // spotting which of eight swatches is highlighted.
      const note = document.createElement('p');
      note.className = 'cos-note';
      note.id = `cos-note-${group.id}`;
      section.appendChild(note);

      body.appendChild(section);
    }
  }

  /** Repaint the selection state and the blurb for whatever is chosen. */
  function apply() {
    const look = settings.get('look') || DEFAULT_LOOK;
    for (const [key, btn] of buttons) {
      const [group, id] = key.split(':');
      const on = look[group] === id;
      btn.classList.toggle('active', on);
      btn.setAttribute('aria-checked', on ? 'true' : 'false');
    }

    // The caption under the swatches names the current choice, so the player
    // can read what they are wearing without parsing highlight states.
    for (const group of COSMETIC_GROUPS) {
      const chosen = (COSMETICS[group.id] || []).find((c) => c.id === look[group.id]);
      const note = document.querySelector(`#cos-note-${group.id}`);
      if (note) note.textContent = chosen ? chosen.blurb : '';
    }
  }

  function setOpen(next) {
    open = !!next;
    if (!panel) return;
    panel.classList.toggle('open', open);
    panel.setAttribute('aria-hidden', open ? 'false' : 'true');
    document.body.classList.toggle('cosmetics-open', open);
    if (open) {
      build();
      apply();
      // Focus the first swatch so the drawer is usable from the keyboard.
      const first = body && body.querySelector('.cos-swatch');
      if (first) first.focus({ preventScroll: true });
    }
  }

  // ---------------------------------------------------------------- events
  for (const btn of document.querySelectorAll('[data-cosmetics-open]')) {
    btn.addEventListener('click', () => {
      setOpen(!open);
    });
  }
  closeBtn?.addEventListener('click', () => setOpen(false));

  resetBtn?.addEventListener('click', () => {
    settings.set('look', { ...DEFAULT_LOOK });
    apply();
    if (onChange) onChange(null, null);
  });

  // Escape closes the drawer before it reaches the pause handler, so Escape
  // never does two things at once.
  window.addEventListener(
    'keydown',
    (e) => {
      if (e.key !== 'Escape' || !open) return;
      e.stopPropagation();
      setOpen(false);
    },
    true,
  );

  build();
  apply();

  return {
    open: () => setOpen(true),
    close: () => setOpen(false),
    toggle: () => setOpen(!open),
    isOpen: () => open,
    refresh: apply,
  };
}
