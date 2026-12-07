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
import { EYE_HEIGHT } from '../player.js';
import { ELEMENT_INFO } from '../magic.js';
import { createCircleScan, CIRCLE_SCAN_DURATION } from '../circle-scan.js';
import {
  MSG, PROTOCOL_VERSION, STATE_HZ, STARTING_HP, sanitizeName,
} from './protocol.js';

const STATE_INTERVAL = 1 / STATE_HZ;

/** How far into the past a remote mage is drawn, to hide network jitter. */
const INTERP_DELAY = 0.09;

/** Pose y is eye height; render and hit-test the remote body at its feet. */
export function remoteFeetY(x, y, z) {
  const ground = Math.max(0, groundHeight(x, z));
  return Number.isFinite(y) ? Math.max(ground, y - EYE_HEIGHT) : ground;
}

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
   * The name plate sits just above the head of a *full-size* body.
   *
   * The model is ~1.75 m tall (head top at HEAD_Y 1.585 + the skull), so the
   * plate belongs at ~2.1 m. It used to be `2.25 / 0.62` — a leftover of the
   * 0.62-scale doll arithmetic that hung the name nearly two metres over the
   * mage's head, reading as a floating badge rather than a name.
   */
  label.scale.set(2.6, 0.65, 1);
  label.position.y = 2.1;
  group.add(label);

  // A readable guard and a compact health bar make combat decisions visible.
  const guard = new THREE.Mesh(new THREE.RingGeometry(.48, .56, 32),
    new THREE.MeshBasicMaterial({ color: 0x8ed8ff, transparent: true, opacity: .7,
      side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }));
  guard.position.set(0, 1.05, .65); guard.visible = false; group.add(guard);
  const hitGlow = new THREE.Mesh(new THREE.RingGeometry(.34, .48, 24),
    new THREE.MeshBasicMaterial({ color: 0xffe5ac, transparent: true, opacity: 0,
      side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }));
  hitGlow.position.set(0, 1.05, .18); group.add(hitGlow);
  const healthBack = new THREE.Sprite(new THREE.SpriteMaterial({ color: 0x1b1521, depthWrite: false }));
  healthBack.position.y = 1.98; healthBack.scale.set(.86, .085, 1); healthBack.renderOrder = 2; group.add(healthBack);
  const healthFill = new THREE.Sprite(new THREE.SpriteMaterial({ color: 0x83d9b2, depthWrite: false }));
  healthFill.position.y = 1.98; healthFill.scale.set(.82, .05, 1); healthFill.renderOrder = 3; group.add(healthFill);
  healthBack.visible = healthFill.visible = false;

  // World-space sigils in front of the remote model. The main and two side
  // glyphs are independent of the first-person camera-attached circle.
  const sigils = new THREE.Group();
  sigils.position.y = EYE_HEIGHT;
  const glyphs = [0, -1, 1].map((side) => {
    const glyph = new THREE.Group();
    glyph.position.set(side * 0.85, -0.1, 1.35);
    for (const radius of [0.48, 0.36]) {
      const ringMesh = new THREE.Mesh(new THREE.RingGeometry(radius - 0.025, radius, 40),
        new THREE.MeshBasicMaterial({ color: 0xd8c8ff, transparent: true, opacity: 0.8,
          side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }));
      glyph.add(ringMesh);
    }
    const rune = new THREE.Mesh(new THREE.RingGeometry(0.22, 0.24, 3),
      new THREE.MeshBasicMaterial({ color: 0xd8c8ff, transparent: true, opacity: 0.75,
        side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }));
    glyph.add(rune);
    const scan = createCircleScan(glyph.children.map((part) => part.material), 0.48);
    scan.group.position.z = 0.005;
    glyph.add(scan.group);
    glyph.userData.scan = scan;
    glyph.userData.scanTime = 0;
    glyph.userData.scanningActive = false;
    if (side) glyph.scale.setScalar(0.65);
    sigils.add(glyph);
    return glyph;
  });
  sigils.visible = false;
  group.add(sigils);
  return { group, char, ring, label, tint, sigils, glyphs, guard, hitGlow, healthBack, healthFill };
}

/** Draw a name onto a sprite's canvas, once per name change. */
function paintLabel(model, name, title = null) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, 256, 64);
  ctx.font = '600 30px Inter, system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(6,10,18,0.55)';
  const w = title ? 248 : Math.min(248, ctx.measureText(name).width + 26);
  ctx.beginPath();
  ctx.roundRect?.(128 - w / 2, 12, w, 40, 10);
  if (!ctx.roundRect) ctx.rect(128 - w / 2, 12, w, 40);
  ctx.fill();
  ctx.fillStyle = '#eaf4ff';
  if (title) {
    ctx.font = '600 24px Inter, system-ui, sans-serif';
    ctx.fillText(name, 128, 24, 238);
    ctx.fillStyle = '#ffdb86';
    ctx.font = '700 17px Inter, system-ui, sans-serif';
    ctx.fillText(title, 128, 46, 238);
  } else ctx.fillText(name, 128, 33, 238);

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
  scene, getLocalPose, onCast, onDamage, onHealth = () => {}, onEvent = () => {},
}) {
  const remotes = new Map(); // id -> { model, buffer[], name, hp, alive }
  let socket = null;
  let state = {
    // "fighting" means connected to the arena; round.phase describes combat.
    status: 'offline',
    room: null,
    you: null,
    host: null,
    members: [],
    leaderboard: [],
    error: null,
    ping: null,
    serverUrl: null,
  };
  let accum = 0;
  let clock = 0;
  let lastPingAt = 0;
  let snapshotReceivedAt = 0;

  const ROOM_TINTS = [0x6fb3ff, 0xff9b6f, 0x9be58a, 0xd79bff, 0xffe083, 0x8ce3dc];
  let tintCursor = 0;

  function setStatus(patch) {
    state = { ...state, ...patch };
    onEvent({ t: 'status', state });
  }

  function socketUrl() {
    // Both production and Vite's WebSocket proxy use the page's origin.
    const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
    const override = localStorage.getItem('mage-arena.net.url');
    if (override) return override.replace(/^http/, 'ws').replace(/\/$/, '') + '/ws';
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
  let incompatible = false;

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
    incompatible = false;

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
      if (incompatible) return;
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
    setStatus({ status: 'offline', room: null, members: [], you: null });
  }

  function send(obj) {
    if (!socket || socket.readyState !== 1) return false;
    socket.send(JSON.stringify(obj));
    return true;
  }

  function disposeRemote(r) {
    scene.remove(r.model.group);
    const geometries = new Set(), materials = new Set();
    r.model.group.traverse((obj) => {
      if (obj.geometry) geometries.add(obj.geometry);
      if (obj.material) for (const mat of (Array.isArray(obj.material) ? obj.material : [obj.material])) materials.add(mat);
    });
    geometries.forEach((g) => g.dispose());
    materials.forEach((m) => { m.map?.dispose(); m.dispose(); });
  }
  function clearRemotes() {
    for (const r of remotes.values()) disposeRemote(r);
    remotes.clear();
  }

  function handle(msg) {
    switch (msg.t) {
      case MSG.WELCOME:
        if (msg.version !== PROTOCOL_VERSION) {
          // The server sends ROOM immediately after WELCOME; do not let that
          // queued frame clear the mismatch or start a duel on stale rules.
          incompatible = true;
          manualClose = true;
          intent = null;
          clearRemotes();
          setStatus({
            status: 'error', room: null, members: [],
            error: 'This room server is a different version. Restart it from this build.',
          });
          socket?.close();
          return;
        }
        setStatus({ you: msg.you || state.you, room: msg.room || state.room });
        break;

      case MSG.ROOM: {
        if (msg.round?.phase === 'prep' && (state.round?.number !== msg.round.number || state.round?.phase !== 'prep')) {
          for (const r of remotes.values()) r.buffer.length = 0;
        }
        setStatus({
          room: msg.id,
          host: msg.host,
          you: msg.you || state.you,
          members: msg.members || [],
          leaderboard: Array.isArray(msg.leaderboard) ? msg.leaderboard : [],
          round: msg.round || null,
          roundReceivedAt: performance.now() / 1000,
          status: msg.id ? 'fighting' : 'lobby',
        });
        syncRemotes(msg.members || []);
        break;
      }

      case MSG.SNAPSHOT:
        applySnapshot(msg);
        break;

      case MSG.CAST:
        // The server relays a cast only to other players. Without this dispatch
        // a received projectile never reached the renderer at all.
        if (msg.from && msg.from !== state.you && state.room) {
          remotes.get(msg.from)?.model.char.triggerCast();
          onCast?.(msg);
        }
        break;

      case MSG.IMPACT: {
        const remote = remotes.get(msg.target);
        if (remote) {
          remote.model.char.triggerHit();
          if (Number.isFinite(msg.hp)) remote.hp = msg.hp;
          remote.hitGlow = 1;
          remote.model.hitGlow.material.color.set(msg.blocked > 0 ? 0x8ed8ff : (ELEMENT_INFO[msg.element] || ELEMENT_INFO.arcane).color);
        }
        break;
      }

      case MSG.DAMAGE:
        onDamage(msg);
        onEvent({ t: 'damage', msg });
        break;

      case MSG.HIT_CONFIRMED:
        onEvent({ t: 'hit-confirmed', msg });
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
        if (r.name !== m.name || r.title !== m.title) {
          r.name = m.name;
          r.title = m.title || null;
          paintLabel(r.model, m.name, r.title);
        }
        r.hp = m.hp;
        r.alive = m.alive;
        continue;
      }
      const tint = ROOM_TINTS[tintCursor++ % ROOM_TINTS.length];
      const model = createRemoteModel(tint);
      paintLabel(model, m.name, m.title);
      model.group.position.set(0, 0, 0);
      scene.add(model.group);
      remotes.set(m.id, { model, name: m.name, title: m.title || null, hp: m.hp, alive: m.alive, buffer: [] });
    }
    // Anyone who left.
    for (const [id, r] of remotes) {
      if (seen.has(id)) continue;
      disposeRemote(r);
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
      if (id === state.you) {
        if (Number.isFinite(p.hp)) onHealth(p.hp);
        continue;
      }
      const r = remotes.get(id);
      if (!r) continue;
      r.buffer.push({ at: serverNow, x: p.x, y: p.y, z: p.z, yaw: p.yaw, pitch: p.pitch || 0, grounded: p.grounded !== false, guarding: p.guarding === true, anim: p.anim, castElement: p.castElement, castMain: p.castMain, castVolley: p.castVolley });
      // Keep about half a second of history and no more.
      while (r.buffer.length > 10) r.buffer.shift();
      r.hp = p.hp;
      r.alive = p.alive;
      if (p.name && p.name !== r.name) {
        r.name = p.name;
        paintLabel(r.model, r.name, r.title);
      }
    }
    clock = serverNow;
    snapshotReceivedAt = performance.now() / 1000;
  }

  /** Pick the two samples straddling (now - delay) and lerp between them. */
  function sampleBuffer(r, at) {
    const buf = r.buffer;
    if (!buf.length) return null;
    if (buf.length === 1) return { ...buf[0], vx: 0, vz: 0 };
    let a = buf[0];
    let b = buf[1];
    for (let i = 0; at > buf[0].at && i < buf.length - 1; i++) {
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
      pitch: a.pitch + (b.pitch - a.pitch) * k,
      vx: span > 1e-6 ? (b.x - a.x) / span : 0,
      vz: span > 1e-6 ? (b.z - a.z) / span : 0,
      grounded: b.grounded, guarding: b.guarding,
      anim: b.anim,
      castElement: b.castElement, castMain: b.castMain, castVolley: b.castVolley,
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
            pitch: +(pose.pitch || 0).toFixed(3),
            grounded: pose.grounded !== false,
            anim: pose.anim || 'idle',
            castElement: pose.castElement || null, castMain: pose.castMain === true, castVolley: pose.castVolley === true,
            hp: Math.round(pose.hp ?? STARTING_HP),
            // The Mana Overuse strain, declared while it runs: the server
            // takes 20% more damage off us for as long as this is true.
            overuse: pose.overuse === true,
            guarding: pose.guarding === true,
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
    // Advance the interpolation clock between snapshots instead of freezing it
    // at each 15 Hz arrival; cap extrapolation when the network stalls.
    const sinceSnapshot = Math.max(0, nowSec - snapshotReceivedAt);
    const drawAt = clock + Math.min(.12, sinceSnapshot) - INTERP_DELAY;
    for (const [, r] of remotes) {
      const sample = sampleBuffer(r, drawAt);
      const g = r.model.group;
      if (!sample) {
        // No sample yet: park them out of sight rather than at the origin,
        // where they would stand in the middle of every shot.
        g.position.set(0, -50, 0);
        continue;
      }
      g.position.set(sample.x, remoteFeetY(sample.x, sample.y, sample.z), sample.z);
      // The model faces +Z, while camera yaw zero looks toward -Z.
      g.rotation.y = sample.yaw + Math.PI;

      const dead = !r.alive || sample.anim === 'dead';
      // A dead mage slumps rather than vanishing, so the kill reads.
      const targetTilt = dead ? 1.35 : 0;
      g.rotation.z += (targetTilt - g.rotation.z) * Math.min(1, dt * 7);

      const vx = sinceSnapshot > .3 ? 0 : sample.vx || 0;
      const vz = sinceSnapshot > .3 ? 0 : sample.vz || 0;
      const speed = Math.hypot(vx, vz);
      const forward = speed > .05 ? (-Math.sin(sample.yaw) * vx - Math.cos(sample.yaw) * vz) / speed : 0;
      const strafe = speed > .05 ? (Math.cos(sample.yaw) * vx - Math.sin(sample.yaw) * vz) / speed : 0;
      r.model.char.animateMotion(dt, { speed: dead ? 0 : speed, forward, strafe,
        grounded: sample.grounded !== false, casting: !!sample.castMain, guarding: !!sample.guarding });
      r.model.guard.visible = !dead && !!sample.guarding;
      r.model.guard.rotation.z += dt * .9;
      r.hitGlow = Math.max(0, (r.hitGlow || 0) - dt * 4);
      r.model.hitGlow.material.opacity = r.hitGlow * .65;
      const health = Math.max(0, Math.min(1, (r.hp ?? STARTING_HP) / STARTING_HP));
      r.model.healthBack.visible = r.model.healthFill.visible = !dead && health < .999;
      r.model.healthFill.scale.x = .82 * health;
      r.model.healthFill.position.x = -.41 * (1 - health);
      r.model.healthFill.material.color.set(health < .3 ? 0xff826c : 0x83d9b2);
      r.model.char?.updateAura?.(elapsed);
      r.model.sigils.rotation.x = -(sample.pitch || 0);
      r.model.sigils.visible = !dead && !!sample.castElement;
      const color = (ELEMENT_INFO[sample.castElement] || ELEMENT_INFO.arcane).color;
      r.model.glyphs.forEach((glyph, index) => {
        const active = r.model.sigils.visible && (index === 0 ? sample.castMain === true : sample.castVolley === true);
        glyph.visible = active;
        if (!active) {
          glyph.userData.scanningActive = false;
          glyph.userData.scanTime = 0;
          glyph.userData.scanColor = null;
          glyph.userData.scan.set(0, 0, color);
          return;
        }
        if (!glyph.userData.scanningActive || glyph.userData.scanColor !== color) {
          glyph.rotation.z = 0;
          glyph.userData.scanTime = 0;
        }
        glyph.userData.scanningActive = true;
        glyph.userData.scanColor = color;
        glyph.userData.scanTime = Math.min(CIRCLE_SCAN_DURATION, glyph.userData.scanTime + dt);
        const progress = glyph.userData.scanTime / CIRCLE_SCAN_DURATION;
        glyph.userData.scan.set(progress, 1, color);
        if (progress >= 1) glyph.rotation.z += dt * (index === 1 ? -1.4 : 1.4);
        glyph.children.forEach((part) => { if (part.material) part.material.color.set(color); });
      });
      r.model.ring.visible = !dead;
      r.model.ring.material.opacity = 0.4 + Math.sin(elapsed * 2.4) * 0.12;
    }
  }

  // ---- outgoing intents ------------------------------------------------

  /**
   * Enter the one shared arena.
   *
   * There is nothing to host and nothing to join: the server owns a single
   * public room, always open, and every player in it is fighting in the same
   * place. The client only has to say who it is. This is what the title
   * screen's Enter button calls.
   */
  function enterPublic(name) {
    intent = { type: MSG.PUBLIC, name };
    connect();
    const announce = () => send({ t: MSG.PUBLIC, name: sanitizeName(name) });
    if (socket && socket.readyState === 1) announce();
    // onopen already replays intent, including on the first connection.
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
      homingTarget: payload.homing?.target?.id || null,
      homingTurn: payload.homing?.turn || null,
      speed: payload.speed || null,
      range: payload.range ?? null,
      abilityBolt: payload.abilityBolt === true,
      radiusScale: payload.radiusScale ?? 1,
      zoneElements: payload.zoneElements || null, zoneRank: payload.zoneRank || null,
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
  function sendHit(targetId, amount, element, direction) {
    if (!state.room || !targetId) return;
    const dx = Number(direction?.x);
    const dz = Number(direction?.z);
    const length = Math.hypot(dx, dz);
    const incoming = Number.isFinite(length) && length > 1e-6
      ? { dx: dx / length, dz: dz / length } : {};
    send({ t: MSG.HIT, target: targetId, amount, element, ...incoming });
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
    enterPublic,
    update,
    sendCast,
    sendChat,
    sendHit,
    remotes: remotesList,
    isRemoteAlive: (id) => remotes.get(id)?.alive === true,
    setServerUrl(url) {
      if (url) localStorage.setItem('mage-arena.net.url', url);
      else localStorage.removeItem('mage-arena.net.url');
    },
    getServerUrl: () => localStorage.getItem('mage-arena.net.url') || '',
    getState: () => state,
  };
}
