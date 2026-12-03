# The Elemental Magic Codex

> The complete ability database for **Mage Arena**. Every entry below is generated
> from the same data the game runs on, so nothing in this document is aspirational.

---

## 1. Overview

Mage Arena has six schools of magic. A mage is not locked to one: every school can be
cast from the first minute, and mastery is earned by casting rather than by choosing.
The tree is one connected structure — four branches per school, one hybrid cluster for
every pair of schools, and a small number of triple-element abilities that only appear
when the right combination of schools is already in hand.

| School | Epithet | Branches | Abilities |
| --- | --- | --- | --- |
| Fire | Destruction | 4 | 24 |
| Water | Control | 4 | 25 |
| Earth | Endurance | 4 | 25 |
| Air | Momentum | 4 | 23 |
| Light | Consecration | 4 | 26 |
| Dark | Corruption | 4 | 27 |

| Structure | Count |
| --- | --- |
| Total abilities | 250 |
| School abilities | 150 |
| School actives | 122 |
| School passives | 28 |
| Hybrid abilities (15 pairs) | 90 |
| Triple-element abilities | 10 |

## 2. The shape of the tree

All 250 abilities live on **one** map. There are no separate per-school
screens: it is a single tree you zoom and pan around, arranged so that the
layout itself explains the magic.

| Ring | What lives there |
| --- | --- |
| Centre | The six school cores, 60° apart, around a small empty hub. |
| School band | Each school's four branches fan outward across its own wedge, ending in that branch's two capstones. |
| Hybrid band | The fifteen pairs, each placed in the seam between its two parents and tethered back to both cores. |
| Outer ring | The ten triple-element abilities. |

Because a pair sits at the midpoint of the short arc between its schools,
the map is literally read as *these two elements merging here*. Fire and Water
meet between Fire and Water; Fire and Light meet between Fire and Light.
Where two pairs share a midpoint they are fanned slightly apart, so no two
clusters ever occupy the same line.

### School positions on the wheel

| School | Angle from straight up |
| --- | --- |
| Fire | 0° |
| Water | 60° |
| Earth | 120° |
| Air | 180° |
| Light | 240° |
| Dark | 300° |

## 3. Progression rules

### 3.1 Skill points

Casting an ability grants mastery experience in its school. When a school gains a
mastery level it also pays out skill points, so the tree is fed by playing rather than
by grinding a separate currency.

### 3.2 Tier ladder

| Tier | Skill points | Mastery required | Level required |
| --- | --- | --- | --- |
| Basic | 1 | 0 | 1 |
| Intermediate | 2 | 2 | 3 |
| Advanced | 3 | 4 | 6 |
| Master | 4 | 6 | 10 |
| Ultimate | 5 | 8 | 14 |
| Transformation | 6 | 9 | 18 |

Hybrid nodes cost one point more than their base tier. Triple-element abilities cost
8 points and additionally require level 22 and mastery 7–8 in every contributing school.

### 3.3 Prerequisite chains

Every node names its prerequisites explicitly. Branch roots need nothing but their
tier. Within a branch each node requires the one before it, and each branch's two
capstones hang off that branch's fourth node. Hybrid clusters chain basic → intermediate
→ advanced, with the defensive and passive nodes branching from the advanced node and
the ultimate requiring all four of the earlier combat nodes.

### 3.4 Mastery

Each school has 10 mastery levels. Mastery gates both the tier of node you may
bind and, at higher levels, whether two schools are compatible enough to fuse at all.

## 4. The six schools

### 4.1 Fire — Destruction

*Combustion, detonation, and the refusal to stop burning.*

**Branches:** Flame Manipulation · Combustion and Explosions · Heat and Enhancement · Infernal Mastery

#### Branch: Flame Manipulation

*Shape fire, throw fire, and make it stay where you put it.*

##### 1. Fire Spark

*A single bright mote of heat. The cantrip every pyromancer starts with.*

**Combat function —** Fires a small fast bolt. Cheap enough to spam as a filler while a bigger cast recharges.

| Field | Value |
| --- | --- |
| Type | active · Basic |
| Damage | 18 |
| Range | 26 m |
| Area of effect | — |
| Cooldown | 0.6 s |
| Mana | 3 |
| Duration | — |
| Status effects | burn 2s · 3/s |
| Required level | 1 |
| Required mastery | 0 |
| Skill point cost | 1 |
| Prerequisites | None — the branch root. |

**Upgrade levels**

| Rank | Cost | Effect |
| --- | --- | --- |
| 1 | — | Base values as listed. |
| 2 | 2 pt | Damage 18 → 28 |
| 3 | 3 pt | Adds a second spark (+50% damage) |
| 4 | 4 pt | Improves: damage +45%, cooldown −15%. |
| 5 | 5 pt | Improves: damage +60%, cooldown −20%. |

##### 2. Fireball

*The classic: a sphere of fire that bursts where it lands.*

**Combat function —** Reliable mid-range projectile with a small splash. Your default answer to everything.

| Field | Value |
| --- | --- |
| Type | active · Intermediate |
| Damage | 38 |
| Range | 45 m |
| Area of effect | 2.4 m radius |
| Cooldown | 1.6 s |
| Mana | 8 |
| Duration | — |
| Status effects | burn 4s · 5/s |
| Required level | 3 |
| Required mastery | 2 |
| Skill point cost | 2 |
| Prerequisites | Fire Spark |

**Upgrade levels**

| Rank | Cost | Effect |
| --- | --- | --- |
| 1 | — | Base values as listed. |
| 2 | 2 pt | Splash radius 2.4 → 3.2m |
| 3 | 3 pt | Impact leaves burning ground 4s |
| 4 | 4 pt | Improves: damage +45%, area +24%, cooldown −15%. |
| 5 | 5 pt | Improves: damage +60%, area +32%, cooldown −20%. |

##### 3. Flame Burst

*Fire erupts from beneath a target rather than flying at it.*

**Combat function —** Ground-targeted eruption. Cannot be dodged by sidestepping, only by moving out of the ring.

| Field | Value |
| --- | --- |
| Type | active · Advanced |
| Damage | 54 |
| Range | 30 m |
| Area of effect | 3 m radius |
| Cooldown | 3.5 s |
| Mana | 12 |
| Duration | — |
| Status effects | launch · burn 3s |
| Required level | 6 |
| Required mastery | 4 |
| Skill point cost | 3 |
| Prerequisites | Fireball |

**Upgrade levels**

| Rank | Cost | Effect |
| --- | --- | --- |
| 1 | — | Base values as listed. |
| 2 | 2 pt | Damage 54 → 74 |
| 3 | 3 pt | Eruption repeats once after 1s |
| 4 | 4 pt | Improves: damage +45%, area +24%, cooldown −15%. |
| 5 | 5 pt | Improves: damage +60%, area +32%, cooldown −20%. |

##### 4. Inferno

*A sustained column of fire that keeps burning everything inside it.*

**Combat function —** Drops a damage-over-time zone. Enemies standing in it take ticks and cannot extinguish themselves.

| Field | Value |
| --- | --- |
| Type | active · Master |
| Damage | 66 |
| Range | 34 m |
| Area of effect | 4.5 m radius |
| Cooldown | 9 s |
| Mana | 20 |
| Duration | 6 s |
| Status effects | burning field · 9/s |
| Required level | 10 |
| Required mastery | 6 |
| Skill point cost | 4 |
| Prerequisites | Flame Burst |

**Upgrade levels**

| Rank | Cost | Effect |
| --- | --- | --- |
| 1 | — | Base values as listed. |
| 2 | 2 pt | Duration 6 → 9s |
| 3 | 3 pt | Field follows you slowly |
| 4 | 4 pt | Improves: damage +45%, area +24%, duration +30%, cooldown −15%. |
| 5 | 5 pt | Improves: damage +60%, area +32%, duration +40%, cooldown −20%. |

##### 5. Firestorm

*The sky opens and fire comes down in sheets.*

**Combat function —** Calls a wide multi-impact storm across the target area. Eight independent impacts, each with its own splash.

| Field | Value |
| --- | --- |
| Type | ultimate · Ultimate |
| Damage | 150 |
| Range | 42 m |
| Area of effect | 8 m radius |
| Cooldown | 24 s |
| Mana | 42 |
| Duration | 5 s |
| Status effects | burn 8s · stagger |
| Required level | 14 |
| Required mastery | 8 |
| Skill point cost | 5 |
| Prerequisites | Inferno |

**Upgrade levels**

| Rank | Cost | Effect |
| --- | --- | --- |
| 1 | — | Base values as listed. |
| 2 | 2 pt | Nine impacts, +20% damage |
| 3 | 3 pt | Leaves burning ground for 10s after |
| 4 | 4 pt | Improves: damage +45%, area +24%, duration +30%, cooldown −15%. |
| 5 | 5 pt | Improves: damage +60%, area +32%, duration +40%, cooldown −20%. |

#### Branch: Combustion and Explosions

*Force before flame. Anything can be made to detonate.*

##### 6. Flare

*A blinding pop of light and heat.*

**Combat function —** Tiny damage, but blinds a small cone for a moment. Buys you a reposition.

| Field | Value |
| --- | --- |
| Type | active · Basic |
| Damage | 12 |
| Range | 14 m |
| Area of effect | 3 m radius |
| Cooldown | 3 s |
| Mana | 5 |
| Duration | 1.2 s |
| Status effects | blind 1.2s |
| Required level | 1 |
| Required mastery | 0 |
| Skill point cost | 1 |
| Prerequisites | None — the branch root. |

**Upgrade levels**

| Rank | Cost | Effect |
| --- | --- | --- |
| 1 | — | Base values as listed. |
| 2 | 2 pt | Blind 1.2 → 2s |
| 3 | 3 pt | Also knocks back on cast |
| 4 | 4 pt | Improves: damage +45%, area +24%, duration +30%, cooldown −15%. |
| 5 | 5 pt | Improves: damage +60%, area +32%, duration +40%, cooldown −20%. |

##### 7. Detonate

*Snap your fingers and something in front of you stops existing.*

**Combat function —** A single-target burst at medium range. Extra damage against targets already burning.

| Field | Value |
| --- | --- |
| Type | active · Intermediate |
| Damage | 92 |
| Range | 28 m |
| Area of effect | — |
| Cooldown | 7 s |
| Mana | 18 |
| Duration | — |
| Status effects | stagger 1s · burn 3s |
| Required level | 3 |
| Required mastery | 2 |
| Skill point cost | 2 |
| Prerequisites | Flare |

**Upgrade levels**

| Rank | Cost | Effect |
| --- | --- | --- |
| 1 | — | Base values as listed. |
| 2 | 2 pt | +40% damage vs burning targets |
| 3 | 3 pt | Cooldown 7 → 5.5s |
| 4 | 4 pt | Improves: damage +45%, cooldown −15%. |
| 5 | 5 pt | Improves: damage +60%, cooldown −20%. |

##### 8. Chain Reaction

*One explosion is a suggestion. Dozens is an argument.*

**Combat function —** A target explodes; anything near it explodes too, cascading up to four links.

| Field | Value |
| --- | --- |
| Type | active · Advanced |
| Damage | 70 |
| Range | 30 m |
| Area of effect | 4 m radius |
| Cooldown | 11 s |
| Mana | 24 |
| Duration | — |
| Status effects | burn · knockback |
| Required level | 6 |
| Required mastery | 4 |
| Skill point cost | 3 |
| Prerequisites | Detonate |

**Upgrade levels**

| Rank | Cost | Effect |
| --- | --- | --- |
| 1 | — | Base values as listed. |
| 2 | 2 pt | Six links instead of four |
| 3 | 3 pt | Each link deals +15% more |
| 4 | 4 pt | Improves: damage +45%, area +24%, cooldown −15%. |
| 5 | 5 pt | Improves: damage +60%, area +32%, cooldown −20%. |

##### 9. Volatile Mixture

*Your burns are not just damage — they are fuses.*

**Combat function —** Burning enemies that die detonate for 45% of the killing blow.

| Field | Value |
| --- | --- |
| Type | passive · Master |
| Damage | — |
| Range | — |
| Area of effect | — |
| Cooldown | — |
| Mana | — |
| Duration | — |
| Status effects | — |
| Required level | 10 |
| Required mastery | 6 |
| Skill point cost | 4 |
| Prerequisites | Chain Reaction |

**Passive payload**

| Stat | Multiplier |
| --- | --- |
| aoe | ×1.2 |
| damage | ×1.06 |
| burn | ×0.25 |

**Upgrade levels**

| Rank | Cost | Effect |
| --- | --- | --- |
| 1 | — | Base values as listed. |
| 2 | 2 pt | Detonation 45% → 65% |
| 3 | 3 pt | Detonations ignite again |
| 4 | 4 pt | Improves: passive potency +10%. |
| 5 | 5 pt | Improves: passive potency +10%. |

##### 10. Overpressure

*Compressed detonation in a short cone. Brutal at hugging range.*

**Combat function —** Wide cone in front of you. Damage falls off sharply with distance — this is a close-range answer.

| Field | Value |
| --- | --- |
| Type | active · Ultimate |
| Damage | 110 |
| Range | 11 m |
| Area of effect | 5 m radius |
| Cooldown | 8 s |
| Mana | 22 |
| Duration | — |
| Status effects | knockback 4m · vulnerable 3s |
| Required level | 14 |
| Required mastery | 8 |
| Skill point cost | 5 |
| Prerequisites | Volatile Mixture |

**Upgrade levels**

| Rank | Cost | Effect |
| --- | --- | --- |
| 1 | — | Base values as listed. |
| 2 | 2 pt | Vulnerability 3 → 5s |
| 3 | 3 pt | Cone length 11 → 15m |
| 4 | 4 pt | Improves: damage +45%, area +24%, cooldown −15%. |
| 5 | 5 pt | Improves: damage +60%, area +32%, cooldown −20%. |

##### 11. Supernova

*You are the explosion.*

**Combat function —** Detonates around the caster. Hits everything in a large radius, with the centre taking double.

| Field | Value |
| --- | --- |
| Type | ultimate · Ultimate |
| Damage | 200 |
| Range | — |
| Area of effect | 11 m radius |
| Cooldown | 32 s |
| Mana | 50 |
| Duration | — |
| Status effects | burn 8s · launch |
| Required level | 14 |
| Required mastery | 8 |
| Skill point cost | 5 |
| Prerequisites | Volatile Mixture |

**Upgrade levels**

| Rank | Cost | Effect |
| --- | --- | --- |
| 1 | — | Base values as listed. |
| 2 | 2 pt | Radius 11 → 14m |
| 3 | 3 pt | Leaves a crater field burning 6s |
| 4 | 4 pt | Improves: damage +45%, area +24%, cooldown −15%. |
| 5 | 5 pt | Improves: damage +60%, area +32%, cooldown −20%. |

#### Branch: Heat and Enhancement

*Heat is not only a weapon. It is a speed, a shield, a second heartbeat.*

##### 12. Ember Lash

*A whip of fire that reaches where your hands cannot.*

**Combat function —** Melee-range lash with a surprisingly long reach. Excellent for finishing staggered enemies.

| Field | Value |
| --- | --- |
| Type | active · Basic |
| Damage | 46 |
| Range | 9 m |
| Area of effect | — |
| Cooldown | 2.2 s |
| Mana | 9 |
| Duration | — |
| Status effects | burn 4s |
| Required level | 1 |
| Required mastery | 0 |
| Skill point cost | 1 |
| Prerequisites | None — the branch root. |

**Upgrade levels**

| Rank | Cost | Effect |
| --- | --- | --- |
| 1 | — | Base values as listed. |
| 2 | 2 pt | Reach 9 → 12m |
| 3 | 3 pt | Pulls the target 3m toward you |
| 4 | 4 pt | Improves: damage +45%, cooldown −15%. |
| 5 | 5 pt | Improves: damage +60%, cooldown −20%. |

##### 13. Inner Furnace

*You run hot. Cold slows you less, and your fire costs less.*

**Combat function —** Passive mana and speed bonus while any enemy is burning. Does not apply in water or frost zones.

| Field | Value |
| --- | --- |
| Type | passive · Intermediate |
| Damage | — |
| Range | — |
| Area of effect | — |
| Cooldown | — |
| Mana | — |
| Duration | — |
| Status effects | — |
| Required level | 3 |
| Required mastery | 2 |
| Skill point cost | 2 |
| Prerequisites | Ember Lash |

**Passive payload**

| Stat | Multiplier |
| --- | --- |
| manaCost | ×0.9 |
| moveSpeed | ×1.08 |
| damage | ×1.05 |

**Upgrade levels**

| Rank | Cost | Effect |
| --- | --- | --- |
| 1 | — | Base values as listed. |
| 2 | 2 pt | Mana cost −10% → −18% |
| 3 | 3 pt | Immune to chill while burning a target |
| 4 | 4 pt | Improves: passive potency +10%. |
| 5 | 5 pt | Improves: passive potency +10%. |

##### 14. Heat Haze

*The air bends. So does your position.*

**Combat function —** A brief shimmer that makes you hard to target and grants a short evasion window.

| Field | Value |
| --- | --- |
| Type | active · Advanced |
| Damage | — |
| Range | — |
| Area of effect | — |
| Cooldown | 10 s |
| Mana | 14 |
| Duration | 2.5 s |
| Status effects | evasion 35% · untargetable |
| Required level | 6 |
| Required mastery | 4 |
| Skill point cost | 3 |
| Prerequisites | Inner Furnace |

**Upgrade levels**

| Rank | Cost | Effect |
| --- | --- | --- |
| 1 | — | Base values as listed. |
| 2 | 2 pt | Evasion 35% → 50% |
| 3 | 3 pt | Leaves a decoy that taunts for 2s |
| 4 | 4 pt | Improves: duration +30%, cooldown −15%. |
| 5 | 5 pt | Improves: duration +40%, cooldown −20%. |

##### 15. Combustion Theory

*You have done this enough to know where the weak point is.*

**Combat function —** Critical strikes against burning targets. Crits also re-apply the burn.

| Field | Value |
| --- | --- |
| Type | passive · Master |
| Damage | — |
| Range | — |
| Area of effect | — |
| Cooldown | — |
| Mana | — |
| Duration | — |
| Status effects | — |
| Required level | 10 |
| Required mastery | 6 |
| Skill point cost | 4 |
| Prerequisites | Heat Haze |

**Passive payload**

| Stat | Multiplier |
| --- | --- |
| crit | ×0.25 |
| damage | ×1.08 |

**Upgrade levels**

| Rank | Cost | Effect |
| --- | --- | --- |
| 1 | — | Base values as listed. |
| 2 | 2 pt | Crit 25% → 35% |
| 3 | 3 pt | Crits refund 30% of mana cost |
| 4 | 4 pt | Improves: passive potency +10%. |
| 5 | 5 pt | Improves: passive potency +10%. |

##### 16. Cinder Step

*A short blink that leaves your outline behind in fire.*

**Combat function —** Dash 8m in any direction. The afterimage explodes violently a moment later.

| Field | Value |
| --- | --- |
| Type | active · Ultimate |
| Damage | 30 |
| Range | 8 m |
| Area of effect | 2.5 m radius |
| Cooldown | 5 s |
| Mana | 12 |
| Duration | — |
| Status effects | burn 3s |
| Required level | 14 |
| Required mastery | 8 |
| Skill point cost | 5 |
| Prerequisites | Combustion Theory |

**Upgrade levels**

| Rank | Cost | Effect |
| --- | --- | --- |
| 1 | — | Base values as listed. |
| 2 | 2 pt | Afterimage explodes twice |
| 3 | 3 pt | Refunds cooldown on kill |
| 4 | 4 pt | Improves: damage +45%, area +24%, cooldown −15%. |
| 5 | 5 pt | Improves: damage +60%, area +32%, cooldown −20%. |

##### 17. Kindling Ascendance

*Become living fire. Nothing cold can touch you.*

**Combat function —** Take a burning form: pierce, doubled burns, fire immunity, and a trail of flame where you walk.

| Field | Value |
| --- | --- |
| Type | transformation · Transformation |
| Damage | — |
| Range | — |
| Area of effect | — |
| Cooldown | 55 s |
| Mana | 40 |
| Duration | 12 s |
| Status effects | transformed · fire immune |
| Required level | 18 |
| Required mastery | 9 |
| Skill point cost | 6 |
| Prerequisites | Combustion Theory |

**Passive payload**

| Stat | Multiplier |
| --- | --- |
| damage | ×1.35 |
| burn | ×1 |
| moveSpeed | ×1.15 |

**Upgrade levels**

| Rank | Cost | Effect |
| --- | --- | --- |
| 1 | — | Base values as listed. |
| 2 | 2 pt | Duration 12 → 16s |
| 3 | 3 pt | Casting costs 50% less in form |
| 4 | 4 pt | Improves: duration +30%, cooldown −15%, passive potency +10%. |
| 5 | 5 pt | Improves: duration +40%, cooldown −20%, passive potency +10%. |

#### Branch: Infernal Mastery

*The part of fire that has opinions about who deserves it.*

##### 18. Brimstone Wards

*Sulphur circles drawn in air, unpleasant to cross.*

**Combat function —** Places three small burning trap circles. Each detonates when stepped on.

| Field | Value |
| --- | --- |
| Type | active · Basic |
| Damage | 60 |
| Range | 18 m |
| Area of effect | 2 m radius |
| Cooldown | 12 s |
| Mana | 20 |
| Duration | 8 s |
| Status effects | burn · fear 1s |
| Required level | 1 |
| Required mastery | 0 |
| Skill point cost | 1 |
| Prerequisites | None — the branch root. |

**Upgrade levels**

| Rank | Cost | Effect |
| --- | --- | --- |
| 1 | — | Base values as listed. |
| 2 | 2 pt | Five circles instead of three |
| 3 | 3 pt | Traps re-arm after triggering once |
| 4 | 4 pt | Improves: damage +45%, area +24%, duration +30%, cooldown −15%. |
| 5 | 5 pt | Improves: damage +60%, area +32%, duration +40%, cooldown −20%. |

##### 19. Hades Gate

*A door that was always there, waiting for someone to knock.*

**Combat function —** Opens a portal that pulls enemies toward it and burns whatever passes through.

| Field | Value |
| --- | --- |
| Type | active · Intermediate |
| Damage | 84 |
| Range | 26 m |
| Area of effect | 5 m radius |
| Cooldown | 16 s |
| Mana | 28 |
| Duration | 4 s |
| Status effects | pull · burn · fear |
| Required level | 3 |
| Required mastery | 2 |
| Skill point cost | 2 |
| Prerequisites | Brimstone Wards |

**Upgrade levels**

| Rank | Cost | Effect |
| --- | --- | --- |
| 1 | — | Base values as listed. |
| 2 | 2 pt | Gate lasts 7s |
| 3 | 3 pt | Exiting costs enemies 20% damage for 4s |
| 4 | 4 pt | Improves: damage +45%, area +24%, duration +30%, cooldown −15%. |
| 5 | 5 pt | Improves: damage +60%, area +32%, duration +40%, cooldown −20%. |

##### 20. Pact of Ash

*The closer you are to dying, the more it likes you.*

**Combat function —** Damage scales upward as your health falls: up to +30% at 25% health.

| Field | Value |
| --- | --- |
| Type | passive · Advanced |
| Damage | — |
| Range | — |
| Area of effect | — |
| Cooldown | — |
| Mana | — |
| Duration | — |
| Status effects | — |
| Required level | 6 |
| Required mastery | 4 |
| Skill point cost | 3 |
| Prerequisites | Hades Gate |

**Passive payload**

| Stat | Multiplier |
| --- | --- |
| damage | ×1.3 |
| lifesteal | ×0.08 |

**Upgrade levels**

| Rank | Cost | Effect |
| --- | --- | --- |
| 1 | — | Base values as listed. |
| 2 | 2 pt | Cap 30% → 45% |
| 3 | 3 pt | Below 20% health, burns cannot kill you |
| 4 | 4 pt | Improves: passive potency +10%. |
| 5 | 5 pt | Improves: passive potency +10%. |

##### 21. Infernal Rain

*Something above you is on fire and falling.*

**Combat function —** A wide falling-fire field that damages everything and slows their movement.

| Field | Value |
| --- | --- |
| Type | active · Master |
| Damage | 95 |
| Range | 36 m |
| Area of effect | 7 m radius |
| Cooldown | 18 s |
| Mana | 30 |
| Duration | 5 s |
| Status effects | burn · slow 40% |
| Required level | 10 |
| Required mastery | 6 |
| Skill point cost | 4 |
| Prerequisites | Pact of Ash |

**Upgrade levels**

| Rank | Cost | Effect |
| --- | --- | --- |
| 1 | — | Base values as listed. |
| 2 | 2 pt | Duration 5 → 8s |
| 3 | 3 pt | Rain follows the nearest cluster of enemies |
| 4 | 4 pt | Improves: damage +45%, area +24%, duration +30%, cooldown −15%. |
| 5 | 5 pt | Improves: damage +60%, area +32%, duration +40%, cooldown −20%. |

##### 22. Infernal Crown

*You stopped being a guest of the fire a long time ago.*

**Combat function —** Every third fire ability is free and deals 50% more. Fire auras around you damage passers-by.

| Field | Value |
| --- | --- |
| Type | passive · Ultimate |
| Damage | — |
| Range | — |
| Area of effect | — |
| Cooldown | — |
| Mana | — |
| Duration | — |
| Status effects | — |
| Required level | 14 |
| Required mastery | 8 |
| Skill point cost | 5 |
| Prerequisites | Infernal Rain |

**Passive payload**

| Stat | Multiplier |
| --- | --- |
| damage | ×1.12 |
| crit | ×0.08 |
| burn | ×0.2 |

**Upgrade levels**

| Rank | Cost | Effect |
| --- | --- | --- |
| 1 | — | Base values as listed. |
| 2 | 2 pt | Every second ability instead of third |
| 3 | 3 pt | Aura damages for 12/s |
| 4 | 4 pt | Improves: passive potency +10%. |
| 5 | 5 pt | Improves: passive potency +10%. |

##### 23. Phoenix Rebirth

*You were always going to come back. That was never in question.*

**Combat function —** On lethal damage, become ash, then reignite at 45% health with a ring of fire. Once per cooldown.

| Field | Value |
| --- | --- |
| Type | ultimate · Ultimate |
| Damage | 120 |
| Range | — |
| Area of effect | 8 m radius |
| Cooldown | 80 s |
| Mana | 50 |
| Duration | 4 s |
| Status effects | self-revive · burn ring · fear |
| Required level | 14 |
| Required mastery | 8 |
| Skill point cost | 5 |
| Prerequisites | Infernal Rain |

**Upgrade levels**

| Rank | Cost | Effect |
| --- | --- | --- |
| 1 | — | Base values as listed. |
| 2 | 2 pt | Reignite at 65% health |
| 3 | 3 pt | Ring persists 10s and follows you |
| 4 | 4 pt | Improves: damage +45%, area +24%, duration +30%, cooldown −15%. |
| 5 | 5 pt | Improves: damage +60%, area +32%, duration +40%, cooldown −20%. |

##### 24. Ashen Dominion

*The arena becomes a pyre and you are the one holding the torch.*

**Combat function —** Arena-wide burn that spreads between enemies and cannot be cleansed for its duration.

| Field | Value |
| --- | --- |
| Type | ultimate · Ultimate |
| Damage | 175 |
| Range | 60 m |
| Area of effect | 14 m radius |
| Cooldown | 40 s |
| Mana | 46 |
| Duration | 10 s |
| Status effects | burn 10s · unextinguishable · fear |
| Required level | 14 |
| Required mastery | 8 |
| Skill point cost | 5 |
| Prerequisites | Infernal Rain |

**Upgrade levels**

| Rank | Cost | Effect |
| --- | --- | --- |
| 1 | — | Base values as listed. |
| 2 | 2 pt | Spreads through allies of the target |
| 3 | 3 pt | Fallen enemies return as burning shades for 6s |
| 4 | 4 pt | Improves: damage +45%, area +24%, duration +30%, cooldown −15%. |
| 5 | 5 pt | Improves: damage +60%, area +32%, duration +40%, cooldown −20%. |

---

### 4.2 Water — Control

*Pressure, ice, and the quiet authority of a rising tide.*

**Branches:** Water Manipulation · Ice Manipulation · Healing and Support · Ocean Mastery

#### Branch: Water Manipulation

*The element that goes where it is told and takes the shape it is given.*

##### 1. Water Shot

*A pellet of pressurised water. Unremarkable, and that is the point.*

**Combat function —** Fast cheap projectile that slows on hit. Your bread-and-butter poke.

| Field | Value |
| --- | --- |
| Type | active · Basic |
| Damage | 20 |
| Range | 30 m |
| Area of effect | — |
| Cooldown | 0.7 s |
| Mana | 4 |
| Duration | — |
| Status effects | slow 20% · 2s |
| Required level | 1 |
| Required mastery | 0 |
| Skill point cost | 1 |
| Prerequisites | None — the branch root. |

**Upgrade levels**

| Rank | Cost | Effect |
| --- | --- | --- |
| 1 | — | Base values as listed. |
| 2 | 2 pt | Damage 20 → 30 |
| 3 | 3 pt | Fires two shots in a tight spread |
| 4 | 4 pt | Improves: damage +45%, cooldown −15%. |
| 5 | 5 pt | Improves: damage +60%, cooldown −20%. |

##### 2. Tidal Whip

*A crescent of moving water that shoves as much as it cuts.*

**Combat function —** Wide arc that pushes enemies away from you. Excellent disengage.

| Field | Value |
| --- | --- |
| Type | active · Intermediate |
| Damage | 34 |
| Range | 13 m |
| Area of effect | 3 m radius |
| Cooldown | 2.5 s |
| Mana | 9 |
| Duration | — |
| Status effects | knockback 5m · slow |
| Required level | 3 |
| Required mastery | 2 |
| Skill point cost | 2 |
| Prerequisites | Water Shot |

**Upgrade levels**

| Rank | Cost | Effect |
| --- | --- | --- |
| 1 | — | Base values as listed. |
| 2 | 2 pt | Push distance 5 → 8m |
| 3 | 3 pt | Slow becomes root for 1s |
| 4 | 4 pt | Improves: damage +45%, area +24%, cooldown −15%. |
| 5 | 5 pt | Improves: damage +60%, area +32%, cooldown −20%. |

##### 3. Geyser

*Water under pressure finds the shortest route up.*

**Combat function —** Erupts beneath a target, launching them and soaking the area. Soaked targets take double frost buildup.

| Field | Value |
| --- | --- |
| Type | active · Advanced |
| Damage | 58 |
| Range | 28 m |
| Area of effect | 2.5 m radius |
| Cooldown | 5 s |
| Mana | 14 |
| Duration | — |
| Status effects | launch · soaked 6s |
| Required level | 6 |
| Required mastery | 4 |
| Skill point cost | 3 |
| Prerequisites | Tidal Whip |

**Upgrade levels**

| Rank | Cost | Effect |
| --- | --- | --- |
| 1 | — | Base values as listed. |
| 2 | 2 pt | Damage 58 → 80 |
| 3 | 3 pt | Two eruptions, 1s apart |
| 4 | 4 pt | Improves: damage +45%, area +24%, cooldown −15%. |
| 5 | 5 pt | Improves: damage +60%, area +32%, cooldown −20%. |

##### 4. Riptide

*The current turns and takes everything with it.*

**Combat function —** A pulling vortex that drags enemies into a central point and holds them there briefly.

| Field | Value |
| --- | --- |
| Type | active · Master |
| Damage | 48 |
| Range | 22 m |
| Area of effect | 5 m radius |
| Cooldown | 9 s |
| Mana | 20 |
| Duration | 2.5 s |
| Status effects | pull · root 1.5s |
| Required level | 10 |
| Required mastery | 6 |
| Skill point cost | 4 |
| Prerequisites | Geyser |

**Upgrade levels**

| Rank | Cost | Effect |
| --- | --- | --- |
| 1 | — | Base values as listed. |
| 2 | 2 pt | Radius 5 → 7m |
| 3 | 3 pt | Rooted enemies take +25% damage |
| 4 | 4 pt | Improves: damage +45%, area +24%, duration +30%, cooldown −15%. |
| 5 | 5 pt | Improves: damage +60%, area +32%, duration +40%, cooldown −20%. |

##### 5. Maelstrom

*A hole in the sea, spinning.*

**Combat function —** A large lingering vortex that rotates enemies around its edge and prevents escape.

| Field | Value |
| --- | --- |
| Type | ultimate · Ultimate |
| Damage | 130 |
| Range | 30 m |
| Area of effect | 9 m radius |
| Cooldown | 26 s |
| Mana | 42 |
| Duration | 6 s |
| Status effects | root · slow 60% · soaked |
| Required level | 14 |
| Required mastery | 8 |
| Skill point cost | 5 |
| Prerequisites | Riptide |

**Upgrade levels**

| Rank | Cost | Effect |
| --- | --- | --- |
| 1 | — | Base values as listed. |
| 2 | 2 pt | Duration 6 → 9s |
| 3 | 3 pt | Vortex follows the caster slowly |
| 4 | 4 pt | Improves: damage +45%, area +24%, duration +30%, cooldown −15%. |
| 5 | 5 pt | Improves: damage +60%, area +32%, duration +40%, cooldown −20%. |

#### Branch: Ice Manipulation

*Cold is a decision. Frost is what happens when you keep making it.*

##### 6. Frost Shard

*A splinter of ice, thrown hard.*

**Combat function —** Three stacks of chill freeze the target solid. Cheap and fast.

| Field | Value |
| --- | --- |
| Type | active · Basic |
| Damage | 26 |
| Range | 38 m |
| Area of effect | — |
| Cooldown | 1.1 s |
| Mana | 6 |
| Duration | — |
| Status effects | chill 3s |
| Required level | 1 |
| Required mastery | 0 |
| Skill point cost | 1 |
| Prerequisites | None — the branch root. |

**Upgrade levels**

| Rank | Cost | Effect |
| --- | --- | --- |
| 1 | — | Base values as listed. |
| 2 | 2 pt | Damage 26 → 36 |
| 3 | 3 pt | Splinters into three shards on hit |
| 4 | 4 pt | Improves: damage +45%, cooldown −15%. |
| 5 | 5 pt | Improves: damage +60%, cooldown −20%. |

##### 7. Ice Lance

*A spear of ice that keeps going through whoever is in front.*

**Combat function —** Piercing line attack. Ignores 30% of armour and shatters on the last target.

| Field | Value |
| --- | --- |
| Type | active · Intermediate |
| Damage | 70 |
| Range | 40 m |
| Area of effect | — |
| Cooldown | 6 s |
| Mana | 16 |
| Duration | — |
| Status effects | pierce · chill 2s |
| Required level | 3 |
| Required mastery | 2 |
| Skill point cost | 2 |
| Prerequisites | Frost Shard |

**Upgrade levels**

| Rank | Cost | Effect |
| --- | --- | --- |
| 1 | — | Base values as listed. |
| 2 | 2 pt | Pierces one extra target |
| 3 | 3 pt | Shatters for 40% splash on final hit |
| 4 | 4 pt | Improves: damage +45%, cooldown −15%. |
| 5 | 5 pt | Improves: damage +60%, cooldown −20%. |

##### 8. Hoarfrost

*The cold does not leave when you do.*

**Combat function —** Freezes last 50% longer; frozen enemies shatter for bonus damage when broken.

| Field | Value |
| --- | --- |
| Type | passive · Advanced |
| Damage | — |
| Range | — |
| Area of effect | — |
| Cooldown | — |
| Mana | — |
| Duration | — |
| Status effects | — |
| Required level | 6 |
| Required mastery | 4 |
| Skill point cost | 3 |
| Prerequisites | Ice Lance |

**Passive payload**

| Stat | Multiplier |
| --- | --- |
| statusPower | ×1.35 |
| crit | ×0.1 |

**Upgrade levels**

| Rank | Cost | Effect |
| --- | --- | --- |
| 1 | — | Base values as listed. |
| 2 | 2 pt | Duration +50% → +80% |
| 3 | 3 pt | Shattering re-freezes nearby enemies |
| 4 | 4 pt | Improves: passive potency +10%. |
| 5 | 5 pt | Improves: passive potency +10%. |

##### 9. Frozen Shell

*A carapace of ice. Ugly. Effective.*

**Combat function —** Encases you in ice: absorbs damage, but slows you while it holds.

| Field | Value |
| --- | --- |
| Type | active · Master |
| Damage | — |
| Range | — |
| Area of effect | — |
| Cooldown | 14 s |
| Mana | 18 |
| Duration | 5 s |
| Status effects | absorb 90 · slow 25% |
| Required level | 10 |
| Required mastery | 6 |
| Skill point cost | 4 |
| Prerequisites | Hoarfrost |

**Upgrade levels**

| Rank | Cost | Effect |
| --- | --- | --- |
| 1 | — | Base values as listed. |
| 2 | 2 pt | Absorb 90 → 140 |
| 3 | 3 pt | Shatters on break, damaging nearby enemies |
| 4 | 4 pt | Improves: duration +30%, cooldown −15%. |
| 5 | 5 pt | Improves: duration +40%, cooldown −20%. |

##### 10. Glacier

*A wall arrives. It is not going to move.*

**Combat function —** Raises a wall of ice that blocks projectiles and freezes anything caught inside it.

| Field | Value |
| --- | --- |
| Type | active · Ultimate |
| Damage | 96 |
| Range | 32 m |
| Area of effect | 6 m radius |
| Cooldown | 20 s |
| Mana | 28 |
| Duration | 6 s |
| Status effects | freeze 2.5s · wall |
| Required level | 14 |
| Required mastery | 8 |
| Skill point cost | 5 |
| Prerequisites | Frozen Shell |

**Upgrade levels**

| Rank | Cost | Effect |
| --- | --- | --- |
| 1 | — | Base values as listed. |
| 2 | 2 pt | Wall lasts 9s |
| 3 | 3 pt | Wall pulses frost every 2s |
| 4 | 4 pt | Improves: damage +45%, area +24%, duration +30%, cooldown −15%. |
| 5 | 5 pt | Improves: damage +60%, area +32%, duration +40%, cooldown −20%. |

##### 11. Absolute Zero

*Everything stops. Including the fire.*

**Combat function —** A freezing wave that freezes all enemies in a wide radius and shuts down their damage auras.

| Field | Value |
| --- | --- |
| Type | ultimate · Ultimate |
| Damage | 150 |
| Range | — |
| Area of effect | 12 m radius |
| Cooldown | 35 s |
| Mana | 46 |
| Duration | 4 s |
| Status effects | freeze 3.5s · brittle |
| Required level | 14 |
| Required mastery | 8 |
| Skill point cost | 5 |
| Prerequisites | Frozen Shell |

**Upgrade levels**

| Rank | Cost | Effect |
| --- | --- | --- |
| 1 | — | Base values as listed. |
| 2 | 2 pt | Frozen enemies take double damage |
| 3 | 3 pt | Refreshes every Frozen Shell cooldown |
| 4 | 4 pt | Improves: damage +45%, area +24%, duration +30%, cooldown −15%. |
| 5 | 5 pt | Improves: damage +60%, area +32%, duration +40%, cooldown −20%. |

#### Branch: Healing and Support

*The only branch in the game that gives life back.*

##### 12. Healing Spring

*Clean water at your feet.*

**Combat function —** A spring that heals you over time while you stand in it. Interruptible by leaving.

| Field | Value |
| --- | --- |
| Type | active · Basic |
| Damage | — |
| Range | — |
| Area of effect | 4 m radius |
| Cooldown | 10 s |
| Mana | 18 |
| Duration | 6 s |
| Status effects | heal 9/s |
| Required level | 1 |
| Required mastery | 0 |
| Skill point cost | 1 |
| Prerequisites | None — the branch root. |

**Upgrade levels**

| Rank | Cost | Effect |
| --- | --- | --- |
| 1 | — | Base values as listed. |
| 2 | 2 pt | Heal 9 → 14/s |
| 3 | 3 pt | Spring follows you |
| 4 | 4 pt | Improves: area +24%, duration +30%, cooldown −15%. |
| 5 | 5 pt | Improves: area +32%, duration +40%, cooldown −20%. |

##### 13. Purify

*Strip the curse out and wash the wound.*

**Combat function —** Cleanses all debuffs from yourself and heals a burst. Also cleanses allies in radius.

| Field | Value |
| --- | --- |
| Type | active · Intermediate |
| Damage | — |
| Range | — |
| Area of effect | 3 m radius |
| Cooldown | 14 s |
| Mana | 16 |
| Duration | — |
| Status effects | cleanse all · heal 45 |
| Required level | 3 |
| Required mastery | 2 |
| Skill point cost | 2 |
| Prerequisites | Healing Spring |

**Upgrade levels**

| Rank | Cost | Effect |
| --- | --- | --- |
| 1 | — | Base values as listed. |
| 2 | 2 pt | Heal 45 → 70 |
| 3 | 3 pt | Also grants immunity to debuffs for 3s |
| 4 | 4 pt | Improves: area +24%, cooldown −15%. |
| 5 | 5 pt | Improves: area +32%, cooldown −20%. |

##### 14. Clear Running

*Mana is water. Stop damming it.*

**Combat function —** Mana regenerates faster out of combat; all water costs slightly less.

| Field | Value |
| --- | --- |
| Type | passive · Advanced |
| Damage | — |
| Range | — |
| Area of effect | — |
| Cooldown | — |
| Mana | — |
| Duration | — |
| Status effects | — |
| Required level | 6 |
| Required mastery | 4 |
| Skill point cost | 3 |
| Prerequisites | Purify |

**Passive payload**

| Stat | Multiplier |
| --- | --- |
| manaRegen | ×1.25 |
| manaCost | ×0.94 |

**Upgrade levels**

| Rank | Cost | Effect |
| --- | --- | --- |
| 1 | — | Base values as listed. |
| 2 | 2 pt | Regen +25% → +40% |
| 3 | 3 pt | Killing an enemy restores 10 mana |
| 4 | 4 pt | Improves: passive potency +10%. |
| 5 | 5 pt | Improves: passive potency +10%. |

##### 15. Soothing Mist

*A fog that smells of rain and puts out small fires.*

**Combat function —** A radius that heals over time and extinguishes burn effects on everyone inside.

| Field | Value |
| --- | --- |
| Type | active · Master |
| Damage | — |
| Range | — |
| Area of effect | 6 m radius |
| Cooldown | 16 s |
| Mana | 22 |
| Duration | 5 s |
| Status effects | heal 6/s · cleanse burn |
| Required level | 10 |
| Required mastery | 6 |
| Skill point cost | 4 |
| Prerequisites | Clear Running |

**Upgrade levels**

| Rank | Cost | Effect |
| --- | --- | --- |
| 1 | — | Base values as listed. |
| 2 | 2 pt | Also reduces damage taken 15% |
| 3 | 3 pt | Mist blinds enemies inside it |
| 4 | 4 pt | Improves: area +24%, duration +30%, cooldown −15%. |
| 5 | 5 pt | Improves: area +32%, duration +40%, cooldown −20%. |

##### 16. Springwell

*Every drop you give comes back with interest.*

**Combat function —** Heals are stronger and also restore mana and grant a small shield.

| Field | Value |
| --- | --- |
| Type | passive · Ultimate |
| Damage | — |
| Range | — |
| Area of effect | — |
| Cooldown | — |
| Mana | — |
| Duration | — |
| Status effects | — |
| Required level | 14 |
| Required mastery | 8 |
| Skill point cost | 5 |
| Prerequisites | Soothing Mist |

**Passive payload**

| Stat | Multiplier |
| --- | --- |
| healPower | ×1.3 |
| manaRegen | ×1.1 |

**Upgrade levels**

| Rank | Cost | Effect |
| --- | --- | --- |
| 1 | — | Base values as listed. |
| 2 | 2 pt | Heal power +30% → +45% |
| 3 | 3 pt | Overheal becomes a shield |
| 4 | 4 pt | Improves: passive potency +10%. |
| 5 | 5 pt | Improves: passive potency +10%. |

##### 17. World Pulse

*Every heart in the arena beats once more.*

**Combat function —** A healing shockwave: fully heals you, heals allies, freezes enemies, cleanses everything.

| Field | Value |
| --- | --- |
| Type | ultimate · Ultimate |
| Damage | 110 |
| Range | — |
| Area of effect | 12 m radius |
| Cooldown | 32 s |
| Mana | 44 |
| Duration | 2 s |
| Status effects | heal 100 · cleanse · freeze 2s |
| Required level | 14 |
| Required mastery | 8 |
| Skill point cost | 5 |
| Prerequisites | Soothing Mist |

**Upgrade levels**

| Rank | Cost | Effect |
| --- | --- | --- |
| 1 | — | Base values as listed. |
| 2 | 2 pt | Radius 12 → 16m |
| 3 | 3 pt | Revives you once if you fall within 8s |
| 4 | 4 pt | Improves: damage +45%, area +24%, duration +30%, cooldown −15%. |
| 5 | 5 pt | Improves: damage +60%, area +32%, duration +40%, cooldown −20%. |

#### Branch: Ocean Mastery

*You are not using the sea. You are asking it, and it says yes.*

##### 18. Pressurised Jet

*A thin line of water that cuts steel over distance.*

**Combat function —** Long-range beam that pierces. Damage increases the longer it is channelled.

| Field | Value |
| --- | --- |
| Type | active · Basic |
| Damage | 44 |
| Range | 50 m |
| Area of effect | — |
| Cooldown | 4 s |
| Mana | 12 |
| Duration | — |
| Status effects | pierce · soaked |
| Required level | 1 |
| Required mastery | 0 |
| Skill point cost | 1 |
| Prerequisites | None — the branch root. |

**Upgrade levels**

| Rank | Cost | Effect |
| --- | --- | --- |
| 1 | — | Base values as listed. |
| 2 | 2 pt | Channelling adds up to +80% |
| 3 | 3 pt | Beam width doubles at rank 3 |
| 4 | 4 pt | Improves: damage +45%, cooldown −15%. |
| 5 | 5 pt | Improves: damage +60%, cooldown −20%. |

##### 19. Crushing Depth

*The pressure of four kilometres of sea, applied locally.*

**Combat function —** Heavy single-target crush. Slow, unblockable, and bypasses shields.

| Field | Value |
| --- | --- |
| Type | active · Intermediate |
| Damage | 120 |
| Range | 24 m |
| Area of effect | — |
| Cooldown | 12 s |
| Mana | 26 |
| Duration | — |
| Status effects | sunder · stun 1s |
| Required level | 3 |
| Required mastery | 2 |
| Skill point cost | 2 |
| Prerequisites | Pressurised Jet |

**Upgrade levels**

| Rank | Cost | Effect |
| --- | --- | --- |
| 1 | — | Base values as listed. |
| 2 | 2 pt | Ignores 50% armour |
| 3 | 3 pt | Cooldown 12 → 9s |
| 4 | 4 pt | Improves: damage +45%, cooldown −15%. |
| 5 | 5 pt | Improves: damage +60%, cooldown −20%. |

##### 20. Tidewalker

*The sea likes you. It carries you.*

**Combat function —** Move faster and take less damage while channelling any water ability.

| Field | Value |
| --- | --- |
| Type | passive · Advanced |
| Damage | — |
| Range | — |
| Area of effect | — |
| Cooldown | — |
| Mana | — |
| Duration | — |
| Status effects | — |
| Required level | 6 |
| Required mastery | 4 |
| Skill point cost | 3 |
| Prerequisites | Crushing Depth |

**Passive payload**

| Stat | Multiplier |
| --- | --- |
| moveSpeed | ×1.15 |
| damage | ×1.04 |
| manaCost | ×0.95 |

**Upgrade levels**

| Rank | Cost | Effect |
| --- | --- | --- |
| 1 | — | Base values as listed. |
| 2 | 2 pt | Move speed +15% → +22% |
| 3 | 3 pt | Immune to knockback in water zones |
| 4 | 4 pt | Improves: passive potency +10%. |
| 5 | 5 pt | Improves: passive potency +10%. |

##### 21. Lagoon Prison

*A sphere of seawater that goes precisely nowhere.*

**Combat function —** Encases a target in a suspended bubble: they cannot act, and take damage over time.

| Field | Value |
| --- | --- |
| Type | active · Master |
| Damage | 70 |
| Range | 28 m |
| Area of effect | 2 m radius |
| Cooldown | 18 s |
| Mana | 26 |
| Duration | 3 s |
| Status effects | silence · suspend · drown |
| Required level | 10 |
| Required mastery | 6 |
| Skill point cost | 4 |
| Prerequisites | Tidewalker |

**Upgrade levels**

| Rank | Cost | Effect |
| --- | --- | --- |
| 1 | — | Base values as listed. |
| 2 | 2 pt | Duration 3 → 4.5s |
| 3 | 3 pt | Bubble can be pushed 8m before popping |
| 4 | 4 pt | Improves: damage +45%, area +24%, duration +30%, cooldown −15%. |
| 5 | 5 pt | Improves: damage +60%, area +32%, duration +40%, cooldown −20%. |

##### 22. Abyssal Trench

*The floor opens and the water underneath is not friendly.*

**Combat function —** Creates a trench that pulls enemies in, dealing continuous damage while they drown.

| Field | Value |
| --- | --- |
| Type | active · Ultimate |
| Damage | 88 |
| Range | 30 m |
| Area of effect | 6 m radius |
| Cooldown | 20 s |
| Mana | 30 |
| Duration | 6 s |
| Status effects | pull · rooted · drown 8/s |
| Required level | 14 |
| Required mastery | 8 |
| Skill point cost | 5 |
| Prerequisites | Lagoon Prison |

**Upgrade levels**

| Rank | Cost | Effect |
| --- | --- | --- |
| 1 | — | Base values as listed. |
| 2 | 2 pt | Trench lasts 9s |
| 3 | 3 pt | Enemies killed in the trench restore mana |
| 4 | 4 pt | Improves: damage +45%, area +24%, duration +30%, cooldown −15%. |
| 5 | 5 pt | Improves: damage +60%, area +32%, duration +40%, cooldown −20%. |

##### 23. Leviathan Form

*You stop being a mage and become weather-in-water.*

**Combat function —** Take a leviathan shape: massive control, heavy damage, slower steps, healing surge every 3s.

| Field | Value |
| --- | --- |
| Type | transformation · Transformation |
| Damage | — |
| Range | — |
| Area of effect | — |
| Cooldown | 60 s |
| Mana | 42 |
| Duration | 12 s |
| Status effects | transformed · soak aura |
| Required level | 18 |
| Required mastery | 9 |
| Skill point cost | 6 |
| Prerequisites | Lagoon Prison |

**Passive payload**

| Stat | Multiplier |
| --- | --- |
| statusPower | ×1.5 |
| damage | ×1.3 |
| moveSpeed | ×0.9 |
| healPower | ×1.2 |

**Upgrade levels**

| Rank | Cost | Effect |
| --- | --- | --- |
| 1 | — | Base values as listed. |
| 2 | 2 pt | Duration 12 → 16s |
| 3 | 3 pt | Melee attacks in form cause Deep Freeze |
| 4 | 4 pt | Improves: duration +30%, cooldown −15%, passive potency +10%. |
| 5 | 5 pt | Improves: duration +40%, cooldown −20%, passive potency +10%. |

##### 24. Tidal Cataclysm

*The sea arrives. All of it.*

**Combat function —** A moving wall of water that travels 40m, carrying and damaging everything in its path.

| Field | Value |
| --- | --- |
| Type | ultimate · Ultimate |
| Damage | 185 |
| Range | 45 m |
| Area of effect | 10 m radius |
| Cooldown | 38 s |
| Mana | 48 |
| Duration | 5 s |
| Status effects | carried · drowned · slowed |
| Required level | 14 |
| Required mastery | 8 |
| Skill point cost | 5 |
| Prerequisites | Lagoon Prison |

**Upgrade levels**

| Rank | Cost | Effect |
| --- | --- | --- |
| 1 | — | Base values as listed. |
| 2 | 2 pt | Wall returns once |
| 3 | 3 pt | Leaves a flooded field for 10s |
| 4 | 4 pt | Improves: damage +45%, area +24%, duration +30%, cooldown −15%. |
| 5 | 5 pt | Improves: damage +60%, area +32%, duration +40%, cooldown −20%. |

##### 25. Still Lake

*The surface becomes perfect. Nothing reaches the bottom.*

**Combat function —** Enter a state where all incoming damage is reduced 55% and every enemy near you is slowed.

| Field | Value |
| --- | --- |
| Type | ultimate · Ultimate |
| Damage | — |
| Range | — |
| Area of effect | 8 m radius |
| Cooldown | 60 s |
| Mana | 38 |
| Duration | 10 s |
| Status effects | transformed · damage −55% · slow aura |
| Required level | 14 |
| Required mastery | 8 |
| Skill point cost | 5 |
| Prerequisites | Lagoon Prison |

**Upgrade levels**

| Rank | Cost | Effect |
| --- | --- | --- |
| 1 | — | Base values as listed. |
| 2 | 2 pt | Damage reduction 55% → 70% |
| 3 | 3 pt | Reflects 25% of blocked damage as frost |
| 4 | 4 pt | Improves: area +24%, duration +30%, cooldown −15%. |
| 5 | 5 pt | Improves: area +32%, duration +40%, cooldown −20%. |

---

### 4.3 Earth — Endurance

*Stone, mineral, and the ground that refuses to be moved.*

**Branches:** Stone Manipulation · Defense and Armor · Seismic Manipulation · Mineral and Crystal Mastery

#### Branch: Stone Manipulation

*Rock is patient. Rock also hits extremely hard.*

##### 1. Stone Fist

*A fist of packed gravel, thrown.*

**Combat function —** Short-range heavy hit. Knocks the target back and slightly extends your reach.

| Field | Value |
| --- | --- |
| Type | active · Basic |
| Damage | 30 |
| Range | 12 m |
| Area of effect | — |
| Cooldown | 1.4 s |
| Mana | 6 |
| Duration | — |
| Status effects | knockback 2m |
| Required level | 1 |
| Required mastery | 0 |
| Skill point cost | 1 |
| Prerequisites | None — the branch root. |

**Upgrade levels**

| Rank | Cost | Effect |
| --- | --- | --- |
| 1 | — | Base values as listed. |
| 2 | 2 pt | Damage 30 → 44 |
| 3 | 3 pt | Hits twice at rank 3 |
| 4 | 4 pt | Improves: damage +45%, cooldown −15%. |
| 5 | 5 pt | Improves: damage +60%, cooldown −20%. |

##### 2. Stone Spike

*The ground grows a tooth.*

**Combat function —** Erupts from below a target. Launches and causes bleed on landing.

| Field | Value |
| --- | --- |
| Type | active · Intermediate |
| Damage | 56 |
| Range | 26 m |
| Area of effect | 2 m radius |
| Cooldown | 4 s |
| Mana | 13 |
| Duration | — |
| Status effects | launch · bleed 4s |
| Required level | 3 |
| Required mastery | 2 |
| Skill point cost | 2 |
| Prerequisites | Stone Fist |

**Upgrade levels**

| Rank | Cost | Effect |
| --- | --- | --- |
| 1 | — | Base values as listed. |
| 2 | 2 pt | Two spikes, offset |
| 3 | 3 pt | Bleed stacks twice |
| 4 | 4 pt | Improves: damage +45%, area +24%, cooldown −15%. |
| 5 | 5 pt | Improves: damage +60%, area +32%, cooldown −20%. |

##### 3. Boulder Throw

*Lift a boulder. Throw the boulder. Repeat.*

**Combat function —** Heavy arcing projectile with a large impact radius. Good against groups.

| Field | Value |
| --- | --- |
| Type | active · Advanced |
| Damage | 78 |
| Range | 34 m |
| Area of effect | 4 m radius |
| Cooldown | 7 s |
| Mana | 18 |
| Duration | — |
| Status effects | stagger · knockback |
| Required level | 6 |
| Required mastery | 4 |
| Skill point cost | 3 |
| Prerequisites | Stone Spike |

**Upgrade levels**

| Rank | Cost | Effect |
| --- | --- | --- |
| 1 | — | Base values as listed. |
| 2 | 2 pt | Splash radius 4 → 5.5m |
| 3 | 3 pt | Boulder bounces once |
| 4 | 4 pt | Improves: damage +45%, area +24%, cooldown −15%. |
| 5 | 5 pt | Improves: damage +60%, area +32%, cooldown −20%. |

##### 4. Gravity Well

*Put a small sun of weight in the air and let it pull.*

**Combat function —** Increases gravity in a zone: enemies sink, slow, and cannot jump out.

| Field | Value |
| --- | --- |
| Type | active · Master |
| Damage | 40 |
| Range | 24 m |
| Area of effect | 5 m radius |
| Cooldown | 10 s |
| Mana | 20 |
| Duration | 4 s |
| Status effects | root · slow 50% |
| Required level | 10 |
| Required mastery | 6 |
| Skill point cost | 4 |
| Prerequisites | Boulder Throw |

**Upgrade levels**

| Rank | Cost | Effect |
| --- | --- | --- |
| 1 | — | Base values as listed. |
| 2 | 2 pt | Duration 4 → 6s |
| 3 | 3 pt | Also pulls enemies inward |
| 4 | 4 pt | Improves: damage +45%, area +24%, duration +30%, cooldown −15%. |
| 5 | 5 pt | Improves: damage +60%, area +32%, duration +40%, cooldown −20%. |

##### 5. Cataclysm

*You ask the ground a question it has been waiting to answer.*

**Combat function —** Splits the arena: cracks run outward, everything standing falls, and the field stays broken.

| Field | Value |
| --- | --- |
| Type | ultimate · Ultimate |
| Damage | 170 |
| Range | — |
| Area of effect | 14 m radius |
| Cooldown | 30 s |
| Mana | 46 |
| Duration | 5 s |
| Status effects | stun 2s · crack field · bleed |
| Required level | 14 |
| Required mastery | 8 |
| Skill point cost | 5 |
| Prerequisites | Gravity Well |

**Upgrade levels**

| Rank | Cost | Effect |
| --- | --- | --- |
| 1 | — | Base values as listed. |
| 2 | 2 pt | Cracks persist 10s |
| 3 | 3 pt | Enemies in cracks cannot be healed |
| 4 | 4 pt | Improves: damage +45%, area +24%, duration +30%, cooldown −15%. |
| 5 | 5 pt | Improves: damage +60%, area +32%, duration +40%, cooldown −20%. |

#### Branch: Defense and Armor

*The best offence is not being killed.*

##### 6. Stone Skin

*Grow a shell of granite over your skin.*

**Combat function —** Absorbs a fixed amount of damage over a few seconds. Cheap panic button.

| Field | Value |
| --- | --- |
| Type | active · Basic |
| Damage | — |
| Range | — |
| Area of effect | — |
| Cooldown | 12 s |
| Mana | 15 |
| Duration | 4 s |
| Status effects | absorb 60 |
| Required level | 1 |
| Required mastery | 0 |
| Skill point cost | 1 |
| Prerequisites | None — the branch root. |

**Upgrade levels**

| Rank | Cost | Effect |
| --- | --- | --- |
| 1 | — | Base values as listed. |
| 2 | 2 pt | Absorb 60 → 100 |
| 3 | 3 pt | On break, damage nearby enemies for 30 |
| 4 | 4 pt | Improves: duration +30%, cooldown −15%. |
| 5 | 5 pt | Improves: duration +40%, cooldown −20%. |

##### 7. Bedrock

*You do not move unless you decide to.*

**Combat function —** Take less damage and become entirely immune to knockback and displacement.

| Field | Value |
| --- | --- |
| Type | passive · Intermediate |
| Damage | — |
| Range | — |
| Area of effect | — |
| Cooldown | — |
| Mana | — |
| Duration | — |
| Status effects | — |
| Required level | 3 |
| Required mastery | 2 |
| Skill point cost | 2 |
| Prerequisites | Stone Skin |

**Passive payload**

| Stat | Multiplier |
| --- | --- |
| damage | ×1.03 |
| moveSpeed | ×0.98 |

**Upgrade levels**

| Rank | Cost | Effect |
| --- | --- | --- |
| 1 | — | Base values as listed. |
| 2 | 2 pt | Incoming damage −12% → −18% |
| 3 | 3 pt | Immune to stuns longer than 0.5s |
| 4 | 4 pt | Improves: passive potency +10%. |
| 5 | 5 pt | Improves: passive potency +10%. |

##### 8. Rampart

*A wall of rock, raised in half a second.*

**Combat function —** Blocks projectiles and bodies. Enemies can break it but it takes real effort.

| Field | Value |
| --- | --- |
| Type | active · Advanced |
| Damage | 20 |
| Range | 18 m |
| Area of effect | 4 m radius |
| Cooldown | 9 s |
| Mana | 18 |
| Duration | 7 s |
| Status effects | wall · blocks projectiles |
| Required level | 6 |
| Required mastery | 4 |
| Skill point cost | 3 |
| Prerequisites | Bedrock |

**Upgrade levels**

| Rank | Cost | Effect |
| --- | --- | --- |
| 1 | — | Base values as listed. |
| 2 | 2 pt | Wall height doubles |
| 3 | 3 pt | Two walls at once |
| 4 | 4 pt | Improves: damage +45%, area +24%, duration +30%, cooldown −15%. |
| 5 | 5 pt | Improves: damage +60%, area +32%, duration +40%, cooldown −20%. |

##### 9. Fortress Mind

*Pain is information. You have decided to stop listening.*

**Combat function —** Damage taken builds Resolve; at five stacks you are immune for two seconds.

| Field | Value |
| --- | --- |
| Type | passive · Master |
| Damage | — |
| Range | — |
| Area of effect | — |
| Cooldown | — |
| Mana | — |
| Duration | — |
| Status effects | — |
| Required level | 10 |
| Required mastery | 6 |
| Skill point cost | 4 |
| Prerequisites | Rampart |

**Passive payload**

| Stat | Multiplier |
| --- | --- |
| damage | ×1.06 |
| duration | ×1.15 |

**Upgrade levels**

| Rank | Cost | Effect |
| --- | --- | --- |
| 1 | — | Base values as listed. |
| 2 | 2 pt | Immune 2 → 3s |
| 3 | 3 pt | Stacks also reduce cooldowns 10% |
| 4 | 4 pt | Improves: passive potency +10%. |
| 5 | 5 pt | Improves: passive potency +10%. |

##### 10. Bulwark Stance

*Plant your feet. Become a problem.*

**Combat function —** Root yourself, gain 40% damage reduction, and reflect 30% of melee damage.

| Field | Value |
| --- | --- |
| Type | active · Ultimate |
| Damage | — |
| Range | — |
| Area of effect | — |
| Cooldown | 18 s |
| Mana | 20 |
| Duration | 5 s |
| Status effects | rooted · damage −40% · thorns 30% |
| Required level | 14 |
| Required mastery | 8 |
| Skill point cost | 5 |
| Prerequisites | Fortress Mind |

**Upgrade levels**

| Rank | Cost | Effect |
| --- | --- | --- |
| 1 | — | Base values as listed. |
| 2 | 2 pt | Thorns 30% → 50% |
| 3 | 3 pt | Nearby allies share your reduction |
| 4 | 4 pt | Improves: duration +30%, cooldown −15%. |
| 5 | 5 pt | Improves: duration +40%, cooldown −20%. |

##### 11. Colossus

*Become terrain.*

**Combat function —** A walking monolith: enormous health, slow steps, unstoppable, immune to crowd control.

| Field | Value |
| --- | --- |
| Type | transformation · Transformation |
| Damage | — |
| Range | — |
| Area of effect | — |
| Cooldown | 65 s |
| Mana | 45 |
| Duration | 14 s |
| Status effects | transformed · CC immune · +150% health |
| Required level | 18 |
| Required mastery | 9 |
| Skill point cost | 6 |
| Prerequisites | Fortress Mind |

**Passive payload**

| Stat | Multiplier |
| --- | --- |
| damage | ×1.2 |
| moveSpeed | ×0.82 |
| duration | ×1.3 |

**Upgrade levels**

| Rank | Cost | Effect |
| --- | --- | --- |
| 1 | — | Base values as listed. |
| 2 | 2 pt | Duration 14 → 18s |
| 3 | 3 pt | Melee swings become shockwaves |
| 4 | 4 pt | Improves: duration +30%, cooldown −15%, passive potency +10%. |
| 5 | 5 pt | Improves: duration +40%, cooldown −20%, passive potency +10%. |

##### 12. World Root

*Everything standing here belongs to you now.*

**Combat function —** Root the arena to the caster: enemies cannot leave the radius, you cannot fall below 1 HP.

| Field | Value |
| --- | --- |
| Type | ultimate · Ultimate |
| Damage | 110 |
| Range | — |
| Area of effect | 12 m radius |
| Cooldown | 32 s |
| Mana | 42 |
| Duration | 6 s |
| Status effects | root · shielded · unkillable |
| Required level | 14 |
| Required mastery | 8 |
| Skill point cost | 5 |
| Prerequisites | Fortress Mind |

**Upgrade levels**

| Rank | Cost | Effect |
| --- | --- | --- |
| 1 | — | Base values as listed. |
| 2 | 2 pt | Duration 6 → 9s |
| 3 | 3 pt | Allies inside also cannot be killed |
| 4 | 4 pt | Improves: damage +45%, area +24%, duration +30%, cooldown −15%. |
| 5 | 5 pt | Improves: damage +60%, area +32%, duration +40%, cooldown −20%. |

#### Branch: Seismic Manipulation

*The floor is a weapon and you know its weak points.*

##### 13. Tremor

*A wishbone snap under everything.*

**Combat function —** A short shockwave along the ground that stumbles anything it touches.

| Field | Value |
| --- | --- |
| Type | active · Basic |
| Damage | 36 |
| Range | 22 m |
| Area of effect | 6 m radius |
| Cooldown | 3.5 s |
| Mana | 11 |
| Duration | — |
| Status effects | stagger 1s |
| Required level | 1 |
| Required mastery | 0 |
| Skill point cost | 1 |
| Prerequisites | None — the branch root. |

**Upgrade levels**

| Rank | Cost | Effect |
| --- | --- | --- |
| 1 | — | Base values as listed. |
| 2 | 2 pt | Radius 6 → 8m |
| 3 | 3 pt | Stagger becomes stun 1.2s |
| 4 | 4 pt | Improves: damage +45%, area +24%, cooldown −15%. |
| 5 | 5 pt | Improves: damage +60%, area +32%, cooldown −20%. |

##### 14. Fault Line

*A crack that travels forward very fast.*

**Combat function —** A straight fissure that damages and stuns everything on the line.

| Field | Value |
| --- | --- |
| Type | active · Intermediate |
| Damage | 84 |
| Range | 40 m |
| Area of effect | 2 m radius |
| Cooldown | 11 s |
| Mana | 24 |
| Duration | 2 s |
| Status effects | stun 1s · bleed |
| Required level | 3 |
| Required mastery | 2 |
| Skill point cost | 2 |
| Prerequisites | Tremor |

**Upgrade levels**

| Rank | Cost | Effect |
| --- | --- | --- |
| 1 | — | Base values as listed. |
| 2 | 2 pt | Length 40 → 55m |
| 3 | 3 pt | Leaves lava vents for 4s |
| 4 | 4 pt | Improves: damage +45%, area +24%, duration +30%, cooldown −15%. |
| 5 | 5 pt | Improves: damage +60%, area +32%, duration +40%, cooldown −20%. |

##### 15. Resonance

*The second hit is always worse than the first.*

**Combat function —** Quake abilities echo a weaker second pulse one second later.

| Field | Value |
| --- | --- |
| Type | passive · Advanced |
| Damage | — |
| Range | — |
| Area of effect | — |
| Cooldown | — |
| Mana | — |
| Duration | — |
| Status effects | — |
| Required level | 6 |
| Required mastery | 4 |
| Skill point cost | 3 |
| Prerequisites | Fault Line |

**Passive payload**

| Stat | Multiplier |
| --- | --- |
| aoe | ×1.2 |
| statusPower | ×1.15 |

**Upgrade levels**

| Rank | Cost | Effect |
| --- | --- | --- |
| 1 | — | Base values as listed. |
| 2 | 2 pt | Echo 60% → 80% damage |
| 3 | 3 pt | Echoes stun instead of stagger |
| 4 | 4 pt | Improves: passive potency +10%. |
| 5 | 5 pt | Improves: passive potency +10%. |

##### 16. Sinkhole

*A hole that is very fond of ankles.*

**Combat function —** Creates a depression that slows movement and traps enemies at its centre.

| Field | Value |
| --- | --- |
| Type | active · Master |
| Damage | 48 |
| Range | 28 m |
| Area of effect | 4 m radius |
| Cooldown | 14 s |
| Mana | 20 |
| Duration | 5 s |
| Status effects | root 2s · crushed |
| Required level | 10 |
| Required mastery | 6 |
| Skill point cost | 4 |
| Prerequisites | Resonance |

**Upgrade levels**

| Rank | Cost | Effect |
| --- | --- | --- |
| 1 | — | Base values as listed. |
| 2 | 2 pt | Sinkhole grows over time |
| 3 | 3 pt | Deals heavy damage when it collapses |
| 4 | 4 pt | Improves: damage +45%, area +24%, duration +30%, cooldown −15%. |
| 5 | 5 pt | Improves: damage +60%, area +32%, duration +40%, cooldown −20%. |

##### 17. Seismic Slam

*Both hands down. Everything up.*

**Combat function —** Radial slam that damages, stuns, and knocks back in all directions around you.

| Field | Value |
| --- | --- |
| Type | active · Ultimate |
| Damage | 120 |
| Range | — |
| Area of effect | 7 m radius |
| Cooldown | 18 s |
| Mana | 28 |
| Duration | — |
| Status effects | stun 1.5s · knockback · stagger |
| Required level | 14 |
| Required mastery | 8 |
| Skill point cost | 5 |
| Prerequisites | Sinkhole |

**Upgrade levels**

| Rank | Cost | Effect |
| --- | --- | --- |
| 1 | — | Base values as listed. |
| 2 | 2 pt | Radius 7 → 10m |
| 3 | 3 pt | Refunds 50% cooldown if it hits three targets |
| 4 | 4 pt | Improves: damage +45%, area +24%, cooldown −15%. |
| 5 | 5 pt | Improves: damage +60%, area +32%, cooldown −20%. |

##### 18. Orogeny

*Mountains are made in front of you, right now.*

**Combat function —** Raises a ring of stone pillars that encloses the arena block, crushing anything inside.

| Field | Value |
| --- | --- |
| Type | ultimate · Ultimate |
| Damage | 160 |
| Range | 30 m |
| Area of effect | 10 m radius |
| Cooldown | 34 s |
| Mana | 46 |
| Duration | 6 s |
| Status effects | trapped · crushed · stunned |
| Required level | 14 |
| Required mastery | 8 |
| Skill point cost | 5 |
| Prerequisites | Sinkhole |

**Upgrade levels**

| Rank | Cost | Effect |
| --- | --- | --- |
| 1 | — | Base values as listed. |
| 2 | 2 pt | Pillars persist 10s |
| 3 | 3 pt | Pillars can be detonated for a second hit |
| 4 | 4 pt | Improves: damage +45%, area +24%, duration +30%, cooldown −15%. |
| 5 | 5 pt | Improves: damage +60%, area +32%, duration +40%, cooldown −20%. |

#### Branch: Mineral and Crystal Mastery

*Harder, sharper, and worth considerably more than you.*

##### 19. Ore Vein

*There is always something worth taking from a corpse.*

**Combat function —** Enemies you kill drop shards that briefly boost your next hit.

| Field | Value |
| --- | --- |
| Type | passive · Basic |
| Damage | — |
| Range | — |
| Area of effect | — |
| Cooldown | — |
| Mana | — |
| Duration | — |
| Status effects | — |
| Required level | 1 |
| Required mastery | 0 |
| Skill point cost | 1 |
| Prerequisites | None — the branch root. |

**Passive payload**

| Stat | Multiplier |
| --- | --- |
| crit | ×0.12 |
| damage | ×1.05 |

**Upgrade levels**

| Rank | Cost | Effect |
| --- | --- | --- |
| 1 | — | Base values as listed. |
| 2 | 2 pt | Shard bonus +15% → +25% |
| 3 | 3 pt | Kills restore 8 mana |
| 4 | 4 pt | Improves: passive potency +10%. |
| 5 | 5 pt | Improves: passive potency +10%. |

##### 20. Crystal Barbs

*A fan of shards, thrown by someone who does not miss.*

**Combat function —** Fires a cone of crystal shards that bleed and stagger.

| Field | Value |
| --- | --- |
| Type | active · Intermediate |
| Damage | 64 |
| Range | 32 m |
| Area of effect | 3 m radius |
| Cooldown | 4.5 s |
| Mana | 15 |
| Duration | — |
| Status effects | bleed 5s · stagger |
| Required level | 3 |
| Required mastery | 2 |
| Skill point cost | 2 |
| Prerequisites | Ore Vein |

**Upgrade levels**

| Rank | Cost | Effect |
| --- | --- | --- |
| 1 | — | Base values as listed. |
| 2 | 2 pt | Eight shards instead of five |
| 3 | 3 pt | Shards ricochet once |
| 4 | 4 pt | Improves: damage +45%, area +24%, cooldown −15%. |
| 5 | 5 pt | Improves: damage +60%, area +32%, cooldown −20%. |

##### 21. Monolith

*A pillar that taunts and punishes.*

**Combat function —** Plants a monolith that taunts enemies and pulses damage every second.

| Field | Value |
| --- | --- |
| Type | active · Advanced |
| Damage | 40 |
| Range | 18 m |
| Area of effect | 8 m radius |
| Cooldown | 18 s |
| Mana | 24 |
| Duration | 8 s |
| Status effects | taunt · pulse 8/s |
| Required level | 6 |
| Required mastery | 4 |
| Skill point cost | 3 |
| Prerequisites | Crystal Barbs |

**Upgrade levels**

| Rank | Cost | Effect |
| --- | --- | --- |
| 1 | — | Base values as listed. |
| 2 | 2 pt | Pulse 8 → 12/s |
| 3 | 3 pt | Monolith can be detonated for 110 |
| 4 | 4 pt | Improves: damage +45%, area +24%, duration +30%, cooldown −15%. |
| 5 | 5 pt | Improves: damage +60%, area +32%, duration +40%, cooldown −20%. |

##### 22. Gemcraft

*You know exactly which facet takes the weight.*

**Combat function —** Crystal attacks gain damage and pierce one extra target.

| Field | Value |
| --- | --- |
| Type | passive · Master |
| Damage | — |
| Range | — |
| Area of effect | — |
| Cooldown | — |
| Mana | — |
| Duration | — |
| Status effects | — |
| Required level | 10 |
| Required mastery | 6 |
| Skill point cost | 4 |
| Prerequisites | Monolith |

**Passive payload**

| Stat | Multiplier |
| --- | --- |
| damage | ×1.2 |
| range | ×1.1 |

**Upgrade levels**

| Rank | Cost | Effect |
| --- | --- | --- |
| 1 | — | Base values as listed. |
| 2 | 2 pt | Pierce two targets |
| 3 | 3 pt | Crystal crits bleed for 6/s |
| 4 | 4 pt | Improves: passive potency +10%. |
| 5 | 5 pt | Improves: passive potency +10%. |

##### 23. Prismatic Shard

*Glass that has been given instructions.*

**Combat function —** A shard that splits into three on impact, each targeting a different enemy.

| Field | Value |
| --- | --- |
| Type | active · Ultimate |
| Damage | 72 |
| Range | 28 m |
| Area of effect | 3 m radius |
| Cooldown | 9 s |
| Mana | 22 |
| Duration | — |
| Status effects | bleed · sunder armour 30% |
| Required level | 14 |
| Required mastery | 8 |
| Skill point cost | 5 |
| Prerequisites | Gemcraft |

**Upgrade levels**

| Rank | Cost | Effect |
| --- | --- | --- |
| 1 | — | Base values as listed. |
| 2 | 2 pt | Splits into five |
| 3 | 3 pt | Each split shard crits independently |
| 4 | 4 pt | Improves: damage +45%, area +24%, cooldown −15%. |
| 5 | 5 pt | Improves: damage +60%, area +32%, cooldown −20%. |

##### 24. Crystal Guardian

*It was here before you and will be here after.*

**Combat function —** Summons a crystal construct that fights for 20 seconds and taunts every 4s.

| Field | Value |
| --- | --- |
| Type | ultimate · Ultimate |
| Damage | 100 |
| Range | 20 m |
| Area of effect | 8 m radius |
| Cooldown | 40 s |
| Mana | 40 |
| Duration | 20 s |
| Status effects | summon · taunt · crush |
| Required level | 14 |
| Required mastery | 8 |
| Skill point cost | 5 |
| Prerequisites | Gemcraft |

**Upgrade levels**

| Rank | Cost | Effect |
| --- | --- | --- |
| 1 | — | Base values as listed. |
| 2 | 2 pt | Guardian health +60% |
| 3 | 3 pt | Guardian casts Crystal Barbs itself |
| 4 | 4 pt | Improves: damage +45%, area +24%, duration +30%, cooldown −15%. |
| 5 | 5 pt | Improves: damage +60%, area +32%, duration +40%, cooldown −20%. |

##### 25. Geode Heart

*Your heart is a stone and it is full of knives.*

**Combat function —** Encases you in a geode: immune for 2s, then the geode explodes for massive area damage.

| Field | Value |
| --- | --- |
| Type | ultimate · Ultimate |
| Damage | 210 |
| Range | — |
| Area of effect | 9 m radius |
| Cooldown | 38 s |
| Mana | 44 |
| Duration | 2 s |
| Status effects | invulnerable 2s · shatter · bleed |
| Required level | 14 |
| Required mastery | 8 |
| Skill point cost | 5 |
| Prerequisites | Gemcraft |

**Upgrade levels**

| Rank | Cost | Effect |
| --- | --- | --- |
| 1 | — | Base values as listed. |
| 2 | 2 pt | Shatter radius 9 → 12m |
| 3 | 3 pt | Leaves crystal shards that bleed for 10s |
| 4 | 4 pt | Improves: damage +45%, area +24%, duration +30%, cooldown −15%. |
| 5 | 5 pt | Improves: damage +60%, area +32%, duration +40%, cooldown −20%. |

---

### 4.4 Air — Momentum

*Wind, arc, and the speed to arrive before the thought.*

**Branches:** Wind Manipulation · Mobility · Storm and Lightning · Atmospheric Mastery

#### Branch: Wind Manipulation

*Air does not need to be heavy to move you.*

##### 1. Gust

*A shove with the whole sky behind it.*

**Combat function —** A burst of wind that pushes enemies back and interrupts casts.

| Field | Value |
| --- | --- |
| Type | active · Basic |
| Damage | 14 |
| Range | 20 m |
| Area of effect | 3 m radius |
| Cooldown | 1.2 s |
| Mana | 4 |
| Duration | — |
| Status effects | push 4m · interrupt |
| Required level | 1 |
| Required mastery | 0 |
| Skill point cost | 1 |
| Prerequisites | None — the branch root. |

**Upgrade levels**

| Rank | Cost | Effect |
| --- | --- | --- |
| 1 | — | Base values as listed. |
| 2 | 2 pt | Push 4 → 7m |
| 3 | 3 pt | Interrupts cannot be re-cast for 2s |
| 4 | 4 pt | Improves: damage +45%, area +24%, cooldown −15%. |
| 5 | 5 pt | Improves: damage +60%, area +32%, cooldown −20%. |

##### 2. Cutting Wind

*A blade of air. It does not need to be sharp.*

**Combat function —** Fast projectile that bleeds and ignores armour.

| Field | Value |
| --- | --- |
| Type | active · Intermediate |
| Damage | 32 |
| Range | 30 m |
| Area of effect | — |
| Cooldown | 1.3 s |
| Mana | 6 |
| Duration | — |
| Status effects | bleed 3s · armour-piercing |
| Required level | 3 |
| Required mastery | 2 |
| Skill point cost | 2 |
| Prerequisites | Gust |

**Upgrade levels**

| Rank | Cost | Effect |
| --- | --- | --- |
| 1 | — | Base values as listed. |
| 2 | 2 pt | Damage 32 → 44 |
| 3 | 3 pt | Fires a second blade behind them |
| 4 | 4 pt | Improves: damage +45%, cooldown −15%. |
| 5 | 5 pt | Improves: damage +60%, cooldown −20%. |

##### 3. Vacuum Lance

*A spear of nothing at all.*

**Combat function —** Pierces a whole line of enemies and silences whoever it touches.

| Field | Value |
| --- | --- |
| Type | active · Advanced |
| Damage | 78 |
| Range | 44 m |
| Area of effect | — |
| Cooldown | 8 s |
| Mana | 20 |
| Duration | — |
| Status effects | pierce · silence 2s |
| Required level | 6 |
| Required mastery | 4 |
| Skill point cost | 3 |
| Prerequisites | Cutting Wind |

**Upgrade levels**

| Rank | Cost | Effect |
| --- | --- | --- |
| 1 | — | Base values as listed. |
| 2 | 2 pt | Silence 2 → 3.5s |
| 3 | 3 pt | Pierces through walls and ramparts |
| 4 | 4 pt | Improves: damage +45%, cooldown −15%. |
| 5 | 5 pt | Improves: damage +60%, cooldown −20%. |

##### 4. Twister

*A small furious rotation that picks a target and commits.*

**Combat function —** A vortex that follows the nearest enemy, lifting and slowing them.

| Field | Value |
| --- | --- |
| Type | active · Master |
| Damage | 48 |
| Range | 24 m |
| Area of effect | 3 m radius |
| Cooldown | 9 s |
| Mana | 18 |
| Duration | 5 s |
| Status effects | lift · slow 40% |
| Required level | 10 |
| Required mastery | 6 |
| Skill point cost | 4 |
| Prerequisites | Vacuum Lance |

**Upgrade levels**

| Rank | Cost | Effect |
| --- | --- | --- |
| 1 | — | Base values as listed. |
| 2 | 2 pt | Vortex velocity doubles |
| 3 | 3 pt | Vortex splits into two |
| 4 | 4 pt | Improves: damage +45%, area +24%, duration +30%, cooldown −15%. |
| 5 | 5 pt | Improves: damage +60%, area +32%, duration +40%, cooldown −20%. |

##### 5. Tempest

*A storm you can walk inside of.*

**Combat function —** A persistent storm around the caster: constant chain strikes, constant noise, no escape.

| Field | Value |
| --- | --- |
| Type | ultimate · Ultimate |
| Damage | 140 |
| Range | — |
| Area of effect | 11 m radius |
| Cooldown | 28 s |
| Mana | 44 |
| Duration | 6 s |
| Status effects | chain · blind · push |
| Required level | 14 |
| Required mastery | 8 |
| Skill point cost | 5 |
| Prerequisites | Twister |

**Upgrade levels**

| Rank | Cost | Effect |
| --- | --- | --- |
| 1 | — | Base values as listed. |
| 2 | 2 pt | Duration 6 → 9s |
| 3 | 3 pt | Storm follows you exactly |
| 4 | 4 pt | Improves: damage +45%, area +24%, duration +30%, cooldown −15%. |
| 5 | 5 pt | Improves: damage +60%, area +32%, duration +40%, cooldown −20%. |

#### Branch: Mobility

*Arrive first. Decide later.*

##### 6. Blink

*Not a teleport. A very fast step.*

**Combat function —** Instant 10m translation in the direction you are moving. No damage.

| Field | Value |
| --- | --- |
| Type | active · Basic |
| Damage | — |
| Range | 10 m |
| Area of effect | — |
| Cooldown | 6 s |
| Mana | 10 |
| Duration | — |
| Status effects | teleport |
| Required level | 1 |
| Required mastery | 0 |
| Skill point cost | 1 |
| Prerequisites | None — the branch root. |

**Upgrade levels**

| Rank | Cost | Effect |
| --- | --- | --- |
| 1 | — | Base values as listed. |
| 2 | 2 pt | Range 10 → 14m |
| 3 | 3 pt | Leaves a brief decoy behind |
| 4 | 4 pt | Improves: cooldown −15%. |
| 5 | 5 pt | Improves: cooldown −20%. |

##### 7. Lightfoot

*You have stopped fully touching the ground.*

**Combat function —** Gain a second air-hop, move faster, and shave a little off every cooldown.

| Field | Value |
| --- | --- |
| Type | passive · Intermediate |
| Damage | — |
| Range | — |
| Area of effect | — |
| Cooldown | — |
| Mana | — |
| Duration | — |
| Status effects | — |
| Required level | 3 |
| Required mastery | 2 |
| Skill point cost | 2 |
| Prerequisites | Blink |

**Passive payload**

| Stat | Multiplier |
| --- | --- |
| moveSpeed | ×1.1 |
| cooldown | ×0.9 |

**Upgrade levels**

| Rank | Cost | Effect |
| --- | --- | --- |
| 1 | — | Base values as listed. |
| 2 | 2 pt | Cooldown −10% → −16% |
| 3 | 3 pt | Dodging refunds 1s of cooldown |
| 4 | 4 pt | Improves: passive potency +10%. |
| 5 | 5 pt | Improves: passive potency +10%. |

##### 8. Updraft

*The ground lets go of you.*

**Combat function —** Launch yourself high; enemies beneath take damage and are knocked down.

| Field | Value |
| --- | --- |
| Type | active · Advanced |
| Damage | 34 |
| Range | 12 m |
| Area of effect | 3 m radius |
| Cooldown | 7 s |
| Mana | 12 |
| Duration | — |
| Status effects | launch · slow-fall |
| Required level | 6 |
| Required mastery | 4 |
| Skill point cost | 3 |
| Prerequisites | Lightfoot |

**Upgrade levels**

| Rank | Cost | Effect |
| --- | --- | --- |
| 1 | — | Base values as listed. |
| 2 | 2 pt | Grants slow-fall 4s |
| 3 | 3 pt | Landing creates a shockwave |
| 4 | 4 pt | Improves: damage +45%, area +24%, cooldown −15%. |
| 5 | 5 pt | Improves: damage +60%, area +32%, cooldown −20%. |

##### 9. Hurricane Dash

*You arrive and drag everyone with you.*

**Combat function —** Dash forward, dragging every enemy you pass toward your destination.

| Field | Value |
| --- | --- |
| Type | active · Master |
| Damage | 52 |
| Range | 14 m |
| Area of effect | 3 m radius |
| Cooldown | 9 s |
| Mana | 16 |
| Duration | — |
| Status effects | pull · stagger |
| Required level | 10 |
| Required mastery | 6 |
| Skill point cost | 4 |
| Prerequisites | Updraft |

**Upgrade levels**

| Rank | Cost | Effect |
| --- | --- | --- |
| 1 | — | Base values as listed. |
| 2 | 2 pt | Dash twice |
| 3 | 3 pt | Enemies dragged take bleed damage |
| 4 | 4 pt | Improves: damage +45%, area +24%, cooldown −15%. |
| 5 | 5 pt | Improves: damage +60%, area +32%, cooldown −20%. |

##### 10. Windform

*Become the thing that moves around obstacles.*

**Combat function —** Turn to wind: untouchable for a moment, extremely fast, immune to projectiles.

| Field | Value |
| --- | --- |
| Type | transformation · Transformation |
| Damage | — |
| Range | — |
| Area of effect | — |
| Cooldown | 62 s |
| Mana | 36 |
| Duration | 10 s |
| Status effects | transformed · untargetable · immune to projectiles |
| Required level | 18 |
| Required mastery | 9 |
| Skill point cost | 6 |
| Prerequisites | Hurricane Dash |

**Passive payload**

| Stat | Multiplier |
| --- | --- |
| moveSpeed | ×1.4 |
| cooldown | ×0.85 |

**Upgrade levels**

| Rank | Cost | Effect |
| --- | --- | --- |
| 1 | — | Base values as listed. |
| 2 | 2 pt | Duration 10 → 14s |
| 3 | 3 pt | Can pass through walls in form |
| 4 | 4 pt | Improves: duration +30%, cooldown −15%, passive potency +10%. |
| 5 | 5 pt | Improves: duration +40%, cooldown −20%, passive potency +10%. |

##### 11. Skybreak

*Something above you is falling very fast.*

**Combat function —** A column of pressure drops from the sky onto a target area, crushing everything.

| Field | Value |
| --- | --- |
| Type | ultimate · Ultimate |
| Damage | 160 |
| Range | 40 m |
| Area of effect | 8 m radius |
| Cooldown | 26 s |
| Mana | 40 |
| Duration | — |
| Status effects | launch 8m · stun 1.5s |
| Required level | 14 |
| Required mastery | 8 |
| Skill point cost | 5 |
| Prerequisites | Hurricane Dash |

**Upgrade levels**

| Rank | Cost | Effect |
| --- | --- | --- |
| 1 | — | Base values as listed. |
| 2 | 2 pt | Three columns in sequence |
| 3 | 3 pt | Column leaves a vacuum field |
| 4 | 4 pt | Improves: damage +45%, area +24%, cooldown −15%. |
| 5 | 5 pt | Improves: damage +60%, area +32%, cooldown −20%. |

#### Branch: Storm and Lightning

*Charge, arc, and the smell just before rain.*

##### 12. Static Jolt

*A small insult of electricity.*

**Combat function —** Quick arc that chains to one extra target. Cheap, spammable.

| Field | Value |
| --- | --- |
| Type | active · Basic |
| Damage | 22 |
| Range | 30 m |
| Area of effect | — |
| Cooldown | 0.9 s |
| Mana | 5 |
| Duration | — |
| Status effects | chain · shock |
| Required level | 1 |
| Required mastery | 0 |
| Skill point cost | 1 |
| Prerequisites | None — the branch root. |

**Upgrade levels**

| Rank | Cost | Effect |
| --- | --- | --- |
| 1 | — | Base values as listed. |
| 2 | 2 pt | Chains twice |
| 3 | 3 pt | Shocked enemies take +20% lightning |
| 4 | 4 pt | Improves: damage +45%, cooldown −15%. |
| 5 | 5 pt | Improves: damage +60%, cooldown −20%. |

##### 13. Thunderclap

*Two hands together and the room goes quiet.*

**Combat function —** A deafening burst that stuns in a radius, harder at the centre.

| Field | Value |
| --- | --- |
| Type | active · Intermediate |
| Damage | 52 |
| Range | 14 m |
| Area of effect | 5 m radius |
| Cooldown | 8 s |
| Mana | 18 |
| Duration | — |
| Status effects | stun 1.2s · deafen |
| Required level | 3 |
| Required mastery | 2 |
| Skill point cost | 2 |
| Prerequisites | Static Jolt |

**Upgrade levels**

| Rank | Cost | Effect |
| --- | --- | --- |
| 1 | — | Base values as listed. |
| 2 | 2 pt | Stun 1.2 → 2s |
| 3 | 3 pt | Also silences for 2s |
| 4 | 4 pt | Improves: damage +45%, area +24%, cooldown −15%. |
| 5 | 5 pt | Improves: damage +60%, area +32%, cooldown −20%. |

##### 14. Conductive

*You have made yourself the path of least resistance.*

**Combat function —** Lightning chains one extra target and ignores 15% of resistance.

| Field | Value |
| --- | --- |
| Type | passive · Advanced |
| Damage | — |
| Range | — |
| Area of effect | — |
| Cooldown | — |
| Mana | — |
| Duration | — |
| Status effects | — |
| Required level | 6 |
| Required mastery | 4 |
| Skill point cost | 3 |
| Prerequisites | Thunderclap |

**Passive payload**

| Stat | Multiplier |
| --- | --- |
| damage | ×1.12 |
| aoe | ×1.1 |

**Upgrade levels**

| Rank | Cost | Effect |
| --- | --- | --- |
| 1 | — | Base values as listed. |
| 2 | 2 pt | Ignores 25% resistance |
| 3 | 3 pt | Chain hits have 20% crit chance |
| 4 | 4 pt | Improves: passive potency +10%. |
| 5 | 5 pt | Improves: passive potency +10%. |

##### 15. Lightning Lance

*Straight, bright, and gone before the sound arrives.*

**Combat function —** A line of lightning that stuns the first target and chains to two more.

| Field | Value |
| --- | --- |
| Type | active · Master |
| Damage | 96 |
| Range | 38 m |
| Area of effect | — |
| Cooldown | 9 s |
| Mana | 22 |
| Duration | — |
| Status effects | stun 1s · chain · shock |
| Required level | 10 |
| Required mastery | 6 |
| Skill point cost | 4 |
| Prerequisites | Conductive |

**Upgrade levels**

| Rank | Cost | Effect |
| --- | --- | --- |
| 1 | — | Base values as listed. |
| 2 | 2 pt | Chains to four |
| 3 | 3 pt | Pierces through everything in line |
| 4 | 4 pt | Improves: damage +45%, cooldown −15%. |
| 5 | 5 pt | Improves: damage +60%, cooldown −20%. |

##### 16. Storm Cage

*A cage made of things that want to touch you.*

**Combat function —** Traps a target in a lightning cage that damages on entry and exit.

| Field | Value |
| --- | --- |
| Type | active · Ultimate |
| Damage | 76 |
| Range | 26 m |
| Area of effect | 3 m radius |
| Cooldown | 14 s |
| Mana | 26 |
| Duration | 5 s |
| Status effects | trapped · shock · silence |
| Required level | 14 |
| Required mastery | 8 |
| Skill point cost | 5 |
| Prerequisites | Lightning Lance |

**Upgrade levels**

| Rank | Cost | Effect |
| --- | --- | --- |
| 1 | — | Base values as listed. |
| 2 | 2 pt | Cage damages every 2s |
| 3 | 3 pt | Cage can be detonated for 90 |
| 4 | 4 pt | Improves: damage +45%, area +24%, duration +30%, cooldown −15%. |
| 5 | 5 pt | Improves: damage +60%, area +32%, duration +40%, cooldown −20%. |

##### 17. Thunder God

*For eight seconds the sky answers to you.*

**Combat function —** Every 1.5s a massive bolt strikes a random nearby enemy. You cannot be hit while it lasts.

| Field | Value |
| --- | --- |
| Type | ultimate · Ultimate |
| Damage | 200 |
| Range | — |
| Area of effect | 12 m radius |
| Cooldown | 36 s |
| Mana | 48 |
| Duration | 8 s |
| Status effects | invulnerable · chain · stun |
| Required level | 14 |
| Required mastery | 8 |
| Skill point cost | 5 |
| Prerequisites | Lightning Lance |

**Upgrade levels**

| Rank | Cost | Effect |
| --- | --- | --- |
| 1 | — | Base values as listed. |
| 2 | 2 pt | Bolt interval 1.5 → 1s |
| 3 | 3 pt | Bolts split three ways |
| 4 | 4 pt | Improves: damage +45%, area +24%, duration +30%, cooldown −15%. |
| 5 | 5 pt | Improves: damage +60%, area +32%, duration +40%, cooldown −20%. |

#### Branch: Atmospheric Mastery

*Weather is a mood, and you are in a bad one.*

##### 18. Breathless

*There is no air in that sphere. You put it elsewhere.*

**Combat function —** Vacuum sphere: enemies inside cannot cast and suffocate slowly.

| Field | Value |
| --- | --- |
| Type | active · Basic |
| Damage | 30 |
| Range | 22 m |
| Area of effect | 4 m radius |
| Cooldown | 14 s |
| Mana | 24 |
| Duration | 3 s |
| Status effects | silence · suffocate 10/s |
| Required level | 1 |
| Required mastery | 0 |
| Skill point cost | 1 |
| Prerequisites | None — the branch root. |

**Upgrade levels**

| Rank | Cost | Effect |
| --- | --- | --- |
| 1 | — | Base values as listed. |
| 2 | 2 pt | Duration 3 → 4.5s |
| 3 | 3 pt | Sphere follows the caster |
| 4 | 4 pt | Improves: damage +45%, area +24%, duration +30%, cooldown −15%. |
| 5 | 5 pt | Improves: damage +60%, area +32%, duration +40%, cooldown −20%. |

##### 19. Eye of the Storm

*You stand in the middle and nothing touches you.*

**Combat function —** Immune to knockback; gain damage while inside your own storms.

| Field | Value |
| --- | --- |
| Type | passive · Intermediate |
| Damage | — |
| Range | — |
| Area of effect | — |
| Cooldown | — |
| Mana | — |
| Duration | — |
| Status effects | — |
| Required level | 3 |
| Required mastery | 2 |
| Skill point cost | 2 |
| Prerequisites | Breathless |

**Passive payload**

| Stat | Multiplier |
| --- | --- |
| damage | ×1.15 |
| moveSpeed | ×1.05 |

**Upgrade levels**

| Rank | Cost | Effect |
| --- | --- | --- |
| 1 | — | Base values as listed. |
| 2 | 2 pt | Damage +15% → +22% |
| 3 | 3 pt | Storms heal you for 4/s |
| 4 | 4 pt | Improves: passive potency +10%. |
| 5 | 5 pt | Improves: passive potency +10%. |

##### 20. Cyclone Wall

*A wall that moves and hurts.*

**Combat function —** A travelling wall of wind that pushes enemies and blocks projectiles.

| Field | Value |
| --- | --- |
| Type | active · Advanced |
| Damage | 60 |
| Range | 30 m |
| Area of effect | 8 m radius |
| Cooldown | 16 s |
| Mana | 24 |
| Duration | 6 s |
| Status effects | push · block · blind |
| Required level | 6 |
| Required mastery | 4 |
| Skill point cost | 3 |
| Prerequisites | Eye of the Storm |

**Upgrade levels**

| Rank | Cost | Effect |
| --- | --- | --- |
| 1 | — | Base values as listed. |
| 2 | 2 pt | Wall width doubles |
| 3 | 3 pt | Wall reverses direction on contact |
| 4 | 4 pt | Improves: damage +45%, area +24%, duration +30%, cooldown −15%. |
| 5 | 5 pt | Improves: damage +60%, area +32%, duration +40%, cooldown −20%. |

##### 21. Pressure Drop

*Your ears pop a moment before everything does.*

**Combat function —** Drops pressure in a wide area, staggering and deafening everything inside.

| Field | Value |
| --- | --- |
| Type | active · Master |
| Damage | 70 |
| Range | 30 m |
| Area of effect | 7 m radius |
| Cooldown | 12 s |
| Mana | 22 |
| Duration | — |
| Status effects | stagger · deafen 4s · vulnerable |
| Required level | 10 |
| Required mastery | 6 |
| Skill point cost | 4 |
| Prerequisites | Cyclone Wall |

**Upgrade levels**

| Rank | Cost | Effect |
| --- | --- | --- |
| 1 | — | Base values as listed. |
| 2 | 2 pt | Vulnerability 3 → 5s |
| 3 | 3 pt | Detonates again after 3s |
| 4 | 4 pt | Improves: damage +45%, area +24%, cooldown −15%. |
| 5 | 5 pt | Improves: damage +60%, area +32%, cooldown −20%. |

##### 22. Supercell

*A rotating storm that has decided the arena is its home.*

**Combat function —** A slow-moving supercell that follows enemies, striking and lifting constantly.

| Field | Value |
| --- | --- |
| Type | ultimate · Ultimate |
| Damage | 180 |
| Range | 40 m |
| Area of effect | 12 m radius |
| Cooldown | 34 s |
| Mana | 46 |
| Duration | 8 s |
| Status effects | lift · chain · hail |
| Required level | 14 |
| Required mastery | 8 |
| Skill point cost | 5 |
| Prerequisites | Pressure Drop |

**Upgrade levels**

| Rank | Cost | Effect |
| --- | --- | --- |
| 1 | — | Base values as listed. |
| 2 | 2 pt | Duration 8 → 12s |
| 3 | 3 pt | Spawns two smaller cells |
| 4 | 4 pt | Improves: damage +45%, area +24%, duration +30%, cooldown −15%. |
| 5 | 5 pt | Improves: damage +60%, area +32%, duration +40%, cooldown −20%. |

##### 23. Stormbound Form

*You are the weather now.*

**Combat function —** Form of living storm: near-permanent chain lightning, huge speed, reduced cooldowns.

| Field | Value |
| --- | --- |
| Type | transformation · Transformation |
| Damage | — |
| Range | — |
| Area of effect | — |
| Cooldown | 58 s |
| Mana | 42 |
| Duration | 12 s |
| Status effects | transformed · chain aura · haste |
| Required level | 18 |
| Required mastery | 9 |
| Skill point cost | 6 |
| Prerequisites | Pressure Drop |

**Passive payload**

| Stat | Multiplier |
| --- | --- |
| damage | ×1.3 |
| moveSpeed | ×1.25 |
| cooldown | ×0.8 |

**Upgrade levels**

| Rank | Cost | Effect |
| --- | --- | --- |
| 1 | — | Base values as listed. |
| 2 | 2 pt | Duration 12 → 16s |
| 3 | 3 pt | Aura strikes every 1.2s |
| 4 | 4 pt | Improves: duration +30%, cooldown −15%, passive potency +10%. |
| 5 | 5 pt | Improves: duration +40%, cooldown −20%, passive potency +10%. |

---

### 4.5 Light — Consecration

*Purification, wards, and the healing that costs you nothing.*

**Branches:** Radiant Attacks · Healing and Restoration · Holy Protection · Celestial Mastery

#### Branch: Radiant Attacks

*Light that has been asked to do damage. It agrees politely.*

##### 1. Searing Ray

*A thin beam of very focused daylight.*

**Combat function —** Beam that deals bonus damage to cursed or undead targets and reveals them.

| Field | Value |
| --- | --- |
| Type | active · Basic |
| Damage | 30 |
| Range | 36 m |
| Area of effect | — |
| Cooldown | 1.2 s |
| Mana | 7 |
| Duration | — |
| Status effects | reveal · burn 3s · +50% vs cursed |
| Required level | 1 |
| Required mastery | 0 |
| Skill point cost | 1 |
| Prerequisites | None — the branch root. |

**Upgrade levels**

| Rank | Cost | Effect |
| --- | --- | --- |
| 1 | — | Base values as listed. |
| 2 | 2 pt | Damage 30 → 42 |
| 3 | 3 pt | Beam pierces one target |
| 4 | 4 pt | Improves: damage +45%, cooldown −15%. |
| 5 | 5 pt | Improves: damage +60%, cooldown −20%. |

##### 2. Judgement

*A pillar of light with a name attached to it.*

**Combat function —** Marks a target; marked enemies take 20% more damage from every source.

| Field | Value |
| --- | --- |
| Type | active · Intermediate |
| Damage | 68 |
| Range | 34 m |
| Area of effect | — |
| Cooldown | 9 s |
| Mana | 20 |
| Duration | — |
| Status effects | mark 8s · +20% damage taken |
| Required level | 3 |
| Required mastery | 2 |
| Skill point cost | 2 |
| Prerequisites | Searing Ray |

**Upgrade levels**

| Rank | Cost | Effect |
| --- | --- | --- |
| 1 | — | Base values as listed. |
| 2 | 2 pt | Mark 8 → 12s |
| 3 | 3 pt | Marked enemies cannot stealth |
| 4 | 4 pt | Improves: damage +45%, cooldown −15%. |
| 5 | 5 pt | Improves: damage +60%, cooldown −20%. |

##### 3. Holy Lance

*A spear of solid sunlight, thrown straight.*

**Combat function —** Long-range piercing lance. Pierces and burns, extra vs Dark.

| Field | Value |
| --- | --- |
| Type | active · Advanced |
| Damage | 90 |
| Range | 44 m |
| Area of effect | — |
| Cooldown | 8 s |
| Mana | 24 |
| Duration | — |
| Status effects | pierce · burn · +80% vs Dark |
| Required level | 6 |
| Required mastery | 4 |
| Skill point cost | 3 |
| Prerequisites | Judgement |

**Upgrade levels**

| Rank | Cost | Effect |
| --- | --- | --- |
| 1 | — | Base values as listed. |
| 2 | 2 pt | Pierces two targets |
| 3 | 3 pt | Leaves a burning holy trail |
| 4 | 4 pt | Improves: damage +45%, cooldown −15%. |
| 5 | 5 pt | Improves: damage +60%, cooldown −20%. |

##### 4. Inner Sun

*You have your own light source and it is not decorative.*

**Combat function —** Light spells gain range and pierce one enemy.

| Field | Value |
| --- | --- |
| Type | passive · Master |
| Damage | — |
| Range | — |
| Area of effect | — |
| Cooldown | — |
| Mana | — |
| Duration | — |
| Status effects | — |
| Required level | 10 |
| Required mastery | 6 |
| Skill point cost | 4 |
| Prerequisites | Holy Lance |

**Passive payload**

| Stat | Multiplier |
| --- | --- |
| range | ×1.2 |
| damage | ×1.1 |

**Upgrade levels**

| Rank | Cost | Effect |
| --- | --- | --- |
| 1 | — | Base values as listed. |
| 2 | 2 pt | Range +20% → +30% |
| 3 | 3 pt | Light spells ignore Dark resistance |
| 4 | 4 pt | Improves: passive potency +10%. |
| 5 | 5 pt | Improves: passive potency +10%. |

##### 5. Sunburst

*You stop holding it in.*

**Combat function —** A blinding flash that stuns and reveals every enemy in a wide radius.

| Field | Value |
| --- | --- |
| Type | ultimate · Ultimate |
| Damage | 90 |
| Range | — |
| Area of effect | 10 m radius |
| Cooldown | 24 s |
| Mana | 38 |
| Duration | 2.5 s |
| Status effects | blind 2.5s · stun 1.2s · reveal |
| Required level | 14 |
| Required mastery | 8 |
| Skill point cost | 5 |
| Prerequisites | Inner Sun |

**Upgrade levels**

| Rank | Cost | Effect |
| --- | --- | --- |
| 1 | — | Base values as listed. |
| 2 | 2 pt | Radius 10 → 14m |
| 3 | 3 pt | Blinded enemies take +30% damage |
| 4 | 4 pt | Improves: damage +45%, area +24%, duration +30%, cooldown −15%. |
| 5 | 5 pt | Improves: damage +60%, area +32%, duration +40%, cooldown −20%. |

##### 6. Solar Spear

*One throw. One line. Nothing left standing on it.*

**Combat function —** A massive piercing spear that travels the whole arena and explodes at the end.

| Field | Value |
| --- | --- |
| Type | ultimate · Ultimate |
| Damage | 220 |
| Range | 60 m |
| Area of effect | 7 m radius |
| Cooldown | 36 s |
| Mana | 48 |
| Duration | — |
| Status effects | pierce · burn 8s · blind |
| Required level | 14 |
| Required mastery | 8 |
| Skill point cost | 5 |
| Prerequisites | Inner Sun |

**Upgrade levels**

| Rank | Cost | Effect |
| --- | --- | --- |
| 1 | — | Base values as listed. |
| 2 | 2 pt | Spear returns on the way back |
| 3 | 3 pt | Leaves a trail of consecrated ground |
| 4 | 4 pt | Improves: damage +45%, area +24%, cooldown −15%. |
| 5 | 5 pt | Improves: damage +60%, area +32%, cooldown −20%. |

#### Branch: Healing and Restoration

*You are the reason anyone survives this. Act like it.*

##### 7. Mercy

*A touch and a word and the wound is gone.*

**Combat function —** Strong instant heal. Cheap enough to use reactively rather than preemptively.

| Field | Value |
| --- | --- |
| Type | active · Basic |
| Damage | — |
| Range | — |
| Area of effect | — |
| Cooldown | 9 s |
| Mana | 16 |
| Duration | — |
| Status effects | heal 55 |
| Required level | 1 |
| Required mastery | 0 |
| Skill point cost | 1 |
| Prerequisites | None — the branch root. |

**Upgrade levels**

| Rank | Cost | Effect |
| --- | --- | --- |
| 1 | — | Base values as listed. |
| 2 | 2 pt | Heal 55 → 80 |
| 3 | 3 pt | Also heals for 20% of missing health |
| 4 | 4 pt | Improves: cooldown −15%. |
| 5 | 5 pt | Improves: cooldown −20%. |

##### 8. Mending Ward

*A glow that keeps working after the spell is over.*

**Combat function —** Applies a heal-over-time to yourself and removes one debuff.

| Field | Value |
| --- | --- |
| Type | active · Intermediate |
| Damage | — |
| Range | — |
| Area of effect | — |
| Cooldown | 13 s |
| Mana | 20 |
| Duration | 6 s |
| Status effects | regen 10/s · cleanse 1 |
| Required level | 3 |
| Required mastery | 2 |
| Skill point cost | 2 |
| Prerequisites | Mercy |

**Upgrade levels**

| Rank | Cost | Effect |
| --- | --- | --- |
| 1 | — | Base values as listed. |
| 2 | 2 pt | Regen 10 → 15/s |
| 3 | 3 pt | Cleanses all debuffs |
| 4 | 4 pt | Improves: duration +30%, cooldown −15%. |
| 5 | 5 pt | Improves: duration +40%, cooldown −20%. |

##### 9. Abundance

*There is more than enough to go around.*

**Combat function —** All healing is 25% stronger and costs 10% less mana.

| Field | Value |
| --- | --- |
| Type | passive · Advanced |
| Damage | — |
| Range | — |
| Area of effect | — |
| Cooldown | — |
| Mana | — |
| Duration | — |
| Status effects | — |
| Required level | 6 |
| Required mastery | 4 |
| Skill point cost | 3 |
| Prerequisites | Mending Ward |

**Passive payload**

| Stat | Multiplier |
| --- | --- |
| healPower | ×1.25 |
| manaCost | ×0.9 |

**Upgrade levels**

| Rank | Cost | Effect |
| --- | --- | --- |
| 1 | — | Base values as listed. |
| 2 | 2 pt | Healing +25% → +40% |
| 3 | 3 pt | Overheal becomes a shield |
| 4 | 4 pt | Improves: passive potency +10%. |
| 5 | 5 pt | Improves: passive potency +10%. |

##### 10. Resurgent Dawn

*Stand up. The day is not finished.*

**Combat function —** A large heal that scales with how close to death you are. Doubles below 30% health.

| Field | Value |
| --- | --- |
| Type | active · Master |
| Damage | — |
| Range | — |
| Area of effect | — |
| Cooldown | 20 s |
| Mana | 26 |
| Duration | — |
| Status effects | heal 60 · x2 below 30% health |
| Required level | 10 |
| Required mastery | 6 |
| Skill point cost | 4 |
| Prerequisites | Abundance |

**Upgrade levels**

| Rank | Cost | Effect |
| --- | --- | --- |
| 1 | — | Base values as listed. |
| 2 | 2 pt | Threshold 30% → 45% |
| 3 | 3 pt | Also roots enemies for 1.5s |
| 4 | 4 pt | Improves: cooldown −15%. |
| 5 | 5 pt | Improves: cooldown −20%. |

##### 11. Evensong

*The next one will be kinder.*

**Combat function —** Your next heal after a kill is doubled.

| Field | Value |
| --- | --- |
| Type | passive · Ultimate |
| Damage | — |
| Range | — |
| Area of effect | — |
| Cooldown | — |
| Mana | — |
| Duration | — |
| Status effects | — |
| Required level | 14 |
| Required mastery | 8 |
| Skill point cost | 5 |
| Prerequisites | Resurgent Dawn |

**Passive payload**

| Stat | Multiplier |
| --- | --- |
| healPower | ×1.3 |
| damage | ×1.08 |

**Upgrade levels**

| Rank | Cost | Effect |
| --- | --- | --- |
| 1 | — | Base values as listed. |
| 2 | 2 pt | Doubled → tripled |
| 3 | 3 pt | Kills also restore 12 mana |
| 4 | 4 pt | Improves: passive potency +10%. |
| 5 | 5 pt | Improves: passive potency +10%. |

##### 12. Dawnbreak

*The sun comes up inside the arena.*

**Combat function —** A rising sun that heals you fully, burns everything else, and blinds Dark users.

| Field | Value |
| --- | --- |
| Type | ultimate · Ultimate |
| Damage | 140 |
| Range | — |
| Area of effect | 10 m radius |
| Cooldown | 34 s |
| Mana | 40 |
| Duration | 4 s |
| Status effects | heal 100 · burn · blind Dark |
| Required level | 14 |
| Required mastery | 8 |
| Skill point cost | 5 |
| Prerequisites | Resurgent Dawn |

**Upgrade levels**

| Rank | Cost | Effect |
| --- | --- | --- |
| 1 | — | Base values as listed. |
| 2 | 2 pt | Also revives you after 6s if you fall |
| 3 | 3 pt | Radius 10 → 14m |
| 4 | 4 pt | Improves: damage +45%, area +24%, duration +30%, cooldown −15%. |
| 5 | 5 pt | Improves: damage +60%, area +32%, duration +40%, cooldown −20%. |

##### 13. Sanctuary

*A room where nothing bad is permitted.*

**Combat function —** Creates a zone of total safety: you are immune to damage and debuffs inside it.

| Field | Value |
| --- | --- |
| Type | ultimate · Ultimate |
| Damage | — |
| Range | — |
| Area of effect | 6 m radius |
| Cooldown | 44 s |
| Mana | 36 |
| Duration | 5 s |
| Status effects | invulnerable · cleanse · regen 12/s |
| Required level | 14 |
| Required mastery | 8 |
| Skill point cost | 5 |
| Prerequisites | Resurgent Dawn |

**Upgrade levels**

| Rank | Cost | Effect |
| --- | --- | --- |
| 1 | — | Base values as listed. |
| 2 | 2 pt | Duration 5 → 8s |
| 3 | 3 pt | Zone persists where you leave it |
| 4 | 4 pt | Improves: area +24%, duration +30%, cooldown −15%. |
| 5 | 5 pt | Improves: area +32%, duration +40%, cooldown −20%. |

#### Branch: Holy Protection

*The shield is not decorative. The shield is the point.*

##### 14. Aegis

*A shield of gold that takes the argument personally.*

**Combat function —** Absorbs damage and reflects a portion as radiant damage to the attacker.

| Field | Value |
| --- | --- |
| Type | active · Basic |
| Damage | 16 |
| Range | — |
| Area of effect | — |
| Cooldown | 16 s |
| Mana | 18 |
| Duration | 5 s |
| Status effects | shield 45 · reflect 25% |
| Required level | 1 |
| Required mastery | 0 |
| Skill point cost | 1 |
| Prerequisites | None — the branch root. |

**Upgrade levels**

| Rank | Cost | Effect |
| --- | --- | --- |
| 1 | — | Base values as listed. |
| 2 | 2 pt | Shield 45 → 80 |
| 3 | 3 pt | Reflects 40% instead of 25% |
| 4 | 4 pt | Improves: damage +45%, duration +30%, cooldown −15%. |
| 5 | 5 pt | Improves: damage +60%, duration +40%, cooldown −20%. |

##### 15. Halo

*You are permanently lit and permanently protected.*

**Combat function —** Passive 6% damage reduction, doubled below half health.

| Field | Value |
| --- | --- |
| Type | passive · Intermediate |
| Damage | — |
| Range | — |
| Area of effect | — |
| Cooldown | — |
| Mana | — |
| Duration | — |
| Status effects | — |
| Required level | 3 |
| Required mastery | 2 |
| Skill point cost | 2 |
| Prerequisites | Aegis |

**Passive payload**

| Stat | Multiplier |
| --- | --- |
| damage | ×1.02 |
| healPower | ×1.15 |

**Upgrade levels**

| Rank | Cost | Effect |
| --- | --- | --- |
| 1 | — | Base values as listed. |
| 2 | 2 pt | Reduction 6% → 10% |
| 3 | 3 pt | Adjacent allies gain the reduction |
| 4 | 4 pt | Improves: passive potency +10%. |
| 5 | 5 pt | Improves: passive potency +10%. |

##### 16. Seal of Warding

*A sigil on the ground that says no.*

**Combat function —** Places a ward that blocks projectiles passing through it for its duration.

| Field | Value |
| --- | --- |
| Type | active · Advanced |
| Damage | — |
| Range | 20 m |
| Area of effect | 5 m radius |
| Cooldown | 18 s |
| Mana | 22 |
| Duration | 8 s |
| Status effects | blocks projectiles · cleanse on enter |
| Required level | 6 |
| Required mastery | 4 |
| Skill point cost | 3 |
| Prerequisites | Halo |

**Upgrade levels**

| Rank | Cost | Effect |
| --- | --- | --- |
| 1 | — | Base values as listed. |
| 2 | 2 pt | Ward also nullifies area spells |
| 3 | 3 pt | Ward pulses a 40 damage burst |
| 4 | 4 pt | Improves: area +24%, duration +30%, cooldown −15%. |
| 5 | 5 pt | Improves: area +32%, duration +40%, cooldown −20%. |

##### 17. Radiant Bulwark

*You stand between them and everything.*

**Combat function —** Taunts nearby enemies, gains massive armour, and heals you when struck.

| Field | Value |
| --- | --- |
| Type | active · Master |
| Damage | 40 |
| Range | 12 m |
| Area of effect | 6 m radius |
| Cooldown | 22 s |
| Mana | 26 |
| Duration | 5 s |
| Status effects | taunt · armour +60% · heal on hit |
| Required level | 10 |
| Required mastery | 6 |
| Skill point cost | 4 |
| Prerequisites | Seal of Warding |

**Upgrade levels**

| Rank | Cost | Effect |
| --- | --- | --- |
| 1 | — | Base values as listed. |
| 2 | 2 pt | Heals 8 per hit instead of 4 |
| 3 | 3 pt | Reflects 30% damage while taunting |
| 4 | 4 pt | Improves: damage +45%, area +24%, duration +30%, cooldown −15%. |
| 5 | 5 pt | Improves: damage +60%, area +32%, duration +40%, cooldown −20%. |

##### 18. Sanctified

*The ground remembers you were here.*

**Combat function —** You regenerate health while standing inside your own consecrations.

| Field | Value |
| --- | --- |
| Type | passive · Ultimate |
| Damage | — |
| Range | — |
| Area of effect | — |
| Cooldown | — |
| Mana | — |
| Duration | — |
| Status effects | — |
| Required level | 14 |
| Required mastery | 8 |
| Skill point cost | 5 |
| Prerequisites | Radiant Bulwark |

**Passive payload**

| Stat | Multiplier |
| --- | --- |
| healPower | ×1.2 |
| duration | ×1.1 |

**Upgrade levels**

| Rank | Cost | Effect |
| --- | --- | --- |
| 1 | — | Base values as listed. |
| 2 | 2 pt | Regen 2%/s → 3.5%/s |
| 3 | 3 pt | Consecrations also slow enemies |
| 4 | 4 pt | Improves: passive potency +10%. |
| 5 | 5 pt | Improves: passive potency +10%. |

##### 19. Ascendant

*You grow wings because the situation calls for it.*

**Combat function —** Holy form: half damage taken, double healing, flight for the duration.

| Field | Value |
| --- | --- |
| Type | transformation · Transformation |
| Damage | — |
| Range | — |
| Area of effect | — |
| Cooldown | 66 s |
| Mana | 46 |
| Duration | 14 s |
| Status effects | transformed · damage −50% · flight |
| Required level | 18 |
| Required mastery | 9 |
| Skill point cost | 6 |
| Prerequisites | Radiant Bulwark |

**Passive payload**

| Stat | Multiplier |
| --- | --- |
| damage | ×1.2 |
| healPower | ×2 |
| moveSpeed | ×1.1 |

**Upgrade levels**

| Rank | Cost | Effect |
| --- | --- | --- |
| 1 | — | Base values as listed. |
| 2 | 2 pt | Duration 14 → 19s |
| 3 | 3 pt | Each heal also damages nearby enemies |
| 4 | 4 pt | Improves: duration +30%, cooldown −15%, passive potency +10%. |
| 5 | 5 pt | Improves: duration +40%, cooldown −20%, passive potency +10%. |

#### Branch: Celestial Mastery

*The stars are further away, and considerably more willing.*

##### 20. Starfall

*A small piece of something very large, aimed.*

**Combat function —** Calls a single star down onto a target. High burst, small area.

| Field | Value |
| --- | --- |
| Type | active · Basic |
| Damage | 104 |
| Range | 36 m |
| Area of effect | 3 m radius |
| Cooldown | 11 s |
| Mana | 26 |
| Duration | — |
| Status effects | burn · disclose |
| Required level | 1 |
| Required mastery | 0 |
| Skill point cost | 1 |
| Prerequisites | None — the branch root. |

**Upgrade levels**

| Rank | Cost | Effect |
| --- | --- | --- |
| 1 | — | Base values as listed. |
| 2 | 2 pt | Three smaller stars follow |
| 3 | 3 pt | Stars leave burning constellations |
| 4 | 4 pt | Improves: damage +45%, area +24%, cooldown −15%. |
| 5 | 5 pt | Improves: damage +60%, area +32%, cooldown −20%. |

##### 21. Constellation

*You draw a pattern in the sky and it fires.*

**Combat function —** Marks a constellation of five points; each fires a beam at the nearest enemy.

| Field | Value |
| --- | --- |
| Type | active · Intermediate |
| Damage | 88 |
| Range | 40 m |
| Area of effect | 5 m radius |
| Cooldown | 16 s |
| Mana | 30 |
| Duration | 5 s |
| Status effects | beam every 1s · reveal |
| Required level | 3 |
| Required mastery | 2 |
| Skill point cost | 2 |
| Prerequisites | Starfall |

**Upgrade levels**

| Rank | Cost | Effect |
| --- | --- | --- |
| 1 | — | Base values as listed. |
| 2 | 2 pt | Seven points instead of five |
| 3 | 3 pt | Beams chain to a second target |
| 4 | 4 pt | Improves: damage +45%, area +24%, duration +30%, cooldown −15%. |
| 5 | 5 pt | Improves: damage +60%, area +32%, duration +40%, cooldown −20%. |

##### 22. Quickening

*You are lit from within and it makes you faster.*

**Combat function —** Cooldowns tick 12% faster while above 80% health.

| Field | Value |
| --- | --- |
| Type | passive · Advanced |
| Damage | — |
| Range | — |
| Area of effect | — |
| Cooldown | — |
| Mana | — |
| Duration | — |
| Status effects | — |
| Required level | 6 |
| Required mastery | 4 |
| Skill point cost | 3 |
| Prerequisites | Constellation |

**Passive payload**

| Stat | Multiplier |
| --- | --- |
| cooldown | ×0.88 |

**Upgrade levels**

| Rank | Cost | Effect |
| --- | --- | --- |
| 1 | — | Base values as listed. |
| 2 | 2 pt | Tick 12% → 18% faster |
| 3 | 3 pt | Also applies between 60–80% health |
| 4 | 4 pt | Improves: passive potency +10%. |
| 5 | 5 pt | Improves: passive potency +10%. |

##### 23. Ray of Day

*A sweeping beam that follows where you look.*

**Combat function —** A continuous beam that damages as it sweeps and heals you for 20% of the damage.

| Field | Value |
| --- | --- |
| Type | active · Master |
| Damage | 70 |
| Range | 38 m |
| Area of effect | — |
| Cooldown | 12 s |
| Mana | 24 |
| Duration | 2.5 s |
| Status effects | lifesteal 20% · burn · reveal |
| Required level | 10 |
| Required mastery | 6 |
| Skill point cost | 4 |
| Prerequisites | Quickening |

**Upgrade levels**

| Rank | Cost | Effect |
| --- | --- | --- |
| 1 | — | Base values as listed. |
| 2 | 2 pt | Lifesteal 20% → 35% |
| 3 | 3 pt | Beam leaves holy ground behind it |
| 4 | 4 pt | Improves: damage +45%, duration +30%, cooldown −15%. |
| 5 | 5 pt | Improves: damage +60%, duration +40%, cooldown −20%. |

##### 24. Heavenly Host

*They are not angels. They are the idea of angels.*

**Combat function —** Summons four radiant guardians that fight alongside you for fifteen seconds.

| Field | Value |
| --- | --- |
| Type | ultimate · Ultimate |
| Damage | 120 |
| Range | 24 m |
| Area of effect | 10 m radius |
| Cooldown | 42 s |
| Mana | 44 |
| Duration | 15 s |
| Status effects | summon · shield · burn |
| Required level | 14 |
| Required mastery | 8 |
| Skill point cost | 5 |
| Prerequisites | Ray of Day |

**Upgrade levels**

| Rank | Cost | Effect |
| --- | --- | --- |
| 1 | — | Base values as listed. |
| 2 | 2 pt | Six guardians |
| 3 | 3 pt | Guardians explode on death for holy damage |
| 4 | 4 pt | Improves: damage +45%, area +24%, duration +30%, cooldown −15%. |
| 5 | 5 pt | Improves: damage +60%, area +32%, duration +40%, cooldown −20%. |

##### 25. Resurrection

*Death was a temporary administrative error.*

**Combat function —** Return from death once at full health in a column of light, blinding everything nearby.

| Field | Value |
| --- | --- |
| Type | ultimate · Ultimate |
| Damage | 100 |
| Range | — |
| Area of effect | 8 m radius |
| Cooldown | 95 s |
| Mana | 30 |
| Duration | 3 s |
| Status effects | self-revive 100% · blind · cleanse |
| Required level | 14 |
| Required mastery | 8 |
| Skill point cost | 5 |
| Prerequisites | Ray of Day |

**Upgrade levels**

| Rank | Cost | Effect |
| --- | --- | --- |
| 1 | — | Base values as listed. |
| 2 | 2 pt | Also heals all allies in radius |
| 3 | 3 pt | Column persists and burns for 8s |
| 4 | 4 pt | Improves: damage +45%, area +24%, duration +30%, cooldown −15%. |
| 5 | 5 pt | Improves: damage +60%, area +32%, duration +40%, cooldown −20%. |

##### 26. Judgement Day

*Every debt comes due at once.*

**Combat function —** Marks every enemy in the arena and detonates each mark for escalating damage.

| Field | Value |
| --- | --- |
| Type | ultimate · Ultimate |
| Damage | 240 |
| Range | 60 m |
| Area of effect | 14 m radius |
| Cooldown | 50 s |
| Mana | 52 |
| Duration | 3 s |
| Status effects | mark all · burn · blinded |
| Required level | 14 |
| Required mastery | 8 |
| Skill point cost | 5 |
| Prerequisites | Ray of Day |

**Upgrade levels**

| Rank | Cost | Effect |
| --- | --- | --- |
| 1 | — | Base values as listed. |
| 2 | 2 pt | Detonations chain to nearby enemies |
| 3 | 3 pt | Leaves the field consecrated for 15s |
| 4 | 4 pt | Improves: damage +45%, area +24%, duration +30%, cooldown −15%. |
| 5 | 5 pt | Improves: damage +60%, area +32%, duration +40%, cooldown −20%. |

---

### 4.6 Dark — Corruption

*Hexes, shadows, and the life you take from someone else.*

**Branches:** Shadow Manipulation · Curses and Debuffs · Lifesteal and Soul Magic · Void Mastery

#### Branch: Shadow Manipulation

*Light is a resource. You have been withholding it.*

##### 1. Shadow Bolt

*A bolt made of absence.*

**Combat function —** Ignores armour entirely and applies a chilling curse.

| Field | Value |
| --- | --- |
| Type | active · Basic |
| Damage | 28 |
| Range | 40 m |
| Area of effect | — |
| Cooldown | 1.1 s |
| Mana | 6 |
| Duration | — |
| Status effects | curse 4s · armour-piercing |
| Required level | 1 |
| Required mastery | 0 |
| Skill point cost | 1 |
| Prerequisites | None — the branch root. |

**Upgrade levels**

| Rank | Cost | Effect |
| --- | --- | --- |
| 1 | — | Base values as listed. |
| 2 | 2 pt | Damage 28 → 40 |
| 3 | 3 pt | Bolts split into two |
| 4 | 4 pt | Improves: damage +45%, cooldown −15%. |
| 5 | 5 pt | Improves: damage +60%, cooldown −20%. |

##### 2. Nightfall

*You are harder to see and easier to be.*

**Combat function —** Move faster and cast Dark for less while unlit.

| Field | Value |
| --- | --- |
| Type | passive · Intermediate |
| Damage | — |
| Range | — |
| Area of effect | — |
| Cooldown | — |
| Mana | — |
| Duration | — |
| Status effects | — |
| Required level | 3 |
| Required mastery | 2 |
| Skill point cost | 2 |
| Prerequisites | Shadow Bolt |

**Passive payload**

| Stat | Multiplier |
| --- | --- |
| moveSpeed | ×1.15 |
| manaCost | ×0.9 |

**Upgrade levels**

| Rank | Cost | Effect |
| --- | --- | --- |
| 1 | — | Base values as listed. |
| 2 | 2 pt | Mana cost −10% → −18% |
| 3 | 3 pt | Kills grant 2s of stealth |
| 4 | 4 pt | Improves: passive potency +10%. |
| 5 | 5 pt | Improves: passive potency +10%. |

##### 3. Shadow Step

*You were over there. Now you are not.*

**Combat function —** Teleport behind the target and strike from stealth for bonus damage.

| Field | Value |
| --- | --- |
| Type | active · Advanced |
| Damage | 76 |
| Range | 16 m |
| Area of effect | — |
| Cooldown | 8 s |
| Mana | 16 |
| Duration | — |
| Status effects | teleport · stealth · backstab +40% |
| Required level | 6 |
| Required mastery | 4 |
| Skill point cost | 3 |
| Prerequisites | Nightfall |

**Upgrade levels**

| Rank | Cost | Effect |
| --- | --- | --- |
| 1 | — | Base values as listed. |
| 2 | 2 pt | Cooldown 8 → 5.5s |
| 3 | 3 pt | Strike also silences for 1.5s |
| 4 | 4 pt | Improves: damage +45%, cooldown −15%. |
| 5 | 5 pt | Improves: damage +60%, cooldown −20%. |

##### 4. Your Shadow

*It was never yours.*

**Combat function —** Your shadow detaches and attacks the target, taunting it for six seconds.

| Field | Value |
| --- | --- |
| Type | active · Master |
| Damage | 64 |
| Range | 26 m |
| Area of effect | — |
| Cooldown | 14 s |
| Mana | 22 |
| Duration | 6 s |
| Status effects | pet · taunt · curse on hit |
| Required level | 10 |
| Required mastery | 6 |
| Skill point cost | 4 |
| Prerequisites | Shadow Step |

**Upgrade levels**

| Rank | Cost | Effect |
| --- | --- | --- |
| 1 | — | Base values as listed. |
| 2 | 2 pt | Shadow attacks faster |
| 3 | 3 pt | Shadow explodes for 80 when killed |
| 4 | 4 pt | Improves: damage +45%, duration +30%, cooldown −15%. |
| 5 | 5 pt | Improves: damage +60%, duration +40%, cooldown −20%. |

##### 5. Eclipse

*Every light in a wide area, simultaneously off.*

**Combat function —** Blinds enemies in a large radius and puts you into stealth.

| Field | Value |
| --- | --- |
| Type | active · Ultimate |
| Damage | 44 |
| Range | 20 m |
| Area of effect | 8 m radius |
| Cooldown | 18 s |
| Mana | 24 |
| Duration | 4 s |
| Status effects | blind · stealth · curse |
| Required level | 14 |
| Required mastery | 8 |
| Skill point cost | 5 |
| Prerequisites | Your Shadow |

**Upgrade levels**

| Rank | Cost | Effect |
| --- | --- | --- |
| 1 | — | Base values as listed. |
| 2 | 2 pt | Radius 8 → 11m |
| 3 | 3 pt | Blinded enemies cannot be healed |
| 4 | 4 pt | Improves: damage +45%, area +24%, duration +30%, cooldown −15%. |
| 5 | 5 pt | Improves: damage +60%, area +32%, duration +40%, cooldown −20%. |

##### 6. Black Hole

*Hold the arena in place and stop explaining.*

**Combat function —** A collapsing point that roots, silences, and drains everything inside it.

| Field | Value |
| --- | --- |
| Type | ultimate · Ultimate |
| Damage | 180 |
| Range | 34 m |
| Area of effect | 9 m radius |
| Cooldown | 34 s |
| Mana | 48 |
| Duration | 4 s |
| Status effects | root · silence · drain 20/s |
| Required level | 14 |
| Required mastery | 8 |
| Skill point cost | 5 |
| Prerequisites | Your Shadow |

**Upgrade levels**

| Rank | Cost | Effect |
| --- | --- | --- |
| 1 | — | Base values as listed. |
| 2 | 2 pt | Duration 4 → 6s |
| 3 | 3 pt | Collapses for a second, larger burst |
| 4 | 4 pt | Improves: damage +45%, area +24%, duration +30%, cooldown −15%. |
| 5 | 5 pt | Improves: damage +60%, area +32%, duration +40%, cooldown −20%. |

#### Branch: Curses and Debuffs

*Slow, sad, and contagious.*

##### 7. Wither

*Everything the target does is now slightly worse.*

**Combat function —** Long curse that reduces the target damage dealt by 20%.

| Field | Value |
| --- | --- |
| Type | active · Basic |
| Damage | 22 |
| Range | 30 m |
| Area of effect | — |
| Cooldown | 3 s |
| Mana | 9 |
| Duration | 6 s |
| Status effects | weaken 20% · curse |
| Required level | 1 |
| Required mastery | 0 |
| Skill point cost | 1 |
| Prerequisites | None — the branch root. |

**Upgrade levels**

| Rank | Cost | Effect |
| --- | --- | --- |
| 1 | — | Base values as listed. |
| 2 | 2 pt | Weaken 20% → 30% |
| 3 | 3 pt | Spreads to one nearby enemy |
| 4 | 4 pt | Improves: damage +45%, duration +30%, cooldown −15%. |
| 5 | 5 pt | Improves: damage +60%, duration +40%, cooldown −20%. |

##### 8. Hex of Ruin

*A small ugly word that costs them everything.*

**Combat function —** Increases all damage the target takes by 25% and prevents healing.

| Field | Value |
| --- | --- |
| Type | active · Intermediate |
| Damage | 18 |
| Range | 28 m |
| Area of effect | — |
| Cooldown | 10 s |
| Mana | 18 |
| Duration | 6 s |
| Status effects | vulnerable 25% · antiheal |
| Required level | 3 |
| Required mastery | 2 |
| Skill point cost | 2 |
| Prerequisites | Wither |

**Upgrade levels**

| Rank | Cost | Effect |
| --- | --- | --- |
| 1 | — | Base values as listed. |
| 2 | 2 pt | Vulnerable 25% → 35% |
| 3 | 3 pt | Cooldown 10 → 7s |
| 4 | 4 pt | Improves: damage +45%, duration +30%, cooldown −15%. |
| 5 | 5 pt | Improves: damage +60%, duration +40%, cooldown −20%. |

##### 9. Contagion

*It is not personal. It is just catching.*

**Combat function —** Curses spread to one nearby enemy when their host dies.

| Field | Value |
| --- | --- |
| Type | passive · Advanced |
| Damage | — |
| Range | — |
| Area of effect | — |
| Cooldown | — |
| Mana | — |
| Duration | — |
| Status effects | — |
| Required level | 6 |
| Required mastery | 4 |
| Skill point cost | 3 |
| Prerequisites | Hex of Ruin |

**Passive payload**

| Stat | Multiplier |
| --- | --- |
| statusPower | ×1.3 |
| aoe | ×1.15 |

**Upgrade levels**

| Rank | Cost | Effect |
| --- | --- | --- |
| 1 | — | Base values as listed. |
| 2 | 2 pt | Spreads to two enemies |
| 3 | 3 pt | Spread curses start at 150% strength |
| 4 | 4 pt | Improves: passive potency +10%. |
| 5 | 5 pt | Improves: passive potency +10%. |

##### 10. Mark of Rot

*Three marks, and then the field is a graveyard.*

**Combat function —** Marks up to three targets; each takes stacking decay damage and can spread it.

| Field | Value |
| --- | --- |
| Type | active · Master |
| Damage | 60 |
| Range | 34 m |
| Area of effect | 5 m radius |
| Cooldown | 14 s |
| Mana | 24 |
| Duration | 8 s |
| Status effects | decay 8/s · spread · antiheal |
| Required level | 10 |
| Required mastery | 6 |
| Skill point cost | 4 |
| Prerequisites | Contagion |

**Upgrade levels**

| Rank | Cost | Effect |
| --- | --- | --- |
| 1 | — | Base values as listed. |
| 2 | 2 pt | Marks five targets |
| 3 | 3 pt | Decay damage stacks to three |
| 4 | 4 pt | Improves: damage +45%, area +24%, duration +30%, cooldown −15%. |
| 5 | 5 pt | Improves: damage +60%, area +32%, duration +40%, cooldown −20%. |

##### 11. Hollowing

*They had a defence. It was removed.*

**Combat function —** Sunder armour by half and prevent healing for five seconds.

| Field | Value |
| --- | --- |
| Type | active · Ultimate |
| Damage | 52 |
| Range | 26 m |
| Area of effect | — |
| Cooldown | 9 s |
| Mana | 18 |
| Duration | 5 s |
| Status effects | sunder 50% · antiheal · curse |
| Required level | 14 |
| Required mastery | 8 |
| Skill point cost | 5 |
| Prerequisites | Mark of Rot |

**Upgrade levels**

| Rank | Cost | Effect |
| --- | --- | --- |
| 1 | — | Base values as listed. |
| 2 | 2 pt | Sunder 50% → 70% |
| 3 | 3 pt | Sundered targets take bleed damage |
| 4 | 4 pt | Improves: damage +45%, duration +30%, cooldown −15%. |
| 5 | 5 pt | Improves: damage +60%, duration +40%, cooldown −20%. |

##### 12. Plague of the Deep

*One curse becomes all curses.*

**Combat function —** Every enemy in the arena receives every curse you know, simultaneously.

| Field | Value |
| --- | --- |
| Type | ultimate · Ultimate |
| Damage | 130 |
| Range | 60 m |
| Area of effect | 14 m radius |
| Cooldown | 40 s |
| Mana | 46 |
| Duration | 10 s |
| Status effects | all curses · decay · antiheal |
| Required level | 14 |
| Required mastery | 8 |
| Skill point cost | 5 |
| Prerequisites | Mark of Rot |

**Upgrade levels**

| Rank | Cost | Effect |
| --- | --- | --- |
| 1 | — | Base values as listed. |
| 2 | 2 pt | Duration 10 → 15s |
| 3 | 3 pt | Curses stack twice |
| 4 | 4 pt | Improves: damage +45%, area +24%, duration +30%, cooldown −15%. |
| 5 | 5 pt | Improves: damage +60%, area +32%, duration +40%, cooldown −20%. |

#### Branch: Lifesteal and Soul Magic

*Your blood is a currency. So is theirs.*

##### 13. Drain

*A tether of want.*

**Combat function —** A tether that pulls health out of the target into you while it holds.

| Field | Value |
| --- | --- |
| Type | active · Basic |
| Damage | 34 |
| Range | 18 m |
| Area of effect | — |
| Cooldown | 2.5 s |
| Mana | 8 |
| Duration | 3 s |
| Status effects | lifesteal 35% · tether · slow |
| Required level | 1 |
| Required mastery | 0 |
| Skill point cost | 1 |
| Prerequisites | None — the branch root. |

**Upgrade levels**

| Rank | Cost | Effect |
| --- | --- | --- |
| 1 | — | Base values as listed. |
| 2 | 2 pt | Lifesteal 35% → 50% |
| 3 | 3 pt | Tether can hold two targets |
| 4 | 4 pt | Improves: damage +45%, duration +30%, cooldown −15%. |
| 5 | 5 pt | Improves: damage +60%, duration +40%, cooldown −20%. |

##### 14. Leechcraft

*You have learned to take what you need.*

**Combat function —** Gain 6% lifesteal on everything you cast.

| Field | Value |
| --- | --- |
| Type | passive · Intermediate |
| Damage | — |
| Range | — |
| Area of effect | — |
| Cooldown | — |
| Mana | — |
| Duration | — |
| Status effects | — |
| Required level | 3 |
| Required mastery | 2 |
| Skill point cost | 2 |
| Prerequisites | Drain |

**Passive payload**

| Stat | Multiplier |
| --- | --- |
| lifesteal | ×0.06 |
| damage | ×1.03 |

**Upgrade levels**

| Rank | Cost | Effect |
| --- | --- | --- |
| 1 | — | Base values as listed. |
| 2 | 2 pt | Lifesteal 6% → 10% |
| 3 | 3 pt | Overheal becomes a shield |
| 4 | 4 pt | Improves: passive potency +10%. |
| 5 | 5 pt | Improves: passive potency +10%. |

##### 15. Soul Siphon

*Not the body. The thing that was using the body.*

**Combat function —** Drains a target's damage output for six seconds and adds it to yours.

| Field | Value |
| --- | --- |
| Type | active · Advanced |
| Damage | 60 |
| Range | 24 m |
| Area of effect | — |
| Cooldown | 12 s |
| Mana | 22 |
| Duration | 6 s |
| Status effects | steal 20% damage · weaken |
| Required level | 6 |
| Required mastery | 4 |
| Skill point cost | 3 |
| Prerequisites | Leechcraft |

**Upgrade levels**

| Rank | Cost | Effect |
| --- | --- | --- |
| 1 | — | Base values as listed. |
| 2 | 2 pt | Steal 20% → 30% |
| 3 | 3 pt | Steal applies to all nearby enemies |
| 4 | 4 pt | Improves: damage +45%, duration +30%, cooldown −15%. |
| 5 | 5 pt | Improves: damage +60%, duration +40%, cooldown −20%. |

##### 16. Blood Offering

*This is going to hurt. That is the mechanism.*

**Combat function —** Spend 15 health for a large mana burst and 30% bonus damage for six seconds.

| Field | Value |
| --- | --- |
| Type | active · Master |
| Damage | — |
| Range | — |
| Area of effect | — |
| Cooldown | 12 s |
| Mana | — |
| Duration | 6 s |
| Status effects | cost 15 HP · +30% damage · +40 mana |
| Required level | 10 |
| Required mastery | 6 |
| Skill point cost | 4 |
| Prerequisites | Soul Siphon |

**Upgrade levels**

| Rank | Cost | Effect |
| --- | --- | --- |
| 1 | — | Base values as listed. |
| 2 | 2 pt | Bonus damage 30% → 45% |
| 3 | 3 pt | No longer costs health |
| 4 | 4 pt | Improves: duration +30%, cooldown −15%. |
| 5 | 5 pt | Improves: duration +40%, cooldown −20%. |

##### 17. Soul Chains

*Nowhere to be. Nothing to be there as.*

**Combat function —** Chains the target to the ground, silencing and rooting them while draining health.

| Field | Value |
| --- | --- |
| Type | active · Ultimate |
| Damage | 70 |
| Range | 22 m |
| Area of effect | — |
| Cooldown | 16 s |
| Mana | 26 |
| Duration | 3.5 s |
| Status effects | root · silence · drain 12/s |
| Required level | 14 |
| Required mastery | 8 |
| Skill point cost | 5 |
| Prerequisites | Blood Offering |

**Upgrade levels**

| Rank | Cost | Effect |
| --- | --- | --- |
| 1 | — | Base values as listed. |
| 2 | 2 pt | Duration 3.5 → 5s |
| 3 | 3 pt | Chains spread to one nearby enemy |
| 4 | 4 pt | Improves: damage +45%, duration +30%, cooldown −15%. |
| 5 | 5 pt | Improves: damage +60%, duration +40%, cooldown −20%. |

##### 18. Heart of Night

*Every heart within reach, in one hand.*

**Combat function —** Drains every enemy in a large radius at once and heals for the total.

| Field | Value |
| --- | --- |
| Type | ultimate · Ultimate |
| Damage | 165 |
| Range | — |
| Area of effect | 10 m radius |
| Cooldown | 30 s |
| Mana | 40 |
| Duration | 4 s |
| Status effects | lifesteal 60% · root · decay |
| Required level | 14 |
| Required mastery | 8 |
| Skill point cost | 5 |
| Prerequisites | Blood Offering |

**Upgrade levels**

| Rank | Cost | Effect |
| --- | --- | --- |
| 1 | — | Base values as listed. |
| 2 | 2 pt | Radius 10 → 13m |
| 3 | 3 pt | Also revives you if you die during it |
| 4 | 4 pt | Improves: damage +45%, area +24%, duration +30%, cooldown −15%. |
| 5 | 5 pt | Improves: damage +60%, area +32%, duration +40%, cooldown −20%. |

##### 19. Soul Harvest

*The arena remembers every death. It is about to remember more.*

**Combat function —** Deals damage scaling with the number of enemies killed in the last thirty seconds.

| Field | Value |
| --- | --- |
| Type | ultimate · Ultimate |
| Damage | 220 |
| Range | 40 m |
| Area of effect | 12 m radius |
| Cooldown | 44 s |
| Mana | 48 |
| Duration | 3 s |
| Status effects | fear · sunder · lifesteal 40% |
| Required level | 14 |
| Required mastery | 8 |
| Skill point cost | 5 |
| Prerequisites | Blood Offering |

**Upgrade levels**

| Rank | Cost | Effect |
| --- | --- | --- |
| 1 | — | Base values as listed. |
| 2 | 2 pt | Scaling doubled |
| 3 | 3 pt | Harvests souls for a shield of 20 per kill |
| 4 | 4 pt | Improves: damage +45%, area +24%, duration +30%, cooldown −15%. |
| 5 | 5 pt | Improves: damage +60%, area +32%, duration +40%, cooldown −20%. |

#### Branch: Void Mastery

*The space where a decision used to be.*

##### 20. Voidstep

*You step through somewhere and arrive somewhere worse.*

**Combat function —** Short teleport that leaves a slowing rift behind you.

| Field | Value |
| --- | --- |
| Type | active · Basic |
| Damage | 24 |
| Range | 12 m |
| Area of effect | 2 m radius |
| Cooldown | 7 s |
| Mana | 12 |
| Duration | — |
| Status effects | teleport · slow 40% · curse |
| Required level | 1 |
| Required mastery | 0 |
| Skill point cost | 1 |
| Prerequisites | None — the branch root. |

**Upgrade levels**

| Rank | Cost | Effect |
| --- | --- | --- |
| 1 | — | Base values as listed. |
| 2 | 2 pt | Range 12 → 18m |
| 3 | 3 pt | Rift explodes for 60 after 2s |
| 4 | 4 pt | Improves: damage +45%, area +24%, cooldown −15%. |
| 5 | 5 pt | Improves: damage +60%, area +32%, cooldown −20%. |

##### 21. Whisper

*It is cheaper because it is not really your magic.*

**Combat function —** Spells cost 12% less mana but cost 1 health each.

| Field | Value |
| --- | --- |
| Type | passive · Intermediate |
| Damage | — |
| Range | — |
| Area of effect | — |
| Cooldown | — |
| Mana | — |
| Duration | — |
| Status effects | — |
| Required level | 3 |
| Required mastery | 2 |
| Skill point cost | 2 |
| Prerequisites | Voidstep |

**Passive payload**

| Stat | Multiplier |
| --- | --- |
| manaCost | ×0.88 |
| damage | ×1.05 |

**Upgrade levels**

| Rank | Cost | Effect |
| --- | --- | --- |
| 1 | — | Base values as listed. |
| 2 | 2 pt | Mana −12% → −20% |
| 3 | 3 pt | The health cost is removed |
| 4 | 4 pt | Improves: passive potency +10%. |
| 5 | 5 pt | Improves: passive potency +10%. |

##### 22. Oblivion

*A point that objects to existing.*

**Combat function —** A collapsing sphere that damages, silences and pulls everything near it.

| Field | Value |
| --- | --- |
| Type | active · Advanced |
| Damage | 92 |
| Range | 30 m |
| Area of effect | 5 m radius |
| Cooldown | 18 s |
| Mana | 30 |
| Duration | 3 s |
| Status effects | silence · pull · sunder |
| Required level | 6 |
| Required mastery | 4 |
| Skill point cost | 3 |
| Prerequisites | Whisper |

**Upgrade levels**

| Rank | Cost | Effect |
| --- | --- | --- |
| 1 | — | Base values as listed. |
| 2 | 2 pt | Radius 5 → 7m |
| 3 | 3 pt | Collapses at the end for 120 |
| 4 | 4 pt | Improves: damage +45%, area +24%, duration +30%, cooldown −15%. |
| 5 | 5 pt | Improves: damage +60%, area +32%, duration +40%, cooldown −20%. |

##### 23. Annihilation Field

*Nothing in here works. Including them.*

**Combat function —** A field where all abilities cost double mana and damage is reduced for enemies inside.

| Field | Value |
| --- | --- |
| Type | active · Master |
| Damage | 50 |
| Range | 28 m |
| Area of effect | 6 m radius |
| Cooldown | 22 s |
| Mana | 30 |
| Duration | 6 s |
| Status effects | mana burn · weaken 30% · silence |
| Required level | 10 |
| Required mastery | 6 |
| Skill point cost | 4 |
| Prerequisites | Oblivion |

**Upgrade levels**

| Rank | Cost | Effect |
| --- | --- | --- |
| 1 | — | Base values as listed. |
| 2 | 2 pt | Field follows you |
| 3 | 3 pt | Enemies inside take continuous damage |
| 4 | 4 pt | Improves: damage +45%, area +24%, duration +30%, cooldown −15%. |
| 5 | 5 pt | Improves: damage +60%, area +32%, duration +40%, cooldown −20%. |

##### 24. Null Aura

*Some magics just stop arriving.*

**Combat function —** Enemy projectiles entering your aura are slowed 50% and lose 20% damage.

| Field | Value |
| --- | --- |
| Type | passive · Ultimate |
| Damage | — |
| Range | — |
| Area of effect | — |
| Cooldown | — |
| Mana | — |
| Duration | — |
| Status effects | — |
| Required level | 14 |
| Required mastery | 8 |
| Skill point cost | 5 |
| Prerequisites | Annihilation Field |

**Passive payload**

| Stat | Multiplier |
| --- | --- |
| damage | ×1.08 |
| statusPower | ×1.15 |

**Upgrade levels**

| Rank | Cost | Effect |
| --- | --- | --- |
| 1 | — | Base values as listed. |
| 2 | 2 pt | Loss 20% → 35% |
| 3 | 3 pt | Small projectiles are destroyed entirely |
| 4 | 4 pt | Improves: passive potency +10%. |
| 5 | 5 pt | Improves: passive potency +10%. |

##### 25. Lichdom

*You have stopped needing the body to be alive.*

**Combat function —** Trade the heartbeat for unstoppable death: dark damage up, mana costs down, immune to fear.

| Field | Value |
| --- | --- |
| Type | transformation · Transformation |
| Damage | — |
| Range | — |
| Area of effect | — |
| Cooldown | 80 s |
| Mana | 40 |
| Duration | 16 s |
| Status effects | transformed · mana cost −60% · immune to CC |
| Required level | 18 |
| Required mastery | 9 |
| Skill point cost | 6 |
| Prerequisites | Annihilation Field |

**Passive payload**

| Stat | Multiplier |
| --- | --- |
| damage | ×1.5 |
| manaCost | ×0.4 |
| lifesteal | ×0.2 |

**Upgrade levels**

| Rank | Cost | Effect |
| --- | --- | --- |
| 1 | — | Base values as listed. |
| 2 | 2 pt | Duration 16 → 22s |
| 3 | 3 pt | Kills in form extend it by 2s |
| 4 | 4 pt | Improves: duration +30%, cooldown −15%, passive potency +10%. |
| 5 | 5 pt | Improves: duration +40%, cooldown −20%, passive potency +10%. |

##### 26. Void Dominion

*The arena is now a place where light does not work.*

**Combat function —** Arena-wide darkness: enemies cannot be healed, cannot see, and take continuous damage.

| Field | Value |
| --- | --- |
| Type | ultimate · Ultimate |
| Damage | 200 |
| Range | 60 m |
| Area of effect | 15 m radius |
| Cooldown | 46 s |
| Mana | 50 |
| Duration | 8 s |
| Status effects | blind · antiheal · decay · fear |
| Required level | 14 |
| Required mastery | 8 |
| Skill point cost | 5 |
| Prerequisites | Annihilation Field |

**Upgrade levels**

| Rank | Cost | Effect |
| --- | --- | --- |
| 1 | — | Base values as listed. |
| 2 | 2 pt | Duration 8 → 12s |
| 3 | 3 pt | Allies gain stealth inside |
| 4 | 4 pt | Improves: damage +45%, area +24%, duration +30%, cooldown −15%. |
| 5 | 5 pt | Improves: damage +60%, area +32%, duration +40%, cooldown −20%. |

##### 27. Devil Pact

*Sign here. Yes, in the blood. Yes, all of it.*

**Combat function —** Plus 60% damage but all healing received is halved. Very high risk, very high ceiling.

| Field | Value |
| --- | --- |
| Type | transformation · Transformation |
| Damage | — |
| Range | — |
| Area of effect | — |
| Cooldown | 70 s |
| Mana | 30 |
| Duration | 15 s |
| Status effects | transformed · +60% damage · healing −50% |
| Required level | 18 |
| Required mastery | 9 |
| Skill point cost | 6 |
| Prerequisites | Annihilation Field |

**Passive payload**

| Stat | Multiplier |
| --- | --- |
| damage | ×1.6 |
| healPower | ×0.5 |
| lifesteal | ×0.15 |

**Upgrade levels**

| Rank | Cost | Effect |
| --- | --- | --- |
| 1 | — | Base values as listed. |
| 2 | 2 pt | Damage +60% → +85% |
| 3 | 3 pt | Kills refund the health cost |
| 4 | 4 pt | Improves: duration +30%, cooldown −15%, passive potency +10%. |
| 5 | 5 pt | Improves: duration +40%, cooldown −20%, passive potency +10%. |

---

## 5. Hybrid magic

Every pair of schools produces its own cluster of six abilities. These are not
recolours: each one introduces a mechanic that neither parent school has.

### 5.1 The five fusion stages

| Stage | Name | Requirement |
| --- | --- | --- |
| 0 | Unbound | Neither school is attuned. |
| 1 | Basic Mastery | Both schools attuned to mastery 3 — the pair becomes visible. |
| 2 | Compatibility | Mastery 5 and four nodes in each school — the first hybrid opens (2 points). |
| 3 | Basic Fusion | One hybrid bound — the rest of the cluster opens. |
| 4 | Advanced Fusion | An advanced hybrid bound — master and ultimate open. |
| 5 | Hybrid Mastery | Every hybrid in the pair bound at mastery 8. |

### 5.2 Cluster slot structure

| Slot | Role |
| --- | --- |
| Basic | The first fusion. Cheap, and usually the pair's signature idea. |
| Intermediate | The same idea with a second mechanic layered on. |
| Advanced | The full expression of the pair. |
| Defensive | A reaction, shield, or escape built from the pair. |
| Passive | A permanent modifier that only a hybrid mage has. |
| Ultimate | The pair's finisher. |

### 5.3 Steamfire — Fire + Water

*Scalding pressure, and then the whole room goes.*

**Position on the map:** seam between Fire and Water, at 30° from straight up.

##### 1. Steam Burst

*A cloud of scalding vapour that blinds and burns.*

**Combat function —** Short-range burst: blinds for a moment and applies burn. Cheap hybrid opener.

| Field | Value |
| --- | --- |
| Type | active · Basic |
| Hybrid compatibility | fire+water |
| Damage | 44 |
| Range | 20 m |
| Area of effect | 4 m radius |
| Cooldown | 4 s |
| Mana | 14 |
| Duration | 2 s |
| Status effects | scald · blind 1.5s · burn |
| Required level | 1 |
| Required mastery | 0 |
| Skill point cost | 2 |
| Prerequisites | None — the branch root. |

**Upgrade levels**

| Rank | Cost | Effect |
| --- | --- | --- |
| 1 | — | Base values as listed. |
| 2 | 2 pt | Improves: damage +15%, area +8%, duration +10%, cooldown −5%. |
| 3 | 3 pt | Improves: damage +30%, area +16%, duration +20%, cooldown −10%. |
| 4 | 4 pt | Improves: damage +45%, area +24%, duration +30%, cooldown −15%. |
| 5 | 5 pt | Improves: damage +60%, area +32%, duration +40%, cooldown −20%. |

##### 2. Pressure Explosion

*Seal a target in steam that has nowhere to go.*

**Combat function —** Seals the target in place, then detonates for heavy damage after two seconds. Nothing escapes the pressure.

| Field | Value |
| --- | --- |
| Type | active · Intermediate |
| Hybrid compatibility | fire+water |
| Damage | 78 |
| Range | 24 m |
| Area of effect | 3 m radius |
| Cooldown | 9 s |
| Mana | 22 |
| Duration | 2 s |
| Status effects | sealed · detonate · burn |
| Required level | 3 |
| Required mastery | 2 |
| Skill point cost | 3 |
| Prerequisites | Steam Burst |

**Upgrade levels**

| Rank | Cost | Effect |
| --- | --- | --- |
| 1 | — | Base values as listed. |
| 2 | 2 pt | Improves: damage +15%, area +8%, duration +10%, cooldown −5%. |
| 3 | 3 pt | Improves: damage +30%, area +16%, duration +20%, cooldown −10%. |
| 4 | 4 pt | Improves: damage +45%, area +24%, duration +30%, cooldown −15%. |
| 5 | 5 pt | Improves: damage +60%, area +32%, duration +40%, cooldown −20%. |

##### 3. Boiling Tempest

*Everything liquid in the area becomes vapour simultaneously.*

**Combat function —** Boils the target's blood: damage scales with how much health they are missing.

| Field | Value |
| --- | --- |
| Type | active · Advanced |
| Hybrid compatibility | fire+water |
| Damage | 110 |
| Range | 32 m |
| Area of effect | 7 m radius |
| Cooldown | 14 s |
| Mana | 30 |
| Duration | 3 s |
| Status effects | burn · stagger · antiheal 2s |
| Required level | 6 |
| Required mastery | 4 |
| Skill point cost | 4 |
| Prerequisites | Pressure Explosion |

**Upgrade levels**

| Rank | Cost | Effect |
| --- | --- | --- |
| 1 | — | Base values as listed. |
| 2 | 2 pt | Improves: damage +15%, area +8%, duration +10%, cooldown −5%. |
| 3 | 3 pt | Improves: damage +30%, area +16%, duration +20%, cooldown −10%. |
| 4 | 4 pt | Improves: damage +45%, area +24%, duration +30%, cooldown −15%. |
| 5 | 5 pt | Improves: damage +60%, area +32%, duration +40%, cooldown −20%. |

##### 4. Pressurised Veil

*A shell of superheated steam that hurts to approach.*

**Combat function —** Defensive: absorbs damage and scalds anything that melee-attacks you while it holds.

| Field | Value |
| --- | --- |
| Type | active · Master |
| Hybrid compatibility | fire+water |
| Damage | 30 |
| Range | — |
| Area of effect | 3 m radius |
| Cooldown | 18 s |
| Mana | 22 |
| Duration | 5 s |
| Status effects | absorb 70 · scald attacker |
| Required level | 10 |
| Required mastery | 6 |
| Skill point cost | 5 |
| Prerequisites | Boiling Tempest |

**Upgrade levels**

| Rank | Cost | Effect |
| --- | --- | --- |
| 1 | — | Base values as listed. |
| 2 | 2 pt | Improves: damage +15%, area +8%, duration +10%, cooldown −5%. |
| 3 | 3 pt | Improves: damage +30%, area +16%, duration +20%, cooldown −10%. |
| 4 | 4 pt | Improves: damage +45%, area +24%, duration +30%, cooldown −15%. |
| 5 | 5 pt | Improves: damage +60%, area +32%, duration +40%, cooldown −20%. |

##### 5. Thermal Edge

*Fire burns hotter on wet skin. Water cuts deeper through burns.*

**Combat function —** Passive: your burns deal +30% on soaked targets and your water +25% on burning ones.

| Field | Value |
| --- | --- |
| Type | passive · Ultimate |
| Hybrid compatibility | fire+water |
| Damage | — |
| Range | — |
| Area of effect | — |
| Cooldown | — |
| Mana | — |
| Duration | — |
| Status effects | — |
| Required level | 14 |
| Required mastery | 8 |
| Skill point cost | 6 |
| Prerequisites | Pressurised Veil |

**Passive payload**

| Stat | Multiplier |
| --- | --- |
| damage | ×1.18 |
| statusPower | ×1.25 |

**Upgrade levels**

| Rank | Cost | Effect |
| --- | --- | --- |
| 1 | — | Base values as listed. |
| 2 | 2 pt | Improves: passive potency +10%. |
| 3 | 3 pt | Improves: passive potency +10%. |
| 4 | 4 pt | Improves: passive potency +10%. |
| 5 | 5 pt | Improves: passive potency +10%. |

##### 6. Superheated Cataclysm

*A wall of scalding steam rolls forward and ignites behind you.*

**Combat function —** A travelling wall that scalds everything it passes, then ignites at the far end.

| Field | Value |
| --- | --- |
| Type | ultimate · Ultimate |
| Hybrid compatibility | fire+water |
| Damage | 185 |
| Range | 45 m |
| Area of effect | 10 m radius |
| Cooldown | 28 s |
| Mana | 44 |
| Duration | 4 s |
| Status effects | burn · blind · knockback |
| Required level | 14 |
| Required mastery | 8 |
| Skill point cost | 6 |
| Prerequisites | Thermal Edge |

**Upgrade levels**

| Rank | Cost | Effect |
| --- | --- | --- |
| 1 | — | Base values as listed. |
| 2 | 2 pt | Improves: damage +15%, area +8%, duration +10%, cooldown −5%. |
| 3 | 3 pt | Improves: damage +30%, area +16%, duration +20%, cooldown −10%. |
| 4 | 4 pt | Improves: damage +45%, area +24%, duration +30%, cooldown −15%. |
| 5 | 5 pt | Improves: damage +60%, area +32%, duration +40%, cooldown −20%. |

---

### 5.4 Magma — Fire + Earth

*The slowest, heaviest, least survivable fire.*

**Position on the map:** seam between Fire and Earth, at 60° from straight up.

##### 1. Magma Bolt

*Lava in the shape of a good idea.*

**Combat function —** Slow projectile that sticks where it lands, creating a burning patch.

| Field | Value |
| --- | --- |
| Type | active · Basic |
| Hybrid compatibility | fire+earth |
| Damage | 54 |
| Range | 34 m |
| Area of effect | 2.5 m radius |
| Cooldown | 2.6 s |
| Mana | 12 |
| Duration | 4 s |
| Status effects | burning ground 4s · slow |
| Required level | 1 |
| Required mastery | 0 |
| Skill point cost | 2 |
| Prerequisites | None — the branch root. |

**Upgrade levels**

| Rank | Cost | Effect |
| --- | --- | --- |
| 1 | — | Base values as listed. |
| 2 | 2 pt | Improves: damage +15%, area +8%, duration +10%, cooldown −5%. |
| 3 | 3 pt | Improves: damage +30%, area +16%, duration +20%, cooldown −10%. |
| 4 | 4 pt | Improves: damage +45%, area +24%, duration +30%, cooldown −15%. |
| 5 | 5 pt | Improves: damage +60%, area +32%, duration +40%, cooldown −20%. |

##### 2. Furnace Skin

*Molten armour. It is exactly as pleasant as it sounds.*

**Combat function —** Passive/defensive: attackers that hit you in melee take burn damage and are slowed.

| Field | Value |
| --- | --- |
| Type | passive · Intermediate |
| Hybrid compatibility | fire+earth |
| Damage | — |
| Range | — |
| Area of effect | — |
| Cooldown | — |
| Mana | — |
| Duration | — |
| Status effects | — |
| Required level | 3 |
| Required mastery | 2 |
| Skill point cost | 3 |
| Prerequisites | Magma Bolt |

**Passive payload**

| Stat | Multiplier |
| --- | --- |
| damage | ×1.1 |
| burn | ×0.3 |

**Upgrade levels**

| Rank | Cost | Effect |
| --- | --- | --- |
| 1 | — | Base values as listed. |
| 2 | 2 pt | Improves: passive potency +10%. |
| 3 | 3 pt | Improves: passive potency +10%. |
| 4 | 4 pt | Improves: passive potency +10%. |
| 5 | 5 pt | Improves: passive potency +10%. |

##### 3. Volcanic Vent

*Open the ground and let the planet speak.*

**Combat function —** A vent that erupts every 1.5 seconds in place, launching enemies each time.

| Field | Value |
| --- | --- |
| Type | active · Advanced |
| Hybrid compatibility | fire+earth |
| Damage | 96 |
| Range | 26 m |
| Area of effect | 5 m radius |
| Cooldown | 15 s |
| Mana | 28 |
| Duration | 7 s |
| Status effects | eruption · launch · burn |
| Required level | 6 |
| Required mastery | 4 |
| Skill point cost | 4 |
| Prerequisites | Furnace Skin |

**Upgrade levels**

| Rank | Cost | Effect |
| --- | --- | --- |
| 1 | — | Base values as listed. |
| 2 | 2 pt | Improves: damage +15%, area +8%, duration +10%, cooldown −5%. |
| 3 | 3 pt | Improves: damage +30%, area +16%, duration +20%, cooldown −10%. |
| 4 | 4 pt | Improves: damage +45%, area +24%, duration +30%, cooldown −15%. |
| 5 | 5 pt | Improves: damage +60%, area +32%, duration +40%, cooldown −20%. |

##### 4. Molten Shell

*You are briefly made of the inside of a mountain.*

**Combat function —** Defensive: 55% damage reduction for four seconds; melee attackers take heavy burn.

| Field | Value |
| --- | --- |
| Type | active · Master |
| Hybrid compatibility | fire+earth |
| Damage | 40 |
| Range | — |
| Area of effect | 3 m radius |
| Cooldown | 20 s |
| Mana | 26 |
| Duration | 4 s |
| Status effects | damage −55% · burn attacker |
| Required level | 10 |
| Required mastery | 6 |
| Skill point cost | 5 |
| Prerequisites | Volcanic Vent |

**Upgrade levels**

| Rank | Cost | Effect |
| --- | --- | --- |
| 1 | — | Base values as listed. |
| 2 | 2 pt | Improves: damage +15%, area +8%, duration +10%, cooldown −5%. |
| 3 | 3 pt | Improves: damage +30%, area +16%, duration +20%, cooldown −10%. |
| 4 | 4 pt | Improves: damage +45%, area +24%, duration +30%, cooldown −15%. |
| 5 | 5 pt | Improves: damage +60%, area +32%, duration +40%, cooldown −20%. |

##### 5. Tectonic Heat

*Your quakes leave lava behind and the lava remembers.*

**Combat function —** Passive: quake abilities leave lava, and all burns last 40% longer.

| Field | Value |
| --- | --- |
| Type | passive · Ultimate |
| Hybrid compatibility | fire+earth |
| Damage | — |
| Range | — |
| Area of effect | — |
| Cooldown | — |
| Mana | — |
| Duration | — |
| Status effects | — |
| Required level | 14 |
| Required mastery | 8 |
| Skill point cost | 6 |
| Prerequisites | Molten Shell |

**Passive payload**

| Stat | Multiplier |
| --- | --- |
| damage | ×1.2 |
| aoe | ×1.2 |

**Upgrade levels**

| Rank | Cost | Effect |
| --- | --- | --- |
| 1 | — | Base values as listed. |
| 2 | 2 pt | Improves: passive potency +10%. |
| 3 | 3 pt | Improves: passive potency +10%. |
| 4 | 4 pt | Improves: passive potency +10%. |
| 5 | 5 pt | Improves: passive potency +10%. |

##### 6. Caldera

*The ground collapses into a bowl of fire.*

**Combat function —** Collapses an area into a caldera; enemies inside cannot climb out and burn continuously.

| Field | Value |
| --- | --- |
| Type | ultimate · Ultimate |
| Hybrid compatibility | fire+earth |
| Damage | 210 |
| Range | 35 m |
| Area of effect | 11 m radius |
| Cooldown | 32 s |
| Mana | 48 |
| Duration | 6 s |
| Status effects | trapped · burn · fall damage |
| Required level | 14 |
| Required mastery | 8 |
| Skill point cost | 6 |
| Prerequisites | Tectonic Heat |

**Upgrade levels**

| Rank | Cost | Effect |
| --- | --- | --- |
| 1 | — | Base values as listed. |
| 2 | 2 pt | Improves: damage +15%, area +8%, duration +10%, cooldown −5%. |
| 3 | 3 pt | Improves: damage +30%, area +16%, duration +20%, cooldown −10%. |
| 4 | 4 pt | Improves: damage +45%, area +24%, duration +30%, cooldown −15%. |
| 5 | 5 pt | Improves: damage +60%, area +32%, duration +40%, cooldown −20%. |

---

### 5.5 Plasma — Fire + Air

*Fire with nowhere to go but forward.*

**Position on the map:** seam between Fire and Air, at 90° from straight up.

##### 1. Plasma Spear

*Fire compressed until it stops being polite.*

**Combat function —** Rail-thin jet that pierces everything in a line and ignites each target.

| Field | Value |
| --- | --- |
| Type | active · Basic |
| Hybrid compatibility | fire+air |
| Damage | 60 |
| Range | 48 m |
| Area of effect | — |
| Cooldown | 3.2 s |
| Mana | 14 |
| Duration | — |
| Status effects | pierce · burn 4s |
| Required level | 1 |
| Required mastery | 0 |
| Skill point cost | 2 |
| Prerequisites | None — the branch root. |

**Upgrade levels**

| Rank | Cost | Effect |
| --- | --- | --- |
| 1 | — | Base values as listed. |
| 2 | 2 pt | Improves: damage +15%, cooldown −5%. |
| 3 | 3 pt | Improves: damage +30%, cooldown −10%. |
| 4 | 4 pt | Improves: damage +45%, cooldown −15%. |
| 5 | 5 pt | Improves: damage +60%, cooldown −20%. |

##### 2. Flame Cyclone

*A tornado that is on fire and has chosen a victim.*

**Combat function —** A burning vortex that tracks the nearest enemy, lifting and igniting.

| Field | Value |
| --- | --- |
| Type | active · Intermediate |
| Hybrid compatibility | fire+air |
| Damage | 66 |
| Range | 30 m |
| Area of effect | 4 m radius |
| Cooldown | 10 s |
| Mana | 22 |
| Duration | 5 s |
| Status effects | lift · burn · collide |
| Required level | 3 |
| Required mastery | 2 |
| Skill point cost | 3 |
| Prerequisites | Plasma Spear |

**Upgrade levels**

| Rank | Cost | Effect |
| --- | --- | --- |
| 1 | — | Base values as listed. |
| 2 | 2 pt | Improves: damage +15%, area +8%, duration +10%, cooldown −5%. |
| 3 | 3 pt | Improves: damage +30%, area +16%, duration +20%, cooldown −10%. |
| 4 | 4 pt | Improves: damage +45%, area +24%, duration +30%, cooldown −15%. |
| 5 | 5 pt | Improves: damage +60%, area +32%, duration +40%, cooldown −20%. |

##### 3. Ionised Air

*The air itself is now conductive and annoyed.*

**Combat function —** Charges a wide area: every burn and every lightning strike chains one extra target.

| Field | Value |
| --- | --- |
| Type | active · Advanced |
| Hybrid compatibility | fire+air |
| Damage | 94 |
| Range | 36 m |
| Area of effect | 6 m radius |
| Cooldown | 13 s |
| Mana | 28 |
| Duration | 3 s |
| Status effects | chain · burn amplification |
| Required level | 6 |
| Required mastery | 4 |
| Skill point cost | 4 |
| Prerequisites | Flame Cyclone |

**Upgrade levels**

| Rank | Cost | Effect |
| --- | --- | --- |
| 1 | — | Base values as listed. |
| 2 | 2 pt | Improves: damage +15%, area +8%, duration +10%, cooldown −5%. |
| 3 | 3 pt | Improves: damage +30%, area +16%, duration +20%, cooldown −10%. |
| 4 | 4 pt | Improves: damage +45%, area +24%, duration +30%, cooldown −15%. |
| 5 | 5 pt | Improves: damage +60%, area +32%, duration +40%, cooldown −20%. |

##### 4. Plasma Ward

*A bubble of ionised gas that eats incoming missiles.*

**Combat function —** Defensive: destroys small projectiles outright and reflects larger ones at half damage.

| Field | Value |
| --- | --- |
| Type | active · Master |
| Hybrid compatibility | fire+air |
| Damage | — |
| Range | — |
| Area of effect | — |
| Cooldown | 20 s |
| Mana | 24 |
| Duration | 4 s |
| Status effects | projectile destroy · reflect 50% |
| Required level | 10 |
| Required mastery | 6 |
| Skill point cost | 5 |
| Prerequisites | Ionised Air |

**Upgrade levels**

| Rank | Cost | Effect |
| --- | --- | --- |
| 1 | — | Base values as listed. |
| 2 | 2 pt | Improves: duration +10%, cooldown −5%. |
| 3 | 3 pt | Improves: duration +20%, cooldown −10%. |
| 4 | 4 pt | Improves: duration +30%, cooldown −15%. |
| 5 | 5 pt | Improves: duration +40%, cooldown −20%. |

##### 5. Plasma Sheath

*You run hot enough to leave sparks in your wake.*

**Combat function —** Passive: +15% damage, 10% faster cooldowns, and you leave a fire trail while moving.

| Field | Value |
| --- | --- |
| Type | passive · Ultimate |
| Hybrid compatibility | fire+air |
| Damage | — |
| Range | — |
| Area of effect | — |
| Cooldown | — |
| Mana | — |
| Duration | — |
| Status effects | — |
| Required level | 14 |
| Required mastery | 8 |
| Skill point cost | 6 |
| Prerequisites | Plasma Ward |

**Passive payload**

| Stat | Multiplier |
| --- | --- |
| damage | ×1.15 |
| cooldown | ×0.9 |

**Upgrade levels**

| Rank | Cost | Effect |
| --- | --- | --- |
| 1 | — | Base values as listed. |
| 2 | 2 pt | Improves: passive potency +10%. |
| 3 | 3 pt | Improves: passive potency +10%. |
| 4 | 4 pt | Improves: passive potency +10%. |
| 5 | 5 pt | Improves: passive potency +10%. |

##### 6. Solar Flare

*Burn so bright the arena whitelists for a moment.*

**Combat function —** A line of plasma the width of the arena. Massive damage, blinding, ignites everything.

| Field | Value |
| --- | --- |
| Type | ultimate · Ultimate |
| Hybrid compatibility | fire+air |
| Damage | 200 |
| Range | 55 m |
| Area of effect | 6 m radius |
| Cooldown | 30 s |
| Mana | 46 |
| Duration | 3 s |
| Status effects | burn · blind 3s · pierce |
| Required level | 14 |
| Required mastery | 8 |
| Skill point cost | 6 |
| Prerequisites | Plasma Sheath |

**Upgrade levels**

| Rank | Cost | Effect |
| --- | --- | --- |
| 1 | — | Base values as listed. |
| 2 | 2 pt | Improves: damage +15%, area +8%, duration +10%, cooldown −5%. |
| 3 | 3 pt | Improves: damage +30%, area +16%, duration +20%, cooldown −10%. |
| 4 | 4 pt | Improves: damage +45%, area +24%, duration +30%, cooldown −15%. |
| 5 | 5 pt | Improves: damage +60%, area +32%, duration +40%, cooldown −20%. |

---

### 5.6 Nature — Water + Earth

*Growth, mud, and things that will not let go.*

**Position on the map:** seam between Water and Earth, at 90° from straight up.

##### 1. Mire

*Mud that grips.*

**Combat function —** Ground field that roots and slows everything standing in it. Cheap crowd lock.

| Field | Value |
| --- | --- |
| Type | active · Basic |
| Hybrid compatibility | water+earth |
| Damage | 30 |
| Range | 24 m |
| Area of effect | 5 m radius |
| Cooldown | 5 s |
| Mana | 12 |
| Duration | 5 s |
| Status effects | slow 60% · root · soaked |
| Required level | 1 |
| Required mastery | 0 |
| Skill point cost | 2 |
| Prerequisites | None — the branch root. |

**Upgrade levels**

| Rank | Cost | Effect |
| --- | --- | --- |
| 1 | — | Base values as listed. |
| 2 | 2 pt | Improves: damage +15%, area +8%, duration +10%, cooldown −5%. |
| 3 | 3 pt | Improves: damage +30%, area +16%, duration +20%, cooldown −10%. |
| 4 | 4 pt | Improves: damage +45%, area +24%, duration +30%, cooldown −15%. |
| 5 | 5 pt | Improves: damage +60%, area +32%, duration +40%, cooldown −20%. |

##### 2. Bramble

*Thorns erupt where the target is standing.*

**Combat function —** Roots a target and bleeds them; thorns persist for three seconds after.

| Field | Value |
| --- | --- |
| Type | active · Intermediate |
| Hybrid compatibility | water+earth |
| Damage | 52 |
| Range | 28 m |
| Area of effect | 3 m radius |
| Cooldown | 8 s |
| Mana | 18 |
| Duration | 3 s |
| Status effects | root · bleed 6/s · thorns |
| Required level | 3 |
| Required mastery | 2 |
| Skill point cost | 3 |
| Prerequisites | Mire |

**Upgrade levels**

| Rank | Cost | Effect |
| --- | --- | --- |
| 1 | — | Base values as listed. |
| 2 | 2 pt | Improves: damage +15%, area +8%, duration +10%, cooldown −5%. |
| 3 | 3 pt | Improves: damage +30%, area +16%, duration +20%, cooldown −10%. |
| 4 | 4 pt | Improves: damage +45%, area +24%, duration +30%, cooldown −15%. |
| 5 | 5 pt | Improves: damage +60%, area +32%, duration +40%, cooldown −20%. |

##### 3. Bloom

*A healing grove that grows over the field.*

**Combat function —** A healing zone that regenerates you, cleanses debuffs and slows enemies inside.

| Field | Value |
| --- | --- |
| Type | active · Advanced |
| Hybrid compatibility | water+earth |
| Damage | 20 |
| Range | 20 m |
| Area of effect | 6 m radius |
| Cooldown | 18 s |
| Mana | 30 |
| Duration | 8 s |
| Status effects | heal 10/s · cleanse · slow enemies |
| Required level | 6 |
| Required mastery | 4 |
| Skill point cost | 4 |
| Prerequisites | Bramble |

**Upgrade levels**

| Rank | Cost | Effect |
| --- | --- | --- |
| 1 | — | Base values as listed. |
| 2 | 2 pt | Improves: damage +15%, area +8%, duration +10%, cooldown −5%. |
| 3 | 3 pt | Improves: damage +30%, area +16%, duration +20%, cooldown −10%. |
| 4 | 4 pt | Improves: damage +45%, area +24%, duration +30%, cooldown −15%. |
| 5 | 5 pt | Improves: damage +60%, area +32%, duration +40%, cooldown −20%. |

##### 4. Barkwall

*Wood grows faster than the swing.*

**Combat function —** Defensive: absorbs a large amount of damage, regenerates while it holds, and roots attackers.

| Field | Value |
| --- | --- |
| Type | active · Master |
| Hybrid compatibility | water+earth |
| Damage | — |
| Range | — |
| Area of effect | — |
| Cooldown | 20 s |
| Mana | 24 |
| Duration | 6 s |
| Status effects | absorb 120 · regen 6/s · root attacker |
| Required level | 10 |
| Required mastery | 6 |
| Skill point cost | 5 |
| Prerequisites | Bloom |

**Upgrade levels**

| Rank | Cost | Effect |
| --- | --- | --- |
| 1 | — | Base values as listed. |
| 2 | 2 pt | Improves: duration +10%, cooldown −5%. |
| 3 | 3 pt | Improves: duration +20%, cooldown −10%. |
| 4 | 4 pt | Improves: duration +30%, cooldown −15%. |
| 5 | 5 pt | Improves: duration +40%, cooldown −20%. |

##### 5. Deeproot

*Healing you receive also plants you firmly.*

**Combat function —** Passive: +30% healing received and +65% armour for three seconds after any heal.

| Field | Value |
| --- | --- |
| Type | passive · Ultimate |
| Hybrid compatibility | water+earth |
| Damage | — |
| Range | — |
| Area of effect | — |
| Cooldown | — |
| Mana | — |
| Duration | — |
| Status effects | — |
| Required level | 14 |
| Required mastery | 8 |
| Skill point cost | 6 |
| Prerequisites | Barkwall |

**Passive payload**

| Stat | Multiplier |
| --- | --- |
| healPower | ×1.3 |
| statusPower | ×1.25 |

**Upgrade levels**

| Rank | Cost | Effect |
| --- | --- | --- |
| 1 | — | Base values as listed. |
| 2 | 2 pt | Improves: passive potency +10%. |
| 3 | 3 pt | Improves: passive potency +10%. |
| 4 | 4 pt | Improves: passive potency +10%. |
| 5 | 5 pt | Improves: passive potency +10%. |

##### 6. World Tree

*Raise something that was here before the arena was.*

**Combat function —** Summons a world tree: heals you continuously, roots enemies, sheds damaging seeds.

| Field | Value |
| --- | --- |
| Type | ultimate · Ultimate |
| Hybrid compatibility | water+earth |
| Damage | 150 |
| Range | 30 m |
| Area of effect | 12 m radius |
| Cooldown | 34 s |
| Mana | 46 |
| Duration | 9 s |
| Status effects | root · heal · seed damage |
| Required level | 14 |
| Required mastery | 8 |
| Skill point cost | 6 |
| Prerequisites | Deeproot |

**Upgrade levels**

| Rank | Cost | Effect |
| --- | --- | --- |
| 1 | — | Base values as listed. |
| 2 | 2 pt | Improves: damage +15%, area +8%, duration +10%, cooldown −5%. |
| 3 | 3 pt | Improves: damage +30%, area +16%, duration +20%, cooldown −10%. |
| 4 | 4 pt | Improves: damage +45%, area +24%, duration +30%, cooldown −15%. |
| 5 | 5 pt | Improves: damage +60%, area +32%, duration +40%, cooldown −20%. |

---

### 5.7 Storm — Water + Air

*Cold systems, and the weather that follows them.*

**Position on the map:** seam between Water and Air, at 120° from straight up.

##### 1. Frostwind

*A gust that arrives already frozen.*

**Combat function —** Wide cone of freezing wind: chills, pushes, and builds toward freeze.

| Field | Value |
| --- | --- |
| Type | active · Basic |
| Hybrid compatibility | water+air |
| Damage | 42 |
| Range | 32 m |
| Area of effect | 5 m radius |
| Cooldown | 3.4 s |
| Mana | 12 |
| Duration | — |
| Status effects | chill · push 3m |
| Required level | 1 |
| Required mastery | 0 |
| Skill point cost | 2 |
| Prerequisites | None — the branch root. |

**Upgrade levels**

| Rank | Cost | Effect |
| --- | --- | --- |
| 1 | — | Base values as listed. |
| 2 | 2 pt | Improves: damage +15%, area +8%, cooldown −5%. |
| 3 | 3 pt | Improves: damage +30%, area +16%, cooldown −10%. |
| 4 | 4 pt | Improves: damage +45%, area +24%, cooldown −15%. |
| 5 | 5 pt | Improves: damage +60%, area +32%, cooldown −20%. |

##### 2. Blizzard

*Cold that moves and keeps being cold.*

**Combat function —** A drifting blizzard field that stacks chill into a hard freeze.

| Field | Value |
| --- | --- |
| Type | active · Intermediate |
| Hybrid compatibility | water+air |
| Damage | 62 |
| Range | 30 m |
| Area of effect | 7 m radius |
| Cooldown | 12 s |
| Mana | 24 |
| Duration | 6 s |
| Status effects | chill → freeze · slow 50% |
| Required level | 3 |
| Required mastery | 2 |
| Skill point cost | 3 |
| Prerequisites | Frostwind |

**Upgrade levels**

| Rank | Cost | Effect |
| --- | --- | --- |
| 1 | — | Base values as listed. |
| 2 | 2 pt | Improves: damage +15%, area +8%, duration +10%, cooldown −5%. |
| 3 | 3 pt | Improves: damage +30%, area +16%, duration +20%, cooldown −10%. |
| 4 | 4 pt | Improves: damage +45%, area +24%, duration +30%, cooldown −15%. |
| 5 | 5 pt | Improves: damage +60%, area +32%, duration +40%, cooldown −20%. |

##### 3. Hailstorm

*Ice the size of fists, delivered downward.*

**Combat function —** Heavy area damage with repeated stagger; freezes anything that stays.

| Field | Value |
| --- | --- |
| Type | active · Advanced |
| Hybrid compatibility | water+air |
| Damage | 100 |
| Range | 40 m |
| Area of effect | 8 m radius |
| Cooldown | 15 s |
| Mana | 30 |
| Duration | 4 s |
| Status effects | stagger · freeze 1.5s |
| Required level | 6 |
| Required mastery | 4 |
| Skill point cost | 4 |
| Prerequisites | Blizzard |

**Upgrade levels**

| Rank | Cost | Effect |
| --- | --- | --- |
| 1 | — | Base values as listed. |
| 2 | 2 pt | Improves: damage +15%, area +8%, duration +10%, cooldown −5%. |
| 3 | 3 pt | Improves: damage +30%, area +16%, duration +20%, cooldown −10%. |
| 4 | 4 pt | Improves: damage +45%, area +24%, duration +30%, cooldown −15%. |
| 5 | 5 pt | Improves: damage +60%, area +32%, duration +40%, cooldown −20%. |

##### 4. Frozen Gale Shield

*A shell of circulating cold air.*

**Combat function —** Defensive: slows all projectiles entering it and freezes melee attackers on contact.

| Field | Value |
| --- | --- |
| Type | active · Master |
| Hybrid compatibility | water+air |
| Damage | 30 |
| Range | — |
| Area of effect | 3 m radius |
| Cooldown | 19 s |
| Mana | 24 |
| Duration | 5 s |
| Status effects | slow projectiles · freeze attacker |
| Required level | 10 |
| Required mastery | 6 |
| Skill point cost | 5 |
| Prerequisites | Hailstorm |

**Upgrade levels**

| Rank | Cost | Effect |
| --- | --- | --- |
| 1 | — | Base values as listed. |
| 2 | 2 pt | Improves: damage +15%, area +8%, duration +10%, cooldown −5%. |
| 3 | 3 pt | Improves: damage +30%, area +16%, duration +20%, cooldown −10%. |
| 4 | 4 pt | Improves: damage +45%, area +24%, duration +30%, cooldown −15%. |
| 5 | 5 pt | Improves: damage +60%, area +32%, duration +40%, cooldown −20%. |

##### 5. Sea Squall

*Your slow effects are not slow. They are preludes.*

**Combat function —** Passive: every third slow you apply becomes a hard root.

| Field | Value |
| --- | --- |
| Type | passive · Ultimate |
| Hybrid compatibility | water+air |
| Damage | — |
| Range | — |
| Area of effect | — |
| Cooldown | — |
| Mana | — |
| Duration | — |
| Status effects | — |
| Required level | 14 |
| Required mastery | 8 |
| Skill point cost | 6 |
| Prerequisites | Frozen Gale Shield |

**Passive payload**

| Stat | Multiplier |
| --- | --- |
| damage | ×1.12 |
| statusPower | ×1.3 |

**Upgrade levels**

| Rank | Cost | Effect |
| --- | --- | --- |
| 1 | — | Base values as listed. |
| 2 | 2 pt | Improves: passive potency +10%. |
| 3 | 3 pt | Improves: passive potency +10%. |
| 4 | 4 pt | Improves: passive potency +10%. |
| 5 | 5 pt | Improves: passive potency +10%. |

##### 6. Perfect Storm

*A rotating weather system with an opinion about the arena.*

**Combat function —** A storm that freezes, chains lightning, and rains healing on you for its duration.

| Field | Value |
| --- | --- |
| Type | ultimate · Ultimate |
| Hybrid compatibility | water+air |
| Damage | 190 |
| Range | 40 m |
| Area of effect | 12 m radius |
| Cooldown | 32 s |
| Mana | 48 |
| Duration | 7 s |
| Status effects | freeze · chain · heal you |
| Required level | 14 |
| Required mastery | 8 |
| Skill point cost | 6 |
| Prerequisites | Sea Squall |

**Upgrade levels**

| Rank | Cost | Effect |
| --- | --- | --- |
| 1 | — | Base values as listed. |
| 2 | 2 pt | Improves: damage +15%, area +8%, duration +10%, cooldown −5%. |
| 3 | 3 pt | Improves: damage +30%, area +16%, duration +20%, cooldown −10%. |
| 4 | 4 pt | Improves: damage +45%, area +24%, duration +30%, cooldown −15%. |
| 5 | 5 pt | Improves: damage +60%, area +32%, duration +40%, cooldown −20%. |

---

### 5.8 Sand & Crystal — Earth + Air

*Everything the wind can carry, and everything it cuts.*

**Position on the map:** seam between Earth and Air, at 150° from straight up.

##### 1. Sandblast

*Grit delivered at speed.*

**Combat function —** Abrasive cone that blinds and strips armour from everything it touches.

| Field | Value |
| --- | --- |
| Type | active · Basic |
| Hybrid compatibility | earth+air |
| Damage | 44 |
| Range | 26 m |
| Area of effect | 4 m radius |
| Cooldown | 4 s |
| Mana | 12 |
| Duration | — |
| Status effects | blind 2s · sunder 30% |
| Required level | 1 |
| Required mastery | 0 |
| Skill point cost | 2 |
| Prerequisites | None — the branch root. |

**Upgrade levels**

| Rank | Cost | Effect |
| --- | --- | --- |
| 1 | — | Base values as listed. |
| 2 | 2 pt | Improves: damage +15%, area +8%, cooldown −5%. |
| 3 | 3 pt | Improves: damage +30%, area +16%, cooldown −10%. |
| 4 | 4 pt | Improves: damage +45%, area +24%, cooldown −15%. |
| 5 | 5 pt | Improves: damage +60%, area +32%, cooldown −20%. |

##### 2. Sandstorm

*A storm that hides you and finds them.*

**Combat function —** A moving sandstorm that blinds enemies and grants you stealth inside it.

| Field | Value |
| --- | --- |
| Type | active · Intermediate |
| Hybrid compatibility | earth+air |
| Damage | 58 |
| Range | 30 m |
| Area of effect | 7 m radius |
| Cooldown | 13 s |
| Mana | 24 |
| Duration | 6 s |
| Status effects | blind · stealth · sunder |
| Required level | 3 |
| Required mastery | 2 |
| Skill point cost | 3 |
| Prerequisites | Sandblast |

**Upgrade levels**

| Rank | Cost | Effect |
| --- | --- | --- |
| 1 | — | Base values as listed. |
| 2 | 2 pt | Improves: damage +15%, area +8%, duration +10%, cooldown −5%. |
| 3 | 3 pt | Improves: damage +30%, area +16%, duration +20%, cooldown −10%. |
| 4 | 4 pt | Improves: damage +45%, area +24%, duration +30%, cooldown −15%. |
| 5 | 5 pt | Improves: damage +60%, area +32%, duration +40%, cooldown −20%. |

##### 3. Crystal Spears

*Glass grows from the floor in a very straight line.*

**Combat function —** A line of crystal spears that pierce, bleed, and remain as obstacles.

| Field | Value |
| --- | --- |
| Type | active · Advanced |
| Hybrid compatibility | earth+air |
| Damage | 104 |
| Range | 34 m |
| Area of effect | 3 m radius |
| Cooldown | 14 s |
| Mana | 28 |
| Duration | 3 s |
| Status effects | bleed · pierce · obstacle |
| Required level | 6 |
| Required mastery | 4 |
| Skill point cost | 4 |
| Prerequisites | Sandstorm |

**Upgrade levels**

| Rank | Cost | Effect |
| --- | --- | --- |
| 1 | — | Base values as listed. |
| 2 | 2 pt | Improves: damage +15%, area +8%, duration +10%, cooldown −5%. |
| 3 | 3 pt | Improves: damage +30%, area +16%, duration +20%, cooldown −10%. |
| 4 | 4 pt | Improves: damage +45%, area +24%, duration +30%, cooldown −15%. |
| 5 | 5 pt | Improves: damage +60%, area +32%, duration +40%, cooldown −20%. |

##### 4. Glass Aegis

*A shield made of something that cuts back.*

**Combat function —** Defensive: absorbs damage and reflects 40% of melee damage as bleed.

| Field | Value |
| --- | --- |
| Type | active · Master |
| Hybrid compatibility | earth+air |
| Damage | 40 |
| Range | — |
| Area of effect | — |
| Cooldown | 20 s |
| Mana | 24 |
| Duration | 5 s |
| Status effects | absorb 90 · reflect 40% bleed |
| Required level | 10 |
| Required mastery | 6 |
| Skill point cost | 5 |
| Prerequisites | Crystal Spears |

**Upgrade levels**

| Rank | Cost | Effect |
| --- | --- | --- |
| 1 | — | Base values as listed. |
| 2 | 2 pt | Improves: damage +15%, duration +10%, cooldown −5%. |
| 3 | 3 pt | Improves: damage +30%, duration +20%, cooldown −10%. |
| 4 | 4 pt | Improves: damage +45%, duration +30%, cooldown −15%. |
| 5 | 5 pt | Improves: damage +60%, duration +40%, cooldown −20%. |

##### 5. Facet

*Your crystals refract. That is a weapon, not a look.*

**Combat function —** Passive: +12% crit, and your crits shatter crystals for an extra 40% area damage.

| Field | Value |
| --- | --- |
| Type | passive · Ultimate |
| Hybrid compatibility | earth+air |
| Damage | — |
| Range | — |
| Area of effect | — |
| Cooldown | — |
| Mana | — |
| Duration | — |
| Status effects | — |
| Required level | 14 |
| Required mastery | 8 |
| Skill point cost | 6 |
| Prerequisites | Glass Aegis |

**Passive payload**

| Stat | Multiplier |
| --- | --- |
| crit | ×0.12 |
| damage | ×1.12 |

**Upgrade levels**

| Rank | Cost | Effect |
| --- | --- | --- |
| 1 | — | Base values as listed. |
| 2 | 2 pt | Improves: passive potency +10%. |
| 3 | 3 pt | Improves: passive potency +10%. |
| 4 | 4 pt | Improves: passive potency +10%. |
| 5 | 5 pt | Improves: passive potency +10%. |

##### 6. Prism Cathedral

*A lattice of crystal and glass, lit from inside.*

**Combat function —** Raises a prism lattice: light bends through it and cuts everything, continuously.

| Field | Value |
| --- | --- |
| Type | ultimate · Ultimate |
| Hybrid compatibility | earth+air |
| Damage | 185 |
| Range | 36 m |
| Area of effect | 11 m radius |
| Cooldown | 33 s |
| Mana | 46 |
| Duration | 6 s |
| Status effects | pierce · bleed · reflect |
| Required level | 14 |
| Required mastery | 8 |
| Skill point cost | 6 |
| Prerequisites | Facet |

**Upgrade levels**

| Rank | Cost | Effect |
| --- | --- | --- |
| 1 | — | Base values as listed. |
| 2 | 2 pt | Improves: damage +15%, area +8%, duration +10%, cooldown −5%. |
| 3 | 3 pt | Improves: damage +30%, area +16%, duration +20%, cooldown −10%. |
| 4 | 4 pt | Improves: damage +45%, area +24%, duration +30%, cooldown −15%. |
| 5 | 5 pt | Improves: damage +60%, area +32%, duration +40%, cooldown −20%. |

---

### 5.9 Radiant Fire — Fire + Light

*Fire that only burns what deserves it.*

**Position on the map:** seam between Fire and Light, at -60° from straight up.

##### 1. Ember Halo

*A ring of holy flame that orbits you.*

**Combat function —** A rotating ring that damages enemies and cleanses debuffs from you as it passes.

| Field | Value |
| --- | --- |
| Type | active · Basic |
| Hybrid compatibility | fire+light |
| Damage | 40 |
| Range | 12 m |
| Area of effect | 4 m radius |
| Cooldown | 4 s |
| Mana | 12 |
| Duration | 4 s |
| Status effects | cleanse · burn · reveal |
| Required level | 1 |
| Required mastery | 0 |
| Skill point cost | 2 |
| Prerequisites | None — the branch root. |

**Upgrade levels**

| Rank | Cost | Effect |
| --- | --- | --- |
| 1 | — | Base values as listed. |
| 2 | 2 pt | Improves: damage +15%, area +8%, duration +10%, cooldown −5%. |
| 3 | 3 pt | Improves: damage +30%, area +16%, duration +20%, cooldown −10%. |
| 4 | 4 pt | Improves: damage +45%, area +24%, duration +30%, cooldown −15%. |
| 5 | 5 pt | Improves: damage +60%, area +32%, duration +40%, cooldown −20%. |

##### 2. Solar Lance

*A lance of concentrated daylight.*

**Combat function —** Piercing lance that deals double damage to Dark-aligned targets and reveals them.

| Field | Value |
| --- | --- |
| Type | active · Intermediate |
| Hybrid compatibility | fire+light |
| Damage | 90 |
| Range | 44 m |
| Area of effect | — |
| Cooldown | 8 s |
| Mana | 22 |
| Duration | — |
| Status effects | pierce · reveal · +100% vs Dark |
| Required level | 3 |
| Required mastery | 2 |
| Skill point cost | 3 |
| Prerequisites | Ember Halo |

**Upgrade levels**

| Rank | Cost | Effect |
| --- | --- | --- |
| 1 | — | Base values as listed. |
| 2 | 2 pt | Improves: damage +15%, cooldown −5%. |
| 3 | 3 pt | Improves: damage +30%, cooldown −10%. |
| 4 | 4 pt | Improves: damage +45%, cooldown −15%. |
| 5 | 5 pt | Improves: damage +60%, cooldown −20%. |

##### 3. Purifying Flame

*Burn the curse off, then burn the one who cast it.*

**Combat function —** Cleanses a debuff and reflects its damage back at its source as holy fire.

| Field | Value |
| --- | --- |
| Type | active · Advanced |
| Hybrid compatibility | fire+light |
| Damage | 66 |
| Range | 30 m |
| Area of effect | 4 m radius |
| Cooldown | 12 s |
| Mana | 24 |
| Duration | — |
| Status effects | cleanse · backlash damage · burn |
| Required level | 6 |
| Required mastery | 4 |
| Skill point cost | 4 |
| Prerequisites | Solar Lance |

**Upgrade levels**

| Rank | Cost | Effect |
| --- | --- | --- |
| 1 | — | Base values as listed. |
| 2 | 2 pt | Improves: damage +15%, area +8%, cooldown −5%. |
| 3 | 3 pt | Improves: damage +30%, area +16%, cooldown −10%. |
| 4 | 4 pt | Improves: damage +45%, area +24%, cooldown −15%. |
| 5 | 5 pt | Improves: damage +60%, area +32%, cooldown −20%. |

##### 4. Dawn Ward

*A wall of early-morning light.*

**Combat function —** Defensive: blocks projectiles, heals you over time, and burns anything that crosses.

| Field | Value |
| --- | --- |
| Type | active · Master |
| Hybrid compatibility | fire+light |
| Damage | 50 |
| Range | 12 m |
| Area of effect | 5 m radius |
| Cooldown | 20 s |
| Mana | 26 |
| Duration | 6 s |
| Status effects | wall · heal 6/s · burn crossers |
| Required level | 10 |
| Required mastery | 6 |
| Skill point cost | 5 |
| Prerequisites | Purifying Flame |

**Upgrade levels**

| Rank | Cost | Effect |
| --- | --- | --- |
| 1 | — | Base values as listed. |
| 2 | 2 pt | Improves: damage +15%, area +8%, duration +10%, cooldown −5%. |
| 3 | 3 pt | Improves: damage +30%, area +16%, duration +20%, cooldown −10%. |
| 4 | 4 pt | Improves: damage +45%, area +24%, duration +30%, cooldown −15%. |
| 5 | 5 pt | Improves: damage +60%, area +32%, duration +40%, cooldown −20%. |

##### 5. Dawnfire

*Your fire is not consuming. It is consecrating.*

**Combat function —** Passive: your burns heal you for 15% of the damage they deal.

| Field | Value |
| --- | --- |
| Type | passive · Ultimate |
| Hybrid compatibility | fire+light |
| Damage | — |
| Range | — |
| Area of effect | — |
| Cooldown | — |
| Mana | — |
| Duration | — |
| Status effects | — |
| Required level | 14 |
| Required mastery | 8 |
| Skill point cost | 6 |
| Prerequisites | Dawn Ward |

**Passive payload**

| Stat | Multiplier |
| --- | --- |
| damage | ×1.15 |
| healPower | ×1.2 |

**Upgrade levels**

| Rank | Cost | Effect |
| --- | --- | --- |
| 1 | — | Base values as listed. |
| 2 | 2 pt | Improves: passive potency +10%. |
| 3 | 3 pt | Improves: passive potency +10%. |
| 4 | 4 pt | Improves: passive potency +10%. |
| 5 | 5 pt | Improves: passive potency +10%. |

##### 6. Second Sun

*A second sun rises behind you, and it is closer.*

**Combat function —** Holy fire rains for eight seconds, healing you and blinding all Dark users.

| Field | Value |
| --- | --- |
| Type | ultimate · Ultimate |
| Hybrid compatibility | fire+light |
| Damage | 200 |
| Range | 50 m |
| Area of effect | 12 m radius |
| Cooldown | 30 s |
| Mana | 48 |
| Duration | 8 s |
| Status effects | burn · heal · blind Dark |
| Required level | 14 |
| Required mastery | 8 |
| Skill point cost | 6 |
| Prerequisites | Dawnfire |

**Upgrade levels**

| Rank | Cost | Effect |
| --- | --- | --- |
| 1 | — | Base values as listed. |
| 2 | 2 pt | Improves: damage +15%, area +8%, duration +10%, cooldown −5%. |
| 3 | 3 pt | Improves: damage +30%, area +16%, duration +20%, cooldown −10%. |
| 4 | 4 pt | Improves: damage +45%, area +24%, duration +30%, cooldown −15%. |
| 5 | 5 pt | Improves: damage +60%, area +32%, duration +40%, cooldown −20%. |

---

### 5.10 Hellfire — Fire + Dark

*Fire that feeds on what it kills.*

**Position on the map:** seam between Fire and Dark, at -30° from straight up.

##### 1. Brimstone

*Sulphur flame that leaves a cursed burn.*

**Combat function —** Applies a burn that cannot be healed or cleansed for its duration.

| Field | Value |
| --- | --- |
| Type | active · Basic |
| Hybrid compatibility | fire+dark |
| Damage | 48 |
| Range | 28 m |
| Area of effect | 3 m radius |
| Cooldown | 3.6 s |
| Mana | 14 |
| Duration | — |
| Status effects | unextinguishable burn · antiheal |
| Required level | 1 |
| Required mastery | 0 |
| Skill point cost | 2 |
| Prerequisites | None — the branch root. |

**Upgrade levels**

| Rank | Cost | Effect |
| --- | --- | --- |
| 1 | — | Base values as listed. |
| 2 | 2 pt | Improves: damage +15%, area +8%, cooldown −5%. |
| 3 | 3 pt | Improves: damage +30%, area +16%, cooldown −10%. |
| 4 | 4 pt | Improves: damage +45%, area +24%, cooldown −15%. |
| 5 | 5 pt | Improves: damage +60%, area +32%, cooldown −20%. |

##### 2. Soul Burn

*Set the part of them that matters alight.*

**Combat function —** Burns the target's essence: you gain 30% lifesteal from all damage it takes.

| Field | Value |
| --- | --- |
| Type | active · Intermediate |
| Hybrid compatibility | fire+dark |
| Damage | 68 |
| Range | 26 m |
| Area of effect | — |
| Cooldown | 9 s |
| Mana | 20 |
| Duration | 5 s |
| Status effects | lifesteal 30% · curse · burn |
| Required level | 3 |
| Required mastery | 2 |
| Skill point cost | 3 |
| Prerequisites | Brimstone |

**Upgrade levels**

| Rank | Cost | Effect |
| --- | --- | --- |
| 1 | — | Base values as listed. |
| 2 | 2 pt | Improves: damage +15%, duration +10%, cooldown −5%. |
| 3 | 3 pt | Improves: damage +30%, duration +20%, cooldown −10%. |
| 4 | 4 pt | Improves: damage +45%, duration +30%, cooldown −15%. |
| 5 | 5 pt | Improves: damage +60%, duration +40%, cooldown −20%. |

##### 3. Infernal Gate

*Open a door that only opens one way.*

**Combat function —** A gate that pulls enemies toward it, burns them, and applies fear.

| Field | Value |
| --- | --- |
| Type | active · Advanced |
| Hybrid compatibility | fire+dark |
| Damage | 96 |
| Range | 30 m |
| Area of effect | 6 m radius |
| Cooldown | 16 s |
| Mana | 30 |
| Duration | 5 s |
| Status effects | pull · burn · fear |
| Required level | 6 |
| Required mastery | 4 |
| Skill point cost | 4 |
| Prerequisites | Soul Burn |

**Upgrade levels**

| Rank | Cost | Effect |
| --- | --- | --- |
| 1 | — | Base values as listed. |
| 2 | 2 pt | Improves: damage +15%, area +8%, duration +10%, cooldown −5%. |
| 3 | 3 pt | Improves: damage +30%, area +16%, duration +20%, cooldown −10%. |
| 4 | 4 pt | Improves: damage +45%, area +24%, duration +30%, cooldown −15%. |
| 5 | 5 pt | Improves: damage +60%, area +32%, duration +40%, cooldown −20%. |

##### 4. Ashen Shroud

*You become smoke and the smoke is still on fire.*

**Combat function —** Defensive: become untargetable for 1.5s, then reappear in a burst of black flame.

| Field | Value |
| --- | --- |
| Type | active · Master |
| Hybrid compatibility | fire+dark |
| Damage | 60 |
| Range | — |
| Area of effect | 5 m radius |
| Cooldown | 22 s |
| Mana | 26 |
| Duration | 1.5 s |
| Status effects | untargetable · burn burst · fear |
| Required level | 10 |
| Required mastery | 6 |
| Skill point cost | 5 |
| Prerequisites | Infernal Gate |

**Upgrade levels**

| Rank | Cost | Effect |
| --- | --- | --- |
| 1 | — | Base values as listed. |
| 2 | 2 pt | Improves: damage +15%, area +8%, duration +10%, cooldown −5%. |
| 3 | 3 pt | Improves: damage +30%, area +16%, duration +20%, cooldown −10%. |
| 4 | 4 pt | Improves: damage +45%, area +24%, duration +30%, cooldown −15%. |
| 5 | 5 pt | Improves: damage +60%, area +32%, duration +40%, cooldown −20%. |

##### 5. Pact of Ash

*The closer you are to dying, the more it likes you.*

**Combat function —** Passive: damage rises as health falls, up to +30% at 25% health. 8% lifesteal.

| Field | Value |
| --- | --- |
| Type | passive · Ultimate |
| Hybrid compatibility | fire+dark |
| Damage | — |
| Range | — |
| Area of effect | — |
| Cooldown | — |
| Mana | — |
| Duration | — |
| Status effects | — |
| Required level | 14 |
| Required mastery | 8 |
| Skill point cost | 6 |
| Prerequisites | Ashen Shroud |

**Passive payload**

| Stat | Multiplier |
| --- | --- |
| damage | ×1.3 |
| lifesteal | ×0.08 |

**Upgrade levels**

| Rank | Cost | Effect |
| --- | --- | --- |
| 1 | — | Base values as listed. |
| 2 | 2 pt | Improves: passive potency +10%. |
| 3 | 3 pt | Improves: passive potency +10%. |
| 4 | 4 pt | Improves: passive potency +10%. |
| 5 | 5 pt | Improves: passive potency +10%. |

##### 6. Ashen Dominion

*Burn the field to ash and rule what is left.*

**Combat function —** Turns the arena into a pyre of black flame: burn, fear, and lifesteal for you.

| Field | Value |
| --- | --- |
| Type | ultimate · Ultimate |
| Hybrid compatibility | fire+dark |
| Damage | 215 |
| Range | 36 m |
| Area of effect | 13 m radius |
| Cooldown | 32 s |
| Mana | 50 |
| Duration | 7 s |
| Status effects | burn · fear · lifesteal 40% |
| Required level | 14 |
| Required mastery | 8 |
| Skill point cost | 6 |
| Prerequisites | Pact of Ash |

**Upgrade levels**

| Rank | Cost | Effect |
| --- | --- | --- |
| 1 | — | Base values as listed. |
| 2 | 2 pt | Improves: damage +15%, area +8%, duration +10%, cooldown −5%. |
| 3 | 3 pt | Improves: damage +30%, area +16%, duration +20%, cooldown −10%. |
| 4 | 4 pt | Improves: damage +45%, area +24%, duration +30%, cooldown −15%. |
| 5 | 5 pt | Improves: damage +60%, area +32%, duration +40%, cooldown −20%. |

---

### 5.11 Holy Water — Water + Light

*Mercy, in a shape that can be thrown.*

**Position on the map:** seam between Water and Light, at 150° from straight up.

##### 1. Blessed Tide

*A wave that heals you as it passes.*

**Combat function —** A healing wave that damages enemies and cleanses one debuff from you.

| Field | Value |
| --- | --- |
| Type | active · Basic |
| Hybrid compatibility | water+light |
| Damage | 38 |
| Range | 24 m |
| Area of effect | 5 m radius |
| Cooldown | 5 s |
| Mana | 14 |
| Duration | — |
| Status effects | heal 25 · cleanse 1 · slow enemies |
| Required level | 1 |
| Required mastery | 0 |
| Skill point cost | 2 |
| Prerequisites | None — the branch root. |

**Upgrade levels**

| Rank | Cost | Effect |
| --- | --- | --- |
| 1 | — | Base values as listed. |
| 2 | 2 pt | Improves: damage +15%, area +8%, cooldown −5%. |
| 3 | 3 pt | Improves: damage +30%, area +16%, cooldown −10%. |
| 4 | 4 pt | Improves: damage +45%, area +24%, cooldown −15%. |
| 5 | 5 pt | Improves: damage +60%, area +32%, cooldown −20%. |

##### 2. Sanctuary Spring

*A pool that refuses to let anything bad happen.*

**Combat function —** A pool that heals continuously and purifies every debuff each second.

| Field | Value |
| --- | --- |
| Type | active · Intermediate |
| Hybrid compatibility | water+light |
| Damage | 10 |
| Range | 16 m |
| Area of effect | 5 m radius |
| Cooldown | 16 s |
| Mana | 26 |
| Duration | 8 s |
| Status effects | regen 12/s · cleanse/s · slow enemies |
| Required level | 3 |
| Required mastery | 2 |
| Skill point cost | 3 |
| Prerequisites | Blessed Tide |

**Upgrade levels**

| Rank | Cost | Effect |
| --- | --- | --- |
| 1 | — | Base values as listed. |
| 2 | 2 pt | Improves: damage +15%, area +8%, duration +10%, cooldown −5%. |
| 3 | 3 pt | Improves: damage +30%, area +16%, duration +20%, cooldown −10%. |
| 4 | 4 pt | Improves: damage +45%, area +24%, duration +30%, cooldown −15%. |
| 5 | 5 pt | Improves: damage +60%, area +32%, duration +40%, cooldown −20%. |

##### 3. Holy Lance

*Blessed water under pressure is still under pressure.*

**Combat function —** Piercing lance that heals you for a portion of its damage.

| Field | Value |
| --- | --- |
| Type | active · Advanced |
| Hybrid compatibility | water+light |
| Damage | 92 |
| Range | 42 m |
| Area of effect | — |
| Cooldown | 11 s |
| Mana | 26 |
| Duration | — |
| Status effects | pierce · heal 25 · cleanse |
| Required level | 6 |
| Required mastery | 4 |
| Skill point cost | 4 |
| Prerequisites | Sanctuary Spring |

**Upgrade levels**

| Rank | Cost | Effect |
| --- | --- | --- |
| 1 | — | Base values as listed. |
| 2 | 2 pt | Improves: damage +15%, cooldown −5%. |
| 3 | 3 pt | Improves: damage +30%, cooldown −10%. |
| 4 | 4 pt | Improves: damage +45%, cooldown −15%. |
| 5 | 5 pt | Improves: damage +60%, cooldown −20%. |

##### 4. Font of Grace

*You built a well. Now stand in it.*

**Combat function —** Defensive: absorbs damage, heals over time, and reflects curses onto attackers.

| Field | Value |
| --- | --- |
| Type | active · Master |
| Hybrid compatibility | water+light |
| Damage | 20 |
| Range | — |
| Area of effect | — |
| Cooldown | 20 s |
| Mana | 26 |
| Duration | 6 s |
| Status effects | absorb 100 · regen 8/s · reflect curse |
| Required level | 10 |
| Required mastery | 6 |
| Skill point cost | 5 |
| Prerequisites | Holy Lance |

**Upgrade levels**

| Rank | Cost | Effect |
| --- | --- | --- |
| 1 | — | Base values as listed. |
| 2 | 2 pt | Improves: damage +15%, duration +10%, cooldown −5%. |
| 3 | 3 pt | Improves: damage +30%, duration +20%, cooldown −10%. |
| 4 | 4 pt | Improves: damage +45%, duration +30%, cooldown −15%. |
| 5 | 5 pt | Improves: damage +60%, duration +40%, cooldown −20%. |

##### 5. Tide of Mercy

*Every heal gives a little more than it takes.*

**Combat function —** Passive: every heal also shields for 25 and restores 6 mana.

| Field | Value |
| --- | --- |
| Type | passive · Ultimate |
| Hybrid compatibility | water+light |
| Damage | — |
| Range | — |
| Area of effect | — |
| Cooldown | — |
| Mana | — |
| Duration | — |
| Status effects | — |
| Required level | 14 |
| Required mastery | 8 |
| Skill point cost | 6 |
| Prerequisites | Font of Grace |

**Passive payload**

| Stat | Multiplier |
| --- | --- |
| healPower | ×1.4 |
| manaRegen | ×1.2 |

**Upgrade levels**

| Rank | Cost | Effect |
| --- | --- | --- |
| 1 | — | Base values as listed. |
| 2 | 2 pt | Improves: passive potency +10%. |
| 3 | 3 pt | Improves: passive potency +10%. |
| 4 | 4 pt | Improves: passive potency +10%. |
| 5 | 5 pt | Improves: passive potency +10%. |

##### 6. Deluge of Mercy

*Flood the arena with blessed water.*

**Combat function —** Heals you fully, cleanses everything, freezes all enemies, and leaves holy water behind.

| Field | Value |
| --- | --- |
| Type | ultimate · Ultimate |
| Hybrid compatibility | water+light |
| Damage | 160 |
| Range | 40 m |
| Area of effect | 12 m radius |
| Cooldown | 33 s |
| Mana | 46 |
| Duration | 6 s |
| Status effects | heal · cleanse · freeze |
| Required level | 14 |
| Required mastery | 8 |
| Skill point cost | 6 |
| Prerequisites | Tide of Mercy |

**Upgrade levels**

| Rank | Cost | Effect |
| --- | --- | --- |
| 1 | — | Base values as listed. |
| 2 | 2 pt | Improves: damage +15%, area +8%, duration +10%, cooldown −5%. |
| 3 | 3 pt | Improves: damage +30%, area +16%, duration +20%, cooldown −10%. |
| 4 | 4 pt | Improves: damage +45%, area +24%, duration +30%, cooldown −15%. |
| 5 | 5 pt | Improves: damage +60%, area +32%, duration +40%, cooldown −20%. |

---

### 5.12 Abyssal — Water + Dark

*The pressure at the bottom of the world.*

**Position on the map:** seam between Water and Dark, at 0° from straight up.

##### 1. Black Tide

*Water that is a little more than water.*

**Combat function —** A dark wave that saps health on contact and slows what it passes through.

| Field | Value |
| --- | --- |
| Type | active · Basic |
| Hybrid compatibility | water+dark |
| Damage | 46 |
| Range | 26 m |
| Area of effect | 5 m radius |
| Cooldown | 4.2 s |
| Mana | 13 |
| Duration | — |
| Status effects | lifesteal 20% · slow 30% · curse |
| Required level | 1 |
| Required mastery | 0 |
| Skill point cost | 2 |
| Prerequisites | None — the branch root. |

**Upgrade levels**

| Rank | Cost | Effect |
| --- | --- | --- |
| 1 | — | Base values as listed. |
| 2 | 2 pt | Improves: damage +15%, area +8%, cooldown −5%. |
| 3 | 3 pt | Improves: damage +30%, area +16%, cooldown −10%. |
| 4 | 4 pt | Improves: damage +45%, area +24%, cooldown −15%. |
| 5 | 5 pt | Improves: damage +60%, area +32%, cooldown −20%. |

##### 2. Drowning

*Fill the lungs. Wait.*

**Combat function —** Silences a target and deals heavy damage over time while it holds.

| Field | Value |
| --- | --- |
| Type | active · Intermediate |
| Hybrid compatibility | water+dark |
| Damage | 60 |
| Range | 24 m |
| Area of effect | — |
| Cooldown | 10 s |
| Mana | 20 |
| Duration | 4 s |
| Status effects | silence · suffocate 14/s |
| Required level | 3 |
| Required mastery | 2 |
| Skill point cost | 3 |
| Prerequisites | Black Tide |

**Upgrade levels**

| Rank | Cost | Effect |
| --- | --- | --- |
| 1 | — | Base values as listed. |
| 2 | 2 pt | Improves: damage +15%, duration +10%, cooldown −5%. |
| 3 | 3 pt | Improves: damage +30%, duration +20%, cooldown −10%. |
| 4 | 4 pt | Improves: damage +45%, duration +30%, cooldown −15%. |
| 5 | 5 pt | Improves: damage +60%, duration +40%, cooldown −20%. |

##### 3. Abyssal Maw

*A mouth in the floor, and it is patient.*

**Combat function —** A zone that roots and crushes; enemies inside cannot be healed.

| Field | Value |
| --- | --- |
| Type | active · Advanced |
| Hybrid compatibility | water+dark |
| Damage | 108 |
| Range | 30 m |
| Area of effect | 6 m radius |
| Cooldown | 17 s |
| Mana | 32 |
| Duration | 5 s |
| Status effects | root · crush · antiheal |
| Required level | 6 |
| Required mastery | 4 |
| Skill point cost | 4 |
| Prerequisites | Drowning |

**Upgrade levels**

| Rank | Cost | Effect |
| --- | --- | --- |
| 1 | — | Base values as listed. |
| 2 | 2 pt | Improves: damage +15%, area +8%, duration +10%, cooldown −5%. |
| 3 | 3 pt | Improves: damage +30%, area +16%, duration +20%, cooldown −10%. |
| 4 | 4 pt | Improves: damage +45%, area +24%, duration +30%, cooldown −15%. |
| 5 | 5 pt | Improves: damage +60%, area +32%, duration +40%, cooldown −20%. |

##### 4. Trench Cloak

*Wrap yourself in water that is mostly pressure.*

**Combat function —** Defensive: reduces damage 40%, and attackers are slowed and cursed.

| Field | Value |
| --- | --- |
| Type | active · Master |
| Hybrid compatibility | water+dark |
| Damage | 30 |
| Range | — |
| Area of effect | 3 m radius |
| Cooldown | 21 s |
| Mana | 26 |
| Duration | 5 s |
| Status effects | damage −40% · slow attacker · curse |
| Required level | 10 |
| Required mastery | 6 |
| Skill point cost | 5 |
| Prerequisites | Abyssal Maw |

**Upgrade levels**

| Rank | Cost | Effect |
| --- | --- | --- |
| 1 | — | Base values as listed. |
| 2 | 2 pt | Improves: damage +15%, area +8%, duration +10%, cooldown −5%. |
| 3 | 3 pt | Improves: damage +30%, area +16%, duration +20%, cooldown −10%. |
| 4 | 4 pt | Improves: damage +45%, area +24%, duration +30%, cooldown −15%. |
| 5 | 5 pt | Improves: damage +60%, area +32%, duration +40%, cooldown −20%. |

##### 5. Deep Cold

*Cold that takes as well as it keeps.*

**Combat function —** Passive: frozen enemies transfer health to you while they remain frozen.

| Field | Value |
| --- | --- |
| Type | passive · Ultimate |
| Hybrid compatibility | water+dark |
| Damage | — |
| Range | — |
| Area of effect | — |
| Cooldown | — |
| Mana | — |
| Duration | — |
| Status effects | — |
| Required level | 14 |
| Required mastery | 8 |
| Skill point cost | 6 |
| Prerequisites | Trench Cloak |

**Passive payload**

| Stat | Multiplier |
| --- | --- |
| statusPower | ×1.35 |
| lifesteal | ×0.07 |

**Upgrade levels**

| Rank | Cost | Effect |
| --- | --- | --- |
| 1 | — | Base values as listed. |
| 2 | 2 pt | Improves: passive potency +10%. |
| 3 | 3 pt | Improves: passive potency +10%. |
| 4 | 4 pt | Improves: passive potency +10%. |
| 5 | 5 pt | Improves: passive potency +10%. |

##### 6. Trench

*Collapse everything into a lightless trench.*

**Combat function —** A crushing, lightless trench: roots, silences, and drains everything inside.

| Field | Value |
| --- | --- |
| Type | ultimate · Ultimate |
| Hybrid compatibility | water+dark |
| Damage | 200 |
| Range | 34 m |
| Area of effect | 11 m radius |
| Cooldown | 31 s |
| Mana | 50 |
| Duration | 6 s |
| Status effects | root · silence · lifesteal 35% |
| Required level | 14 |
| Required mastery | 8 |
| Skill point cost | 6 |
| Prerequisites | Deep Cold |

**Upgrade levels**

| Rank | Cost | Effect |
| --- | --- | --- |
| 1 | — | Base values as listed. |
| 2 | 2 pt | Improves: damage +15%, area +8%, duration +10%, cooldown −5%. |
| 3 | 3 pt | Improves: damage +30%, area +16%, duration +20%, cooldown −10%. |
| 4 | 4 pt | Improves: damage +45%, area +24%, duration +30%, cooldown −15%. |
| 5 | 5 pt | Improves: damage +60%, area +32%, duration +40%, cooldown −20%. |

---

### 5.13 Adamant — Earth + Light

*The shield that will not break, and the light behind it.*

**Position on the map:** seam between Earth and Light, at 180° from straight up.

##### 1. Bulwark Sigil

*A gold ward, drawn in stone.*

**Combat function —** A ward that absorbs damage, blinds the attacker, and heals you slightly.

| Field | Value |
| --- | --- |
| Type | active · Basic |
| Hybrid compatibility | earth+light |
| Damage | 20 |
| Range | — |
| Area of effect | — |
| Cooldown | 12 s |
| Mana | 16 |
| Duration | 5 s |
| Status effects | absorb 75 · blind attacker · heal 10 |
| Required level | 1 |
| Required mastery | 0 |
| Skill point cost | 2 |
| Prerequisites | None — the branch root. |

**Upgrade levels**

| Rank | Cost | Effect |
| --- | --- | --- |
| 1 | — | Base values as listed. |
| 2 | 2 pt | Improves: damage +15%, duration +10%, cooldown −5%. |
| 3 | 3 pt | Improves: damage +30%, duration +20%, cooldown −10%. |
| 4 | 4 pt | Improves: damage +45%, duration +30%, cooldown −15%. |
| 5 | 5 pt | Improves: damage +60%, duration +40%, cooldown −20%. |

##### 2. Judgement Stone

*Drop a weight of light on someone.*

**Combat function —** Heavy single-target impact that marks the target and staggers everything nearby.

| Field | Value |
| --- | --- |
| Type | active · Intermediate |
| Hybrid compatibility | earth+light |
| Damage | 96 |
| Range | 30 m |
| Area of effect | 4 m radius |
| Cooldown | 10 s |
| Mana | 24 |
| Duration | — |
| Status effects | mark · stagger · reveal |
| Required level | 3 |
| Required mastery | 2 |
| Skill point cost | 3 |
| Prerequisites | Bulwark Sigil |

**Upgrade levels**

| Rank | Cost | Effect |
| --- | --- | --- |
| 1 | — | Base values as listed. |
| 2 | 2 pt | Improves: damage +15%, area +8%, cooldown −5%. |
| 3 | 3 pt | Improves: damage +30%, area +16%, cooldown −10%. |
| 4 | 4 pt | Improves: damage +45%, area +24%, cooldown −15%. |
| 5 | 5 pt | Improves: damage +60%, area +32%, cooldown −20%. |

##### 3. Consecrated Ground

*Stone that has been asked to be holy.*

**Combat function —** A stone circle where enemies burn and you regenerate. Persists after you leave.

| Field | Value |
| --- | --- |
| Type | active · Advanced |
| Hybrid compatibility | earth+light |
| Damage | 50 |
| Range | 20 m |
| Area of effect | 7 m radius |
| Cooldown | 16 s |
| Mana | 28 |
| Duration | 9 s |
| Status effects | holy field · regen 8/s · burn enemies |
| Required level | 6 |
| Required mastery | 4 |
| Skill point cost | 4 |
| Prerequisites | Judgement Stone |

**Upgrade levels**

| Rank | Cost | Effect |
| --- | --- | --- |
| 1 | — | Base values as listed. |
| 2 | 2 pt | Improves: damage +15%, area +8%, duration +10%, cooldown −5%. |
| 3 | 3 pt | Improves: damage +30%, area +16%, duration +20%, cooldown −10%. |
| 4 | 4 pt | Improves: damage +45%, area +24%, duration +30%, cooldown −15%. |
| 5 | 5 pt | Improves: damage +60%, area +32%, duration +40%, cooldown −20%. |

##### 4. Immovable

*You cannot be moved. That is the whole ability.*

**Combat function —** Defensive: immune to all displacement and crowd control, +40% armour, reflect 30%.

| Field | Value |
| --- | --- |
| Type | active · Master |
| Hybrid compatibility | earth+light |
| Damage | 30 |
| Range | — |
| Area of effect | — |
| Cooldown | 24 s |
| Mana | 26 |
| Duration | 6 s |
| Status effects | CC immune · armour +40% · reflect 30% |
| Required level | 10 |
| Required mastery | 6 |
| Skill point cost | 5 |
| Prerequisites | Consecrated Ground |

**Upgrade levels**

| Rank | Cost | Effect |
| --- | --- | --- |
| 1 | — | Base values as listed. |
| 2 | 2 pt | Improves: damage +15%, duration +10%, cooldown −5%. |
| 3 | 3 pt | Improves: damage +30%, duration +20%, cooldown −10%. |
| 4 | 4 pt | Improves: damage +45%, duration +30%, cooldown −15%. |
| 5 | 5 pt | Improves: damage +60%, duration +40%, cooldown −20%. |

##### 5. Adamance

*Being certain is a form of armour.*

**Combat function —** Passive: cannot be slowed or knocked back; take 15% less damage.

| Field | Value |
| --- | --- |
| Type | passive · Ultimate |
| Hybrid compatibility | earth+light |
| Damage | — |
| Range | — |
| Area of effect | — |
| Cooldown | — |
| Mana | — |
| Duration | — |
| Status effects | — |
| Required level | 14 |
| Required mastery | 8 |
| Skill point cost | 6 |
| Prerequisites | Immovable |

**Passive payload**

| Stat | Multiplier |
| --- | --- |
| damage | ×1.12 |
| healPower | ×1.2 |

**Upgrade levels**

| Rank | Cost | Effect |
| --- | --- | --- |
| 1 | — | Base values as listed. |
| 2 | 2 pt | Improves: passive potency +10%. |
| 3 | 3 pt | Improves: passive potency +10%. |
| 4 | 4 pt | Improves: passive potency +10%. |
| 5 | 5 pt | Improves: passive potency +10%. |

##### 6. Fortress of Dawn

*Raise a fortress and let it do the arguing.*

**Combat function —** A fortress of light that heals you, fires beams at enemies, and blocks the field.

| Field | Value |
| --- | --- |
| Type | ultimate · Ultimate |
| Hybrid compatibility | earth+light |
| Damage | 170 |
| Range | 30 m |
| Area of effect | 12 m radius |
| Cooldown | 34 s |
| Mana | 48 |
| Duration | 9 s |
| Status effects | heal · turret · block |
| Required level | 14 |
| Required mastery | 8 |
| Skill point cost | 6 |
| Prerequisites | Adamance |

**Upgrade levels**

| Rank | Cost | Effect |
| --- | --- | --- |
| 1 | — | Base values as listed. |
| 2 | 2 pt | Improves: damage +15%, area +8%, duration +10%, cooldown −5%. |
| 3 | 3 pt | Improves: damage +30%, area +16%, duration +20%, cooldown −10%. |
| 4 | 4 pt | Improves: damage +45%, area +24%, duration +30%, cooldown −15%. |
| 5 | 5 pt | Improves: damage +60%, area +32%, duration +40%, cooldown −20%. |

---

### 5.14 Corruption — Earth + Dark

*Stone that rots, and graves that open on command.*

**Position on the map:** seam between Earth and Dark, at 30° from straight up.

##### 1. Grave Rot

*Ground that has stopped being ground and become grave.*

**Combat function —** A patch of dead earth that decays anything standing on it and slows escape.

| Field | Value |
| --- | --- |
| Type | active · Basic |
| Hybrid compatibility | earth+dark |
| Damage | 46 |
| Range | 24 m |
| Area of effect | 5 m radius |
| Cooldown | 4.6 s |
| Mana | 13 |
| Duration | 5 s |
| Status effects | decay 10/s · slow 40% |
| Required level | 1 |
| Required mastery | 0 |
| Skill point cost | 2 |
| Prerequisites | None — the branch root. |

**Upgrade levels**

| Rank | Cost | Effect |
| --- | --- | --- |
| 1 | — | Base values as listed. |
| 2 | 2 pt | Improves: damage +15%, area +8%, duration +10%, cooldown −5%. |
| 3 | 3 pt | Improves: damage +30%, area +16%, duration +20%, cooldown −10%. |
| 4 | 4 pt | Improves: damage +45%, area +24%, duration +30%, cooldown −15%. |
| 5 | 5 pt | Improves: damage +60%, area +32%, duration +40%, cooldown −20%. |

##### 2. Cairn

*A pile of stones that pulls things into it.*

**Combat function —** Raises a cairn that pulls enemies in, roots them, and buries them for damage.

| Field | Value |
| --- | --- |
| Type | active · Intermediate |
| Hybrid compatibility | earth+dark |
| Damage | 76 |
| Range | 24 m |
| Area of effect | 4 m radius |
| Cooldown | 12 s |
| Mana | 24 |
| Duration | 5 s |
| Status effects | pull · root · fear |
| Required level | 3 |
| Required mastery | 2 |
| Skill point cost | 3 |
| Prerequisites | Grave Rot |

**Upgrade levels**

| Rank | Cost | Effect |
| --- | --- | --- |
| 1 | — | Base values as listed. |
| 2 | 2 pt | Improves: damage +15%, area +8%, duration +10%, cooldown −5%. |
| 3 | 3 pt | Improves: damage +30%, area +16%, duration +20%, cooldown −10%. |
| 4 | 4 pt | Improves: damage +45%, area +24%, duration +30%, cooldown −15%. |
| 5 | 5 pt | Improves: damage +60%, area +32%, duration +40%, cooldown −20%. |

##### 3. Fossil Shell

*Armour made of things that died a very long time ago.*

**Combat function —** Defensive: converts 40% of damage taken into damage dealt back to the attacker.

| Field | Value |
| --- | --- |
| Type | active · Advanced |
| Hybrid compatibility | earth+dark |
| Damage | 30 |
| Range | — |
| Area of effect | — |
| Cooldown | 20 s |
| Mana | 22 |
| Duration | 5 s |
| Status effects | armour +50% · thorns 40% · curse attacker |
| Required level | 6 |
| Required mastery | 4 |
| Skill point cost | 4 |
| Prerequisites | Cairn |

**Upgrade levels**

| Rank | Cost | Effect |
| --- | --- | --- |
| 1 | — | Base values as listed. |
| 2 | 2 pt | Improves: damage +15%, duration +10%, cooldown −5%. |
| 3 | 3 pt | Improves: damage +30%, duration +20%, cooldown −10%. |
| 4 | 4 pt | Improves: damage +45%, duration +30%, cooldown −15%. |
| 5 | 5 pt | Improves: damage +60%, duration +40%, cooldown −20%. |

##### 4. Ossuary

*The floor is a graveyard and it is opening.*

**Combat function —** Bone spikes erupt in a wide area, decaying and fearing everything struck.

| Field | Value |
| --- | --- |
| Type | active · Master |
| Hybrid compatibility | earth+dark |
| Damage | 110 |
| Range | 28 m |
| Area of effect | 7 m radius |
| Cooldown | 18 s |
| Mana | 30 |
| Duration | 4 s |
| Status effects | decay · fear · bleed |
| Required level | 10 |
| Required mastery | 6 |
| Skill point cost | 5 |
| Prerequisites | Fossil Shell |

**Upgrade levels**

| Rank | Cost | Effect |
| --- | --- | --- |
| 1 | — | Base values as listed. |
| 2 | 2 pt | Improves: damage +15%, area +8%, duration +10%, cooldown −5%. |
| 3 | 3 pt | Improves: damage +30%, area +16%, duration +20%, cooldown −10%. |
| 4 | 4 pt | Improves: damage +45%, area +24%, duration +30%, cooldown −15%. |
| 5 | 5 pt | Improves: damage +60%, area +32%, duration +40%, cooldown −20%. |

##### 5. Entropy

*Everything you damage decays. Everything that decays heals you.*

**Combat function —** Passive: all damage you deal applies 12% decay over time, which heals you.

| Field | Value |
| --- | --- |
| Type | passive · Ultimate |
| Hybrid compatibility | earth+dark |
| Damage | — |
| Range | — |
| Area of effect | — |
| Cooldown | — |
| Mana | — |
| Duration | — |
| Status effects | — |
| Required level | 14 |
| Required mastery | 8 |
| Skill point cost | 6 |
| Prerequisites | Ossuary |

**Passive payload**

| Stat | Multiplier |
| --- | --- |
| damage | ×1.22 |
| lifesteal | ×0.05 |

**Upgrade levels**

| Rank | Cost | Effect |
| --- | --- | --- |
| 1 | — | Base values as listed. |
| 2 | 2 pt | Improves: passive potency +10%. |
| 3 | 3 pt | Improves: passive potency +10%. |
| 4 | 4 pt | Improves: passive potency +10%. |
| 5 | 5 pt | Improves: passive potency +10%. |

##### 6. Ossuary of the Deep

*The ground becomes a graveyard, and then it becomes worse.*

**Combat function —** Bones rise: decays everything, fears everything, and heals you for the total.

| Field | Value |
| --- | --- |
| Type | ultimate · Ultimate |
| Hybrid compatibility | earth+dark |
| Damage | 200 |
| Range | 34 m |
| Area of effect | 12 m radius |
| Cooldown | 33 s |
| Mana | 49 |
| Duration | 8 s |
| Status effects | decay · fear · lifesteal |
| Required level | 14 |
| Required mastery | 8 |
| Skill point cost | 6 |
| Prerequisites | Entropy |

**Upgrade levels**

| Rank | Cost | Effect |
| --- | --- | --- |
| 1 | — | Base values as listed. |
| 2 | 2 pt | Improves: damage +15%, area +8%, duration +10%, cooldown −5%. |
| 3 | 3 pt | Improves: damage +30%, area +16%, duration +20%, cooldown −10%. |
| 4 | 4 pt | Improves: damage +45%, area +24%, duration +30%, cooldown −15%. |
| 5 | 5 pt | Improves: damage +60%, area +32%, duration +40%, cooldown −20%. |

---

### 5.15 Aether — Air + Light

*The clear, fast, untouchable place above the fight.*

**Position on the map:** seam between Air and Light, at 210° from straight up.

##### 1. Aether Lance

*A lance of white wind.*

**Combat function —** Piercing lance that marks what it hits and reveals it to you.

| Field | Value |
| --- | --- |
| Type | active · Basic |
| Hybrid compatibility | air+light |
| Damage | 44 |
| Range | 44 m |
| Area of effect | — |
| Cooldown | 3 s |
| Mana | 11 |
| Duration | — |
| Status effects | pierce · mark · reveal |
| Required level | 1 |
| Required mastery | 0 |
| Skill point cost | 2 |
| Prerequisites | None — the branch root. |

**Upgrade levels**

| Rank | Cost | Effect |
| --- | --- | --- |
| 1 | — | Base values as listed. |
| 2 | 2 pt | Improves: damage +15%, cooldown −5%. |
| 3 | 3 pt | Improves: damage +30%, cooldown −10%. |
| 4 | 4 pt | Improves: damage +45%, cooldown −15%. |
| 5 | 5 pt | Improves: damage +60%, cooldown −20%. |

##### 2. Zephyr Ward

*Wind that has been told to protect you.*

**Combat function —** A wind shield that deflects projectiles and blinds whatever it pushes away.

| Field | Value |
| --- | --- |
| Type | active · Intermediate |
| Hybrid compatibility | air+light |
| Damage | 24 |
| Range | 12 m |
| Area of effect | 4 m radius |
| Cooldown | 11 s |
| Mana | 18 |
| Duration | 4 s |
| Status effects | deflect · blind · push |
| Required level | 3 |
| Required mastery | 2 |
| Skill point cost | 3 |
| Prerequisites | Aether Lance |

**Upgrade levels**

| Rank | Cost | Effect |
| --- | --- | --- |
| 1 | — | Base values as listed. |
| 2 | 2 pt | Improves: damage +15%, area +8%, duration +10%, cooldown −5%. |
| 3 | 3 pt | Improves: damage +30%, area +16%, duration +20%, cooldown −10%. |
| 4 | 4 pt | Improves: damage +45%, area +24%, duration +30%, cooldown −15%. |
| 5 | 5 pt | Improves: damage +60%, area +32%, duration +40%, cooldown −20%. |

##### 3. Ascension

*You leave the floor and the floor is no longer relevant.*

**Combat function —** Lift yourself high; rain light down. You cannot be melee-attacked while airborne.

| Field | Value |
| --- | --- |
| Type | active · Advanced |
| Hybrid compatibility | air+light |
| Damage | 110 |
| Range | 40 m |
| Area of effect | 8 m radius |
| Cooldown | 16 s |
| Mana | 30 |
| Duration | 3 s |
| Status effects | airborne · stun · burn |
| Required level | 6 |
| Required mastery | 4 |
| Skill point cost | 4 |
| Prerequisites | Zephyr Ward |

**Upgrade levels**

| Rank | Cost | Effect |
| --- | --- | --- |
| 1 | — | Base values as listed. |
| 2 | 2 pt | Improves: damage +15%, area +8%, duration +10%, cooldown −5%. |
| 3 | 3 pt | Improves: damage +30%, area +16%, duration +20%, cooldown −10%. |
| 4 | 4 pt | Improves: damage +45%, area +24%, duration +30%, cooldown −15%. |
| 5 | 5 pt | Improves: damage +60%, area +32%, duration +40%, cooldown −20%. |

##### 4. Seraphic Veil

*A veil of moving light that simply is not where the hit lands.*

**Combat function —** Defensive: 50% dodge chance for four seconds, and you heal when you dodge.

| Field | Value |
| --- | --- |
| Type | active · Master |
| Hybrid compatibility | air+light |
| Damage | — |
| Range | — |
| Area of effect | — |
| Cooldown | 22 s |
| Mana | 24 |
| Duration | 4 s |
| Status effects | dodge 50% · heal on dodge |
| Required level | 10 |
| Required mastery | 6 |
| Skill point cost | 5 |
| Prerequisites | Ascension |

**Upgrade levels**

| Rank | Cost | Effect |
| --- | --- | --- |
| 1 | — | Base values as listed. |
| 2 | 2 pt | Improves: duration +10%, cooldown −5%. |
| 3 | 3 pt | Improves: duration +20%, cooldown −10%. |
| 4 | 4 pt | Improves: duration +30%, cooldown −15%. |
| 5 | 5 pt | Improves: duration +40%, cooldown −20%. |

##### 5. Halo Wind

*You never fall. Falling is for other people.*

**Combat function —** Passive: immune to gravity effects and fall damage, +20% move speed, +20% healing.

| Field | Value |
| --- | --- |
| Type | passive · Ultimate |
| Hybrid compatibility | air+light |
| Damage | — |
| Range | — |
| Area of effect | — |
| Cooldown | — |
| Mana | — |
| Duration | — |
| Status effects | — |
| Required level | 14 |
| Required mastery | 8 |
| Skill point cost | 6 |
| Prerequisites | Seraphic Veil |

**Passive payload**

| Stat | Multiplier |
| --- | --- |
| moveSpeed | ×1.2 |
| healPower | ×1.2 |

**Upgrade levels**

| Rank | Cost | Effect |
| --- | --- | --- |
| 1 | — | Base values as listed. |
| 2 | 2 pt | Improves: passive potency +10%. |
| 3 | 3 pt | Improves: passive potency +10%. |
| 4 | 4 pt | Improves: passive potency +10%. |
| 5 | 5 pt | Improves: passive potency +10%. |

##### 6. Seraph Tempest

*Wings of white wind, and the weather obeys them.*

**Combat function —** You fly and strike everywhere at once: heal, chain lightning, and blind for eight seconds.

| Field | Value |
| --- | --- |
| Type | ultimate · Ultimate |
| Hybrid compatibility | air+light |
| Damage | 180 |
| Range | 40 m |
| Area of effect | 13 m radius |
| Cooldown | 32 s |
| Mana | 47 |
| Duration | 8 s |
| Status effects | heal · chain · blind · flight |
| Required level | 14 |
| Required mastery | 8 |
| Skill point cost | 6 |
| Prerequisites | Halo Wind |

**Upgrade levels**

| Rank | Cost | Effect |
| --- | --- | --- |
| 1 | — | Base values as listed. |
| 2 | 2 pt | Improves: damage +15%, area +8%, duration +10%, cooldown −5%. |
| 3 | 3 pt | Improves: damage +30%, area +16%, duration +20%, cooldown −10%. |
| 4 | 4 pt | Improves: damage +45%, area +24%, duration +30%, cooldown −15%. |
| 5 | 5 pt | Improves: damage +60%, area +32%, duration +40%, cooldown −20%. |

---

### 5.16 Nightwind — Air + Dark

*Nothing moves quieter, or arrives sooner.*

**Position on the map:** seam between Air and Dark, at 240° from straight up.

##### 1. Nightcut

*A slash of air you cannot see coming.*

**Combat function —** Silent, armour-piercing slash that bleeds and keeps you stealthed.

| Field | Value |
| --- | --- |
| Type | active · Basic |
| Hybrid compatibility | air+dark |
| Damage | 42 |
| Range | 38 m |
| Area of effect | — |
| Cooldown | 2.4 s |
| Mana | 9 |
| Duration | — |
| Status effects | bleed · stealth · armour-piercing |
| Required level | 1 |
| Required mastery | 0 |
| Skill point cost | 2 |
| Prerequisites | None — the branch root. |

**Upgrade levels**

| Rank | Cost | Effect |
| --- | --- | --- |
| 1 | — | Base values as listed. |
| 2 | 2 pt | Improves: damage +15%, cooldown −5%. |
| 3 | 3 pt | Improves: damage +30%, cooldown −10%. |
| 4 | 4 pt | Improves: damage +45%, cooldown −15%. |
| 5 | 5 pt | Improves: damage +60%, cooldown −20%. |

##### 2. Shroud

*Dark wind that hides you and blinds them.*

**Combat function —** Wraps the area in dark wind: you vanish, they are blinded, and the area is cursed.

| Field | Value |
| --- | --- |
| Type | active · Intermediate |
| Hybrid compatibility | air+dark |
| Damage | 32 |
| Range | 20 m |
| Area of effect | 6 m radius |
| Cooldown | 13 s |
| Mana | 20 |
| Duration | 5 s |
| Status effects | stealth · blind · curse |
| Required level | 3 |
| Required mastery | 2 |
| Skill point cost | 3 |
| Prerequisites | Nightcut |

**Upgrade levels**

| Rank | Cost | Effect |
| --- | --- | --- |
| 1 | — | Base values as listed. |
| 2 | 2 pt | Improves: damage +15%, area +8%, duration +10%, cooldown −5%. |
| 3 | 3 pt | Improves: damage +30%, area +16%, duration +20%, cooldown −10%. |
| 4 | 4 pt | Improves: damage +45%, area +24%, duration +30%, cooldown −15%. |
| 5 | 5 pt | Improves: damage +60%, area +32%, duration +40%, cooldown −20%. |

##### 3. Death Gale

*A front of wind that arrives carrying fear.*

**Combat function —** A howling front that fears, pushes, and silences everything in its path.

| Field | Value |
| --- | --- |
| Type | active · Advanced |
| Hybrid compatibility | air+dark |
| Damage | 100 |
| Range | 38 m |
| Area of effect | 8 m radius |
| Cooldown | 15 s |
| Mana | 30 |
| Duration | 3 s |
| Status effects | fear · knockback · silence |
| Required level | 6 |
| Required mastery | 4 |
| Skill point cost | 4 |
| Prerequisites | Shroud |

**Upgrade levels**

| Rank | Cost | Effect |
| --- | --- | --- |
| 1 | — | Base values as listed. |
| 2 | 2 pt | Improves: damage +15%, area +8%, duration +10%, cooldown −5%. |
| 3 | 3 pt | Improves: damage +30%, area +16%, duration +20%, cooldown −10%. |
| 4 | 4 pt | Improves: damage +45%, area +24%, duration +30%, cooldown −15%. |
| 5 | 5 pt | Improves: damage +60%, area +32%, duration +40%, cooldown −20%. |

##### 4. Windveil

*They are aiming at where you were.*

**Combat function —** Defensive: become untargetable for two seconds and gain 30% move speed on exit.

| Field | Value |
| --- | --- |
| Type | active · Master |
| Hybrid compatibility | air+dark |
| Damage | — |
| Range | — |
| Area of effect | — |
| Cooldown | 20 s |
| Mana | 20 |
| Duration | 2 s |
| Status effects | untargetable · haste 30% · stealth |
| Required level | 10 |
| Required mastery | 6 |
| Skill point cost | 5 |
| Prerequisites | Death Gale |

**Upgrade levels**

| Rank | Cost | Effect |
| --- | --- | --- |
| 1 | — | Base values as listed. |
| 2 | 2 pt | Improves: duration +10%, cooldown −5%. |
| 3 | 3 pt | Improves: duration +20%, cooldown −10%. |
| 4 | 4 pt | Improves: duration +30%, cooldown −15%. |
| 5 | 5 pt | Improves: duration +40%, cooldown −20%. |

##### 5. Featherfall

*From behind, everything is easier.*

**Combat function —** Passive: attacks from behind deal 30% more damage and heal you for the bonus.

| Field | Value |
| --- | --- |
| Type | passive · Ultimate |
| Hybrid compatibility | air+dark |
| Damage | — |
| Range | — |
| Area of effect | — |
| Cooldown | — |
| Mana | — |
| Duration | — |
| Status effects | — |
| Required level | 14 |
| Required mastery | 8 |
| Skill point cost | 6 |
| Prerequisites | Windveil |

**Passive payload**

| Stat | Multiplier |
| --- | --- |
| moveSpeed | ×1.25 |
| lifesteal | ×0.06 |

**Upgrade levels**

| Rank | Cost | Effect |
| --- | --- | --- |
| 1 | — | Base values as listed. |
| 2 | 2 pt | Improves: passive potency +10%. |
| 3 | 3 pt | Improves: passive potency +10%. |
| 4 | 4 pt | Improves: passive potency +10%. |
| 5 | 5 pt | Improves: passive potency +10%. |

##### 6. Long Night

*The arena goes dark and the wind does the rest.*

**Combat function —** Arena-wide darkness and wind: stealth for you, fear, silence, and bleed for everyone else.

| Field | Value |
| --- | --- |
| Type | ultimate · Ultimate |
| Hybrid compatibility | air+dark |
| Damage | 190 |
| Range | 40 m |
| Area of effect | 13 m radius |
| Cooldown | 31 s |
| Mana | 48 |
| Duration | 7 s |
| Status effects | stealth · fear · silence · bleed |
| Required level | 14 |
| Required mastery | 8 |
| Skill point cost | 6 |
| Prerequisites | Featherfall |

**Upgrade levels**

| Rank | Cost | Effect |
| --- | --- | --- |
| 1 | — | Base values as listed. |
| 2 | 2 pt | Improves: damage +15%, area +8%, duration +10%, cooldown −5%. |
| 3 | 3 pt | Improves: damage +30%, area +16%, duration +20%, cooldown −10%. |
| 4 | 4 pt | Improves: damage +45%, area +24%, duration +30%, cooldown −15%. |
| 5 | 5 pt | Improves: damage +60%, area +32%, duration +40%, cooldown −20%. |

---

### 5.17 Twilight — Light + Dark

*The exact instant between two absolutes.*

**Position on the map:** seam between Light and Dark, at 270° from straight up.

##### 1. Penumbra

*A shadow that heals the one who cast it.*

**Combat function —** A dark cloud that damages enemies and heals you for the damage it deals.

| Field | Value |
| --- | --- |
| Type | active · Basic |
| Hybrid compatibility | light+dark |
| Damage | 42 |
| Range | 22 m |
| Area of effect | 4 m radius |
| Cooldown | 4.4 s |
| Mana | 13 |
| Duration | 3 s |
| Status effects | heal 50% · curse · slow |
| Required level | 1 |
| Required mastery | 0 |
| Skill point cost | 2 |
| Prerequisites | None — the branch root. |

**Upgrade levels**

| Rank | Cost | Effect |
| --- | --- | --- |
| 1 | — | Base values as listed. |
| 2 | 2 pt | Improves: damage +15%, area +8%, duration +10%, cooldown −5%. |
| 3 | 3 pt | Improves: damage +30%, area +16%, duration +20%, cooldown −10%. |
| 4 | 4 pt | Improves: damage +45%, area +24%, duration +30%, cooldown −15%. |
| 5 | 5 pt | Improves: damage +60%, area +32%, duration +40%, cooldown −20%. |

##### 2. Judgement & Curse

*Two bolts. One for each of you.*

**Combat function —** Fires a healing bolt at yourself and a hollowing bolt at the target simultaneously.

| Field | Value |
| --- | --- |
| Type | active · Intermediate |
| Hybrid compatibility | light+dark |
| Damage | 70 |
| Range | 32 m |
| Area of effect | — |
| Cooldown | 9 s |
| Mana | 21 |
| Duration | — |
| Status effects | heal 30 · sunder · antiheal |
| Required level | 3 |
| Required mastery | 2 |
| Skill point cost | 3 |
| Prerequisites | Penumbra |

**Upgrade levels**

| Rank | Cost | Effect |
| --- | --- | --- |
| 1 | — | Base values as listed. |
| 2 | 2 pt | Improves: damage +15%, cooldown −5%. |
| 3 | 3 pt | Improves: damage +30%, cooldown −10%. |
| 4 | 4 pt | Improves: damage +45%, cooldown −15%. |
| 5 | 5 pt | Improves: damage +60%, cooldown −20%. |

##### 3. Eclipse Contract

*Bind an area in both halves at once.*

**Combat function —** A zone that purifies and heals you while corrupting and decaying enemies inside.

| Field | Value |
| --- | --- |
| Type | active · Advanced |
| Hybrid compatibility | light+dark |
| Damage | 92 |
| Range | 26 m |
| Area of effect | 7 m radius |
| Cooldown | 16 s |
| Mana | 30 |
| Duration | 6 s |
| Status effects | cleanse you · decay them · blind |
| Required level | 6 |
| Required mastery | 4 |
| Skill point cost | 4 |
| Prerequisites | Judgement & Curse |

**Upgrade levels**

| Rank | Cost | Effect |
| --- | --- | --- |
| 1 | — | Base values as listed. |
| 2 | 2 pt | Improves: damage +15%, area +8%, duration +10%, cooldown −5%. |
| 3 | 3 pt | Improves: damage +30%, area +16%, duration +20%, cooldown −10%. |
| 4 | 4 pt | Improves: damage +45%, area +24%, duration +30%, cooldown −15%. |
| 5 | 5 pt | Improves: damage +60%, area +32%, duration +40%, cooldown −20%. |

##### 4. Twilight Ward

*A shield that is half light and half absence.*

**Combat function —** Defensive: absorbs damage and converts the absorbed amount into a heal.

| Field | Value |
| --- | --- |
| Type | active · Master |
| Hybrid compatibility | light+dark |
| Damage | — |
| Range | — |
| Area of effect | — |
| Cooldown | 23 s |
| Mana | 26 |
| Duration | 5 s |
| Status effects | absorb 110 · convert to heal 40% |
| Required level | 10 |
| Required mastery | 6 |
| Skill point cost | 5 |
| Prerequisites | Eclipse Contract |

**Upgrade levels**

| Rank | Cost | Effect |
| --- | --- | --- |
| 1 | — | Base values as listed. |
| 2 | 2 pt | Improves: duration +10%, cooldown −5%. |
| 3 | 3 pt | Improves: duration +20%, cooldown −10%. |
| 4 | 4 pt | Improves: duration +30%, cooldown −15%. |
| 5 | 5 pt | Improves: duration +40%, cooldown −20%. |

##### 5. Equinox

*Light and Dark feed each other. So do you.*

**Combat function —** Passive: every heal adds damage, and every kill adds healing. 5% lifesteal.

| Field | Value |
| --- | --- |
| Type | passive · Ultimate |
| Hybrid compatibility | light+dark |
| Damage | — |
| Range | — |
| Area of effect | — |
| Cooldown | — |
| Mana | — |
| Duration | — |
| Status effects | — |
| Required level | 14 |
| Required mastery | 8 |
| Skill point cost | 6 |
| Prerequisites | Twilight Ward |

**Passive payload**

| Stat | Multiplier |
| --- | --- |
| damage | ×1.2 |
| healPower | ×1.3 |
| lifesteal | ×0.05 |

**Upgrade levels**

| Rank | Cost | Effect |
| --- | --- | --- |
| 1 | — | Base values as listed. |
| 2 | 2 pt | Improves: passive potency +10%. |
| 3 | 3 pt | Improves: passive potency +10%. |
| 4 | 4 pt | Improves: passive potency +10%. |
| 5 | 5 pt | Improves: passive potency +10%. |

##### 6. Twilight Reign

*Day and night occupy the same space.*

**Combat function —** Massive healing for you and massive decay for everyone else, for eight seconds.

| Field | Value |
| --- | --- |
| Type | ultimate · Ultimate |
| Hybrid compatibility | light+dark |
| Damage | 210 |
| Range | 30 m |
| Area of effect | 12 m radius |
| Cooldown | 33 s |
| Mana | 50 |
| Duration | 8 s |
| Status effects | heal · decay · fear · blind |
| Required level | 14 |
| Required mastery | 8 |
| Skill point cost | 6 |
| Prerequisites | Equinox |

**Upgrade levels**

| Rank | Cost | Effect |
| --- | --- | --- |
| 1 | — | Base values as listed. |
| 2 | 2 pt | Improves: damage +15%, area +8%, duration +10%, cooldown −5%. |
| 3 | 3 pt | Improves: damage +30%, area +16%, duration +20%, cooldown −10%. |
| 4 | 4 pt | Improves: damage +45%, area +24%, duration +30%, cooldown −15%. |
| 5 | 5 pt | Improves: damage +60%, area +32%, duration +40%, cooldown −20%. |

---

## 6. Triple-element abilities

Ten abilities require three schools at once. They cannot be bought: they appear only
when the mastery and the hybrid prerequisites are already true. Each is either an
ultimate or a transformation.

### 6.1 Cataclysmic Storm

*Three storms arguing in the same body. Nothing lands a hit on you while it lasts.*

**Schools —** Fire + Water + Air

**Combat function —** Transformation: constant chain lightning, scalding aura, and full immunity to projectiles.

**Discovery condition —** Fire, Water and Air at mastery 6, with one hybrid in each of the three pairs.

| Field | Value |
| --- | --- |
| Type | transformation · Transformation |
| Schools | Fire + Water + Air |
| Damage | 240 |
| Range | 45 m |
| Area of effect | 14 m radius |
| Cooldown | 90 s |
| Mana | 58 |
| Duration | 13 s |
| Status effects | transformed · pierce · freeze · burn |
| Required level | 22 |
| Required mastery | 7 |
| Skill point cost | 8 |
| Prerequisites | Pressure Explosion, Flame Cyclone, Blizzard |

**Transformation payload**

| Stat | Multiplier |
| --- | --- |
| damage | ×1.3 |
| statusPower | ×1.3 |
| moveSpeed | ×1.15 |

**Upgrade levels**

| Rank | Cost | Effect |
| --- | --- | --- |
| 1 | — | Base values as listed. |
| 2 | 2 pt | Improves: damage +15%, area +8%, duration +10%, cooldown −5%, passive potency +10%. |
| 3 | 3 pt | Improves: damage +30%, area +16%, duration +20%, cooldown −10%, passive potency +10%. |
| 4 | 4 pt | Improves: damage +45%, area +24%, duration +30%, cooldown −15%, passive potency +10%. |
| 5 | 5 pt | Improves: damage +60%, area +32%, duration +40%, cooldown −20%, passive potency +10%. |

### 6.2 Volcanic Tempest

*Raise a moving ash column that scours, burns and crushes everything it passes.*

**Schools —** Fire + Earth + Air

**Combat function —** A travelling eruption: leaves a burning sand trail, blinds, and knocks everything backward.

**Discovery condition —** Fire, Earth and Air at mastery 7, with Magma, Plasma and Sand started.

| Field | Value |
| --- | --- |
| Type | ultimate · Ultimate |
| Schools | Fire + Earth + Air |
| Damage | 260 |
| Range | 48 m |
| Area of effect | 12 m radius |
| Cooldown | 44 s |
| Mana | 54 |
| Duration | 7 s |
| Status effects | burn · blind · knockback · stagger |
| Required level | 18 |
| Required mastery | 7 |
| Skill point cost | 8 |
| Prerequisites | Furnace Skin, Flame Cyclone, Sandstorm |

**Upgrade levels**

| Rank | Cost | Effect |
| --- | --- | --- |
| 1 | — | Base values as listed. |
| 2 | 2 pt | Improves: damage +15%, area +8%, duration +10%, cooldown −5%. |
| 3 | 3 pt | Improves: damage +30%, area +16%, duration +20%, cooldown −10%. |
| 4 | 4 pt | Improves: damage +45%, area +24%, duration +30%, cooldown −15%. |
| 5 | 5 pt | Improves: damage +60%, area +32%, duration +40%, cooldown −20%. |

### 6.3 World Restoration

*You cannot die inside it, and nothing escapes it.*

**Schools —** Water + Earth + Light

**Combat function —** Transformation: continuous healing, roots every enemy around you, and grants immunity to death.

**Discovery condition —** Water, Earth and Light at mastery 7, with Nature, Holy Water and Adamant begun.

| Field | Value |
| --- | --- |
| Type | transformation · Transformation |
| Schools | Water + Earth + Light |
| Damage | 170 |
| Range | 35 m |
| Area of effect | 14 m radius |
| Cooldown | 85 s |
| Mana | 56 |
| Duration | 14 s |
| Status effects | transformed · heal · root · undying |
| Required level | 22 |
| Required mastery | 7 |
| Skill point cost | 8 |
| Prerequisites | Bramble, Sanctuary Spring, Judgement Stone |

**Transformation payload**

| Stat | Multiplier |
| --- | --- |
| healPower | ×1.6 |
| damage | ×1.2 |
| statusPower | ×1.3 |

**Upgrade levels**

| Rank | Cost | Effect |
| --- | --- | --- |
| 1 | — | Base values as listed. |
| 2 | 2 pt | Improves: damage +15%, area +8%, duration +10%, cooldown −5%, passive potency +10%. |
| 3 | 3 pt | Improves: damage +30%, area +16%, duration +20%, cooldown −10%, passive potency +10%. |
| 4 | 4 pt | Improves: damage +45%, area +24%, duration +30%, cooldown −15%, passive potency +10%. |
| 5 | 5 pt | Improves: damage +60%, area +32%, duration +40%, cooldown −20%, passive potency +10%. |

### 6.4 Voidfire Tornado

*A spinning column of black flame that drags everything into itself.*

**Schools —** Fire + Dark + Air

**Combat function —** A moving vortex that pulls, burns, silences and drains. Cannot be escaped once caught.

**Discovery condition —** Fire, Air and Dark at mastery 8, with Hellfire and Nightwind both started.

| Field | Value |
| --- | --- |
| Type | ultimate · Ultimate |
| Schools | Fire + Dark + Air |
| Damage | 270 |
| Range | 46 m |
| Area of effect | 12 m radius |
| Cooldown | 46 s |
| Mana | 56 |
| Duration | 8 s |
| Status effects | pull · burn · silence · lifesteal 30% |
| Required level | 18 |
| Required mastery | 7 |
| Skill point cost | 8 |
| Prerequisites | Soul Burn, Shroud, Flame Cyclone |

**Upgrade levels**

| Rank | Cost | Effect |
| --- | --- | --- |
| 1 | — | Base values as listed. |
| 2 | 2 pt | Improves: damage +15%, area +8%, duration +10%, cooldown −5%. |
| 3 | 3 pt | Improves: damage +30%, area +16%, duration +20%, cooldown −10%. |
| 4 | 4 pt | Improves: damage +45%, area +24%, duration +30%, cooldown −15%. |
| 5 | 5 pt | Improves: damage +60%, area +32%, duration +40%, cooldown −20%. |

### 6.5 Celestial Blizzard

*A blizzard of frozen starlight that heals you and freezes everything else.*

**Schools —** Water + Light + Air

**Combat function —** A wide falling field: heavy freeze buildup, constant chipping damage, and continuous healing for you.

**Discovery condition —** Water, Light and Air at mastery 8, with Storm, Aether and Holy Water started.

| Field | Value |
| --- | --- |
| Type | ultimate · Ultimate |
| Schools | Water + Light + Air |
| Damage | 235 |
| Range | 44 m |
| Area of effect | 13 m radius |
| Cooldown | 42 s |
| Mana | 52 |
| Duration | 9 s |
| Status effects | freeze · chill · heal you · blind |
| Required level | 18 |
| Required mastery | 7 |
| Skill point cost | 8 |
| Prerequisites | Blizzard, Zephyr Ward, Sanctuary Spring |

**Upgrade levels**

| Rank | Cost | Effect |
| --- | --- | --- |
| 1 | — | Base values as listed. |
| 2 | 2 pt | Improves: damage +15%, area +8%, duration +10%, cooldown −5%. |
| 3 | 3 pt | Improves: damage +30%, area +16%, duration +20%, cooldown −10%. |
| 4 | 4 pt | Improves: damage +45%, area +24%, duration +30%, cooldown −15%. |
| 5 | 5 pt | Improves: damage +60%, area +32%, duration +40%, cooldown −20%. |

### 6.6 Abyssal Magma

*A single eruption from the bottom of everything, ignoring armour entirely.*

**Schools —** Earth + Dark + Fire

**Combat function —** Ground-level eruption that ignores all armour, fears everything, and heals you for the total.

**Discovery condition —** Fire, Earth and Dark at mastery 8, with Magma, Hellfire and Corruption begun.

| Field | Value |
| --- | --- |
| Type | ultimate · Ultimate |
| Schools | Earth + Dark + Fire |
| Damage | 300 |
| Range | 40 m |
| Area of effect | 13 m radius |
| Cooldown | 50 s |
| Mana | 58 |
| Duration | 6 s |
| Status effects | melt · fear · lifesteal · antiheal |
| Required level | 18 |
| Required mastery | 7 |
| Skill point cost | 8 |
| Prerequisites | Furnace Skin, Soul Burn, Cairn |

**Upgrade levels**

| Rank | Cost | Effect |
| --- | --- | --- |
| 1 | — | Base values as listed. |
| 2 | 2 pt | Improves: damage +15%, area +8%, duration +10%, cooldown −5%. |
| 3 | 3 pt | Improves: damage +30%, area +16%, duration +20%, cooldown −10%. |
| 4 | 4 pt | Improves: damage +45%, area +24%, duration +30%, cooldown −15%. |
| 5 | 5 pt | Improves: damage +60%, area +32%, duration +40%, cooldown −20%. |

### 6.7 The Hollow Crown

*Damage you deal returns as health, and death refuses you once.*

**Schools —** Light + Dark + Earth

**Combat function —** Arena-wide twilight: you become invulnerable for 10s and every enemy decays.

**Discovery condition —** Light and Dark both at mastery 8, with Adamant and Corruption advanced.

| Field | Value |
| --- | --- |
| Type | ultimate · Ultimate |
| Schools | Light + Dark + Earth |
| Damage | 250 |
| Range | 30 m |
| Area of effect | 12 m radius |
| Cooldown | 88 s |
| Mana | 60 |
| Duration | 10 s |
| Status effects | invulnerable · decay · heal · fear |
| Required level | 18 |
| Required mastery | 7 |
| Skill point cost | 8 |
| Prerequisites | Eclipse Contract, Consecrated Ground, Fossil Shell |

**Upgrade levels**

| Rank | Cost | Effect |
| --- | --- | --- |
| 1 | — | Base values as listed. |
| 2 | 2 pt | Improves: damage +15%, area +8%, duration +10%, cooldown −5%. |
| 3 | 3 pt | Improves: damage +30%, area +16%, duration +20%, cooldown −10%. |
| 4 | 4 pt | Improves: damage +45%, area +24%, duration +30%, cooldown −15%. |
| 5 | 5 pt | Improves: damage +60%, area +32%, duration +40%, cooldown −20%. |

### 6.8 Eye of the Perfect Storm

*Freeze, silence and lightning for everything in its path.*

**Schools —** Air + Water + Dark

**Combat function —** A stationary eye that you can move in: everything outside is struck continuously.

**Discovery condition —** Air, Water and Dark at mastery 7, with Storm, Abyssal and Nightwind begun.

| Field | Value |
| --- | --- |
| Type | ultimate · Ultimate |
| Schools | Air + Water + Dark |
| Damage | 245 |
| Range | 45 m |
| Area of effect | 14 m radius |
| Cooldown | 45 s |
| Mana | 56 |
| Duration | 8 s |
| Status effects | freeze · silence · lifesteal · blind |
| Required level | 18 |
| Required mastery | 7 |
| Skill point cost | 8 |
| Prerequisites | Blizzard, Drowning, Shroud |

**Upgrade levels**

| Rank | Cost | Effect |
| --- | --- | --- |
| 1 | — | Base values as listed. |
| 2 | 2 pt | Improves: damage +15%, area +8%, duration +10%, cooldown −5%. |
| 3 | 3 pt | Improves: damage +30%, area +16%, duration +20%, cooldown −10%. |
| 4 | 4 pt | Improves: damage +45%, area +24%, duration +30%, cooldown −15%. |
| 5 | 5 pt | Improves: damage +60%, area +32%, duration +40%, cooldown −20%. |

### 6.9 The Frozen Sun

*Burns and freezes everything at once, then heals you whole.*

**Schools —** Fire + Water + Light

**Combat function —** A freezing detonation that applies burn to frozen enemies and freeze to burning ones.

**Discovery condition —** Fire, Water and Light all at mastery 8, with Radiant Fire and Holy Water advanced.

| Field | Value |
| --- | --- |
| Type | ultimate · Ultimate |
| Schools | Fire + Water + Light |
| Damage | 255 |
| Range | 50 m |
| Area of effect | 14 m radius |
| Cooldown | 47 s |
| Mana | 58 |
| Duration | 8 s |
| Status effects | burn · freeze · heal 80 |
| Required level | 18 |
| Required mastery | 7 |
| Skill point cost | 8 |
| Prerequisites | Purifying Flame, Holy Lance, Boiling Tempest |

**Upgrade levels**

| Rank | Cost | Effect |
| --- | --- | --- |
| 1 | — | Base values as listed. |
| 2 | 2 pt | Improves: damage +15%, area +8%, duration +10%, cooldown −5%. |
| 3 | 3 pt | Improves: damage +30%, area +16%, duration +20%, cooldown −10%. |
| 4 | 4 pt | Improves: damage +45%, area +24%, duration +30%, cooldown −15%. |
| 5 | 5 pt | Improves: damage +60%, area +32%, duration +40%, cooldown −20%. |

### 6.10 Concordance of Six

*The arena answers to you for as long as it lasts.*

**Schools —** Fire + Water + Earth + Air + Light + Dark

**Combat function —** Transformation: every element at once — all damage types, all statuses, 25% reduced cooldowns.

**Discovery condition —** Hold mastery 5 in every school and bind one ultimate from each half of the wheel.

| Field | Value |
| --- | --- |
| Type | transformation · Transformation |
| Schools | Fire + Water + Earth + Air + Light + Dark |
| Damage | 320 |
| Range | 60 m |
| Area of effect | 20 m radius |
| Cooldown | 130 s |
| Mana | 70 |
| Duration | 16 s |
| Status effects | transformed · every element · every status |
| Required level | 22 |
| Required mastery | 8 |
| Skill point cost | 8 |
| Prerequisites | Superheated Cataclysm, Prism Cathedral, World Tree, Twilight Reign, Seraph Tempest, Ashen Dominion |

**Transformation payload**

| Stat | Multiplier |
| --- | --- |
| damage | ×1.5 |
| healPower | ×1.5 |
| statusPower | ×1.5 |
| cooldown | ×0.75 |

**Upgrade levels**

| Rank | Cost | Effect |
| --- | --- | --- |
| 1 | — | Base values as listed. |
| 2 | 2 pt | Improves: damage +15%, area +8%, duration +10%, cooldown −5%, passive potency +10%. |
| 3 | 3 pt | Improves: damage +30%, area +16%, duration +20%, cooldown −10%, passive potency +10%. |
| 4 | 4 pt | Improves: damage +45%, area +24%, duration +30%, cooldown −15%, passive potency +10%. |
| 5 | 5 pt | Improves: damage +60%, area +32%, duration +40%, cooldown −20%, passive potency +10%. |

---

## 7. Progression maps

### 7.1 School chains

**Fire**

- Flame Manipulation: Fire Spark → Fireball → Flame Burst → Inferno → (Firestorm)
- Combustion and Explosions: Flare → Detonate → Chain Reaction → Volatile Mixture → (Overpressure / Supernova)
- Heat and Enhancement: Ember Lash → Inner Furnace → Heat Haze → Combustion Theory → (Cinder Step / Kindling Ascendance)
- Infernal Mastery: Brimstone Wards → Hades Gate → Pact of Ash → Infernal Rain → (Infernal Crown / Phoenix Rebirth / Ashen Dominion)

**Water**

- Water Manipulation: Water Shot → Tidal Whip → Geyser → Riptide → (Maelstrom)
- Ice Manipulation: Frost Shard → Ice Lance → Hoarfrost → Frozen Shell → (Glacier / Absolute Zero)
- Healing and Support: Healing Spring → Purify → Clear Running → Soothing Mist → (Springwell / World Pulse)
- Ocean Mastery: Pressurised Jet → Crushing Depth → Tidewalker → Lagoon Prison → (Abyssal Trench / Leviathan Form / Tidal Cataclysm / Still Lake)

**Earth**

- Stone Manipulation: Stone Fist → Stone Spike → Boulder Throw → Gravity Well → (Cataclysm)
- Defense and Armor: Stone Skin → Bedrock → Rampart → Fortress Mind → (Bulwark Stance / Colossus / World Root)
- Seismic Manipulation: Tremor → Fault Line → Resonance → Sinkhole → (Seismic Slam / Orogeny)
- Mineral and Crystal Mastery: Ore Vein → Crystal Barbs → Monolith → Gemcraft → (Prismatic Shard / Crystal Guardian / Geode Heart)

**Air**

- Wind Manipulation: Gust → Cutting Wind → Vacuum Lance → Twister → (Tempest)
- Mobility: Blink → Lightfoot → Updraft → Hurricane Dash → (Windform / Skybreak)
- Storm and Lightning: Static Jolt → Thunderclap → Conductive → Lightning Lance → (Storm Cage / Thunder God)
- Atmospheric Mastery: Breathless → Eye of the Storm → Cyclone Wall → Pressure Drop → (Supercell / Stormbound Form)

**Light**

- Radiant Attacks: Searing Ray → Judgement → Holy Lance → Inner Sun → (Sunburst / Solar Spear)
- Healing and Restoration: Mercy → Mending Ward → Abundance → Resurgent Dawn → (Evensong / Dawnbreak / Sanctuary)
- Holy Protection: Aegis → Halo → Seal of Warding → Radiant Bulwark → (Sanctified / Ascendant)
- Celestial Mastery: Starfall → Constellation → Quickening → Ray of Day → (Heavenly Host / Resurrection / Judgement Day)

**Dark**

- Shadow Manipulation: Shadow Bolt → Nightfall → Shadow Step → Your Shadow → (Eclipse / Black Hole)
- Curses and Debuffs: Wither → Hex of Ruin → Contagion → Mark of Rot → (Hollowing / Plague of the Deep)
- Lifesteal and Soul Magic: Drain → Leechcraft → Soul Siphon → Blood Offering → (Soul Chains / Heart of Night / Soul Harvest)
- Void Mastery: Voidstep → Whisper → Oblivion → Annihilation Field → (Null Aura / Lichdom / Void Dominion / Devil Pact)

### 7.2 Hybrid chains

- **Steamfire** (Fire + Water): Steam Burst → Pressure Explosion → Boiling Tempest → Pressurised Veil → Thermal Edge → Superheated Cataclysm
- **Magma** (Fire + Earth): Magma Bolt → Furnace Skin → Volcanic Vent → Molten Shell → Tectonic Heat → Caldera
- **Plasma** (Fire + Air): Plasma Spear → Flame Cyclone → Ionised Air → Plasma Ward → Plasma Sheath → Solar Flare
- **Nature** (Water + Earth): Mire → Bramble → Bloom → Barkwall → Deeproot → World Tree
- **Storm** (Water + Air): Frostwind → Blizzard → Hailstorm → Frozen Gale Shield → Sea Squall → Perfect Storm
- **Sand & Crystal** (Earth + Air): Sandblast → Sandstorm → Crystal Spears → Glass Aegis → Facet → Prism Cathedral
- **Radiant Fire** (Fire + Light): Ember Halo → Solar Lance → Purifying Flame → Dawn Ward → Dawnfire → Second Sun
- **Hellfire** (Fire + Dark): Brimstone → Soul Burn → Infernal Gate → Ashen Shroud → Pact of Ash → Ashen Dominion
- **Holy Water** (Water + Light): Blessed Tide → Sanctuary Spring → Holy Lance → Font of Grace → Tide of Mercy → Deluge of Mercy
- **Abyssal** (Water + Dark): Black Tide → Drowning → Abyssal Maw → Trench Cloak → Deep Cold → Trench
- **Adamant** (Earth + Light): Bulwark Sigil → Judgement Stone → Consecrated Ground → Immovable → Adamance → Fortress of Dawn
- **Corruption** (Earth + Dark): Grave Rot → Cairn → Fossil Shell → Ossuary → Entropy → Ossuary of the Deep
- **Aether** (Air + Light): Aether Lance → Zephyr Ward → Ascension → Seraphic Veil → Halo Wind → Seraph Tempest
- **Nightwind** (Air + Dark): Nightcut → Shroud → Death Gale → Windveil → Featherfall → Long Night
- **Twilight** (Light + Dark): Penumbra → Judgement & Curse → Eclipse Contract → Twilight Ward → Equinox → Twilight Reign

### 7.3 Worked example — Fire and Water

The two parent schools, in their own words:

- Fire opens **Fire Spark → Fireball → Flame Burst → Inferno → Firestorm**.
- Water opens **Water Shot → Tidal Whip → Geyser → Riptide → Maelstrom**.

Bring them together and the pair runs:

**Steam Burst → Pressure Explosion → Boiling Tempest → Superheated Cataclysm**

with **Pressurised Veil** and **Thermal Edge** branching sideways as the
defensive and passive options.

## 8. Balance notes

All abilities share one scale so the numbers mean something relative to each other:

| Quantity | Unit | Reference point |
| --- | --- | --- |
| Damage | hit points | a basic bolt is ~18–20 |
| Range | metres | a starting bolt reaches 20–30 m |
| Cooldown | seconds | basics sit at 0.5–2 s |
| Mana | 0–100 | the mage has 100 and regenerates |
| Area | metres of radius | 0 means single target |
| Duration | seconds | 0 means instant |

Ranking an ability costs its rank in skill points and never costs mana. A rank-5
ability is roughly 60% stronger than rank 1 in the stats it actually uses.

---

*Generated from the live skill data. 250 abilities, 15 pairs, 10 triples.*
