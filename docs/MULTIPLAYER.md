# Mage Arena — Multiplayer & Render Settings

One shared arena, anyone can enter, the fight never ends. This is a **LAN**
mode: one machine runs the room server, everyone else opens the URL it prints
and walks into the same field.

---

## 1. Enter the arena

### On the machine that will host

```bash
npm install          # first time only
npm run server:build # build the game, then serve it with the arena
```

You will see:

```
  MAGE ARENA — one shared arena on http://localhost:8787
  On your network, share http://<your-lan-ip>:8787
```

Open **`http://localhost:8787`** in a browser. Do not use the Vite dev server
(`:5173`) for multiplayer — that address has no socket.

### On every other machine

Open the **same LAN address**, e.g. `http://192.168.1.42:8787`.

Then, as any player:

1. Press **Enter the arena** on the title screen.
2. That is it.

You are in the same field as everyone else who is connected. There is no room
code to read out or ready-up: the arena is one always-open place. Once at least
two mages join, a ten-second preparation countdown begins a round. (If you started in the
training yard instead, **Esc → Multiplayer · arena → Enter the arena** puts you
in the same shared field.)

### How the arena works

- **Free-for-all.** Each round starts with ten seconds of preparation. The last
  surviving mage wins; after a short intermission the next round starts.
- **Honor.** A confirmed elimination earns 2 Honor and a round win earns 10,
  including a win when the last opponent leaves. The main menu shows the global
  top 10; hold Tab in the arena for room standings and the Honor leaderboard. First place is **Magia Vender**; alphabetical
  case-insensitive name order breaks ties. Practice does not earn Honor.
- **Up to 8 mages** share the field. The server assigns distinct spawn slots.
- **Persistence.** Honor is written to `data/honor.json` by default. Set
  `HONOR_FILE` to a writable path on a durable volume in production. Render free
  instances have ephemeral filesystems: their files can be lost on replacement.
  The file is for one server instance, not shared multi-instance storage.
- **Trust.** Accounts are name-based without authentication, and combat uses
  client-reported hit claims. Honor rankings are not protected against
  impersonation or cheating; they are suitable for a friendly shared server.

---

## 2. How it works

The server is the **referee**. It owns health.

```
 client A                  room server                  client B
   │  position (15/s) ─────────▶ │                             │
   │                             │ ──── snapshot (15/s) ──────▶ │
   │                             │                             │
   │  cast ────────────────────▶ │ ──────── cast ────────────▶ │
   │  (projectile touches B's                          │
   │   body on A's screen)                             │
   │  hit claim ───────────────▶ │  (validates rate limit)    │
   │                             │ ──── damage (authoritative)▶│
```

- **Damage happens on contact, and only on contact.** A spell hurts another
  player exactly when its projectile *physically touches their body* — a swept
  capsule test against an interpolated position, run every frame, so a fast
  bolt cannot step through a mage between frames. There is no crosshair
  claiming, no "my spell is on them" bookkeeping: if the projectile never
  reached a body, no damage is ever computed.
- **The shooter's client files the claim.** Each client simulates the bolts it
  sees; when one of *its own* bolts touches a body, it tells the server
  "my spell hit player X for N". The server re-checks the claim (rate limit,
  aliveness, damage clamp) and applies the damage itself. No client ever
  decides that it won.
- **Positions are relayed, not simulated.** Each client sends its own pose at
  15 Hz; the server re-broadcasts everyone else's. Remote mages are drawn
  **90 ms in the past**, interpolated between the last two snapshots, so a
  jittery connection glides instead of stuttering.
- **A cast is a hint.** It is relayed the instant you fire, so the other screens
  show the spell with no round-trip delay. It does not decide anything.
- **Teleports are refused.** A client that moves faster than 60 units/second in
  one frame is ignored rather than clamped, so a lag spike pauses a player
  instead of rubber-banding them.

### Message types

All of them live in `src/net/protocol.js`, shared by the browser and the server,
so the two cannot disagree about a field name.

| Client → server | Purpose |
|---|---|
| `public` | "put me in the one open arena" |
| `leave` | leave the arena (the arena itself stays) |
| `state` | position, facing, animation, at 15 Hz |
| `cast` | "I fired this, draw it" |
| `hit` | "my projectile touched player X" |
| `ping` | round-trip sample |

| Server → client | Purpose |
|---|---|
| `welcome` | your id, protocol version |
| `room` | members, host, slots, who is down |
| `snapshot` | everyone's pose, at 15 Hz |
| `damage` | authoritative damage **to you** |
| `kill` | who felled whom (and the 40 fragments it paid) |
| `error` / `peerleft` | connection state |

### Rules the server enforces

- Names are sanitised: control characters and `<>{}[]|\` stripped, 24 characters.
- Positions are clamped to ±120 and to a sane height.
- Unknown animation names are replaced with `idle` before they reach a renderer.
- Hit claims are rate-limited to one every 0.35 s per attacker, refused against
  the dead or yourself, and clamped to 1–400 damage.
- The arena exists forever; the host leaving hands the `host` tag on rather
  than closing anything.

---

## 3. Render settings

These are the actual values the game uses, and where to change them.

### Renderer (constructed in `src/main.js`)

| Setting | Value | Why |
|---|---|---|
| `antialias` | `true` | Thin geometry — crescent blades, robe trim — crawls badly without it |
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
- **FOV** — configurable base (74° by default), eased with
  `camera.fov += (target - fov) * min(1, dt * 6)`. There is no built-in sprint.
- **Eye height** — `1.68` units.
- **Pitch limit** — `±(π/2 − 0.04)`.
- **Mouse sensitivity** — `0.0021` rad/px default, adjustable `0.0004`–`0.008`,
  persisted to `localStorage` under `mage-arena.settings.v1`.

### Arena rendering

- Remote mages reuse the local character model at **full body scale** — a real
  person's height, not the first-person 0.62 correction — tinted per player from
  a six-colour palette, with a pulsing ground ring so a person is not mistaken
  for a straw dummy.
- **Hitboxes match the models:** a 0.5 m-radius, 1.75 m-tall capsule per mage,
  swept against every projectile path. What you see is what a bolt hits.
- Name plates are **canvas textures on a sprite**, painted once per name change —
  no DOM work per frame.
- Remote poses are interpolated server-side timestamps, so the drawn position is
  consistent for every client.
- The arena strip (standing count, session clock, ping) is a single DOM element
  updated once per frame; it is hidden entirely outside the arena, so
  single-player cost is zero.

### Performance notes

- A full arena runs up to eight character rigs, eight spell systems and one
  open field. On integrated graphics, use **Balanced**.
- The room server also serves the static build; there is no second port to open.
- If frames are very low, network messages are still sent on the state clock
  (15 Hz), because that timer is driven by `dt`, not by wall-clock time — a slow
  client sends fewer, not stale, updates.

---

## 4. Troubleshooting

| Symptom | Cause |
|---|---|
| "No room server answered" | Opened the game on `:5173` (dev server) instead of `:8787` |
| "The arena is full (8 mages)" | The shared field has its guest limit; wait for a slot |
| Two mages in the same place | Should not happen; slots are assigned by the server |
| Ping over 1000 ms | Usually a starved browser tab, not the network — check the frame rate |
| Spells pass through people | The client must be on protocol v2 — hard-reload (the server serves the fresh build) |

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

- No accounts, no persistence, no matchmaking — the arena is simply always on.
- No rounds, no timers, no winner screen: it is a place people fight in, not a
  match.
- No cross-internet play: WebSockets over the open internet would need a host
  with a public address and TLS.
- No client-side prediction: a 90 ms interpolation delay is the entire latency
  budget for a LAN arena.