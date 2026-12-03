# Mage Arena — Multiplayer & Render Settings

Two mages, one arena, a real duel. This is a **LAN** mode: one machine runs the
room server, everyone else opens the URL it prints.

---

## 1. Start a duel

### On the machine that will host

```bash
npm install          # first time only
npm run server:build # build the game, then serve it with rooms
```

You will see:

```
  MAGE ARENA rooms on http://localhost:8787
  On your network, share http://<your-lan-ip>:8787
```

Open **`http://localhost:8787`** in a browser. Do not use the Vite dev server
(`:5173`) for multiplayer — that address has no socket.

### On the second machine

Open the **same LAN address**, e.g. `http://192.168.1.42:8787`.

Both players:

1. Press **Enter the arena**.
2. Press **Esc** → **Multiplayer · duel**.
3. Type a name and press **Host a duel** (player one) or paste the five-character
   room code and press **Join** (player two).
4. Press **Ready** on both. The round begins.

The duel opens with both mages on opposite sides of the arena, facing each other,
at full health.

### Rounds

- 180 seconds, then the round is a **draw**.
- In a two-player duel a death ends the round; the winner is announced.
- Six seconds later the room returns to the lobby for a rematch.
- Respawns apply in rooms of three or more, so the eliminated do not sit out.

---

## 2. How it works

The server is the **referee**. It owns health.

```
 client A                  room server                  client B
   │  position (15/s) ─────────▶ │                             │
   │                             │ ──── snapshot (15/s) ──────▶ │
   │                             │                             │
   │  cast ────────────────────▶ │ ──────── cast ────────────▶ │
   │  hit claim ───────────────▶ │  (validates cooldown)       │
   │                             │ ──── damage (authoritative)▶│
```

- **Positions are relayed, not simulated.** Each client sends its own pose at
  15 Hz; the server re-broadcasts everyone else's. Remote mages are drawn
  **90 ms in the past**, interpolated between the last two snapshots, so a
  jittery connection glides instead of stuttering.
- **A cast is a hint.** It is relayed the instant you fire, so the other screen
  shows the spell with no round-trip delay. It does not decide anything.
- **A hit is a claim.** The server checks it against its own clock (one claim per
  cast, at most one every 0.35 s from the same attacker) and applies the damage
  itself. No client ever decides that it won.
- **Teleports are refused.** A client that moves faster than 60 units/second in
  one frame is ignored rather than clamped, so a lag spike pauses a player
  instead of rubber-banding them.

### Message types

All of them live in `src/net/protocol.js`, shared by the browser and the server,
so the two cannot disagree about a field name.

| Client → server | Purpose |
|---|---|
| `create` / `join` / `leave` | room membership |
| `state` | position, facing, animation, at 15 Hz |
| `cast` | "I fired this, draw it" |
| `hit` | "my spell reached player X for N" |
| `ready` | lobby handshake |
| `ping` | round-trip sample |

| Server → client | Purpose |
|---|---|
| `welcome` | your id, protocol version |
| `room` | members, host, slots |
| `snapshot` | everyone's pose, at 15 Hz |
| `round` | fight / over / lobby |
| `damage` | authoritative damage **to you** |
| `kill` | who felled whom |
| `error` / `peerleft` | connection state |

### Rules the server enforces

- Names are sanitised: control characters and `<>{}[]|\` stripped, 16 characters.
- Positions are clamped to ±120 and to a sane height.
- Unknown animation names are replaced with `idle` before they reach a renderer.
- Room codes exclude `I`, `O`, `0` and `1` so nobody misreads one aloud.
- A room exists while it has members; the host leaving hands it on rather than
  closing it.

---

## 3. Render settings

These are the actual values the game uses, and where to change them.

### Renderer (constructed in `src/main.js`)

| Setting | Value | Why |
|---|---|---|
| `antialias` | `true` | Thin geometry — crescent blades, the stone circle — crawls badly without it |
| `powerPreference` | `high-performance` | Requests the discrete GPU on hybrid laptops |
| `toneMapping` | `ACESFilmicToneMapping` | Keeps the bright sky and additive spell light from clipping to white |
| `toneMappingExposure` | `1.05` | Slightly hot so the additively-blended magic still reads in daylight |
| `outputColorSpace` | `SRGBColorSpace` | Correct colour, not washed out |
| `shadowMap` type | `PCFShadowMap` | Soft enough to look like sun, cheap enough for a phone |
| `shadowMap.enabled` | per quality preset | See below |

### Quality presets (`src/settings.js`)

Three presets, chosen in **Settings → Graphics** on the title page or from the
pause menu. The same values drive both surfaces.

| Preset | `pixelRatio` cap | Shadows | Antialias | Note |
|---|---|---|---|---|
| High | 2 | on | on | Full detail |
| Balanced | 1.25 | on | on | Sharper frames |
| Performance | 1 | **off** | off | Smoothest |

`pixelRatio` is always `min(devicePixelRatio, cap)`, so a 3× phone screen is not
asked to render at 3×.

Changing quality recompiles every material (needed when toggling shadows) and
resizes the renderer in the same call — see `applyQuality()` in `src/main.js`.

### In the browser

- **Resolution** — the canvas fills the window; `renderer.setSize` is called on
  resize.
- **FOV** — `70°` base, kicked `+7°` while sprinting, eased with
  `camera.fov += (target - fov) * min(1, dt * 6)`.
- **Eye height** — `1.68` units.
- **Pitch limit** — `±(π/2 − 0.04)`.
- **Mouse sensitivity** — `0.0021` rad/px default, adjustable `0.0004`–`0.008`,
  persisted to `localStorage` under `mage-arena.settings.v1`.

### Duel-specific rendering

- Remote mages reuse the local character model, tinted per player from a
  six-colour palette, with a pulsing ground ring so a person is not mistaken for
  a straw dummy.
- Name plates are **canvas textures on a sprite**, painted once per name change —
  no DOM work per frame.
- Remote poses are interpolated server-side timestamps, so the drawn position is
  consistent for both players.
- The duel strip is a single DOM element updated once per frame; it is hidden
  entirely outside a room, so single-player cost is zero.

### Performance notes

- A full duel runs two full character rigs, two spell systems and one arena. On
  integrated graphics, use **Balanced**.
- The room server also serves the static build; there is no second port to open.
- If frames are very low, network messages are still sent on the state clock
  (15 Hz), because that timer is driven by `dt`, not by wall-clock time — a slow
  client sends fewer, not stale, updates.

---

## 4. Troubleshooting

| Symptom | Cause |
|---|---|
| "No room server answered" | Opened the game on `:5173` (dev server) instead of `:8787` |
| "That is not a room code" | Codes are 5 characters, no `I O 0 1` |
| "That duel has already begun" | You can only join between rounds |
| Both mages in the same place | Should not happen; slots are assigned by the server |
| Ping over 1000 ms | Usually a starved browser tab, not the network — check the frame rate |

### Changing the port

```bash
PORT=9000 npm run server
```

### Pointing the client at another server

The client uses the page's own host by default, which is why opening the LAN URL
just works. To override:

```js
localStorage.setItem('mage-arena.net.url', 'http://192.168.1.42:8787');
```

Set it back with `localStorage.removeItem('mage-arena.net.url')`.

---

## 5. What is not here

- No accounts, no persistence, no matchmaking — rooms are ephemeral.
- No cross-internet play: WebSockets over the open internet would need a host
  with a public address and TLS.
- No client-side prediction: a 90 ms interpolation delay is the entire latency
  budget for a LAN duel.
