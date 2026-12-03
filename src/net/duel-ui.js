/**
 * MAGE ARENA — duel lobby.
 *
 * The whole interface is one `render()` driven by the multiplayer client's own
 * state. Nothing here decides anything: it shows what the room server says, and
 * passes button presses back as intents. That is the same shape the settings
 * drawer uses, for the same reason — a panel that keeps its own copy of the
 * truth drifts from the thing it is meant to describe.
 */
const NAME_KEY = 'mage-arena.duel.name';

export function createDuelUi({ multiplayer, onOpen, onClose, onToast }) {
  const el = (id) => document.getElementById(id);
  const panel = el('duel-panel');
  const openers = [...document.querySelectorAll('[data-duel-open]')];

  let open = false;
  let lastStatus = null;

  // Remember the name between sessions — nobody wants to retype it per duel.
  const nameInput = el('duel-name');
  try {
    const saved = localStorage.getItem(NAME_KEY);
    if (saved) nameInput.value = saved;
  } catch {
    /* a blocked store just means we ask again */
  }
  nameInput.addEventListener('input', () => {
    try {
      localStorage.setItem(NAME_KEY, nameInput.value.slice(0, 16));
    } catch {
      /* ignore */
    }
  });

  const playerName = () => (nameInput.value || '').trim() || 'Mage';

  function setOpen(next) {
    open = next;
    panel.classList.toggle('open', open);
    panel.setAttribute('aria-hidden', open ? 'false' : 'true');
    document.body.classList.toggle('duel-open', open);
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
   * A second hand for the prep countdown.
   *
   * Everything in this panel is otherwise re-rendered from events, which is
   * right for a lobby — nothing changes on its own. The prep phase breaks that
   * assumption: it has a number in it that counts down with no message to
   * announce each second, so an event-driven panel shows "10s" until the fight
   * starts. Rather than have the server broadcast ten timers a round, the panel
   * ticks itself, and only while it is actually open.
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
      const st = multiplayer.getState();
      if (st.status === 'prep') render();
      else stopTicker();
    }, 250);
  }

  for (const b of openers) b.addEventListener('click', () => setOpen(true));
  el('duel-close').addEventListener('click', () => setOpen(false));

  /*
   * "Enter the arena" is now the only way in, and it needs no code: the server
   * keeps one public room open. The hidden Join button below still routes through
   * `join` so an old cached page that submits a code does something sensible
   * rather than silently doing nothing.
   */
  el('duel-host').addEventListener('click', () => {
    multiplayer.enterPublic(playerName());
  });
  el('duel-refresh').addEventListener('click', () => {
    multiplayer.connect();
  });
  el('duel-join').addEventListener('click', () => {
    const code = (el('duel-code').value || '').trim().toUpperCase();
    if (code.length !== 5) {
      onToast?.('A room code is five characters.', 'warn', 1600);
      return;
    }
    multiplayer.join(code, playerName());
  });
  el('duel-ready').addEventListener('click', () => multiplayer.ready());
  el('duel-leave').addEventListener('click', () => multiplayer.disconnect());

  // Enter in the code box joins, which is what everyone tries.
  el('duel-code').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      el('duel-join').click();
    }
  });

  /** Status line wording, kept in one place so it cannot contradict itself. */
  function statusLine(state) {
    switch (state.status) {
      case 'connecting':
        return 'Connecting to the room server…';
      case 'lobby':
        return state.room ? `In room ${state.room}.` : 'Connected. Host a duel, or join one.';
      case 'prep':
        return 'Preparing — the fight begins shortly.';
      case 'fighting':
        return 'Duel in progress.';
      case 'over':
        return 'Round over.';
      case 'error':
        return 'Not connected.';
      default:
        return 'Not connected. Run npm run server and open the game from its address.';
    }
  }

  function render() {
    const state = multiplayer.getState();
    lastStatus = state.status;

    // ---- connection
    el('duel-status').textContent = statusLine(state);
    el('duel-status').dataset.status = state.status;
    el('duel-host').disabled = state.status === 'connecting';
    el('duel-join').disabled = state.status === 'connecting';

    // ---- error
    const errGroup = el('duel-error-group');
    if (state.error) {
      errGroup.hidden = false;
      el('duel-error').textContent = state.error;
    } else {
      errGroup.hidden = true;
    }

    // ---- room
    const inRoom = Boolean(state.room);
    el('duel-room-group').hidden = !inRoom;
    el('duel-connect-group').hidden = inRoom;
    el('duel-join-group').hidden = inRoom;

    if (inRoom) {
      el('duel-room-code').textContent = state.room;
      const list = el('duel-members');
      list.textContent = '';
      for (const m of state.members) {
        const li = document.createElement('li');
        li.className = 'duel-member';
        if (m.id === state.you) li.classList.add('you');
        if (!m.alive) li.classList.add('down');
        const name = document.createElement('span');
        name.className = 'duel-member-name';
        name.textContent = m.name + (m.id === state.you ? ' (you)' : '');
        const tag = document.createElement('span');
        tag.className = 'duel-member-tag';
        if (!m.alive) tag.textContent = 'down';
        else if (m.ready) tag.textContent = 'ready';
        else tag.textContent = state.host === m.id ? 'host' : 'waiting';
        li.append(name, tag);
        list.append(li);
      }

      const readyButton = el('duel-ready');
      const me = state.members.find((m) => m.id === state.you);
      const alone = state.members.length < 2;
      readyButton.disabled =
        alone || state.status === 'fighting' || state.status === 'prep' || Boolean(me?.ready);
      readyButton.textContent = me?.ready
        ? 'Ready — waiting'
        : alone
          ? 'Waiting for a second mage'
          : 'Ready';

      const hint = el('duel-hint');
      if (alone) hint.textContent = `Share the code ${state.room} with the other mage.`;
      else if (state.status === 'prep') {
        // The countdown is the whole point of the phase: a hint that just says
        // "preparing" leaves the player guessing how long they have.
        const endsAt = state.round?.prepEndsAt;
        const secs = endsAt ? Math.max(0, Math.ceil(endsAt - Date.now() / 1000)) : null;
        hint.textContent =
          secs === null ? 'Preparing…' : `Prepare your spells — ${secs}s`;
      } else if (state.status === 'fighting') hint.textContent = 'Fight.';
      else if (state.status === 'over') {
        hint.textContent = state.round?.winnerName
          ? `${state.round.winnerName} wins the round.`
          : 'The round ended in a draw.';
      } else hint.textContent = 'Both mages ready up to begin.';
    }
  }

  // The client emits status changes and round events; both re-render.
  function onEvent(evt) {
    if (!open) return;
    render();
    if (evt.t === 'kill') {
      onToast?.(`${evt.msg.killerName} felled ${evt.msg.victimName}`, 'warn', 2200);
    }
    if (evt.t === 'round' && evt.msg.phase === 'over') {
      // The round ending is the one thing worth saying out loud when the panel
      // is shut, because the player is looking at the arena.
      onToast?.(
        evt.msg.winnerName
          ? `${evt.msg.winnerName} wins the duel`
          : 'The duel ended in a draw',
        'info',
        3200,
      );
    }
    if (evt.t === 'peerleft') {
      onToast?.(`${evt.msg.name} left the duel`, 'info', 2000);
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
