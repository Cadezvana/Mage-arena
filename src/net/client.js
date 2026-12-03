/**
 * MAGE ARENA — multiplayer client.
 *
 * Talks to `server/room-server.mjs` over a WebSocket, draws the other mages, and
 * routes their spells and damage into the existing game.
 *
 * The boundary with the rest of the game is deliberately narrow:
 *
 *   - it **emits** `onCast` and `onDamage` for the shell to apply;
 *   - it **accepts** `sendCast`, `sendHit` and `sendPose` from the shell;
 *   - it owns the other players' models and nothing else.
 *
 * That keeps the single-player game exactly as it was. Nothing here runs unless
 * `connect()` has succeeded, so a player who never opens the lobby pays no cost
 * and takes no risk of a network hiccup disturbing a training session.
 */
import * as THREE from 'three';
import { buildCharacter, REMOTE_BODY_SCALE } from '../character.js';
import { groundHeight } from '../world.js';
import {
  MSG, PROTOCOL_VERSION, STATE_HZ, STARTING_HP, sanitizeName,
} from './protocol.js';

const STATE_INTERVAL = 1 / STATE_HZ;

/** How far into the past a remote mage is drawn, to hide network jitter. */
const INTERP_DELAY = 0.09;

/**
 * A remote player's body.
 *
 * Reuses the local character model so a duel is between two mages and not
 * between a mage and a placeholder. Each remote gets its own tint so the two can
 * be told apart at a glance.
 */
function createRemoteModel(tint) {
  const char = buildCharacter();
  const group = new THREE.Group();
  /*
   * Full size, not the first-person scale.
   *
   * `buildCharacter` shrinks the body to 0.62 so that the local player's own
   * chest does not press against the camera's near plane. Another mage is seen
   * from the outside and needs to be a person's height, or every duel is fought
   * against a doll and every aim judgement is wrong by a third. The character's
   * root carries the reduction, so removing it has to happen on the same node.
   */
  char.group.scale.setScalar(REMOTE_BODY_SCALE);
  group.add(char.group);
  /*
   * `applyLook` takes plain hex numbers, not the cosmetic ids the player's own
   * wardrobe uses — the wardrobe's resolver has already turned a choice like
   * "scholar" into numbers by the time it reaches a character. A remote mage
   * skips that and asks only for a distinct robe so the two of you are easy to
   * tell apart.
   */
  char.applyLook?.({
    robe: tint,
    robeDark: new THREE.Color(tint).multiplyScalar(0.7).getHex(),
    trim: 0xc9a86a,
  });
  /*
   * A ring on the ground under each remote mage.
   *
   * Without it, a robed figure standing still among straw dummies at range is
   * hard to pick out, and in a duel the first thing you need to know is "which
   * of those is a person". The ring is cheap, unlit and always faces up.
   */
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.62, 0.78, 28),
    new THREE.MeshBasicMaterial({
      color: tint, transparent: true, opacity: 0.55,
      side: THREE.DoubleSide, depthWrite: false,
    }),
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.03;
  group.add(ring);

  // Name plate: a canvas texture on a sprite, so no DOM work per frame.
  const label = new THREE.Sprite(
    new THREE.SpriteMaterial({ transparent: true, depthWrite: false }),
  );
  /*
   * The name plate sits above the head of a *full-size* body.
   *
   * It used to be placed for a 0.62-scale doll, so at true scale it would have
   * floated at chest height — visible, but reading as a badge rather than a
   * name hanging over the mage.
   */
  label.scale.set(2.6, 0.65, 1);
  label.position.y = 2.25 / 0.62;
  group.add(label);

  return { group, char, ring, label, tint };
}

/** Draw a name onto a sprite's canvas, once per name change. */
function paintLabel(model, name) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, 256, 64);
  ctx.font = '600 30px Inter, system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(6,10,18,0.55)';
  const w = Math.min(248, ctx.measureText(name).width + 26);
  ctx.beginPath();
  ctx.roundRect?.(128 - w / 2, 12, w, 40, 10);
  if (!ctx.roundRect) ctx.rect(128 - w / 2, 12, w, 40);
  ctx.fill();
  ctx.fillStyle = '#eaf4ff';
  ctx.fillText(name, 128, 33);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const old = model.label.material.map;
  model.label.material.map = tex;
  model.label.material.needsUpdate = true;
  if (old) old.dispose();
}

/**
 * @param {object} opts
 * @param {THREE.Scene} opts.scene
 * @param {(msg: object) => void} opts.onCast  remote spell fired
 * @param {(msg: object) => void} opts.onDamage incoming damage
 * @param {() => {x,y,z,yaw,anim,hp}} opts.getLocalPose
 * @param {(msg: object) => void} [opts.onEvent]  room / round / kill / error
 */
export function createMultiplayer({
  scene, getLocalPose, onCast, onDamage, onEvent = () => {},
}) {
  const remotes = new Map(); // id -> { model, buffer[], name, hp, alive }
  let socket = null;
  let state = {
    status: 'offline', // offline | connecting | lobby | fighting | over | error
    room: null,
    you: null,
    host: null,
    members: [],
    error: null,
    round: null,
    ping: null,
    serverUrl: null,
  };
  let accum = 0;
  let clock = 0;
  let lastPingAt = 0;
  let lastFrameAt = 0;

  const ROOM_TINTS = [0x6fb3ff, 0xff9b6f, 0x9be58a, 0xd79bff, 0xffe083, 0x8ce3dc];
  let tintCursor = 0;

  function setStatus(patch) {
    state = { ...state, ...patch };
    onEvent({ t: 'status', state });
  }

  function socketUrl() {
    /*
     * The room server serves the game *and* the socket on one port, so the
     * default is simply the page's own origin. This is what makes joining work
     * from a phone on the LAN without anyone typing an IP twice.
     *
     * Under `vite dev` the page is on :5173 and has no socket, so a dev server
     * URL is left to the caller to override explicitly.
     */
    const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
    const override = localStorage.getItem('mage-arena.net.url');
    if (override) return override.replace(/^http/, 'ws').replace(/\/$/, '') + '/ws';
    /*
     * Vite's dev server serves the game but not the socket, so under `npm run
     * dev` the page's own origin would connect to :5173 and sit in "connecting"
     * forever. The room server runs on 8787 in that setup, so development falls
     * back to it explicitly. A production build is served *by* the room server,
     * where the same origin is correct.
     */
    if (location.port === '5173') return `${proto}//${location.hostname}:8787/ws`;
    return `${proto}//${location.host}/ws`;

  }

  /*
   * How to get back in after a drop, and whether we should be trying at all.
   *
   * `intent` records *why* the socket is open: the player asked to be in the
   * arena, by name. That is enough to rebuild the connection without the player
   * doing anything, which matters because the most common failure is not a crash
   * — it is a phone locking its screen for ten seconds, or a Wi-Fi handover, and
   * "reconnect by hand" is not something anyone works out mid-duel.
   *
   * `retry` is the pending reconnect timer; `manualClose` distinguishes a
   * deliberate disconnect from a dropped one. A socket closed by the player must
   * stay closed.
   */
  let intent = null;
  let retry = null;
  let retryAttempt = 0;
  let manualClose = false;

  function scheduleReconnect() {
    if (retry || !intent) return;
    // Backoff capped at 5 s: fast enough that a screen-unlock resumes at once,
    // slow enough that a server that is genuinely down is not hammered.
    const delay = Math.min(5000, 400 * 2 ** retryAttempt);
    retryAttempt += 1;
    retry = setTimeout(() => {
      retry = null;
      if (!intent) return;
      connect();
    }, delay);
  }

  function connect() {
    if (socket && (socket.readyState === 0 || socket.readyState === 1)) return;
    const url = socketUrl();
    setStatus({ status: 'connecting', error: null, serverUrl: url });
    let ws;
    try {
      ws = new WebSocket(url);
    } catch (err) {
      setStatus({ status: 'error', error: `Cannot open a socket: ${err.message}` });
      scheduleReconnect();
      return;
    }
    socket = ws;
    manualClose = false;

    ws.onopen = () => {
      retryAttempt = 0;
      setStatus({ status: 'lobby' });
      /*
       * Re-announce ourselves the moment the socket is back.
       *
       * The server has no memory of us: a new socket is a new player, and the
       * old record was dropped when the previous socket closed. Replaying the
       * last intent puts us straight back in the same arena under the same
       * name, which — because the arena is a single public room — means back
       * with the people we were mid-duel with.
       */
      if (intent) {
        send({ t: intent.type, name: sanitizeName(intent.name), room: intent.room });
      }
    };
    ws.onerror = () => {
      setStatus({
        status: 'error',
        error:
          'No room server answered. Run `npm run server` and open the game from the address it prints.',
      });
    };
    ws.onclose = () => {
      socket = null;
      clearRemotes();
      if (state.status !== 'error') setStatus({ status: 'offline', room: null });
      if (!manualClose) scheduleReconnect();
    };
    ws.onmessage = (ev) => {
      let msg;
      try {
        msg = JSON.parse(ev.data);
      } catch {
        return;
      }
      handle(msg);
    };
  }


  function disconnect() {
    /*
     * Leaving is deliberate: forget the intent and cancel any pending retry, or
     * the reconnect timer will drag the player back into the arena they just
     * walked out of.
     */
    intent = null;
    manualClose = true;
    if (retry) {
      clearTimeout(retry);
      retry = null;
    }
    if (!socket) return;
    try {
      send({ t: MSG.LEAVE });
      socket.close();
    } catch {
      /* already gone */
    }
    socket = null;
    clearRemotes();
    setStatus({ status: 'offline', room: null, members: [], you: null, round: null });
  }

  function send(obj) {
    if (!socket || socket.readyState !== 1) return false;
    socket.send(JSON.stringify(obj));
    return true;
  }

  function clearRemotes() {
    for (const [, r] of remotes) {
      scene.remove(r.model.group);
      r.model.char?.dispose?.();
    }
    remotes.clear();
  }

  function handle(msg) {
    switch (msg.t) {
      case MSG.WELCOME:
        if (msg.version !== PROTOCOL_VERSION) {
          setStatus({
            status: 'error',
            error: 'This room server is a different version. Restart it from this build.',
          });
          return;
        }
        setStatus({ you: msg.you || state.you, room: msg.room || state.room });
        break;

      case MSG.ROOM: {
        setStatus({
          room: msg.id,
          host: msg.host,
          you: msg.you || state.you,
          members: msg.members || [],
          status: state.round && state.round.phase === 'fight' ? 'fighting' : 'lobby',
        });
        syncRemotes(msg.members || []);
        break;
      }

      case MSG.SNAPSHOT:
        applySnapshot(msg);
        break;

      case MSG.ROUND:
        setStatus({
          round: msg,
          status:
            msg.phase === 'fight'
              ? 'fighting'
              : msg.phase === 'over'
                ? 'over'
                : msg.phase === 'prep'
                  ? 'prep'
                  : 'lobby',
        });
        if (msg.phase === 'fight') {
          for (const [, r] of remotes) {
            r.hp = STARTING_HP;
            r.alive = true;
            r.model.group.rotation.z = 0;
          }
        }
        onEvent({ t: 'round', msg });
        break;

      case MSG.DAMAGE:
        onDamage(msg);
        onEvent({ t: 'damage', msg });
        break;

      case MSG.KILL:
        onEvent({ t: 'kill', msg });
        break;

      case MSG.PEER_LEFT:
        onEvent({ t: 'peerleft', msg });
        break;

      case MSG.ERROR:
        setStatus({ error: msg.message || 'Something went wrong.' });
        onEvent({ t: 'error', msg });
        break;

      case MSG.MESSAGE:
        // Chat and system notices both arrive here; the shell decides how to
        // draw them, because only the shell knows about scrollback and fade.
        onEvent({ t: 'message', msg });
        break;

      case MSG.KICKED:
        /*
         * A kick is a deliberate act by another player, and it deserves to say
         * so. Letting the socket just close produced "connection lost", which
         * reads as a network fault and sends people looking for a problem that
         * does not exist.
         */
        setStatus({ status: 'idle', room: null, error: msg.reason || 'You were removed.' });
        onEvent({ t: 'kicked', msg });
        break;

      case MSG.PONG:
        if (typeof msg.at === 'number') {
          setStatus({ ping: Math.max(0, Math.round(performance.now() - msg.at)) });
        }
        break;

      default:
        break;
    }
  }

  /** Create or remove remote models to match the room's member list. */
  function syncRemotes(members) {
    const seen = new Set();
    for (const m of members) {
      if (m.id === state.you) continue;
      seen.add(m.id);
      if (remotes.has(m.id)) {
        const r = remotes.get(m.id);
        if (r.name !== m.name) {
          r.name = m.name;
          paintLabel(r.model, m.name);
        }
        r.hp = m.hp;
        r.alive = m.alive;
        continue;
      }
      const tint = ROOM_TINTS[tintCursor++ % ROOM_TINTS.length];
      const model = createRemoteModel(tint);
      paintLabel(model, m.name);
      model.group.position.set(0, 0, 0);
      scene.add(model.group);
      remotes.set(m.id, { model, name: m.name, hp: m.hp, alive: m.alive, buffer: [] });
    }
    // Anyone who left.
    for (const [id, r] of remotes) {
      if (seen.has(id)) continue;
      scene.remove(r.model.group);
      remotes.delete(id);
    }
  }

  /**
   * Positions arrive at 15 Hz. Storing the last few and drawing a fixed delay in
   * the past turns a stuttering remote mage into one that glides, at the cost of
   * showing them 90 ms late — the standard trade, and invisible in play.
   */
  function applySnapshot(msg) {
    const serverNow = typeof msg.serverTime === 'number' ? msg.serverTime : Date.now() / 1000;
    for (const [id, p] of Object.entries(msg.players || {})) {
      const r = remotes.get(id);
      if (!r) continue;
      r.buffer.push({ at: serverNow, x: p.x, y: p.y, z: p.z, yaw: p.yaw, anim: p.anim });
      // Keep about half a second of history and no more.
      while (r.buffer.length > 10) r.buffer.shift();
      r.hp = p.hp;
      r.alive = p.alive;
      if (p.name && p.name !== r.name) {
        r.name = p.name;
        paintLabel(r.model, r.name);
      }
    }
    clock = serverNow;
  }

  /** Pick the two samples straddling (now - delay) and lerp between them. */
  function sampleBuffer(r, at) {
    const buf = r.buffer;
    if (!buf.length) return null;
    if (buf.length === 1) return buf[0];
    let a = buf[0];
    let b = buf[buf.length - 1];
    for (let i = 0; i < buf.length - 1; i++) {
      if (buf[i].at <= at && buf[i + 1].at >= at) {
        a = buf[i];
        b = buf[i + 1];
        break;
      }
      a = buf[i];
      b = buf[i + 1];
    }
    const span = b.at - a.at;
    const k = span > 1e-6 ? Math.min(1, Math.max(0, (at - a.at) / span)) : 0;
    return {
      x: a.x + (b.x - a.x) * k,
      y: a.y + (b.y - a.y) * k,
      z: a.z + (b.z - a.z) * k,
      // Shortest-way rotation, so a mage turning past ±PI does not spin.
      yaw: lerpAngle(a.yaw, b.yaw, k),
      anim: b.anim,
    };
  }

  function lerpAngle(a, b, k) {
    let d = (b - a) % (Math.PI * 2);
    if (d > Math.PI) d -= Math.PI * 2;
    if (d < -Math.PI) d += Math.PI * 2;
    return a + d * k;
  }

  /**
   * Per-frame work: stream our own pose, and animate everyone else.
   *
   * @param {number} dt seconds
   * @param {number} elapsed seconds, for idle bobbing
   */
  function update(dt, elapsed) {
    const nowSec = performance.now() / 1000;
    lastFrameAt = nowSec;

    // ---- outgoing pose
    if (state.room && state.status === 'fighting') {
      accum += dt;
      if (accum >= STATE_INTERVAL) {
        accum = 0;
        const pose = getLocalPose();
        if (pose) {
          send({
            t: MSG.STATE,
            x: +pose.x.toFixed(2),
            y: +pose.y.toFixed(2),
            z: +pose.z.toFixed(2),
            yaw: +pose.yaw.toFixed(3),
            anim: pose.anim || 'idle',
            hp: Math.round(pose.hp ?? STARTING_HP),
          });
        }
      }
      // Keep the round-trip number roughly current.
      if (nowSec - lastPingAt > 1.5) {
        lastPingAt = nowSec;
        send({ t: MSG.PING, at: performance.now() });
      }
    }

    // ---- remote mages
    const drawAt = clock - INTERP_DELAY;
    for (const [, r] of remotes) {
      const sample = sampleBuffer(r, drawAt);
      const g = r.model.group;
      if (!sample) {
        // No sample yet: park them out of sight rather than at the origin,
        // where they would stand in the middle of every shot.
        g.position.set(0, -50, 0);
        continue;
      }
      g.position.set(sample.x, groundHeight(sample.x, sample.z), sample.z);
      g.rotation.y = sample.yaw;

      const dead = !r.alive || sample.anim === 'dead';
      // A dead mage slumps rather than vanishing, so the kill reads.
      const targetTilt = dead ? 1.35 : 0;
      g.rotation.z += (targetTilt - g.rotation.z) * Math.min(1, dt * 7);

      // Walk cycle on the remote body, driven by how fast they are moving.
      const speed = Math.hypot(
        sample.x - (r.lastX ?? sample.x),
        sample.z - (r.lastZ ?? sample.z),
      ) / Math.max(1e-4, dt);
      r.lastX = sample.x;
      r.lastZ = sample.z;
      const swing = Math.min(1, speed / 6);
      const phase = elapsed * 7.6;
      const arms = r.model.char?.arms;
      if (arms) {
        arms.left.group.rotation.x = Math.sin(phase) * 0.55 * swing;
        arms.right.group.rotation.x = -Math.sin(phase) * 0.55 * swing;
      }
      r.model.char?.updateAura?.(elapsed);
      r.model.ring.visible = !dead;
      r.model.ring.material.opacity = 0.4 + Math.sin(elapsed * 2.4) * 0.12;
    }
  }

  // ---- outgoing intents ------------------------------------------------

  /** Ask the room for a duel. */
  function host(name) {
    intent = { type: MSG.CREATE, name };
    connect();
    const announce = () => send({ t: MSG.CREATE, name: sanitizeName(name) });
    if (socket && socket.readyState === 1) announce();
    else if (socket) socket.addEventListener('open', announce, { once: true });
  }

  /**
   * Enter the single public arena.
   *
   * No code and no host: the server owns the room and always has it open, so the
   * client only has to say who it is. This is what the title screen's Enter
   * button calls.
   */
  function enterPublic(name) {
    intent = { type: MSG.PUBLIC, name };
    connect();
    const announce = () => send({ t: MSG.PUBLIC, name: sanitizeName(name) });
    if (socket && socket.readyState === 1) announce();
    else if (socket) socket.addEventListener('open', announce, { once: true });
  }

  /** Join by code. */
  function join(code, name) {
    intent = { type: MSG.JOIN, name, room: String(code).toUpperCase() };
    connect();
    const announce = () => send({ t: MSG.JOIN, room: String(code).toUpperCase(), name: sanitizeName(name) });
    if (socket && socket.readyState === 1) announce();
    else if (socket) socket.addEventListener('open', announce, { once: true });
  }

  function ready() {
    send({ t: MSG.READY });
  }

  /** Tell the room we cast something, so the other client can draw it. */
  function sendCast(payload) {
    if (!state.room) return;
    send({
      t: MSG.CAST,
      element: payload.element,
      title: payload.title,
      kind: payload.kind,
      power: payload.power,
      damage: payload.damage,
      spellId: payload.spellId || null,
      x: +payload.origin.x.toFixed(2),
      y: +payload.origin.y.toFixed(2),
      z: +payload.origin.z.toFixed(2),
      dx: +payload.direction.x.toFixed(3),
      dy: +payload.direction.y.toFixed(3),
      dz: +payload.direction.z.toFixed(3),
    });
  }

  /**
   * Send a chat line, or an admin command.
   *
   * One channel for both: the server decides whether a leading "/" is a command
   * or just text, so the client never has to know the command list and cannot
   * accidentally invoke one locally without the room seeing it.
   */
  function sendChat(text) {
    if (!state.room) return false;
    const clean = String(text || '').trim().slice(0, 200);
    if (!clean) return false;
    send({ t: MSG.CHAT, text: clean });
    return true;
  }

  /** Claim a hit. The server decides whether it counts. */
  function sendHit(targetId, amount, element) {
    if (!state.room || !targetId) return;
    send({ t: MSG.HIT, target: targetId, amount, element });
  }

  function remotesList() {
    return [...remotes.entries()].map(([id, r]) => ({
      id,
      name: r.name,
      hp: r.hp,
      alive: r.alive,
      position: r.model.group.position,
    }));
  }

  return {
    connect,
    disconnect,
    host,
    join,
    enterPublic,
    ready,
    update,
    sendCast,
    sendChat,
    sendHit,
    remotes: remotesList,
    setServerUrl(url) {
      if (url) localStorage.setItem('mage-arena.net.url', url);
      else localStorage.removeItem('mage-arena.net.url');
    },
    getServerUrl: () => localStorage.getItem('mage-arena.net.url') || '',
    getState: () => state,
  };
}
