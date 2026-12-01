# Mage Arena

A first-person spellcasting game where **your words are your weapon**. Press Shift
and start typing — a magic circle forms in front of you as you chant. Name a spell
and it binds instantly; release Shift to cancel. Then left-click to fire it.

Bright blue skies, green grass, an ancient stone circle, and four schools of magic:
**Fire, Water, Air, and Earth.**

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
| **Type a spell name** | Casts at once — the only way a chant is bound |
| **Release Shift** | Cancel the chant and discard it |
| **Left click** | Fire the held spell (costs mana) |
| **WASD / Space** | Move and jump |
| **Tab** / **B** | Open or close the spellbook |
| **Esc** | Pause menu (or close the spellbook) |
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
| **Named spell** | A recognised spell name at the end of the chant (`fireball`, `riptide`…). |

A few things worth knowing:

- **Element is chosen by weight.** Whichever school owns the most keyword weight
  wins. Ties are resolved in the order fire → water → air → earth. An explicit
  invocation at the very end ("… I cast **tidal wave**") overrides the tally.
- **Words are tiered.** Core words (`flame`, `blaze`, `inferno`) weigh 1.0.
  Supporting words (`smoke`, `sun`, `ash`) weigh 0.5. Words from a *different*
  element actively count against you. Intensifiers (`ancient`, `mighty`,
  `eternal`) add a small bonus.
- **Rhymes are detected phonetically.** The scorer normalises digraphs and silent
  e's, then compares the final vowel sound plus trailing consonants. `fire` and
  `desire` rhyme; `stone` and `own` rhyme; `blaze` and `wave` are only assonance
  and score much lower. Repeating the exact same word is a deliberately weak rhyme.
- **Spell names cast instantly.** Type `I cast fireball` and the moment the `l`
  lands the spell is bound and held. This is the only way to commit a chant —
  releasing Shift always cancels. Capitalisation never matters (`FIREBALL`,
  `FireBall`), and small slips are forgiven (`firebal`, `frieball`,
  `watterbolt`) — but genuinely different words still are not spells, so
  `I cast fire` stays a plain chant.

### Shift is a trigger, not a hold

Pressing Shift opens the composer **on the keystroke itself**, so you can type
without waiting for a transition. Because the physical key stays down while you
type, Shift is treated as a one-shot modifier: the opening keystroke is consumed
and the letters you type arrive normally rather than as capitals or symbols.

Letting go of Shift **cancels** whatever is in the composer. If the chant had
text in it you get a "Chant cancelled" toast; a quick tap with nothing typed is
a silent no-op. If a spell name already fired, the held spell survives the
release untouched.

### The spellbook

Press **Tab** (or **B**) at any time to open the spellbook. It lists all 24 named
spells — six per school, ordered weakest to strongest — with their tier, mana
cost and a line of flavour. Filter by element or search by name; the world
freezes behind it, and **Tab** or **Esc** returns you to play. The pause menu
has its own **Open Spellbook** button.

Casting a spell by name charges exactly its listed cost. Free-form chants are
priced from their power instead, so a long rhymed invocation of a cantrip costs
more than the cantrip alone.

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

### The four elements

| Element | Sample keywords | Named spells |
| --- | --- | --- |
| **Fire** | fire, flame, blaze, ember, inferno, scorch, magma | fireball, flamestrike, firestorm, meteor, pyroblast |
| **Water** | water, tide, wave, ocean, ice, frost, flood, deluge | waterbolt, tidal wave, geyser, riptide, frostbolt |
| **Air** | wind, storm, gale, thunder, lightning, cyclone, sky | gust, tornado, thunderstrike, lightning bolt, tempest |
| **Earth** | stone, earth, rock, mountain, boulder, quake, iron | earthquake, stone spike, rockfall, geode, boulder |

### Example chants

Weak, barely a cantrip:

```
fire
```

A solid opening:

```
I cast fireball
```

A proper duel-winner:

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
src/magic.js          Chant analysis: lexicon, scoring, rhyme, spell names
src/world.js          Sky, terrain, arena, ruins, trees, clouds, birds
src/circle.js         The magic circle that forms in front of the caster
src/spells.js         Projectiles, impacts, and lingering effects per element
src/player.js         First-person controller with pointer lock
src/dummies.js        Practice targets with spring physics
src/hud.js            HUD + chant composer UI
src/spellbook.js      the Tab overlay: filters, search, spell cards
src/wand.js           first-person wand model, sway and casting feedback
src/hand.js           the gripping hand: palm, fingers, thumb, sleeve
src/audio.js          Procedural WebAudio sound effects
src/style.css         Interface styling
scripts/test-magic.mjs  Unit tests for the scoring engine
```

The scoring engine is dependency-free, so it can be tested in plain Node:

```bash
npm run test:magic
```

## Notes

- Everything is procedurally generated — no external models, textures, or audio.
- The game targets WebGL2. Software renderers work but will be slow.
- Mouse look uses the Pointer Lock API; clicking the canvas re-locks it.
