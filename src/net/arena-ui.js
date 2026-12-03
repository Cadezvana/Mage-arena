/**
 * MAGE ARENA — the arena lobby.
 *
 * The whole interface is one `render()` driven by the multiplayer client's own
 * state. Nothing here decides anything: it shows what the room server says, and
 * passes button presses back as intents. That is the same shape the settings
 * drawer uses, for the same reason — a panel that keeps its own copy of the
 * truth drifts from the thing it is meant to describe.
 *
 * There is exactly one room and it is always open, so the panel is short: a
 * name, one button that drops you into the shared arena, the live roster of
 * who is standing in it, and a way back out. No codes, no ready-ups, no round
 * timers — arriving *is* the fight, and the fight never ends.
 */

/*
 * The storage key keeps its old name on purpose: players who typed their name
 * in the duel lobby should not have to type it again, and a key rename would
 * silently forget it.
 */
const NAME_KEY = 'mage-arena.duel.name';

export function createArenaUi({ multiplayer, onOpen, onClose, onToast }) {
  const el = (id) => document.getElementById(id);
  const panel = el('arena-panel');
  const openers = [...document.querySelectorAll('[data-arena-open]')];

  let open = false;

  // Remember the name between sessions — nobody wants to retype it per visit.
  const nameInput = el('arena-name');
  try {
    const saved = localStorage.getItem(NAME_KEY);
    if (saved) nameInput.value = saved;
  } catch {
    /* a blocked store just means we ask again */
  }
  nameInput.addEventListener('input', () => {
    try {
      localStorage.setItem(NAME_KEY, nameInput.value.slice(0, 24));
    } catch {
      /* ignore */
    }
  });

  const playerName = () => (nameInput.value || '').trim() || 'Mage';

  function setOpen(next) {
    open = next;
    panel.classList.toggle('open', open);
    panel.setAttribute('aria-hidden', open ? 'false' : 'true');
    if (open) {
      render();
      startTicker();
      nameInput.focus({ preventScroll: true });
      onOpen?.();
    } else {
      stopTicker();
      onClose?.();
    }
  }

  /*
   * A slow tick while the panel is open.
   *
   * Events re-render the panel when something *happens* (a kill, a departure,
   * a status change), but the roster's health numbers drift between events —
   * the client does not emit an event for every snapshot. Half a second is
   * frequent enough that nobody watches a bar crawl, rare enough that the tick
   * is free.
   */
  let ticker = null;
  const stopTicker = () => {
    if (!ticker) return;
    clearInterval(ticker);
    ticker = null;
  };
  function startTicker() {
    if (ticker || !open) return;
    ticker = setInterval(() => {
      if (!open) return stopTicker();
      render();
    }, 500);
  }

  for (const b of openers) b.addEventListener('click', () => setOpen(true));
  el('arena-close').addEventListener('click', () => setOpen(false));

  /*
   * One button, one action: walk into the arena that is always there.
   *
   * `enterPublic` connects (if needed) and joins the server's single public
   * room. If we are already in it, it is a no-op that re-renders — pressing
   * the button twice cannot strand the player.
   */
  el('arena-enter').addEventListener('click', () => {
    multiplayer.enterPublic(playerName());
  });
  el('arena-reconnect').addEventListener('click', () => {
    multiplayer.connect();
  });
  el('arena-leave').addEventListener('click', () => multiplayer.disconnect());

  /** Status line wording, kept in one place so it cannot contradict itself. */
  function statusLine(state) {
    switch (state.status) {
      case 'connecting':
        return 'Connecting to the arena server…';
      case 'lobby':
        return state.room
          ? `Connected to ${state.room}.`
          : 'Connected. The arena is open — step in whenever you like.';
      case 'fighting':
        return state.room
          ? `In the arena — ${state.members.length} mage${state.members.length === 1 ? '' : 's'} on the field.`
          : 'Connected, but not in the arena yet.';
      case 'error':
        return 'Not connected.';
      default:
        return 'Not connected. Run npm run server and open the game from its address.';
    }
  }

  function render() {
    const state = multiplayer.getState();

    // ---- connection
    el('arena-status').textContent = statusLine(state);
    el('arena-status').dataset.status = state.status;
    el('arena-enter').disabled = state.status === 'connecting';

    // ---- error
    const errGroup = el('arena-error-group');
    if (state.error) {
      errGroup.hidden = false;
      el('arena-error').textContent = state.error;
    } else {
      errGroup.hidden = true;
    }

    // ---- in the arena vs. outside it
    const inArena = Boolean(state.room) && state.status === 'fighting';
    el('arena-roster-group').hidden = !inArena;
    el('arena-enter-group').hidden = inArena;

    if (inArena) {
      el('arena-room-name').textContent = state.room || 'The Arena';
      const list = el('arena-members');
      list.textContent = '';
      for (const m of state.members) {
        const li = document.createElement('li');
        li.className = 'arena-member';
        if (m.id === state.you) li.classList.add('you');
        if (m.alive === false) li.classList.add('down');
        const name = document.createElement('span');
        name.className = 'arena-member-name';
        name.textContent = m.name + (m.id === state.you ? ' (you)' : '');
        const tag = document.createElement('span');
        tag.className = 'arena-member-tag';
        if (m.alive === false) tag.textContent = 'respawning';
        else if (m.id === state.host) tag.textContent = 'host';
        else tag.textContent = `${Math.max(0, Math.round(m.hp ?? 0))} hp`;
        li.append(name, tag);
        list.append(li);
      }

      const hint = el('arena-hint');
      const alone = state.members.length < 2;
      hint.textContent = alone
        ? 'You are the only mage here so far. Others arrive whenever they open the game.'
        : 'Fight anywhere, anytime. Falling puts you on a short respawn — nothing else changes.';
    }
  }

  // The client emits status changes and room events; both re-render.
  function onEvent(evt) {
    if (!open) return;
    render();
    if (evt.t === 'kill') {
      onToast?.(`${evt.msg.killerName} felled ${evt.msg.victimName}`, 'warn', 2200);
    }
    if (evt.t === 'peerleft') {
      onToast?.(`${evt.msg.name} left the arena`, 'info', 2000);
    }
  }

  return {
    open: () => setOpen(true),
    close: () => setOpen(false),
    isOpen: () => open,
    render,
    onEvent,
  };
}