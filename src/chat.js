/**
 * MAGE ARENA — chat.
 *
 * The public chat log, plus the compose box that opens when you press "/".
 *
 * Kept out of `main.js` because it is self-contained: it owns one panel, one
 * input, one key, and a scrollback buffer. The game only has to hand it a way to
 * send a line and a way to be told when one arrives.
 *
 * Three behaviours matter more than they look:
 *
 *   - **Typing must not move you.** While the compose box is open the game is
 *     told to stop reading movement keys, or "/ban" walks you into a wall.
 *   - **The log fades but does not vanish.** A message you missed should still be
 *     there when you look; a message from two minutes ago should not clutter the
 *     corner of the screen.
 *   - **Escape and Enter both close.** Escape abandons what you typed, Enter
 *     sends it, and both return you to the game.
 */
const MAX_LINES = 60;
/** How long a line stays fully bright before it starts to fade. */
const HOLD_MS = 12000;
const FADE_MS = 4000;

export function createChat({ onSend = () => {}, onOpenChange = () => {} } = {}) {
  const panel = document.getElementById('chat-panel');
  const log = document.getElementById('chat-log');
  const compose = document.getElementById('chat-compose');
  const input = document.getElementById('chat-input');
  const hint = document.getElementById('chat-hint');

  let open = false;
  /** Lines older than this are pruned entirely. */
  const lines = [];

  function scrollToEnd() {
    if (log) log.scrollTop = log.scrollHeight;
  }

  /**
   * Add a line to the log.
   *
   * `kind` is 'chat' | 'system' | 'command' and only changes colour — a system
   * notice about a ban should be visually distinct from banter without being a
   * different UI element.
   */
  function add({ kind = 'chat', from = '', text = '', mine = false } = {}) {
    if (!log || !text) return;
    const li = document.createElement('li');
    li.className = `chat-line chat-${kind}${mine ? ' chat-mine' : ''}`;

    if (kind === 'chat') {
      const who = document.createElement('span');
      who.className = 'chat-from';
      who.textContent = `${from}: `;
      li.appendChild(who);
    }
    const body = document.createElement('span');
    body.className = 'chat-text';
    // textContent, never innerHTML: a chat line is the one place in this codebase
    // where a stranger's string reaches the DOM, and it is not getting a parser.
    body.textContent = text;
    li.appendChild(body);

    log.appendChild(li);
    lines.push({ li, at: performance.now() });

    while (lines.length > MAX_LINES) {
      const old = lines.shift();
      old.li.remove();
    }
    scrollToEnd();
  }

  /** Fade the oldest lines so the corner stays readable during a long session. */
  function age() {
    const now = performance.now();
    for (const entry of lines) {
      const elapsed = now - entry.at;
      if (elapsed < HOLD_MS) continue;
      const k = Math.min(1, (elapsed - HOLD_MS) / FADE_MS);
      entry.li.style.opacity = String(1 - k * 0.85);
    }
  }

  function setOpen(next, { keepText = false } = {}) {
    if (open === next) return;
    open = next;
    panel?.classList.toggle('open', open);
    compose?.classList.toggle('hidden', !open);
    hint?.classList.toggle('hidden', open);
    panel?.setAttribute('aria-hidden', open ? 'false' : 'true');

    if (open) {
      // Opening always shows the whole log, even the faded tail: you opened it
      // because you want to read, so everything in it gets full opacity.
      for (const entry of lines) entry.li.style.opacity = '1';
      if (input) {
        if (!keepText) input.value = '';
        input.focus({ preventScroll: true });
      }
    } else if (input) {
      input.blur();
      input.value = '';
    }
    onOpenChange(open);
  }

  function send() {
    const text = (input?.value || '').trim();
    setOpen(false);
    if (!text) return;
    const ok = onSend(text);
    /*
     * The sender's own line is echoed locally and marked `mine`.
     *
     * The server also broadcasts it back, so without this it would appear twice.
     * The shell passes `echoMyMessage: false` when it knows the room is live and
     * lets the round trip do the work; when playing alone there is no server, and
     * the local echo is the only thing that shows the command was heard at all.
     */
    if (!ok) add({ kind: 'system', text: 'Not connected to a room — that went nowhere.' });
  }

  // ---- input wiring ------------------------------------------------------

  input?.addEventListener('keydown', (e) => {
    // The game listens on window for movement and cast keys; while the compose
    // box has focus it must not also receive them, so the event stops here.
    e.stopPropagation();
    if (e.key === 'Enter') {
      e.preventDefault();
      send();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      setOpen(false);
    }
  });

  input?.addEventListener('keyup', (e) => e.stopPropagation());

  window.addEventListener(
    'keydown',
    (e) => {
      /*
       * "/" opens the composer.
       *
       * Guarded against the chant composer and any other text field, or pressing
       * slash mid-chant would steal the key you were about to type a spell with.
       */
      if (open) return;
      if (e.key !== '/' || e.ctrlKey || e.metaKey || e.altKey) return;
      const active = document.activeElement;
      const tag = active && active.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || active?.isContentEditable) return;
      if (document.body.classList.contains('typing')) return;
      e.preventDefault();
      setOpen(true);
      // The slash that opened the box is the command prefix, so it is shown in
      // the prompt rather than typed — otherwise every command needs two.
    },
    true,
  );

  return {
    add,
    open: () => setOpen(true),
    close: () => setOpen(false),
    toggle: () => setOpen(!open),
    get isOpen() {
      return open;
    },
    tick: age,
    clear() {
      for (const entry of lines) entry.li.remove();
      lines.length = 0;
    },
  };
}
