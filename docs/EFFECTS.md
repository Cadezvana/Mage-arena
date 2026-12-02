# Status effects and self-buffs

Two related systems live in `src/status.js`, both surfaced in the HUD strip under
the health bars. `npm run test:status` covers everything here.

## Status effects

Things the world does to you. Each is a timed entry with a stack count; re-hitting
the same spell refreshes the clock and adds a stack up to the cap, rather than
starting a second independent timer.

| Effect | School | Duration | Max stacks | What it does |
| --- | --- | --- | --- | --- |
| Burn | fire | 4 s | 3 | ~1.1 dmg/s per stack |
| Bleed | air | 5 s | 2 | ~1.0 dmg/s per stack |
| Chill | water | 4.5 s | 2 | −42% speed at one stack |
| Mire | earth | 4 s | 1 | −30% speed, ×1.25 gravity |
| Shock | air | 2.4 s | 1 | +35% mana cost on your next casts |
| Sear | light | 3.5 s | 1 | +18% damage taken from every source |
| Wither | dark | 5 s | 2 | ~0.8 dmg/s and half healing |

**On not being too powerful.** The starting spells are the yardstick: Fireball 34,
Water Ball 28, Wind Cutter 22. At *maximum* stacks a damage-over-time is worth
39–46% of the matching basic, and a single application 13–23%. Applying burn,
bleed and wither all at once still does less than one Fireball. All of this is
pinned by tests in `scripts/test-status.mjs`.

**Effects follow the spell, not the element.** A spell named "Ember Strike" burns;
an unnamed red bolt from a chant of "heat" does not. Otherwise every fire spell
would be the same spell. The resolution order is: explicit spell id, then words in
the title, then the delivery (a cutting `slash` from air or dark always bleeds).

## Self-buffs

Things you do to yourself. Cast by naming them — `tailwind`, `hover`, `focus`,
`ward` are recognised by the composer and take effect immediately, with no card
and no second trigger. They live in a separate bag from status effects so a buff
and a debuff cannot collide on a shared key.

| Buff | School | Duration | Effect |
| --- | --- | --- | --- |
| Tailwind | air | 8 s | +40% movement speed |
| Hover | air | 5 s | Fall at 25% speed, with a small lift |
| Focus | light | 10 s | +30% casting power |
| Ward | light | 8 s | −25% damage taken |

Hover is a glide, not flight. Full flight would invalidate every piece of cover in
the arena, so it softens a fall and lets you clear the low walls without letting
you leave the map.

## The HUD strip

`#effect-strip` sits between the health bars and the toast stack. Debuffs and
buffs get a row each: glyph, name, a countdown bar and the remaining seconds. The
DOM nodes are cached per effect id and only re-parented when the set changes —
rebuilding three chips per frame is how a HUD starts stuttering. The strip hides
itself entirely when nothing is running.

## Wall collision

`src/cover.js` exposes two pairs of functions:

- `circleCast` / `depenetrate` — ground plane. Used by shots and spawns.
- `circleCastAt` / `depenetrateAt` — capsule from `feet` to `feet + height`.

The player controller uses the height-aware pair. Before that, collision ignored
height entirely, so a player at the top of a jump was still blocked by a 1.2 m
wall they were physically above, and `depenetrate` shoved them sideways out of
stone they were standing over. Jump speed is tuned (7.2 m/s, 1.42 m apex) so that
a running jump clears the 1.2 m walls and nothing taller — 1.4 m pieces and the
pillars stay solid, so cover still means something.

Wall meshes are roughed up with inward-only vertex jitter. A symmetric wobble left
the drawn face up to 2 cm proud of its collider, which reads as a wall that lets
you through; carving inward means the stone you can see is always inside its own
hitbox.
