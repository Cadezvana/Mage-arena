/**
 * MAGE ARENA — binds the settings controls on the title page to the store.
 *
 * All controls are live: dragging sensitivity or picking a quality updates the
 * game immediately and is remembered for next time.
 */
import { QUALITY_PRESETS } from './settings.js';

const $ = (sel) => document.querySelector(sel);

export function createSettingsUi(settings) {
  const sensitivity = $('#set-sensitivity');
  const outSensitivity = $('#out-sensitivity');
  const volume = $('#set-volume');
  const outVolume = $('#out-volume');
  const quality = $('#set-quality');
  const qualityNote = $('#quality-note');
  const invert = $('#set-invert');
  const reset = $('#set-reset');

  // ------------------------------------------------------------- rendering
  function render() {
    const sens = settings.get('sensitivity');
    // The slider is in integer ticks 4..80 where the value is thousandths of the
    // internal multiplier, so the default 0.0021 lands at 21.
    sensitivity.value = String(Math.round(sens * 10000));
    outSensitivity.textContent = (sens * 1000).toFixed(1);

    const vol = settings.get('volume');
    volume.value = String(Math.round(vol * 100));
    outVolume.textContent = `${Math.round(vol * 100)}%`;

    const q = settings.get('quality');
    for (const btn of quality.querySelectorAll('button')) {
      const on = btn.dataset.q === q;
      btn.classList.toggle('active', on);
      btn.setAttribute('aria-checked', on ? 'true' : 'false');
    }
    const preset = QUALITY_PRESETS[q] || QUALITY_PRESETS.high;
    qualityNote.textContent = preset.note;

    const inv = settings.get('invertY');
    invert.setAttribute('aria-checked', inv ? 'true' : 'false');
  }

  // ---------------------------------------------------------------- events
  sensitivity.addEventListener('input', () => {
    settings.set('sensitivity', Number(sensitivity.value) / 10000);
  });

  volume.addEventListener('input', () => {
    settings.set('volume', Number(volume.value) / 100);
  });

  quality.addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-q]');
    if (!btn) return;
    settings.set('quality', btn.dataset.q);
  });

  invert.addEventListener('click', () => {
    settings.set('invertY', !settings.get('invertY'));
  });

  reset.addEventListener('click', () => {
    settings.reset();
  });

  // Keep the controls in sync whenever the store changes from anywhere.
  settings.onChange(render);
  render();

  return { render };
}
