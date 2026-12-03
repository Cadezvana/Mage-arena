/**
 * MAGE ARENA — binds the settings controls to the store.
 *
 * There are two sets of controls for the same six values: the column on the
 * title page, and the drawer reachable from the pause menu. They are driven by
 * one module on purpose. Two modules reading the same store would drift the
 * moment one of them forgot to re-render; here there is a single `render()` that
 * writes every control, and a single `settings.onChange` that calls it, so the
 * two surfaces cannot disagree about what the volume is.
 */
import { QUALITY_PRESETS } from './settings.js';

const $ = (sel) => document.querySelector(sel);

/**
 * One setting exposed on two surfaces at once.
 *
 * `bind` wires every element in the group to the same store key and returns a
 * `paint` that pushes the stored value back into all of them.
 */
function group(selectors) {
  const els = selectors.map((sel) => $(sel)).filter(Boolean);
  return {
    els,
    paint(fn) {
      for (const el of els) fn(el);
    },
  };
}

export function createSettingsUi(settings) {
  // Title page.
  const sensitivity = $('#set-sensitivity');
  const outSensitivity = $('#out-sensitivity');
  const volume = $('#set-volume');
  const outVolume = $('#out-volume');
  const quality = $('#set-quality');
  const qualityNote = $('#quality-note');
  const invert = $('#set-invert');
  const reset = $('#set-reset');

  // Pause-menu drawer. Kept as a parallel set rather than reusing ids, because
  // a page cannot have two elements with the same id and both must exist at
  // once (the title page is still in the DOM behind the drawer).
  const mSensitivity = $('#m-set-sensitivity');
  const mOutSensitivity = $('#m-out-sensitivity');
  const mVolume = $('#m-set-volume');
  const mOutVolume = $('#m-out-volume');
  const mQuality = $('#m-set-quality');
  const mQualityNote = $('#m-quality-note');
  const mInvert = $('#m-set-invert');
  const mReset = $('#m-set-reset');

  const sensitivityGroup = group(['#set-sensitivity', '#m-set-sensitivity']);
  const volumeGroup = group(['#set-volume', '#m-set-volume']);
  const qualityGroup = group(['#set-quality', '#m-set-quality']);
  const invertGroup = group(['#set-invert', '#m-set-invert']);

  // ------------------------------------------------------------- rendering
  /*
   * Write every control on every surface from the store.
   *
   * The two outputs (`.1` and `%`) are derived here rather than kept as state,
   * so there is exactly one place that decides how a number is displayed.
   */
  function render() {
    const sens = settings.get('sensitivity');
    // The slider is in integer ticks 4..80 where the value is thousandths of the
    // internal multiplier, so the default 0.0021 lands at 21.
    const sensTick = String(Math.round(sens * 10000));
    sensitivityGroup.paint((el) => { el.value = sensTick; });
    if (outSensitivity) outSensitivity.textContent = (sens * 1000).toFixed(1);
    if (mOutSensitivity) mOutSensitivity.textContent = (sens * 1000).toFixed(1);

    const vol = settings.get('volume');
    const volTick = String(Math.round(vol * 100));
    volumeGroup.paint((el) => { el.value = volTick; });
    if (outVolume) outVolume.textContent = `${volTick}%`;
    if (mOutVolume) mOutVolume.textContent = `${volTick}%`;

    const q = settings.get('quality');
    qualityGroup.paint((el) => {
      for (const btn of el.querySelectorAll('button')) {
        const on = btn.dataset.q === q;
        btn.classList.toggle('active', on);
        btn.setAttribute('aria-checked', on ? 'true' : 'false');
      }
    });
    const preset = QUALITY_PRESETS[q] || QUALITY_PRESETS.high;
    if (qualityNote) qualityNote.textContent = preset.note;
    if (mQualityNote) mQualityNote.textContent = preset.note;

    const inv = settings.get('invertY');
    invertGroup.paint((el) => el.setAttribute('aria-checked', inv ? 'true' : 'false'));
  }

  // ---------------------------------------------------------------- events
  /*
   * One handler shape for every surface: read the element that fired, write the
   * store, let `settings.onChange -> render()` push the value to the rest.
   *
   * Nothing here paints directly, which is what keeps the two panels honest —
   * dragging the drawer's slider updates the title page's slider behind it, and
   * vice versa.
   */
  function onSensitivity(e) {
    settings.set('sensitivity', Number(e.target.value) / 10000);
  }
  function onVolume(e) {
    settings.set('volume', Number(e.target.value) / 100);
  }
  function onQuality(e) {
    const btn = e.target.closest('button[data-q]');
    if (!btn) return;
    settings.set('quality', btn.dataset.q);
  }
  function onInvert() {
    settings.set('invertY', !settings.get('invertY'));
  }
  function onReset() {
    settings.reset();
  }

  for (const el of [sensitivity, mSensitivity]) {
    if (el) el.addEventListener('input', onSensitivity);
  }
  for (const el of [volume, mVolume]) {
    if (el) el.addEventListener('input', onVolume);
  }
  for (const el of [quality, mQuality]) {
    if (el) el.addEventListener('click', onQuality);
  }
  for (const el of [invert, mInvert]) {
    if (el) el.addEventListener('click', onInvert);
  }
  for (const el of [reset, mReset]) {
    if (el) el.addEventListener('click', onReset);
  }

  // Keep the controls in sync whenever the store changes from anywhere.
  settings.onChange(render);
  render();

  // --------------------------------------------------------- the drawer
  /*
   * Opening and closing the pause-menu settings drawer.
   *
   * It is opened by anything carrying `data-settings-open` (the pause menu's
   * button) and closed by its own ×, by Escape, or by clicking the dark ground
   * outside the shell. The same keys the wardrobe uses, so the two drawers feel
   * like the same kind of object.
   */
  const panel = $('#settings-panel');
  const closeBtn = $('#settings-close');
  let open = false;

  function setOpen(next) {
    open = !!next;
    if (!panel) return;
    panel.classList.toggle('open', open);
    panel.setAttribute('aria-hidden', open ? 'false' : 'true');
    document.body.classList.toggle('settings-open', open);
    if (open) {
      render();
      // Put focus on the first real control so a keyboard player lands inside
      // the drawer rather than tabbing through the menu behind it.
      const first = panel.querySelector('input, button');
      if (first) first.focus({ preventScroll: true });
    }
  }

  for (const btn of document.querySelectorAll('[data-settings-open]')) {
    btn.addEventListener('click', () => setOpen(!open));
  }
  closeBtn?.addEventListener('click', () => setOpen(false));

  // The ground behind the shell closes it, but clicks inside the shell must not.
  panel?.addEventListener('click', (e) => {
    if (e.target === panel) setOpen(false);
  });

  window.addEventListener(
    'keydown',
    (e) => {
      if (e.key !== 'Escape' || !open) return;
      // Capture-phase stop so the pause menu's own Escape does not also fire and
      // resume the game underneath a drawer the player is still reading.
      e.stopPropagation();
      e.preventDefault();
      setOpen(false);
    },
    true,
  );

  return {
    render,
    open: () => setOpen(true),
    close: () => setOpen(false),
    isOpen: () => open,
  };
}
