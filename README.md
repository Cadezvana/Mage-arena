# Mage Arena

A first-person spellcasting game where **your words are your weapon**. Press Shift
and start typing — a magic circle forms in front of you as you chant. Left-click
binds the chant; release Shift to cancel. Left-click again to fire it.

Bright blue skies, green grass, an ancient stone circle, and **six schools of
magic** — Fire, Water, Earth, Air, Light and Dark — wired together by a
191-node skill tree with fifteen elemental fusions and eight secret arts.

---

## Running it

```bash
npm install
npm run dev      # http://localhost:5173
```

Production build:

```bash
npm run build
npm run preview
```

## Playing

| Input | Action |
| --- | --- |
| **Press Shift** | Enter chanting immediately — the magic circle begins to form |
| **Type** | Compose your chant; the circle charges and changes element live |
| **Enter** | Start a new line (line endings are what can rhyme) |
| **Release Shift** | Cancel the chant and discard it |
| **Left click** | While chanting: bind the chant · otherwise: fire the held spell |
| **WASD / Space** | Move and jump |
| **Esc** | Pause menu (which opens the skill tree) |
| **Click** | Lock the mouse for looking around |

Straw training dummies ring the arena and take damage, so you can measure your chants.

### The HUD

The interface is styled as dark vellum rather than glass: warm ivory Cinzel
display type, hairline gold rules, square corners and no neon. Fonts are
bundled from npm (`@fontsource/*`) instead of loaded from a CDN — a blocked font
request silently degrades the whole UI to generic serifs, which is exactly what
made it look unfinished.

The chant composer is deliberately not a dialog. Pressing Shift opens a single
line of text with a hairline meter beneath it; there is no panel, no border and
no wall of bars. Power feedback is a single quiet row of readouts (words,
element, off-key, power) that only appears once you have typed something.

- **Health and mana** sit across the top of the screen. Health starts full and
  trickles back slowly when wounded; mana is spent by casting — a small chant
  costs little, a long aligned one costs a lot — and regenerates over time.
  A cast with too little mana fizzles with a warning.
- **The chant composer** is deliberately near-transparent and compact, so the
  circle and the world stay visible while you write.
- **The held spell** is a small chip in the bottom-right corner: name, word
  count, tier, damage and the power multiplier. It disappears while you chant
  and returns when the next spell is bound.

## How the magic works

Your chant is scored, not just matched. Power is the sum of four contributions:

| Component | What raises it |
| --- | --- |
| **Length** | More words. 20+ words approaches the cap. |
| **Aligned words** | Words belonging to the chant's element — the dominant factor. |
| **Rhyme** | Two or more line endings that rhyme. The biggest single multiplier. |
| **Other words** | Unrelated words still count, but only just. |

A few things worth knowing:

- **Element is chosen by weight.** Whichever school owns the most keyword weight
  wins. Ties are resolved in the order fire → water → earth → air → light → dark. An explicit
  invocation at the very end ("… I cast **tidal wave**") overrides the tally.
- **Words are tiered.** Core words (`flame`, `blaze`, `inferno`) weigh 1.0.
  Supporting words (`smoke`, `sun`, `ash`) weigh 0.5. Words from a *different*
  element actively count against you. Intensifiers (`ancient`, `mighty`,
  `eternal`) add a small bonus.
- **Rhymes are detected phonetically.** The scorer normalises digraphs and silent
  e's, then compares the final vowel sound plus trailing consonants. `fire` and
  `desire` rhyme; `stone` and `own` rhyme; `blaze` and `wave` are only assonance
  and score much lower. Repeating the exact same word is a deliberately weak rhyme.
- **A click commits.** Left-click while the composer is open binds the chant and
  holds it; left-click again fires it. Releasing Shift always cancels, so the
  composer is safe to experiment in. There are no named spells — the words
  themselves decide the element.

### Shift is a trigger, not a hold

Pressing Shift opens the composer **on the keystroke itself**, so you can type
without waiting for a transition. Because the physical key stays down while you
type, Shift is treated as a one-shot modifier: the opening keystroke is consumed
and the letters you type arrive normally rather than as capitals or symbols.

Letting go of Shift **cancels** whatever is in the composer. If the chant had
text in it you get a "Chant cancelled" toast; a quick tap with nothing typed is
a silent no-op. A chant that was already bound into a held spell survives the
release untouched.

### The skill tree

Open it with **Skill Tree** on the title page, or from the pause menu. It is the
progression spine of the game: 191 nodes across six schools, fifteen elemental
pairs and eight secrets that cannot be bought — only qualified for.

**Skill points** are earned by mastery, not by grinding levels. Casting a chant
awards XP to that school; each mastery level pays out 1–4 points. Levels 1–10
per school, and the higher tiers are gated on *both* points and mastery, so a
lucky point windfall cannot skip the climb.

Every school has four branches of four nodes plus two capstones:

| Tier | Cost | Mastery gate | Shape |
| --- | --- | --- | --- |
| Basic | 1 | 0 | the entry trick |
| Intermediate | 2 | 2 | the branch's identity |
| Advanced | 3 | 4 | the payoff |
| Master | 4 | 6 | the branch at full power |
| Ultimate | 5 | 8 | arena-warping |
| Transformation | 6 | 9 | a form you wear |

Prerequisites chain along each branch, and each capstone hangs off a branch
master, so specialising is a real decision rather than a shopping trip.

#### Elemental fusion

Every one of the fifteen unordered pairs owns a five-node hybrid cluster, and
each cluster climbs the same five-stage ladder:

1. **Basic Mastery** — both schools at mastery 3; the pair becomes visible.
2. **Compatibility** — mastery 5 *and* four nodes bound in each school; the
   first hybrid opens.
3. **Basic Fusion** — one hybrid bound; the rest of the cluster unlocks.
4. **Advanced Fusion** — an advanced hybrid bound; master and ultimate open.
5. **Hybrid Mastery** — the whole cluster bound at mastery 8.

Fusion clusters are where the interesting mechanics live: Steamfire vents,
Magma calderas, Plasma sheaths, Nature groves, perfect storms, sand-crystal
prisms, Hellfire pacts, abyssal trenches, twilight contracts. Light and Dark
each pair with all four primary elements.

Eight **secrets** sit above the pairs — triple-element arts like *Abyssal
Firestorm*, *Primordial Magma* and *Concordance of Six*. They are hidden until
their condition happens to come true, and they are the only way to hold three
or more schools at once in a single form.

#### Builds

Your current spread is classified live and shown on the HUD: **Pure**,
**Dual Adept**, **Triple-Threat**, **Multi-Elementalist**, **Twilight Adept**,
**Hybrid Weaver** or **Omnimage**. Passives from every bound node feed straight
into combat — damage, mana cost, cooldown, area, lifesteal, move speed — and the
next cast picks up a newly bound node immediately.

Progress saves to `localStorage`; there is a **Restore defaults** button in the
settings if you want a clean slate.

### Global Honor leaderboard

The main menu shows the global top 10 without joining a match. Hold **Tab**
in the online arena to see current round standings and the same Honor leaderboard. Server-confirmed eliminations award **2 Honor**, and each round
win awards **10 Honor** (including a win when the last opponent leaves). The
highest-ranked mage holds the title **Magia Vender**, displayed in the arena and
on the leaderboard; ties are broken by case-insensitive alphabetical name.
Offline practice and training do not earn Honor.

Honor belongs to the server, not browser storage. By default the server saves it
atomically to the ignored file `data/honor.json`; set `HONOR_FILE` to a path on a
persistent volume for hosted deployments. Render's free instance has an ephemeral
filesystem, so its leaderboard will reset when the instance is replaced unless a
persistent storage service or volume is configured. One shared server must own
the file; it is not a distributed database. Names are not authenticated and hit
claims come from clients, so Honor is not secure against impersonation or cheating.

### Settings

The title page carries real, live settings rather than a static menu: mouse
sensitivity, master volume, a three-step graphics quality (which drives pixel
ratio and shadow-casting), and inverted look. Everything applies instantly and
persists across reloads.

### The wand

A mage's hand reaches in from outside the bottom-right of the frame, gripping a
small wooden wand — palm, curled fingers, thumb across the grip, a sleeved
forearm trailing off-screen. The hand and wand breathe while idle, bob as you
walk, and lift toward the crosshair while you chant.

The player also has a body: a robed mage built from a tapered skirt, belt, yoke,
hooded head and sleeved arms. In first person the head is hidden (the camera
lives inside it), so you see your own robe and gold hem when you look down, and
the body casts a shadow. Arms swing out of phase with the stride while walking. The crystal
takes the colour of the element you are channelling and brightens as the chant
builds; each cast flicks it back with recoil.

### The six elements

| Element | Domain | Sample keywords |
| --- | --- | --- |
| **Fire** | destruction, combustion, explosions | fire, flame, blaze, ember, inferno, scorch, magma |
| **Water** | healing, ice, pressure, control | water, tide, wave, ocean, ice, frost, flood, deluge |
| **Earth** | defence, minerals, earthquakes | stone, earth, rock, mountain, boulder, quake, iron |
| **Air** | wind, lightning, speed, mobility | wind, storm, gale, thunder, lightning, cyclone, sky |
| **Light** | holy energy, purification, protection | light, holy, radiant, dawn, bless, sanctify, halo |
| **Dark** | shadows, curses, corruption, lifesteal | dark, shadow, curse, hex, void, wither, blight |

### Example chants

Weak, barely a cantrip:

```
fire
```

A solid opening:

```
an ember wakes beneath the ash
```

A proper finisher:

```
the ancient flame burns bright tonight
my foes will know my burning might
```

Worldbreaker territory:

```
stone and earth and mountain deep
ancient bedrock never sleeps
rise you titans shake the ground
bring the trembling mountains down
```

## Project layout

```
index.html            UI shell: HUD, composer, start & pause screens
src/main.js           Game loop, input flow, cast orchestration
src/magic.js          Chant analysis: lexicon, scoring, rhyme
src/world.js          Sky, terrain, arena field, trees, clouds, birds
src/circle.js         The magic circle that forms in front of the caster
src/spells.js         Projectiles, impacts, and lingering effects per element
src/player.js         First-person controller with pointer lock
src/dummies.js        Practice targets with spring physics
src/hud.js            HUD + chant composer UI
src/settings.js       persisted player settings (sensitivity, volume, quality)
src/settings-ui.js    binds the title-page controls to the settings store
src/skills/engine.js  progression rules: mastery, gating, fusion stages, builds
src/skills/tree.js    Fire, Water and Earth school content
src/skills/tree2.js   Air, Light and Dark school content
src/skills/fusions.js fifteen hybrid clusters and eight triple-element secrets
src/skills/index.js   assembles the tree and derives every prerequisite
src/skills/ui.js      the skill tree interface: tabs, network, detail panel
src/wand.js           first-person wand model, sway and casting feedback
src/hand.js           the gripping hand: palm, fingers, thumb, sleeve
src/audio.js          Procedural WebAudio sound effects
src/cover.js          Cover/collision solvers (the arena itself ships open)
src/net/client.js     Multiplayer client: one shared arena, server-refereed
server/room-server.mjs  Serves the build *and* the WebSocket on one port
docs/MULTIPLAYER.md   How the shared arena works, and the LAN setup
src/style.css         Interface styling
scripts/test-magic.mjs   Unit tests for the scoring engine
scripts/test-skills.mjs  Unit tests for the skill tree and progression
```

The scoring engine is dependency-free, so it can be tested in plain Node:

```bash
npm run test         # every suite
npm run test:magic   # chant scoring
npm run test:skills  # skill tree, fusion stages, balance
```

## Notes

- Everything is procedurally generated — no external models, textures, or audio.
- The game targets WebGL2. Software renderers work but will be slow.
- Mouse look uses the Pointer Lock API; clicking the canvas re-locks it.
