import { ignoreShiftPress } from './chant-input.js';
import { createDiscovery, createPracticeLesson } from './discovery.js';
import { spellMastery, discoveryAchievements, shouldRenderScene } from './cast-feedback.js';
import { CONSTRUCTS } from './constructs.js';
/**
 * MAGE ARENA — game bootstrap & main loop.
 *
 * Controls:
 *   Hold Shift        enter chanting mode (the magic circle forms)
 *   Type              compose your chant (live power feedback)
 *   Enter             new line (rhymes at line ends are rewarded)
 *   Release Shift     auto-submit: the chant is held as a ready spell
 *   Left click        fire the held spell
 *   WASD / Space      move & jump
 *   Esc               pause
 */
import * as THREE from 'three';
import './style.css';
import { createWorld, groundHeight, ARENA_RADIUS, FOG_NEAR, FOG_FAR } from './world.js';
import { createPostFX } from './postfx.js';
import { createCover } from './cover.js';
import { createTraining } from './training.js';
import { createMagicCircle } from './circle.js';
import { createSpellSystem } from './spells.js';
import { createPlayer, EYE_HEIGHT } from './player.js';
import { createDummies } from './dummies.js';
import { createParkour, shouldShowSoloPractice, parkourBearing, PARKOUR_SECTIONS } from './parkour.js';
import { PLAYER_BOUNDARY_RADIUS } from './arena-bounds.js';
import { selectHomingTarget, HOMING_TURN, HOMING_TTL, projectileRange } from './homing.js';
import { createHud } from './hud.js';
import { createSettings, QUALITY_PRESETS } from './settings.js';
import { createSettingsUi } from './settings-ui.js';
import { createMultiplayer } from './net/client.js';
import { createArenaUi } from './net/arena-ui.js';
import { createChat } from './chat.js';
import { createAccounts, parseChatLine, ADMIN_POWERS } from './accounts.js';
import { NATURAL_STATS, NATURAL_SKILL_POINTS, normalizeNaturalBuild, naturalStatValue, affinityBonus } from './player-profile.js';
import './profile.css';
import './profile-wheel.css';
import {
  STARTING_HP as ARENA_HP, spawnPoint, MAX_ARENA_PLAYERS,
  fragmentsForLevel,
} from './net/protocol.js';
import { createCosmeticsUi } from './cosmetics-ui.js';
import { createSummonUi } from './summon-ui.js';
import { createWardrobe } from './wardrobe.js';
import { resolveLook } from './cosmetics.js';
import { createProgression, TREE } from './skills/index.js';
import { MANA_ZONE, judgeZoneChant } from './skills/ancients.js';
import { spellNameMatches } from './spellbook.js';
import { castTimeFor, castPose, castStage, movementBreaksCast, isMajorCast, LADDER_TIER_OF } from './casttime.js';
import { createRituals } from './rituals.js';
import { createSkillTreeUi } from './skills/tree-screen.js';
import { createAudio } from './audio.js';
import { createWand } from './wand.js';
import { buildCharacter } from './character.js';
import { analyzeChant, ELEMENT_INFO, isGenericCantrip, namesGenericCantrip } from './magic.js';
import { chantStrength, countLines, chantManaSurcharge } from './chant-power.js';
import { createSlots, slotForKey } from './slots.js';
import { boundSpells, namedSpellIn, passiveNamedIn, recommendSpells, DELIVERY_LABEL } from './spellbook.js';
import {
  manaCostFor,
  manaRegenStep,
  beginLockout,
  ultimateCosts,
  BASE_REGEN,
  CAST_SILENCE,
  BASE_MAX_MANA,
  maxManaFor,
  manaSpendStep,
} from './mana.js';
import { checkChant, schoolsRequired, linesRequired } from './chant-rules.js';
import {
  wantsConsecutive,
  consecutivePlan,
  consecutiveEligible,
  consecutiveVolley,
  consecutiveDamage,
  CONSECUTIVE_POWER,
  CONSECUTIVE_WINDOW,
} from './consecutive.js';
import { moveKind, performMove, buildRift, previewMove } from './movement.js';
import { substanceOf } from './substance.js';
import { abilityAnalysis, namedStrength, weakenBuff, MISSPELLED_POWER } from './named-casts.js';
import { createShield, damageMultiplier, shieldManaCost } from './shield.js';
import { facesSource } from './guard-direction.js';
import {
  createStatus,
  createBuffs,
  effectsFor,
  buffsFor,
  channelBuffFor,
  EFFECTS,
  BUFFS,
} from './status.js';
import {
  BASIC_SPELLS,
  basicAnalysis,
  basicMatchForChant,
  createRegen,
  stepRegen,
  regenDone,
} from './basics.js';

let lastHitFeedback = -Infinity;
function confirmHitFeedback() {
  const now = performance.now();
  if (now - lastHitFeedback < 110) return;
  lastHitFeedback = now;
  const marker = document.getElementById('hit-marker');
  if (marker) { marker.classList.remove('show'); void marker.offsetWidth; marker.classList.add('show'); }
  audio.hitConfirmed();
}

// ---------------------------------------------------------------------------
// Renderer / scene
// ---------------------------------------------------------------------------

const settings = createSettings();
const initialQuality = QUALITY_PRESETS[settings.get('quality')] || QUALITY_PRESETS.performance;
const canvas = document.getElementById('game');
const renderer = new THREE.WebGLRenderer({
  canvas,
  // Higher presets use MSAA in the composer; avoid a costly multisampled
  // default framebuffer that cannot be switched off after creation.
  antialias: false,
  powerPreference: 'high-performance',
});
renderer.setPixelRatio(Math.min(window.devicePixelRatio, initialQuality.pixelRatio));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = initialQuality.shadows;
// Soft shadow filtering: the hard PCF edge on grass and tree dapples read as
// jaggies at this light angle; the soft variant costs a few taps and removes
// them. Presets still gate shadows entirely on the performance tier.
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
renderer.outputColorSpace = THREE.SRGBColorSpace;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(74, window.innerWidth / window.innerHeight, 0.05, 500);
camera.rotation.order = 'YXZ';
scene.add(camera);

// Bloom and the cast flare. Built before anything can ask for a quality
// preset: `applyQuality()` runs at the end of this file's setup and pushes
// the loaded preset straight into it.
const postfx = createPostFX(renderer, scene, camera);

const world = createWorld(scene);
const hud = createHud();
const training = createTraining();
const audio = createAudio();
const settingsUi = createSettingsUi(settings);
// Progression persists to localStorage; the tree UI is opened from the title
// page and from the pause menu.
const storage = (() => {
  try {
    const k = '__mage_arena_probe__';
    window.localStorage.setItem(k, '1');
    window.localStorage.removeItem(k);
    return window.localStorage;
  } catch {
    return null;
  }
})();

/*
 * Accounts come before anything that saves.
 *
 * `wardrobe` and `progression` read their storage at construction time, so they
 * have to be handed the *account-scoped* view rather than the raw store — build
 * them first and they load the wrong profile's data, or save into a shared key
 * that every profile on the device then overwrites.
 *
 * `accountStorage` is a live proxy: it re-reads the active account on every call,
 * so signing in (which can happen long after these modules were built) redirects
 * saves without rebuilding anything.
 */
const accounts = createAccounts({ storage });

/*
 * Chat is created after the network client (it needs to send) but referenced by
 * the client's event handler (it needs to receive), so the binding is declared
 * here and filled in below. A `let` with a comment is cheaper than making the net
 * client own a HUD concern.
 */
let chat = null;
const accountStorage = storage
  ? {
      getItem: (key) => accounts.storage().getItem(key),
      setItem: (key, value) => accounts.storage().setItem(key, value),
      removeItem: (key) => accounts.storage().removeItem(key),
    }
  : storage;

// Astral Fragments and the skin collection. Declared after `storage` because the
// wardrobe reads it at construction — building it earlier put it in the temporal
// dead zone and took the whole module down on load.
const discovery = createDiscovery({ storage: accountStorage });
const lesson = createPracticeLesson();
const wardrobe = createWardrobe({ storage: accountStorage });
const summonUi = createSummonUi();

// Wearing something pushes the look through settings, and the listener further
// down repaints the character, so the UI needs no direct wiring.
const cosmeticsUi = createCosmeticsUi(settings, {
  wardrobe,
  onSummon: (result) => summonUi.play(result),
});

const progression = createProgression({ tree: TREE, storage: accountStorage });

/*
 * Every ability the player has bound, as castable spells. Rebuilt whenever the
 * tree changes rather than on every lookup: the tree is opened rarely and
 * searched on every keystroke, so the cache is worth keeping.
 *
 * Declared before the belt because casting and the recommendation column both
 * read it, and refreshed on every tree close so a node bound a second ago is
 * castable on the next chant.
 */
let spellbook = [];
function refreshSpellbook() {
  spellbook = boundSpells(progression);
  // The composer paints real spell names, so it needs the same list the game
  // resolves against — plus the five basics, which are castable before any
  // point is spent and are the first names a new player will type.
  hud.setNameSources?.(nameCatalogue());
  return spellbook;
}

/**
 * Every spell the player can name, as a flat list for the composer.
 *
 * Basics are given `id` and `name` fields in the shape the name matcher expects;
 * their `words` aliases are folded in so "water orb" lights up like "waterball".
 */
function buffNameCatalogue() {
  return Object.values(BUFFS).map((def) => ({
    id: `buff-${def.id}`, name: def.name, tier: 'buff', element: def.school,
    selfBuff: def.id, aliases: def.id === 'tailwind' ? ['tail wind'] : [],
  }));
}

function nameCatalogue() {
  const basics = BASIC_SPELLS.map((sp) => ({
    id: sp.id,
    name: sp.name,
    tier: 'basic',
    element: sp.element,
    aliases: sp.words.filter((w) => w !== sp.name.toLowerCase()),
  }));
  /*
   * Self-buffs are nameable too.
   *
   * The composer only submits when the words name a real spell, and "tailwind"
   * is not a node in the tree — it is granted directly by its own name. Without
   * this the word never reached `exact` and the buff could not be cast at all,
   * which is a quiet way for a whole feature to be unreachable.
   */
  const buffs = buffNameCatalogue();
  const passives = [...(progression.index?.nodes?.values() || [])]
    .filter((node) => node.type === 'passive' && progression.isUnlocked(node.id) && channelBuffFor(node))
    .map((node) => ({ id: node.id, name: node.name, tier: node.tier, element: node.element }));
  return [...basics, ...buffs, ...spellbook, ...passives];
}
refreshSpellbook();
// The coach column asks the game what to suggest; install the callback once both
// the HUD and the spellbook are ready.
hud.setAdvisor(adviseSpells);

/**
 * What the coach column suggests while the player is chanting.
 *
 * The element hint comes from the same analyser that drives the sigil, so if the
 * HUD says the chant is leaning air, the spells offered are air spells. Mastery
 * nudges the order: a fire mage typing something ambiguous is offered fire.
 */
function adviseSpells(text) {
  const raw = String(text || '');
  if (!raw.trim()) return [];

  /*
   * One analysis, three outputs.
   *
   * The same `analyzeChant` call that drives the sigil also gives the suggestion
   * column its elements *and* its keywords, so the advice can never disagree
   * with what the HUD says the chant is. `elementScores` is every element the
   * words mention, not just the winner: "flame and frost" is genuinely both, and
   * offering only fire spells to someone who typed both would be wrong.
   */
  const analysis = analyzeChant(raw);
  const elementScores = analysis.elementScores || {};

  /*
   * The significant words, deduped, in the order they were typed.
   *
   * "Foreign" words are included when they are the alias of a real spell.
   * `analyzeChant` has no idea what spells exist, so a word like "cutter" — the
   * alias that makes Wind Cutter castable — is classed as foreign vocabulary.
   * Dropping it left the column unable to answer the one word a player is most
   * likely to type first.
   */
  const aliases = new Set();
  for (const sp of BASIC_SPELLS) for (const w of sp.words) aliases.add(w.toLowerCase());
  for (const sp of spellbook) for (const w of [sp.name.toLowerCase(), ...(sp.aliases || [])]) aliases.add(w.toLowerCase());

  const keywords = [];
  const seen = new Set();
  for (const token of analysis.tokens || []) {
    if (!token.word) continue;
    const isStop = token.type === 'stop';
    const isForeign = token.type === 'foreign';
    // Keep a foreign word only if it names a spell outright.
    if (isStop || (isForeign && !aliases.has(token.word))) continue;
    if (token.word.length < 3 || seen.has(token.word)) continue;
    seen.add(token.word);
    keywords.push(token.word);
  }

  const basics = BASIC_SPELLS.map((sp) => ({
    id: sp.id,
    name: sp.name,
    element: sp.element,
    schools: [sp.element],
    mana: sp.mana,
    delivery: sp.kind,
    tier: 'basic',
    /*
     * Marks this as one of the five the player starts with, as opposed to a tree
     * node that merely happens to use "basic" as its tier word. The suggester
     * treats the starting kit differently: it will name one back to you.
     */
    startingKit: true,
    aliases: sp.words.filter((w) => w !== sp.name.toLowerCase()),
  }));

  /*
   * The basics are always candidates.
   *
   * That is the whole point of removing their bar: they are still there, and the
   * composer is now the only place their names appear — so a player who has
   * bound nothing yet still sees what they can say. Tree spells are added on top
   * once they exist.
   */
  const list = recommendSpells(raw, [...basics, ...spellbook], {
    elementScores,
    keywords,
    hint: analysis.element && analysis.element !== 'arcane' ? analysis.element : null,
    masteryOf: (el) => progression.masteryOf(el),
    limit: 3,
  });

  return list.map(({ spell, reasons, matchedKeywords }) => {
    const info = ELEMENT_INFO[spell.element] || ELEMENT_INFO.arcane;
    const schools = schoolsRequired(spell);
    const tier = spell.tier || 'basic';
    return {
      name: spell.name,
      glyph: info.glyph,
      color: info.css,
      shape: DELIVERY_LABEL[spell.delivery] || DELIVERY_LABEL[spell.kind] || '',
      why: reasons.length ? reasons[0] : `${spell.mana} mana`,
      matched: matchedKeywords || [],
      /*
       * What the suggestion is *worth*, for the wheel.
       *
       * The column used to show a name, a reason and a vertical word, which told
       * a player what a spell was called but nothing about what it would cost
       * them to reach for it. The tier is the single most useful fact there: an
       * ultimate in the list is a different proposition from a basic, and the
       * wheel has to draw them differently.
       */
      tier,
      schools,
      // One colour per school, so a fusion reads as two colours at once.
      schoolColors: schools.map((el) => (ELEMENT_INFO[el] || ELEMENT_INFO.arcane).css),
      mana: spell.mana,
      // How many lines this spell will demand, so the wheel can say so.
      linesNeeded: linesRequired(spell),
    };
  });
}

// The three-spell belt. Nothing here touches the renderer; the HUD draws the
// cards and the keys below recall them.
const slots = createSlots();
let activeSlot = -1;


const skillTree = createSkillTreeUi({
  progression,
  onClose: () => {
    // Returning from the tree restores the menu you came from.
    if (!state.started) {
      hud.showStartScreen(true);
    } else {
      togglePause(true);
    }
  },
  onChanged: () => {
    /*
     * A node binding immediately becomes a spell you can chant. Refreshing here
     * rather than only on close means the very next chant can use it, and the
     * recommendation column starts offering it while the menu is still open.
     */
    refreshSpellbook();
    hud.refreshAdvice();
    hud.toast('Node bound — chant its name to cast it', 'info', 1600);
    syncSkillCounters();
  },
});

/**
 * Level-up payout: `50 + 10n` fragments for each level crossed.
 *
 * The sum is per-level, not `levels × fragmentsForLevel(level)`. Crossing two
 * levels at once from level 4 to 6 must pay `(50 + 50) + (50 + 60)`, not
 * `2 × (50 + 60)` — the second formula quietly skips the cheaper earlier level
 * and overpays. `fromLevel` is the level we were on before the award, so the
 * levels crossed are `fromLevel + 1` through `level`.
 */
progression.onLevelUp(({ levels, points, level, fromLevel = level - levels }) => {
  let fragments = 0;
  for (let n = fromLevel + 1; n <= level; n += 1) fragments += fragmentsForLevel(n);
  wardrobe.addFragments(fragments);
  cosmeticsUi?.refreshPurse?.();
  hud.toast(
    `Level ${level} · +${points} skill point${points === 1 ? '' : 's'} · +${fragments} ✧`,
    'info',
    3400,
  );
  audio.rhyme();
});

/**
 * Mirror progression into the small always-visible counters.
 *
 * This is called from every place that can change the purse, and once at boot
 * (below). It was never called at startup, so the title page showed whatever
 * number happened to be hardcoded in the HTML — which read as six points no
 * matter what the save actually held.
 */
function syncSkillCounters() {
  const pausePoints = document.getElementById('pause-points');
  if (pausePoints) pausePoints.textContent = String(progression.points);

  const pauseLevel = document.getElementById('pause-level');
  if (pauseLevel) pauseLevel.textContent = String(progression.level);

  const chipPoints = document.getElementById('pc-points');
  const chipBuild = document.getElementById('pc-build');
  const chip = document.getElementById('path-chip');
  if (chipPoints) chipPoints.textContent = String(progression.points);
  if (chipBuild) chipBuild.textContent = progression.buildIdentity().label;
  if (chip) chip.classList.toggle('has-points', progression.points > 0);
}



function openSkillTree() {
  hud.showStartScreen(false);
  hud.showMenu(false);
  document.exitPointerLock?.();
  if (hud.typing) endChant();
  skillTree.show(true);
}
const player = createPlayer(camera, canvas);
/*
 * Combat has no cover. The solo waiting-room course temporarily installs its
 * platform colliders through this same handle and removes them before prep.
 */
const cover = createCover(scene);
const parkour = createParkour(scene);

/**
 * Live movement rifts.
 *
 * Each entry is a small object with its own `update(dt)` returning false when it
 * is spent. Kept in a plain array rather than the scene graph so a rift can
 * dispose its own geometry the moment it closes — a teleport that leaks a mesh
 * every cast is felt across the arena.
 */
const rifts = [];
player.collider = cover;

/*
 * The player's own status effects and self-buffs.
 *
 * Two bags rather than one because they answer different questions: a status is
 * something the world did to you and the tick owes you damage, a buff is
 * something you did to yourself and nothing ticks. Mixing them meant a Fireball
 * that hit you and a Focus you cast shared a key space.
 */
const playerStatus = createStatus();
const playerBuffs = createBuffs();

/*
 * Movement asks the bags, never the other way around.
 *
 * The controller only knows "give me a speed multiplier", so a new buff or
 * debuff never means touching `player.js` — that is the difference between an
 * effect system and a pile of special cases.
 */
player.modifiers = {
  speed: () => playerStatus.speedScale() * playerBuffs.speedScale() * naturalBonuses().moveScale,
  /*
   * Hover belongs here, not in a separate flag: "how fast do I fall" is one
   * question with two contributors. `fallScale` was being computed and exposed
   * on the buff bag and then read by nobody, so Hover did nothing at all —
   * a buff that shows a chip and changes no number is worse than no buff.
   */
  gravity: () => playerStatus.gravityScale() * playerBuffs.fallScale(),
};
player.handlers.onStep = () => audio.step();
const dummies = createDummies(scene);

/**
 * Attach a status bag to a training dummy and make every hit feed it.
 *
 * There are four places in `spells.js` that deal damage — a moving bolt, a
 * shaped strike, an area pulse and the slash sweep — and each writes `hp`
 * directly. Rather than teach all four about fire, the dummy's own `damage`
 * entry point is the one seam they share.
 */
function makeStatusBearer(target, label) {
  const status = createStatus();
  target.status = status;
  target.statusLabel = label;
  const baseDamage = target.damage;
  target.damage = (amount, meta = {}) => {
    /*
     * Vulnerability is applied on the way in, so a target already glowing from
     * a light spell takes more from *any* source — including the burn that
     * light spell set going.
     */
    const scale = 1 + status.vulnerability();
    if (baseDamage) baseDamage(amount * scale, meta);
    // The spell that landed decides what it leaves behind.
    for (const id of effectsFor({
      spellId: meta.spellId,
      title: meta.title,
      element: meta.element,
      elements: meta.elements,
      pair: meta.pair,
      tiers: meta.tiers,
      delivery: meta.delivery,
    })) {
      status.apply(id, { source: meta.element || null });
    }
  };
  return target;
}

/*
 * The strike/area/slash paths write `hp` themselves rather than calling
 * `damage`, so they are funnelled through here too. Wrapping the list the spell
 * system asks for means every path sees the same bearer objects.
 */
for (const d of dummies.list) makeStatusBearer(d, 'practice dummy');

/*
 * Body hitboxes.
 *
 * A mage in this game is about 1.75 m tall (the model's head top is HEAD_Y
 * 1.585 plus the skull) and a robe-width across. The capsule the projectile
 * solver tests is generous enough to feel fair — a graze of the sleeve counts —
 * and the *swept* test it feeds on (see `checkCollisions` in spells.js) means a
 * fast bolt cannot step through a body between frames.
 */
const PLAYER_HIT_RADIUS = 0.5;
const PLAYER_HIT_HEIGHT = 1.75;

/*
 * The local mage's own body, as a projectile target.
 *
 * It exists so an *enemy's* bolt visibly bursts on you instead of sailing
 * through your chest — the feedback that makes "it hit me" legible. Nothing is
 * ever claimed about this proxy from your own client: the shooter files that
 * claim, and the server is the only thing that subtracts your health.
 */
const meProxy = {
  id: null,
  name: 'You',
  position: new THREE.Vector3(),
  radius: PLAYER_HIT_RADIUS,
  height: PLAYER_HIT_HEIGHT,
  alive: true,
  isMe: true,
};

const spells = createSpellSystem(scene, {
  // Only solo waiting-room or offline practice dummies can intercept casts.
  getTargets: () => state.arenaActive && !state.soloPractice ? [] : dummies.list,
  /*
   * The caster, for the field effects that care whether the mage is standing
   * in them — a healing pool restores you only while you are inside it.
   */
  getPlayer: () => player,
  onHeal: (amount, field) => {
    // Health is server-owned in multiplayer; local-only healing is not real.
    if (net.getState().room) return;
    hud.vitals.heal(amount);
    hud.floatHeal?.(amount, field.centre);
  },
  /*
   * The other mages' bodies — the *only* things a projectile can damage in the
   * arena, and contact with them is the only way damage is ever computed.
   *
   * Remote mages are proxies over the net client's interpolated model
   * positions (feet on the ground), plus the local body so incoming bolts
   * burst where they should. Empty outside the arena, so single player pays
   * nothing for any of this.
   */
  getPlayers: () => {
    const st = net.getState();
    if (!st.room || !state.arenaActive) return [];
    const list = [];
    for (const r of net.remotes()) {
      list.push({
        id: r.id,
        name: r.name,
        position: r.position,
        radius: PLAYER_HIT_RADIUS,
        height: PLAYER_HIT_HEIGHT,
        alive: r.alive !== false,
        isMe: false,
      });
    }
    meProxy.id = st.you;
    meProxy.position.set(
      player.position.x,
      player.position.y - EYE_HEIGHT,
      player.position.z,
    );
    meProxy.alive = !state.arenaDead;
    list.push(meProxy);
    return list;
  },
  /*
   * A bolt physically touched a body. If the bolt was ours, this is the moment
   * the hit is *claimed* — filed with the server, which referees it against
   * its own clock and rate limit. Contact with our own body is not ours to
   * claim: the shooter files that, and the DAMAGE message does the hurting.
   */
  onPlayerContact: (target, projectile) => {
    if (target.isMe) return;
    const st = net.getState();
    if (!projectile.ownerId || projectile.ownerId !== st.you) return;
    const amount = Math.round(Number(projectile.damage) || 0);
    if (amount <= 0) return;
    net.sendHit(target.id, amount, projectile.element, projectile.velocity || projectile.direction);
  },
});
/*
 * Multiplayer.
 *
 * Created here, but inert until the lobby connects: every system it touches has
 * to already exist, and every path through it checks `getState().room` first, so
 * a player who never opens the multiplayer panel runs exactly the single-player code
 * they ran before.
 */
let arenaUi = null;
let arenaRoundKey = null;
let arenaPracticeMaxHealth = null;
let scoreboardHeld = false;
const net = createMultiplayer({
  scene,
  getLocalPose: () => {
    const anim = state.heldSpell || state.castCooldown > 0
      ? 'cast'
      : Math.hypot(player.velocity.x, player.velocity.z) > 0.6 ? 'walk' : 'idle';
    return {
      x: player.position.x,
      y: player.position.y,
      z: player.position.z,
      yaw: player.yaw,
      anim: state.arenaDead ? 'dead' : anim,
      hp: Math.round(hud.vitals.health),
      // Declared while the strain runs: the server takes 20% more damage off
      // this mage for as long as the flag is true. Strictly a cost to us.
      overuse: playerStatus.has('strainVuln') || playerStatus.vulnerability() > 0,
      guarding: shield.blocking,
    };
  },
  onCast: (msg) => {
    // Another mage cast a spell: draw it here, from their origin and direction.
    if (!msg || !msg.from) return;
    const origin = new THREE.Vector3(msg.x, msg.y, msg.z);
    const direction = new THREE.Vector3(msg.dx, msg.dy, msg.dz);
    if (direction.lengthSq() < 1e-6) return;
    direction.normalize();
    const analysis = { substance: substanceForRemote(msg), power: msg.power };
    const targetId = msg.homingTarget;
    const remoteTarget = targetId && targetId !== net.getState().you
      ? net.remotes().find((r) => r.id === targetId) : null;
    const target = targetId === net.getState().you ? {
      get position() { return new THREE.Vector3(player.position.x, player.position.y - EYE_HEIGHT, player.position.z); },
      get alive() { return !state.arenaDead; },
    } : remoteTarget ? {
      get position() { return remoteTarget.position; },
      get alive() { return net.isRemoteAlive(targetId); },
    } : null;
    const homing = target ? { target, turn: msg.homingTurn, ttl: HOMING_TTL } : null;
    if (msg.kind === 'bolt' || !msg.kind) {
      spells.cast({
        element: msg.element || 'arcane',
        power: msg.power || 1,
        damage: msg.damage ?? 10,
        origin,
        direction,
        speed: msg.speed || 34,
        homing,
        range: msg.range ?? null,
        abilityBolt: msg.abilityBolt === true,
        splashRadius: msg.spellId === 'fire-fireball' && msg.abilityBolt ? 2.4 : 0,
        title: msg.title || 'Spell',
        spellId: msg.spellId || null,
        analysis,
        /*
         * Whose bolt this is. It lets the contact test skip the shooter's own
         * body, and tells `onPlayerContact` that a claim for this bolt belongs
         * to *them*, not to us — we never file hits on someone else's spell.
         */
        ownerId: msg.from,
      });
    } else {
      /*
       * A shaped spell on someone else's screen is drawn here with the same
       * delivery, but with its damage zeroed: the server is the only thing that
       * decides whether it hurt, and this copy exists purely so the arena looks
       * like two people fighting rather than two people firing into nothing.
       */
      spells.strike({
        element: msg.element || 'arcane',
        delivery: msg.kind,
        damage: 0,
        origin,
        direction,
        radius: 4,
        range: msg.range ?? 30,
        speed: msg.speed || 34,
        homing,
        title: msg.title || 'Spell',
        analysis,
      });
    }
    audio.cast(msg.element || 'arcane', msg.power || 1);
  },
  onHealth: (hp) => {
    // Snapshots repair a missed/stale HUD update and prevent client-only healing
    // from advertising health that the authoritative server has not restored.
    if (!state.arenaActive) return;
    const health = Math.max(0, Math.min(ARENA_HP, hp));
    if (Math.abs(hud.vitals.health - health) > 0.01) hud.vitals.setVitals({ health });
  },
  onDamage: (msg) => {
    // Authoritative: the server says a spell reached us.
    if (!msg || !msg.amount) return;
    if (msg.blocked > 0) {
      const spend = hud.vitals.spendMana(shieldManaCost(0, msg.blocked));
      shield.deflect();
      if (!spend || spend.exhausted) {
        state.shieldHeld = false;
        hud.toast('Shield broken · not enough mana', 'warn', 1100, 'shield-mana');
      }
    }
    hud.vitals.damage(msg.amount);
    if (Number.isFinite(msg.hp)) hud.vitals.setVitals({ health: Math.max(0, Math.min(ARENA_HP, msg.hp)) });
    /*
     * The number you took, near the middle of your own sight — the server's
     * authoritative figure, the overuse multiplier already in it. The world
     * position is unused by the painter; the number is screen-pinned here.
     */
    hud.damageNumber(
      null,
      {
        x: window.innerWidth / 2 + (Math.random() - 0.5) * 140,
        y: window.innerHeight * 0.42 + (Math.random() - 0.5) * 70,
      },
      msg.amount,
      msg.element,
    );
    player.shakeCamera(0.3);
    hud.flashScreen('rgba(255,90,60,0.5)');
    audio.impact('heavy', 1, 0);
    hud.toast(`${msg.fromName || 'A mage'} hit you for ${msg.amount}`, 'warn', 1600);
    if (msg.hp <= 0) markArenaDeath();
  },
  onEvent: (evt) => {
    arenaUi?.onEvent(evt);
    if (evt.t === 'status') {
      const st = evt.state;
      if ((st.status === 'offline' || st.status === 'error') && state.arenaActive) {
        endArena();
      }
      if (st.room && st.status === 'fighting' && !state.arenaActive) enterArena();
      syncSoloPractice(st);
      const me = st.members.find((m) => m.id === st.you);
      const round = st.round;
      if (st.room && round && me) {
        const key = `${st.you}:${round.number}`;
        if (round.phase === 'prep' && me.participating && arenaRoundKey !== key) {
          arenaRoundKey = key;
          if (state.arenaDead) state.paused = false;
          state.arenaDead = false;
          playerStatus.clear();
          playerBuffs.clear();
          spells.clearRound();
          state.regen = null;
          hud.vitals.setVitals({ health: hud.vitals.maxHealth, mana: hud.vitals.maxMana });
          const spawn = spawnPoint(me.slot, MAX_ARENA_PLAYERS);
          player.reset(new THREE.Vector3(spawn.x, 0, spawn.z), spawn.yaw);
        }
        if (round.phase === 'live' && !me.alive && !state.arenaDead) markArenaDeath();
      }

    }
    /*
     * Astral Fragments for kills.
     *
     * Paid from the KILL message, which the server broadcasts with the total
     * it decided on — the client never recomputes it. Wins are tracked
     * separately in the round leaderboard.
     */
    if (evt.t === 'hit-confirmed' && evt.msg?.amount > 0) {
      const hit = evt.msg;
      confirmHitFeedback();
      hud.toast(`Hit ${hit.targetName || 'mage'} for ${hit.amount}`, 'info', 900);
      const remote = net.remotes().find((p) => p.id === hit.target);
      if (remote?.position) {
        const world = remote.position.clone().add(new THREE.Vector3(0, 2.15, 0));
        const screen = world.clone().project(camera);
        if (screen.z < 1) hud.damageNumber(world, {
          x: (screen.x * 0.5 + 0.5) * window.innerWidth,
          y: (-screen.y * 0.5 + 0.5) * window.innerHeight,
        }, hit.amount, hit.element);
      }
    }
    if (evt.t === 'kill') {
      const k = evt.msg || {};
      const st = net.getState();
      if (k.killer === st.you && k.fragments > 0) {
        wardrobe.addFragments(k.fragments);
        cosmeticsUi?.refreshPurse?.();
        hud.toast(`Kill · +${k.fragments} ✧`, 'info', 2600);
        audio.rhyme();
      }
    }
    /*
     * Chat and kick notices.
     *
     * `evt.message` carries both ordinary lines and server system notices; the
     * `kind` field is whatever the server decided the line was.
     */
    if (evt.t === 'message' && evt.msg) {
      const m = evt.msg;
      chat?.add({
        kind: m.kind === 'system' ? 'system' : 'chat',
        from: m.from || '',
        text: m.text || '',
        mine: false,
      });
    }
    if (evt.t === 'kicked' && evt.msg) {
      chat?.add({ kind: 'command', text: evt.msg.reason || 'You were removed from the room.' });
      hud.toast(evt.msg.reason || 'You were removed', 'warn', 2600);
    }
  },
});

/*
 * The lobby panel is created after the client so it can drive it, and before
 * the game starts so its buttons exist for the first pause. `onOpen` pauses the
 * game: you cannot read a roster while a dummy is swinging at you.
 */
arenaUi = createArenaUi({
  multiplayer: net,
  onOpen: () => {
    if (state.started && !state.paused) togglePause(true);
  },
  onClose: () => {},
  onToast: (msg, kind, ms) => hud.toast(msg, kind, ms),
});

/**
 * Grant the owner account everything the game has.
 *
 * Idempotent: `grantAll` only reports what was newly added, so calling it on
 * every connect is harmless and means a player who becomes the owner by renaming
 * does not have to be told to press anything.
 */
function grantAdminPowers() {
  if (!accounts.isAdmin()) return false;
  const skins = wardrobe.grantAll();
  const nodes = progression.grantAll?.() || 0;
  if (skins || nodes) {
    refreshSpellbook();
    hud.setNameSources?.(nameCatalogue());
    hud.toast(
      `Owner grant · ${skins} cosmetic${skins === 1 ? '' : 's'}, ${nodes} spell${nodes === 1 ? '' : 's'}`,
      'info',
      2800,
    );
    chat?.add({
      kind: 'command',
      text: `Owner grant applied — ${skins} cosmetics and ${nodes} spells unlocked.`,
    });
  }
  return true;
}

/*
 * Chat.
 *
 * Commands are handled locally *and* sent to the room. A LAN game is often played
 * with nobody else connected, and a /ban that silently does nothing because the
 * server is not running would be indistinguishable from a broken command. The
 * server is still the authority for kicks and bans; the local path exists so the
 * owner can see their input was understood.
 */
chat = createChat({
  onSend: (text) => {
    const parsed = parseChatLine(text);
    const admin = accounts.isAdmin();

    /*
     * Only ordinary chat echoes with a name on it.
     *
     * Echoing a command as speech printed "/help" as though it had been said out
     * loud, which then read as a chat message nobody answered. A command gets no
     * echo — its effect (the help list, the ban notice) is the acknowledgement.
     */
    if (parsed.kind === 'chat') {
      chat.add({ kind: 'chat', from: accounts.active?.name || 'You', text, mine: true });
    }

    if (parsed.kind === 'help') {
      const lines = admin
        ? ADMIN_POWERS
        : [{ command: '(no commands)', blurb: 'Only the arena owner can run commands.' }];
      for (const p of lines) chat.add({ kind: 'command', text: `${p.command} — ${p.blurb}` });
      return true;
    }
    if (parsed.kind === 'who') {
      const others = net.remotes?.() || [];
      chat.add({
        kind: 'system',
        text: others.length
          ? `Here: ${(accounts.active?.name || 'you')}, ${others.map((r) => r.name).join(', ')}`
          : 'You are alone in this room.',
      });
      return true;
    }
    if (parsed.kind === 'error') {
      chat.add({ kind: 'system', text: parsed.error });
      return true;
    }
    if (parsed.kind === 'ban' || parsed.kind === 'kick' || parsed.kind === 'unban' || parsed.kind === 'bans') {
      if (!admin) {
        chat.add({ kind: 'system', text: 'Only the arena owner can use commands.' });
        return true;
      }
      if (parsed.name && parsed.name.toLowerCase() === (accounts.active?.name || '').toLowerCase()) {
        chat.add({ kind: 'system', text: 'You cannot remove yourself.' });
        return true;
      }
      // Forward to the server, which is the only thing that can actually act.
      const sent = net.sendChat?.(text);
      if (!sent) {
        chat.add({
          kind: 'system',
          text: 'Not in the arena — enter it from the Multiplayer panel to address other mages.',
        });
      }
      return true;
    }

    // Ordinary chat. Without a room there is nobody to hear it, and saying so
    // once is enough — the previous version also printed the line itself, so a
    // lone player saw their message followed by a complaint about it.
    if (!net.sendChat?.(text)) {
      chat.add({ kind: 'system', text: 'No room is open — nobody is listening.' });
    }
    return true;
  },
});

const magicCircle = createMagicCircle(camera);
/*
 * Every burst makes the world flare with it.
 *
 * The circle's burst is the game's single "a spell was released" signal —
 * cast, heal, volley, zone grant and the tree abilities all pass through it
 * — so wrapping it here keeps the bloom flare and the glyph flare on exactly
 * the same beat at every release point, without touching any of them. An
 * ultimate pushes harder than a spark; the pulse decays on its own.
 */
const circleBurst = magicCircle.burst.bind(magicCircle);
magicCircle.burst = (power = 1) => {
  circleBurst(power);
  postfx.pulse(power);
};
/*
 * The ritual layer: circles on the floor around the caster while a big spell
 * builds, and more of them opening out where it lands. Its own module because a
 * cast can end four different ways and every one of those paths has to put the
 * circles away.
 */
const rituals = createRituals(scene);
const shield = createShield(camera);
const wand = createWand(camera);

// The player's own body. In first person it is hidden from the camera, but it
// still casts a shadow and it is what the wand-hand belongs to.
const character = buildCharacter();
// The camera sits inside the character's head, so the body is shown but the head
// is not — the standard first-person trick. Looking down shows your own robe,
// shoulders and boots; the body casts a shadow that grounds you in the world.
character.setHeadVisible(false);
character.group.traverse((obj) => {
  if (obj.isMesh) obj.castShadow = true;
});
scene.add(character.group);

// A soft light that follows the magic circle and lights the ground around it.
const circleLight = new THREE.PointLight(0xd8c8ff, 0, 26, 1.2);
scene.add(circleLight);

// ---------------------------------------------------------------------------
// Game state
// ---------------------------------------------------------------------------

const state = {
  started: false,
  // 'arena' or 'training'. Only affects feedback, never the rules.
  mode: 'arena',
  // The analysis of the last thing fired, so a delayed projectile hit can still
  // be attributed to the chant that armed it.
  lastFiredAnalysis: null,
  paused: false,
  // Seconds of mana lockout remaining. Owned by `mana.js`, ticked in the loop.
  mana: { lockout: 0 },
  chanting: false, // Shift held
  composing: true, // composer overlays unlocked
  heldSpell: null, // analysis recalled from the belt, ready to fire
  lastSubmittedText: '',
  shiftDown: false,
  castCooldown: 0,
  /**
   * The wind-up of a spell currently being cast, or null.
   *
   * `{ total, elapsed, pending, payload }` — `pending` is what the spell will
   * be when it lands. The spell is not fired until `elapsed` reaches `total`, so
   * a cast can be interrupted and never happen at all, which is the entire
   * reason to have one.
   */
  cast: null,
  time: 0,
  // Guard: held with F, halves incoming damage while it is raised.
  shieldHeld: false,
  // Heal: a regeneration effect that pays out over time rather than at once.
  regen: null,
  // Basic spells own their own cooldowns so each has its own rhythm.
  basicCooldowns: {},
  // ---- multiplayer. All false/null in single player, which is what keeps the
  // arena code inert rather than merely quiet.
  arenaActive: false,
  soloPractice: false,
  arenaDead: false,
  // When this session arrived in the shared arena. null in single player;
  // shown as "time in the arena" on the scoreboard while a fight is live.
  arenaSince: null,
  lastCastAt: -99,
  lastCastDamage: 18,
  lastCastElement: 'arcane',
  abilityCooldowns: {},
}

/*
 * One live lockout record, shared by the cast path and the render loop.
 *
 * Declared immediately after `state` rather than beside the magic circle: the
 * cast functions are defined further up the file and reference this, and an
 * alias created above `state` is in its temporal dead zone at module load.
 */
const manaState = state.mana;

// ---------------------------------------------------------------------------
// Spell casting
// ---------------------------------------------------------------------------

const FIRE_COOLDOWN = 0.42;

/**
 * The strain lands: a spell in the 100–130 mana band has been cast, and the
 * caster is overused for ten seconds — 0.7× speed, 0.5× vision, 1.2× damage
 * taken (the server applies that one), 0.5× mana regen. The effect carries
 * the numbers; this is just the hand-off into the status bag, which is what
 * makes the HUD chip, the fog and the regen rate all follow one another.
 */
function applyManaDepletion() {
  playerStatus.applyManaDepletion({ source: 'mana' });
  hud.toast('Mana depleted — your magic leaves you exposed', 'warn', 2200, 'mana-depletion');
}

function spendManaForCast(amount) {
  const spent = hud.vitals.spendMana(amount);
  if (!spent || !spent.allowed) return false;
  if (spent.exhausted) applyManaDepletion();
  return spent;
}

function refuseIfCastLocked() {
  const online = net.getState();
  if (online.room) {
    const me = online.members.find((m) => m.id === online.you);
    if (!me?.participating || !me.alive || !['prep', 'live'].includes(online.round?.phase)) {
      hud.toast('Wait for the next round.', 'warn', 900, 'round-locked');
      return true;
    }
  }
  if (playerStatus.canCast()) return false;
  hud.toast(`Unable to cast · ${playerStatus.castLockRemaining().toFixed(1)}s`, 'warn', 900, 'cast-locked');
  audio.deny();
  return true;
}

/**
 * The speed at which moving breaks a cast, in metres per second.
 *
 * Normal walking is safe; unusually fast movement from effects can interrupt.
 */
const CAST_BREAK_SPEED = 7.5;

function showPreview(analysis) {
  /*
   * A real ability carries its tier, which the caster's own sigil uses to decide
   * how many rings to open. A free-form chant has no tier and keeps the single
   * calm disc.
   */
  const spell = analysis?.spellbookSpell;
  magicCircle.setAnalysis(spell ? { ...analysis, tier: spell.tier } : analysis);
  /*
   * The word glows. The moment "consecutive" is in the chant being typed, a
   * golden halo burns around the main circle — the storm is announced while it
   * is still being written, not only when the sigils snap open at the release.
   * Deleting the word lets the halo breathe out again.
   */
  magicCircle.setConsecutiveGlow?.(wantsConsecutive((analysis?.words || []).join(' ')));
  // The wand's crystal takes the colour of whatever is being channelled.
  wand.setElement(analysis && analysis.wordCount ? analysis.elementInfo : null);
}

function currentAnalysis() {
  return analyzeChant(hud.el.chantInput.value);
}

// ---------------------------------------------------------------------------
// Spell belt
// ---------------------------------------------------------------------------

/** Redraw the three cards, marking whichever one is currently in hand. */
function refreshBelt() {
  hud.renderBelt(slots.all(), activeSlot);
}

/**
 * File a freshly bound chant into the belt.
 *
 * Called from submitChant, so every chant that resolves into a real spell is
 * kept — whether the player then fires it, lets go of Shift, or pauses. A
 * chant that was refused (no element) never reaches here.
 */
function fileSpell(analysis, text) {
  const res = slots.store(analysis, text);
  if (!res.ok) return res;

  // Clear the active marker: the thing in hand is now a card, not a slot.
  activeSlot = -1;
  refreshBelt();

  // Flash the card that just landed. The store's index is authoritative; if an
  // old card was evicted, that slot is the one to animate.
  const node = hud.el.belt && hud.el.belt.querySelector(`.slot[data-slot="${res.index}"]`);
  if (node) {
    node.classList.remove('is-new');
    void node.offsetWidth;
    node.classList.add('is-new');
    setTimeout(() => node.classList.remove('is-new'), 600);
  }

  const card = res.card;
  hud.toast(
    res.replaced
      ? `${card.title} → slot ${res.index + 1} (replaced the oldest)`
      : `${card.title} → slot ${res.index + 1}`,
    card.element,
    1500,
  );

  return res;
}

/**
 * Raise a stored spell back into the hand.
 *
 * The card is rebuilt into a full analysis from its own words, so passives,
 * mana and damage are all resolved fresh at fire time — recalling a card is
 * indistinguishable from re-typing it, except for the five seconds saved.
 */
function recallSlot(index) {
  const card = slots.get(index);
  if (!card) {
    // A quiet nudge, not a warning: pressing a bound key on an empty slot is an
    // ordinary thing to do and should not read as an error.
    audio.deny();
    hud.toast(`Slot ${index + 1} is empty — chant to fill it`, 'info', 1100);
    return;
  }

  // Older generic cantrip cards must not become castable after the removal.
  if (isGenericCantrip(card)) {
    slots.take(index);
    refreshBelt();
    hud.toast('Generic elemental cantrips have been removed', 'info', 1800);
    return;
  }

  /*
   * A healing card resolves on recall rather than being held: there is nothing
   * to aim at, and making the player click for it is a formality.
   */
  if (card.basicId) {
    const spell = BASIC_SPELLS.find((sp) => sp.id === card.basicId);
    if (spell && spell.kind === 'regen') {
      if (castBasic(spell, { chantText: card.text, strength: namedStrength(card.powerText || card.text, { misspelled: card.misspelled, bareIsFull: card.bareTaxWaived }) })) {
        activeSlot = index;
        slots.take(index);
        activeSlot = -1;
        refreshBelt();
        hud.toast(`${spell.name} — regeneration begun`, spell.element, 1500);
      }
      return;
    }
  }

  /*
   * Rebuild through the one function that knows every card kind. Recalling used
   * to re-derive this inline and silently lost the ability tag, which turned a
   * bound cone back into a generic bolt the moment it was picked up.
   */
  let analysis = cardAnalysis(card);

  // Fall back to the stored numbers if the words no longer parse (a data edit
  // between sessions), so a card is never dead weight.
  if (!analysis.wordCount || analysis.element === 'arcane') {
    analysis.title = card.title;
    analysis.element = card.element;
    analysis.elementInfo = ELEMENT_INFO[card.element] || ELEMENT_INFO.arcane;
    analysis.power = card.power;
    analysis.damage = card.damage;
    analysis.tier = card.tier;
    analysis.wordCount = card.wordCount || 1;
    analysis.rhymePairs = card.rhymePairs || 0;
  }

  state.heldSpell = analysis;
  state.lastSubmittedText = card.text;
  activeSlot = index;

  hud.setHeldSpell(analysis);
  endChant();
  showPreview(analysis);
  refreshBelt();
  audio.hold(analysis.element);
  hud.toast(`Slot ${index + 1} · ${card.title}`, card.element, 1200);
}

/**
 * Dress an unlocked ability as an `analysis`, the shape the rest of the game
 * speaks.
 *
 * The ability's own numbers are the floor: its damage, mana, cooldown and shape
 * come from the tree. The chant's words then scale the damage exactly as they
 * scale a basic spell — bare name half, one line whole — so unlocking an ability
 * changes *what* you cast without exempting you from the rule about *how*.
 */

/**
 * Turn a typed chant into a stored spell.
 *
 * This is the whole of the "store first" rule: submitting files the spell onto
 * the belt and does nothing else. It does not fire, and it does not resolve a
 * self-buff — a heal you chanted but never fired has not healed you. Firing is a
 * separate act, either by clicking with the card in hand or pressing its slot.
 *
 * Returns the card, or null if the words did not make a spell.
 */
/**
 * Advance a cast that is building.
 *
 * Runs before cooldowns so a spell that finishes this frame is not charged twice.
 * There are three endings and all three are deliberate:
 *
 *   - it completes, and the spell is fired with the arguments captured when it
 *     started (aim included, so a cast that lands is a cast the player committed
 *     to, not one that picked its target after you flinched);
 *   - it is interrupted by unusually fast movement, and the spell is lost;
 *   - it is interrupted by a hit, and the spell is lost.
 *
 * Losing a cast has to be *visible*, or a player reads it as a bug. Every break
 * says so in the HUD and drops the circle back to rest.
 */
/*
 * The consecutive volley.
 *
 * The word "consecutive" opens two sigils on screen — but not here: they
 * snapped in beside the hero circle the moment the word was spoken (see
 * `magicCircle.openVolley` in `beginCast`), wearing the main circle's own base
 * colour, and stood at the caster's sides through the whole wind-up. This call
 * starts the stream: the sigils live for the window, and every shot leaves
 * *through* one of them — origin at the sigil, direction parallel to the
 * aim ray — so the bolts leave straight from both sides at reduced power,
 * one after another for the whole 3.5-second window. The main cast has already gone by the time this runs; what it leaves behind is
 * the storm.
 *
 * @param {object} opts everything a shot needs, resolved at cast time
 */
function launchConsecutiveVolley({
  element,
  elements = null,
  delivery = null,
  power,
  damage,
  title,
  spellId = null,
  analysis = null,
  speed,
  abilitySpell = null,
  shots,
}) {
  /*
   * The stream starts: the sigils that have been standing at the caster's
   * sides since the word was spoken now live for the window and fold away on
   * their own when it is up.
   */
  magicCircle.volleyWindow(CONSECUTIVE_WINDOW + 1.1);
  const damageParts = consecutiveDamage(damage, shots.length);

  const volleyRound = arenaRoundKey;
  for (const [index, shot] of shots.entries()) {
    setTimeout(() => {
      // A mage who died, paused, left, or crossed a round boundary stops firing.
      if (!state.started || state.paused || volleyRound !== arenaRoundKey) return;
      /*
       * Out of the sigil, at the middle of the screen.
       *
       * The bolt's origin is the sigil's own place in front of the camera, and
       * its direction is parallel to the camera aim, pitch included. A lock
       * can curve the shot afterward, but nothing pre-aims it at the target.
       */
      const origin = magicCircle.volleyMuzzle(shot.side);
      const forward = camera.getWorldDirection(new THREE.Vector3());
      const dir = forward.normalize();
      magicCircle.volleyKick(shot.side);
      const echoDamage = damageParts.echoes[index];
      const homing = !abilitySpell || ['bolt', 'slash', 'spear'].includes(abilitySpell.delivery) ? homingFor(dir, origin) : null;
      if (abilitySpell) {
        spells.strike({
          element, elements, delivery: abilitySpell.delivery, damage: echoDamage,
          origin, direction: dir, radius: abilitySpell.radius,
          radiusScale: naturalBonuses().manaControlScale,
          range: abilitySpell.range, title: abilitySpell.name, spellId: abilitySpell.id,
          archetype: abilitySpell.archetype, life: abilitySpell.effectLife, duration: abilitySpell.duration,
          tier: abilitySpell.tier, circle: abilitySpell.circle, analysis, homing,
          ownerId: net.getState().you || null, speed: speed || 34,
        });
      } else {
        spells.cast({
          element, elements, delivery, power: power * CONSECUTIVE_POWER,
          damage: echoDamage, origin, direction: dir, speed, homing,
          title: `${title} · echo`, spellId, analysis,
          ownerId: net.getState().you || null,
        });
      }
      net.sendCast({ element, title, kind: abilitySpell?.delivery || 'bolt',
        power: abilitySpell ? 1 : power * CONSECUTIVE_POWER, damage: echoDamage, spellId, origin, direction: dir, homing, speed,
        range: abilitySpell ? projectileRange(abilitySpell.delivery, abilitySpell.range) : null,
        abilityBolt: abilitySpell?.delivery === 'bolt' });
      magicCircle.burst(0.3);
      audio.cast(element, 0.55);
      wand.kick(0.3, abilitySpell?.delivery || 'bolt', element);
      player.shakeCamera(0.05);
    }, shot.delay * 1000);
  }

  hud.toast(
    `Consecutive · main 90% · ${shots.length} echoes at 40% of normal damage`,
    element,
    2200,
  );
}

function stepCast(dt) {
  const c = state.cast;
  if (!c) return;
  c.elapsed += dt;

  const k = c.total > 0 ? Math.min(1, c.elapsed / c.total) : 1;
  const pose = castPose(k);

  // The circle is the cast: aperture closing, glow rising, spin accelerating.
  if (magicCircle.setCastPose) magicCircle.setCastPose(pose);

  /*
   * And the floor is the ritual.
   *
   * Only the major casts get one — `begin` decides using the same tier rule the
   * cast time does — so a Fireball still leaves nothing on the ground while a
   * Sunfall draws four circles that close in on the caster as it builds.
   */
  const feet = player.position || player.getPosition?.();
  if (feet) rituals.step(dt, k, feet);

  /*
   * Normal walking does not break a cast, but unusually fast movement from
   * effects still can. Measure horizontal velocity rather than vertical jumps.
   */
  const speed = Math.hypot(player.velocity.x, player.velocity.z);
  if (movementBreaksCast(speed, CAST_BREAK_SPEED)) {
    breakCast('Broken — you moved too fast');
    return;
  }
  if (c.hitCheck && c.hitCheck()) {
    breakCast('Interrupted');
    return;
  }

  hud.setCastProgress?.(k, castStage(k), c.pending?.title || '');

  if (k >= 1) {
    const payload = c.payload;
    state.cast = null;
    magicCircle.setCastPose?.(null);
    hud.setCastProgress?.(null);
    magicCircle.burst(0.7 + Math.min(1, c.total) * 0.5);
    /*
     * The ritual flares where it stood and the echo opens where the spell is
     * aimed. `pending` carries the aim point captured when the cast *began*, so
     * the circles land where the player committed rather than where they happen
     * to be looking at the moment it fires.
     */
    rituals.release({
      tier: c.pending?.tier,
      color: c.rituals?.color ?? 0xffffff,
      accent: c.rituals?.accent ?? 0xd8c8ff,
      caster: feet ? { ...feet, facing: c.rituals?.facing || null } : null,
      at: c.rituals?.at || [],
      radius: c.rituals?.radius || 2.2,
    });
    payload();
  }
}

/** Stop a cast without firing it, and say why. */
function breakCast(reason) {
  const c = state.cast;
  state.cast = null;
  if (!c) return;
  magicCircle.setCastPose?.(null);
  // A broken ritual is dropped, not flared: a break must not look like a win.
  rituals.abort();
  // The consecutive sigils were a promise; a broken cast withdraws them.
  magicCircle.closeVolley();
  hud.setCastProgress?.(null);
  audio.deny();
  hud.toast(reason, 'warn', 1400);
  /*
   * A short cooldown after a break, so an interrupted cast cannot be spammed in
   * the same instant. It is shorter than the cast itself was: the punishment is
   * losing the spell, not a second tax on top of it.
   */
  state.castCooldown = Math.min(0.35, c.total * 0.3);
}

/**
 * Begin a cast, or run the payload immediately when it does not need one.
 *
 * Everything that used to be a straight `spell.fire()` goes through here, so
 * there is one place that knows how long a spell takes and one place that can
 * interrupt it.
 *
 * @param {object} analysis the spell being cast, for its tier
 * @param {() => void} payload what to do when the wind-up completes
 * @param {{ consecutive?: boolean }} [opts] the chant said "consecutive" —
 *   opens the two volley circles beside the anchor at once, with the wind-up
 */
function beginCast(analysis, payload, { consecutive = false } = {}) {
  const total = castTimeFor(analysis);
  /*
   * Basics are thrown, not cast.
   *
   * At 0.18s a wind-up is shorter than a frame of human reaction and only adds
   * lag to the thing a player does most. Everything above a basic gets a real
   * cast, and the threshold is `basic` rather than a number so the two systems
   * cannot disagree about which spells are cheap.
   */
  if (analysis && String(analysis.tier || '').toLowerCase() === 'basic' && !analysis.ability) {
    payload();
    return;
  }
  if (state.cast) return;

  /*
   * Where the spell is aimed, captured now.
   *
   * The ritual echo is drawn on the ground where the spell lands, and it has to
   * be decided here rather than at release: a caster who turns their head while
   * a two-second wind-up plays should not be able to re-aim the circles. The
   * same rule the projectile follows — you commit, then it goes.
   */
  const element = analysis?.element || analysis?.elementInfo?.id || 'arcane';
  const palette = ELEMENT_INFO[element] || ELEMENT_INFO.arcane;
  const feet = player.position || null;
  const vision = camera.getWorldDirection?.(new THREE.Vector3()) || null;
  /*
   * The echo lands where the spell is going, not at its maximum reach.
   *
   * A bolt's nominal range is 30-odd metres; drawing its circles out there puts
   * them over the horizon, where the player never sees them. This aims at a
   * comfortable reading distance in the direction actually being faced — close
   * enough to be in frame, far enough to be in front of the caster rather than
   * around their boots.
   */
  const aimPoint = vision && feet
    ? {
        x: feet.x + vision.x * 7,
        z: feet.z + vision.z * 7,
      }
    : null;

  state.cast = {
    total,
    elapsed: 0,
    pending: analysis,
    payload,
    /*
     * Everything the ritual needs, resolved once. Doing it here rather than in
     * `stepCast` keeps the per-frame work to a position copy.
     */
    rituals: {
      // `ELEMENT_INFO` carries its palette as numbers, which is what the
      // materials want; no conversion is needed and none is done.
      color: typeof palette.color === 'number' ? palette.color : 0xffffff,
      accent: typeof palette.accent === 'number' ? palette.accent : 0xffffff,
      at: aimPoint ? [aimPoint] : [],
      // Unit vector the caster is facing, used to place the anchor circle
      // behind them rather than under the camera.
      facing: vision ? { x: vision.x, z: vision.z } : null,
      /*
       * The echo's own radius, and it is *not* the spell's area of effect.
       *
       * Deriving it from `analysis.radius` made an ultimate draw ten-metre
       * circles, which is a courtyard rather than a ritual — the ground glyph
       * should read as a diagram drawn under the spell, not as the spell's
       * damage footprint. A fixed small size per tier keeps it legible from
       * standing height and stops the biggest spells from papering the floor.
       */
      radius: Math.min(3.4, 1.9 + (analysis?.power || 1) * 0.35),
    },
    /*
     * Damage interrupts, but only damage that lands *after* the cast began —
     * otherwise a hit taken during the previous cast would cancel this one on
     * its first frame, which reads as a spell that simply refuses to work.
     */
    hitCheck: null,
  };

  /*
   * The major casts open their ritual now, at zero, so the circles are already
   * being drawn when the first frame of the wind-up is painted. `begin` returns
   * false below master and nothing is created.
   */
  rituals.begin({
    tier: analysis?.tier,
    color: state.cast.rituals.color,
    accent: state.cast.rituals.accent,
    position: feet,
    reach: 1.55 + Math.min(1.2, (analysis?.power || 1) * 0.25),
  });

  /*
   * The word "consecutive" was part of this chant: two sigils snap open on
   * screen *now*, right beside the hero circle, in its own base colour, and
   * stay there through the whole wind-up. The payload starts their stream when
   * the spell fires; a broken cast, a death or a menu withdraws them.
   */
  if (consecutive) {
    magicCircle.openVolley();
  }

  hud.setCastProgress?.(0, 'gathering', analysis?.title || 'Spell');
  audio.hold(analysis?.element || 'arcane');
}

/**
 * Pay out a Mana Zone's grant.
 *
 * The spec says the zone *grants* an advanced-or-lower spell of its elements
 * every five seconds, and the chosen reading is both halves at once: the card is
 * filed on the belt so it is still yours to use later, and the spell is also
 * fired immediately at whatever is nearest inside the zone. A grant that only
 * appeared on the belt would be a reward you had to stop and look at while
 * something was hitting you; one that only auto-cast would be a spell you never
 * chose. Doing both is what makes standing in the zone feel like power rather
 * than like a timer.
 *
 * The cast is free — no mana, no cooldown — because it is the zone paying, not
 * the mage. It is aimed at the nearest living target inside the zone, and if
 * there is nothing to aim at it is only filed.
 */
function payZoneGrant(spell) {
  if (!spell) return;
  const info = ELEMENT_INFO[spell.schools?.[0]] || ELEMENT_INFO[spell.element] || ELEMENT_INFO.arcane;
  hud.toast(`MANA ZONE grants ${spell.name}`, 'good', 2000);
  hud.flashScreen(info.css || '#cfd8ff');

  // File the card first, so the player keeps it even if there is nothing to hit.
  const analysis = abilityAnalysis(spell, spell.name);
  fileSpell(analysis, `mana zone · ${spell.name}`);
  refreshBelt();

  // Then spend it on the nearest enemy the zone is actually covering.
  const zone = spells.zones[0];
  const origin = zone ? zone.centre : player.position;
  let best = null;
  for (const target of dummies.list) {
    if (!target || target.alive === false) continue;
    const d = Math.hypot(target.position.x - origin.x, target.position.z - origin.z);
    if (zone && d > zone.shape.radius) continue;
    const dist = target.position.distanceTo(player.position);
    if (!best || dist < best.dist) best = { target, dist };
  }
  if (!best) return;
  const dir = best.target.position.clone()
    .add(new THREE.Vector3(0, 0.9, 0))
    .sub(player.position.clone().add(new THREE.Vector3(0, 1.4, 0)))
    .normalize();
  spells.cast({
    element: spell.element,
    elements: spell.schools,
    delivery: spell.delivery === 'self' ? 'bolt' : spell.delivery,
    power: 1.4,
    damage: spell.damage,
    origin: player.position.clone().add(new THREE.Vector3(0, 1.4, 0)),
    direction: dir,
    speed: spell.speed || 30,
    title: spell.name,
    analysis: { substance: spell.substance, delivery: spell.delivery },
    spellId: spell.id,
    ownerId: net.getState().you || null,
  });
  discovery.record({ id: spell.id, name: spell.name, element: spell.element });
}

/**
 * Is the mage standing in a Mana Zone?
 *
 * Asked once per chant entry point rather than per word, and asked of the spell
 * system because that is the only thing that knows where the zones are. It reads
 * the *player's own* position, so a zone the mage has walked out of stops paying
 * immediately — which is the whole promise of a zone.
 */
function inManaZone() {
  const fx = spells.zoneAt?.(player.position);
  return !!(fx && fx.inside && MANA_ZONE.bareNameIsFull);
}

function submitChant(text) {
  const raw = String(text || '');
  /*
   * A named basic spell is captured with its chant-strength receipt, so the
   * words that named it decide how hard it hits: bare "fireball" is half a
   * spell, the same name inside a line is a whole one.
   */
  const basicMatch = basicMatchForChant(raw);
  const named = basicMatch?.spell;
  /*
   * A bound ability can also be summoned by name. The five basics are checked
   * first because they exist before any point is spent; then the spellbook,
   * which is every node the player has actually unlocked.
   */
  const ability = named ? null : namedSpellIn(raw, spellbook);
  /*
   * A self-buff is resolved before anything else, and returns immediately.
   *
   * These have no bolt and no card: "tailwind" is an instruction to the caster.
   * Letting them fall through to the normal paths meant they were rejected for
   * naming no element (the word *is* the element's spell) or, worse, silently
   * matched a tree node that happened to share the word — typing "ward" filed
   * Light Flicker instead. There is nothing to store, so this is the whole cast.
   */
  /*
   * A named passive is answered, not ignored.
   *
   * Passives are stat nodes with no cast payload, so they are filtered out of
   * the castable list before matching. That left a player who chanted one — and
   * "Dawnfire" is exactly the case that was reported — with a spell that
   * "never appeared nor worked": the name was real and held, but every path
   * that could have answered it had already discarded it. Saying what it is
   * turns a silent nothing into an answer.
   */
  if (!named && !ability) {
    const passive = passiveNamedIn(raw, progression);
    if (passive) {
      /*
       * A named passive is *cast*, not refused.
       *
       * These are real nodes in the tree with real names, and chanting one used
       * to get a shrug and a sentence explaining that it was always on. That is
       * technically correct and completely unsatisfying — the player named a
       * spell and nothing happened. Now it channels: for eight seconds the
       * passive's own multipliers apply harder, then it settles back to being
       * permanently on. The node is not redefined; it is temporarily *louder*.
       */
      const buff = channelBuffFor(passive.node);
      if (buff) {
        const surcharge = chantManaSurcharge(raw);
        if (surcharge && (refuseIfCastLocked() || !spendManaForCast(surcharge))) return null;
        playerBuffs.applyDynamic?.(weakenBuff(buff, passive.misspelled));
        discovery.record({ id: passive.node.id, name: passive.node.name, element: buff.school });
        hud.toast(`${buff.name} · channelled ×8s`, buff.school, 2400);
        audio.cast(buff.school, 0.75);
        hud.flashScreen(ELEMENT_INFO[buff.school]?.css || '#cfd8ff');
        magicCircle.burst(0.65);
        wand.kick(0.5, 'self', buff.school);
        beginCast({ tier: 'advanced', title: buff.name, element: buff.school }, () => {
          hud.toast(`${buff.name} · the passive is awake`, buff.school, 1200);
        });
        document.exitPointerLock?.();
        endChant();
        return { passive: passive.node.id, title: passive.node.name, channelled: true };
      }
      hud.toast(
        `${passive.node.name} is a passive — it is always on, not a spell you cast.`,
        'info',
        3000,
      );
      chat?.add({
        kind: 'system',
        text: `${passive.node.name} — ${passive.node.combat || passive.node.desc || 'a passive node.'}`,
      });
      audio.deny?.();
      hud.resetChant?.();
      document.exitPointerLock?.();
      return { passive: passive.node.id, title: passive.node.name };
    }
  }

  const buffMatch = !named && !ability ? namedSpellIn(raw, buffNameCatalogue()) : null;
  const selfBuff = buffMatch ? [buffMatch.spell.selfBuff] : buffsFor({ title: raw.trim(), element: null });
  if (selfBuff.length && !named && !ability) {
    const first = BUFFS[selfBuff[0]];
    const surcharge = chantManaSurcharge(raw);
    if (surcharge && (refuseIfCastLocked() || !spendManaForCast(surcharge))) return null;
    if (buffMatch?.misspelled) playerBuffs.applyDynamic(weakenBuff(first, true));
    else playerBuffs.apply(selfBuff[0]);
    discovery.record({ id: `buff-${first.id}`, name: first.name, element: first.school });
    hud.toast(`${first.name} · ${first.blurb}`, first.school, 2200);
    audio.cast(first.school, 0.6);
    hud.flashScreen(ELEMENT_INFO[first.school]?.css || '#fff');
    magicCircle.burst(0.6);
    wand.kick(0.5, 'self', first.school);
    document.exitPointerLock?.();
    endChant();
    return { selfBuff: selfBuff[0], title: first.name };
  }

  /*
   * The Ancient.
   *
   * Mana Zone is not cast so much as shaped: the chant supplies its elements and
   * nothing else, so it is resolved before the normal "is the verse enough for
   * this spell" check — that check asks the spell to name its own schools, and
   * the Ancient has none until this chant gives it some.
   */
  if (ability && ability.spell?.node?.ancient) {
    const shaped = analyzeChant(ability.powerText);
    const verdict = judgeZoneChant({
      keywordCount: shaped.keywordCount,
      lineCount: shaped.lineCount,
      elementScores: shaped.elementScores,
    });
    if (!verdict.ok) {
      /*
       * A refused chant has to *end*, not merely fail.
       *
       * This branch used to toast the reason and return null, leaving the
       * composer open with `state.chanting` still true — so the player was stuck
       * in the typing state with the movement keys swallowed, and releasing
       * Shift appeared to do nothing because Shift had already been logically
       * released when the composer opened. The reported bug was exactly this,
       * reached by chanting at Mana Zone without the five keywords it wants:
       * the refusal was correct, the state it left behind was not.
       *
       * Every other way a chant can fail closes the composer. This one now does
       * too, and keeps the words in the box so the player can fix them.
       */
      hud.toast(verdict.reason, 'warn', 3600);
      audio.deny();
      endChant({ keepWords: true });
      return null;
    }
    const surcharge = chantManaSurcharge(raw);
    if (surcharge && refuseIfCastLocked()) return null;
    const zone = spells.raiseZone({
      elements: verdict.elements,
      position: player.position,
      rank: ability.spell.rank,
      /*
       * The pool the zone may hand out: every spell the mage actually knows.
       * Filtering it down to the zone's own elements and to advanced-or-lower is
       * `dueGrants`'s job, not this one's — a zone should not be able to hand out
       * a spell that was never learned, and this list is the boundary of what it
       * can reach.
       */
      pool: spellbook,
      powerScale: ability.misspelled ? MISSPELLED_POWER : 1,
    });
    if (!zone) {
      hud.toast('The zone would not take shape', 'warn');
      audio.deny();
      endChant({ keepWords: true });
      return null;
    }
    if (surcharge) spendManaForCast(surcharge);
    discovery.record({ id: ability.spell.id, name: 'Mana Zone', element: verdict.elements[0] });
    const names = verdict.elements.map((el) => ELEMENT_INFO[el]?.name || el).join(' + ');
    const css = ELEMENT_INFO[verdict.elements[0]]?.css || '#cfd8ff';
    hud.toast(`MANA ZONE · ${names} · ${zone.shape.radius.toFixed(0)}m for ${Math.round(zone.maxLife)}s`, 'good', 3000);
    hud.flashScreen(css);
    audio.cast(verdict.elements[0], 0.8);
    magicCircle.burst(0.9);
    wand.kick(0.9, 'zone', verdict.elements[0]);
    document.exitPointerLock?.();
    endChant();
    return { zone: true, title: 'Mana Zone', elements: verdict.elements };
  }

  /*
   * The verse has to be enough for the spell it is reaching for.
   *
   * Advanced and master spells want a line; ultimates want two. A fusion or a
   * great work also wants each of its schools actually named, or the whole idea
   * of combining elements collapses into saying one element's word repeatedly.
   * The rule and the sentence explaining it come from the same place, so the
   * refusal can never describe a rule that is not the one being enforced.
   */
  if (ability) {
    const chantAnalysis = analyzeChant(ability.powerText);
    const verdict = checkChant(ability.spell, {
      lineCount: countLines(raw),
      elementScores: chantAnalysis.elementScores || {},
    });
    if (!verdict.ok) {
      /*
       * A refusal ends the chant, it does not merely fail it.
       *
       * This returned `null` with the composer still open, so a chant that named
       * a real spell but did not say enough for it left the player holding a
       * textarea that swallowed every movement key. The words are kept — this is
       * a "say more", not a "say something else" — and the toast says what was
       * missing.
       */
      hud.toast(verdict.reason, 'warn', 3200);
      audio.deny();
      endChant({ keepWords: true });
      return null;
    }
  }

  const analysis = named
    ? basicAnalysis(named, {
        damageMultiplier: progression.passives().damage,
        strength: namedStrength(basicMatch.powerText, { misspelled: basicMatch.misspelled, bareIsFull: inManaZone() }),
      })
    : ability
      ? abilityAnalysis(ability.spell, ability.powerText, { misspelled: ability.misspelled })
      : analyzeChant(raw, { bareIsFull: inManaZone() });

  analysis.misspelled = Boolean(basicMatch?.misspelled || ability?.misspelled);
  analysis.powerText = basicMatch?.powerText || ability?.powerText || raw;

  if (isGenericCantrip(analysis) || (!named && !ability && namesGenericCantrip(raw))) {
    hud.toast('Generic elemental cantrips have been removed — name a spell', 'info', 2400);
    audio.deny();
    endChant({ keepWords: true });
    return null;
  }

  if (!analysis.wordCount && !named) {
    hud.toast('Your chant is empty — speak words of power', 'warn');
    audio.deny();
    endChant();
    return null;
  }

  if (!named && (!analysis.element || analysis.element === 'arcane')) {
    hud.toast('No element found — name a force: fire, water, air or earth', 'warn', 2400);
    audio.deny();
    /*
     * Keep the words here as well: "no element found" is the single most likely
     * refusal in the game, and it is a request to add a word rather than to start
     * over. Closing the box and eating the line would make the most common
     * mistake in the game also the most annoying one.
     */
    endChant({ keepWords: true });
    return null;
  }

  state.heldSpell = analysis;
  state.lastSubmittedText = raw;

  /*
   * Self-buffs are granted by the words, not by a spell entry.
   *
   * "tailwind", "hover", "focus" and "ward" have no bolt to fire and no target
   * to hit — they are instructions to the caster, and a player who speaks one
   * expects it to take effect on them immediately rather than to appear on the
   * belt and have to be triggered again. Everything damage-shaped still goes
   * through the belt, so this does not weaken the "stored first, then fired"
   * rule; it just recognises that these spells have no "fired" state.
   */
  hud.registerCast(analysis);
  const info = analysis.elementInfo;

  /* Explain the arithmetic, because a player who typed one word deserves to know
     why the fireball was small rather than to guess at it. */
  const strength = analysis.chantStrength || (named ? namedStrength(basicMatch.powerText, { misspelled: basicMatch.misspelled, bareIsFull: inManaZone() }) : null);
  hud.toast(
    strength && strength.bare
      ? `${analysis.title} stored · short chant ×${strength.multiplier.toFixed(2)}${analysis.misspelled ? ' · misspelled −10%' : ''}`
      : strength
        ? `${analysis.title} stored · ×${strength.multiplier.toFixed(2)}${analysis.misspelled ? ' · misspelled −10%' : ''}`
        : `${analysis.title} stored`,
    analysis.element,
    1300,
  );
  hud.flashScreen(info.css);
  if (analysis.rhymePairs > 0) {
    setTimeout(() => hud.toast(`Rhyme ×${analysis.rhymePairs}`, 'good', 1200, 'rhyme'), 220);
  }

  document.exitPointerLock?.();
  audio.hold(analysis.element);
  if (analysis.rhymePairs > 0) setTimeout(() => audio.rhyme(), 120);

  /*
   * Nothing is left in the hand. Submitting files the spell and empties your
   * grip: the card on the belt is now the only way to cast it, which is what
   * "stored first, then fired" means. The circle previews the card that just
   * landed so the player can see what they made.
   */
  const filed = fileSpell(analysis, raw);
  if (filed.ok && filed.card.basicId === 'fireball') lessonAction('bind-fireball');
  refreshBelt();
  state.heldSpell = null;
  activeSlot = -1;
  hud.setHeldSpell(null);
  endChant();
  showPreview(filed.ok ? cardAnalysis(filed.card) : analyzeChant(''));

  return filed.ok ? filed.card : analysis;
}

/**
 * Rebuild a stored card into the analysis the circle previews.
 *
 * Only the presentation fields matter here — this never fires anything.
 */
function cardAnalysis(card) {
  const spell = card.basicId ? BASIC_SPELLS.find((sp) => sp.id === card.basicId) : null;
  if (spell) {
    return basicAnalysis(spell, {
      damageMultiplier: progression.passives().damage,
      strength: namedStrength(card.powerText || card.text, { misspelled: card.misspelled, bareIsFull: card.bareTaxWaived }),
    });
  }
  /*
   * A card that came from an unlocked ability is rebuilt from the spellbook, not
   * re-read as poetry: the words that named it are still on the card, and the
   * same analysis that filed it must come back or the recall would quietly turn
   * a cone into a generic bolt.
   */
  if (card.ability) {
    const bound = spellbook.find((sp) => sp.id === card.ability);
    if (bound) return abilityAnalysis(bound, card.powerText || card.text, { misspelled: card.misspelled });
  }
  return analyzeChant(card.text);
}

// ---------------------------------------------------------------------------
// Multiplayer
// ---------------------------------------------------------------------------

/**
 * Which substance to draw someone else's spell with.
 *
 * The wire carries the spell's id and title but not its substance — that is
 * derived from the name, and the name is already in the message. Re-deriving it
 * here rather than adding a field keeps the protocol smaller and, more
 * importantly, keeps one definition of "what is this spell made of".
 */
function substanceForRemote(msg) {
  try {
    return substanceOf(msg.title || '', msg.element || 'arcane', '')?.id || null;
  } catch {
    return null;
  }
}

/*
 * Hit claims no longer live here.
 *
 * Arena damage is computed in exactly one way: when a projectile
 * *physically touches* another mage's body, the spell system reports the
 * contact and `onPlayerContact` — wired at `createSpellSystem` above — files
 * the claim with the server. There is no crosshair cone, no "armed shot"
 * window, and no way to take credit for a bolt that never reached anyone.
 */

/** Enter the shared arena once; round snapshots handle subsequent resets. */
function enterArena() {
  if (!accounts.active) {
    hud.showStartScreen(true);
    if (accountNote) accountNote.textContent = 'Enter a name before joining the arena.';
    accountNameInput?.focus();
    return false;
  }
  lesson.stop();
  renderLesson();
  training.setActive(false);
  state.mode = 'arena';
  state.arenaActive = true;
  state.soloPractice = false;
  parkour.setEnabled(false);
  state.arenaDead = false;
  state.paused = false;
  state.arenaSince = state.time;
  hud.showMenu(false);
  // The lobby panel has done its job; leaving it open hides the arena.
  arenaUi?.close();
  // Start with a clear field. Membership snapshots enable local solo scenery
  // only while this is the sole connected mage, and remove it before prep.
  setOnlineScenery(true);
  // The arena server owns HP; show its actual units rather than rescaling them
  // to the practice-yard cap, so a 20-point hit removes 20 displayed health.
  arenaPracticeMaxHealth = hud.vitals.maxHealth;
  hud.vitals.setVitals({ maxHealth: ARENA_HP, health: ARENA_HP, mana: hud.vitals.maxMana });

  /*
   * Stand on this player's own spawn slot.
   *
   * The server assigns slots as players join; taking the slot out of the room
   * membership is what stops two mages being placed on the same point.
   */
  const st = net.getState();
  const slot = st.members.find((m) => m.id === st.you)?.slot ?? 0;
  const spawn = spawnPoint(slot, MAX_ARENA_PLAYERS);
  /*
   * If the arena was entered from the title screen (the usual case) the start
   * screen is still up, and the fight would happen behind it. Running the real
   * start path rather than re-implementing it here means the arena gets exactly
   * the same HUD, pointer lock and training teardown as entering by hand. This
   * has to happen *before* the spawn is applied: `startGame` puts the player
   * on the default stand, so positioning first would be silently overwritten.
   */
  if (!state.started) startGame({ mode: 'arena' });
  player.reset(new THREE.Vector3(spawn.x, 0, spawn.z), spawn.yaw);
  hud.toast('The arena · hold Tab for standings', 'info', 2200);
}

/** Leave the arena: back to the practice yard, single-player rules. */
function endArena() {
  if (!state.arenaActive) return;
  state.arenaActive = false;
  state.soloPractice = false;
  parkour.setEnabled(false);
  if (state.arenaDead) state.paused = false;
  arenaRoundKey = null;
  scoreboardHeld = false;
  state.arenaDead = false;
  state.arenaSince = null;
  setOnlineScenery(false);
  dummies.respawnAll();
  const practiceMax = arenaPracticeMaxHealth ?? hud.vitals.maxHealth;
  arenaPracticeMaxHealth = null;
  hud.vitals.setVitals({ maxHealth: practiceMax, health: practiceMax });
}

/**
 * Back to the title menu from the pause screen.
 *
 * A session is torn down the same way every other exit tears one down — the
 * arena is left through `endArena` (yard back, vitals back), the room through
 * `net.disconnect`, which is deliberate and cancels the reconnect timer, so
 * the player is not dragged back into a fight they walked out of. What is new
 * is the *screen* half: the pause menu comes down, the start screen goes back
 * up, and the body leaves `playing` mode so the HUD stops drawing over the
 * title. Pointer lock is already gone — pausing took it — but exiting again
 * is free and covers the path where the menu was reached without a lock.
 */
function returnToMenu() {
  if (!state.started) return;
  lesson.stop();
  renderLesson();
  if (state.arenaActive) endArena();
  net.disconnect();
  spells.clearConstructs();
  arenaUi?.close();
  if (hud.typing) endChant();
  // No volley sigils left burning over the menu.
  magicCircle.closeVolley();
  state.started = false;
  state.soloPractice = false;
  parkour.setEnabled(false);
  state.paused = false;
  state.arenaDead = false;
  hud.showMenu(false);
  hud.setLockHint(false);
  hud.showStartScreen(true);
  hud.setPlaying(false);
  training.setActive(false);
  document.exitPointerLock?.();
}

/**
 * Put the world into, or out of, multiplayer mode.
 *
 * Combat starts with an open field. Solo waiting-room props are managed
 * separately by syncSoloPractice and disappear as soon as another mage joins.
 *
 * @param {boolean} on
 */
function setOnlineScenery(on) {
  if (on) spells.clearConstructs();
  dummies.setEnabled?.(!on);
}

/** Toggle waiting props for local fallback or an online room with one mage. */
function syncSoloPractice(netState) {
  const solo = shouldShowSoloPractice({
    started: state.started, mode: state.mode, arenaActive: state.arenaActive, netState,
  });
  if (solo === state.soloPractice) return;
  state.soloPractice = solo;
  parkour.setEnabled(solo);
  // Offline training has its own active dummies; multiplayer fights do not.
  dummies.setEnabled(solo || (!state.arenaActive && state.mode === 'training'));
  if (solo) {
    arenaRoundKey = `solo:${performance.now()}`;
    if (state.arenaDead) state.paused = false;
    state.arenaDead = false;
    playerStatus.clear(); playerBuffs.clear(); spells.clearRound();
    state.regen = null;
    if (state.arenaActive) hud.vitals.setVitals({ health: ARENA_HP, mana: hud.vitals.maxMana });
    hud.toast('Solo practice · follow the PARKOUR arrow to the green beacon', 'info', 4500);
  }
}

const parkourGuide = document.getElementById('parkour-guide');
const parkourArrow = document.getElementById('parkour-arrow');
const parkourDistance = document.getElementById('parkour-distance');
function updateParkourGuide() {
  const visible = state.started && state.soloPractice && parkour.enabled;
  parkourGuide.hidden = !visible;
  if (!visible) return;
  const stage = parkour.currentStage;
  const next = stage >= 0 ? Math.min(stage + 1, parkour.layout.length - 1) : 0;
  const bearing = parkourBearing(player.position, player.yaw, parkour.layout[next]);
  parkourArrow.style.transform = `rotate(${bearing.angle}rad)`;
  const label = stage >= 0 ? `stage ${stage + 1}/${parkour.layout.length}` : `${Math.round(bearing.distance)} m to start`;
  const section = PARKOUR_SECTIONS[parkour.layout[next].section];
  const checkpoint = parkour.checkpoint > 0 ? ' · R: checkpoint' : '';
  parkourDistance.textContent = `${label} · ${section.name}: ${section.hint} · Space to jump${checkpoint}`;
}

/** Elimination lasts until the server starts the next round. */
function markArenaDeath() {
  if (state.arenaDead) return;
  state.arenaDead = true;
  state.paused = true;
  // A felled mage does not keep the volley's sigils burning at his side.
  magicCircle.closeVolley();
  hud.showMenu(false);
  hud.toast('Eliminated · wait for the next round', 'warn', 2600);
}

/** Render the server round state and the hold-Tab standings. */
function updateArenaHud() {
  const st = net.getState();
  const strip = document.getElementById('arena-hud');
  const banner = document.getElementById('round-banner');
  const board = document.getElementById('arena-leaderboard');
  strip.classList.toggle('visible', Boolean(st.room));
  board.hidden = !st.room || (state.paused && !state.arenaDead) || (!scoreboardHeld && st.round?.phase !== 'finished');
  if (!st.room) { banner.hidden = true; return; }
  const round = st.round;
  const alive = st.members.filter((m) => m.participating && m.alive).length;
  document.getElementById('dh-count').textContent = `${alive}/${st.members.length}`;
  const remaining = round?.endsAt == null ? 0 : Math.max(0, Math.ceil(round.endsAt - (round.serverTime + performance.now() / 1000 - st.roundReceivedAt)));
  document.getElementById('dh-clock').textContent = round?.phase === 'prep' ? `Prep ${remaining}s` : round?.phase === 'live' ? `Round ${round.number}` : round?.phase === 'finished' ? `Next ${remaining}s` : 'Waiting';
  document.getElementById('dh-ping').textContent = st.ping != null ? `${st.ping}ms` : '';
  const myStanding = st.members.find((m) => m.id === st.you);
  const title = document.getElementById('dh-title');
  title.hidden = !myStanding?.title;
  title.textContent = myStanding?.title || '';
  banner.hidden = !round || round.phase === 'live';
  if (round?.phase === 'prep') banner.textContent = `ROUND ${round.number} · PREPARE ${remaining}`;
  else if (round?.phase === 'finished') banner.textContent = round.winner ? `${round.winner.name} · MAGUS PERFECTUS` : 'ROUND OVER · NO WINNER';
  else banner.textContent = state.soloPractice ? 'SOLO PRACTICE · GREEN GATE STARTS PARKOUR' : 'WAITING FOR ANOTHER MAGE';
  if (!board.hidden) {
    const body = document.getElementById('arena-leaderboard-body');
    const signature = JSON.stringify([round?.phase, st.members.map(({ id, name, kills, wins, alive, roundStats }) => [id, name, kills, wins, alive, roundStats])]);
    if (body.dataset.signature !== signature) {
      body.dataset.signature = signature;
      body.replaceChildren();
      const ranked = [...st.members].sort((a, b) => (b.wins || 0) - (a.wins || 0) || (b.kills || 0) - (a.kills || 0) || a.name.localeCompare(b.name));
      for (const m of ranked) {
        const row = document.createElement('tr');
        for (const value of [m.name + (m.id === st.you ? ' (you)' : ''), m.kills || 0, m.wins || 0, round?.phase === 'finished' ? (m.roundStats?.damageDealt ?? '—') : '—', round?.phase === 'finished' ? (m.roundStats?.damageTaken ?? '—') : '—']) {
          const cell = document.createElement('td'); cell.textContent = value; row.append(cell);
        }
        body.append(row);
      }
    }
    const honorBody = document.getElementById('honor-leaderboard-body');
    const boardEntries = st.leaderboard || [];
    const honorSignature = JSON.stringify(boardEntries);
    if (honorBody.dataset.signature !== honorSignature) {
      honorBody.dataset.signature = honorSignature;
      honorBody.replaceChildren();
      if (!boardEntries.length) {
        const row = document.createElement('tr'), cell = document.createElement('td');
        cell.colSpan = 3; cell.textContent = 'No Honor earned yet.'; row.append(cell); honorBody.append(row);
      }
      for (const entry of boardEntries) {
        const row = document.createElement('tr');
        if (entry.rank === 1) row.className = 'honor-champion';
        for (const value of [entry.rank, entry.name + (entry.title ? ` · ${entry.title}` : ''), entry.honor]) {
          const cell = document.createElement('td'); cell.textContent = value; row.append(cell);
        }
        honorBody.append(row);
      }
    }
    document.getElementById('honor-personal').textContent = `Your Honor: ${myStanding?.honor || 0}${myStanding?.title ? ` · ${myStanding.title}` : ''}`;
  }
}

function fireHeldSpell() {
  if (state.castCooldown > 0) return;
  if (refuseIfCastLocked()) return;
  const analysis = state.heldSpell;
  if (!analysis) {
    /*
     * Nothing in hand. A chant on the belt has to be recalled first: clicking
     * with empty hands should teach that, not silently do nothing.
     */
    magicCircle.burst(0.4);
    audio.deny();
    const belt = slots.all();
    const first = belt.findIndex((c) => !!c);
    hud.toast(
      first >= 0
        ? `Nothing in hand — press ${first + 1} to ready ${belt[first].title}`
        : 'Nothing in hand — hold Shift and name a spell',
      'warn',
      1700,
    );
    state.castCooldown = 0.3;
    return;
  }

  // Covers an already-held generic cantrip as well as new submissions.
  if (isGenericCantrip(analysis)) {
    hud.toast('Generic elemental cantrips have been removed', 'info', 1800);
    audio.deny();
    return;
  }

  /*
   * A held basic spell fires through its own path, so it keeps its own damage,
   * mana and cooldown rather than being run through the chant maths.
   */
  if (analysis.basic) {
    const spell = BASIC_SPELLS.find((sp) => sp.id === analysis.basicId);
    if (spell) {
      /*
       * The stored analysis already carries the chant's strength as a plain
       * multiplier; hand it back so a bare "fireball" fires at half and a
       * "burning fireball" fires whole. Firing must not re-derive it from the
       * card's text alone, because a heal named on two lines carries more.
       */
      const carried = analysis.strength != null ? { multiplier: analysis.strength, bare: analysis.bare, lines: 1, words: 0, lineMultiplier: analysis.strength, keywordMultiplier: 1, keywords: [] } : null;
      const fired = castBasic(spell, {
        strength: carried,
        chantText: state.lastSubmittedText,
        /*
         * Read from the chant's own words, because a basic spell never reaches
         * the chant path that would otherwise have decided this. The card keeps
         * `words` from when it was spoken, so a stored "consecutive fireball"
         * echoes when recalled as well as when freshly chanted.
         */
        /*
         * The word is read from the *chant*, not from the analysis.
         *
         * A basic spell's analysis is rebuilt from the spell's own table and
         * carries no `words` at all, so asking it would always answer no. The
         * card does remember the verse that earned it, and a recall rebuilds the
         * same card — so a stored "consecutive fireball" echoes when it is
         * recalled as well as when it was first spoken.
         */
        consecutive: wantsConsecutive(
          [analysis.words?.join(' '), state.lastSubmittedText, spell.name].filter(Boolean).join(' '),
        ),
      });
      if (!fired) return;
      if (activeSlot >= 0) {
        slots.take(activeSlot);
        activeSlot = -1;
      }
      state.heldSpell = null;
      state.castCooldown = FIRE_COOLDOWN;
      hud.setHeldSpell(null);
      endChant();
      refreshBelt();
      return;
    }
  }

  /*
   * A bound ability fires in its own shape. This is what makes unlocking a node
   * mean something at the circle: a Wind Cutter leaves a cutting arc instead of
   * the same ball every element used to throw.
   */
  if (analysis.ability) {
    fireAbility(analysis);
    return;
  }

  const element = analysis.element === 'arcane' ? 'fire' : analysis.element;
  const info = ELEMENT_INFO[element];
  const power = analysis.power;

  // Skill-tree passives shape every cast: damage multipliers, cheaper mana,
  // better range. Resolved fresh each time so a newly bound node applies at
  // once without a reload.
  const bonuses = progression.passives();
  /*
   * Focus multiplies the cast. It is applied here rather than baked into the
   * card's numbers at chant time, because a buff that is captured when you speak
   * would keep working after it expired — the spell would remember being cast
   * under it. Resolving at the moment of firing means the buff covers exactly
   * the seconds it says it does.
   */
  /*
   * Magic power is multiplied by the zone you are standing in, on top of any
   * buff. Applied at the moment of firing for the same reason Focus is: a zone
   * that captured its bonus when the card was made would keep paying out after
   * you had walked out of it.
   */
  const zonePower = spells.zoneAt?.(player.position)?.powerScale || 1;
  const damage = Math.round(analysis.damage * bonuses.damage * playerBuffs.powerScale() * naturalBonuses().outputScale * profileAffinityScale(analysis.elements || [analysis.element]) * zonePower);

  // Mana cost scales with how much power the chant actually carried, plus any
  // Shock still ringing in your nerves.
  const manaCost = Math.max(
    1,
    Math.round((8 + power * 7) * bonuses.manaCost * (1 + playerStatus.manaTax())),
  );
  /*
   * The *consecutive* chant costs its twenty up front, with the spell.
   *
   * Charging per echo would be worse in every way: the second echo would fail
   * silently if the mage ran dry between them, so a spell the player could
   * afford would half-happen. Charged once, the whole volley is either paid for
   * and delivered or refused before the wind-up starts.
   */
  const consecutive = wantsConsecutive(analysis.words?.join(' ') || '');
  const plan = consecutive ? consecutivePlan({ power, manaCost }) : null;
  const shots = plan ? consecutiveVolley() : [];
  const mainDamage = plan ? consecutiveDamage(damage, shots.length).main : damage;
  const charge = (plan ? plan.totalCost : manaCost) + chantManaSurcharge(state.lastSubmittedText);
  /*
   * The mana gate runs before a single point is spent, because the rule is
   * about the *spell*, not the wallet: a chant that asks for more than the
   * requirement is refused by law, with the number that refused it. Between
   * the floor and the requirement the spell is castable — at a price: the
   * ten-second strain below.
   */
  const spent = spendManaForCast(charge);
  if (!spent) {
    hud.toast('Cast refused', 'warn', 900, 'mana');
    audio.deny();
    return false;
  }
  /*
   * Casting stops regeneration for two seconds.
   *
   * Applied here — after the mana is spent and before anything is drawn — so the
   * silence starts when the spell is committed, not when the projectile leaves
   * the staff. A long wind-up therefore eats into the silence rather than
   * postponing it, which is what makes a slow spell cost more than its bar.
   */
  beginLockout(manaState, CAST_SILENCE);

  /*
   * Everything from here on is the *payload*: it runs when the wind-up finishes,
   * not when the button is pressed.
   *
   * Mana is spent up front so a cast you cannot afford is refused before you
   * stand still for two seconds for nothing, but the aim, the damage and the
   * projectiles are all resolved at release. That is what makes a cast a
   * commitment: you cannot begin an ultimate, see where the enemy moved, and
   * have the spell follow them.
   */
  beginCast(analysis, () => {
  const origin = castCircleOrigin();
  const direction = player.getAimDirection();

  // Acquire near the reticle, but leave the initial aim untouched so the
  // guided arc is visible rather than snapping instantly to the target.
  const homing = homingFor(direction, origin);
  if (homing) showHomingLock();

  state.lastFiredAnalysis = analysis;
  spells.cast({
    element,
    power,
    damage: mainDamage,
    origin,
    direction,
    homing,
    radiusScale: naturalBonuses().manaControlScale,
    speed: element === 'earth' ? 27 : element === 'air' ? 40 : 33,
    title: analysis.title,
    analysis,
    ownerId: net.getState().you || null,
  });
  state.lastCastDamage = mainDamage;
  net.sendCast({
    element, title: analysis.title, kind: 'bolt', power, damage: mainDamage,
    origin, direction, homing, speed: element === 'earth' ? 27 : element === 'air' ? 40 : 33,
  });

  // Mastery is earned by casting, not bought.
  const beforeLevel = progression.masteryOf(element);
  const gain = progression.recordCast(element, power);
  if (gain.character?.points && !gain.character.levels) hud.toast(`+${gain.character.points} skill points`, 'good', 1800);
  // Character level is the account-wide track; `progression.onLevelUp` announces
  // it and pays the Astral Fragments, so there is nothing to do here.
  if (gain.levels > 0) {
    hud.toast(
      `${ELEMENT_INFO[element].name} mastery ${gain.level} · +${gain.points} skill point${gain.points === 1 ? '' : 's'}`,
      element,
      2600,
    );
    audio.rhyme();
  } else if (beforeLevel === 0) {
    hud.toast(`${ELEMENT_INFO[element].name} path opened · see the Skill Tree`, 'info', 2000, 'path');
  }
  syncSkillCounters();

  audio.cast(element, power);
  wand.kick(Math.min(1, 0.45 + power * 0.16), 'bolt', element);
  player.shakeCamera(Math.min(0.55, 0.12 + power * 0.05));
  magicCircle.burst(power);
  hud.flashScreen(info.css);

  /*
   * Consecutive: the word opened the volley while the chant was still being
   * written — two sigils in the main circle's own colour beside it — and the
   * stream runs for 3.5 seconds from this hand-off. Everything about the
   * schedule lives in `launchConsecutiveVolley` and `consecutive.js`; this is
   * just the trigger.
   */
  if (plan) {
    launchConsecutiveVolley({
      element,
      power,
      damage,
      title: analysis.title,
      analysis,
      shots,
      speed: element === 'earth' ? 27 : element === 'air' ? 40 : 33,
    });
  }

  // A cast spends the card it came from — the slot empties and can be refilled
  // by the next chant. A spell bound but never fired stays on the belt.
  if (activeSlot >= 0) {
    slots.take(activeSlot);
    activeSlot = -1;
  }

  // Clear the held spell; the next cast requires a fresh chant.
  state.heldSpell = null;
  state.castCooldown = FIRE_COOLDOWN;
  hud.setHeldSpell(null);
  endChant();
  refreshBelt();
  }, { consecutive: !!plan });
}

/**
 * Cast a spell the player bound in the skill tree.
 *
 * Kept apart from `castBasic` because the numbers come from the node rather than
 * from a fixed table, and apart from the chant path because the *shape* comes
 * from the node too. Everything else — mana, cooldown, mastery, spending the
 * card — behaves exactly like any other cast, so an ability never feels like a
 * special case to use.
 */
/**
 * The dummy the player is most likely aiming at, if any.
 *
 * Pulled out of the strike path so movement magic can use the same choice. A
 * spell that teleports behind "the target" needs to agree with the spell that
 * shoots at "the target", or a backstab lands behind a different enemy from the
 * one the mage is looking at.
 *
 * @param {THREE.Vector3} direction normalised aim
 * @param {number} maxDist
 * @returns {object|null}
 */
function aimTarget(direction, maxDist = 90) {
  let bestScore = Infinity;
  let bestTarget = null;
  for (const d of dummies.list) {
    if (!d.alive) continue;
    const center = d.position.clone().setY(d.position.y + 1.4);
    const toTarget = center.clone().sub(camera.position);
    const dist = toTarget.length();
    if (dist > maxDist) continue;
    const angle = toTarget.normalize().angleTo(direction);
    const maxAngle = Math.atan2(1.15, Math.max(3, dist)) + 0.035;
    if (angle < maxAngle) {
      const score = angle * 10 + dist * 0.01;
      if (score < bestScore) {
        bestScore = score;
        bestTarget = d;
      }
    }
  }
  return bestTarget;
}

/*
 * Where a spell leaves from: the cast circle itself.
 *
 * The circle is pinned to the camera at (0, -0.1, -1.35) in camera space, so
 * its world centre is that offset turned by the camera's own orientation.
 * Spells used to originate 20 cm nearer the face and 2 cm lower — close
 * enough to the glyph that the bolt *passed* near it, far enough that it
 * never read as coming *from* it. Spawning on the circle's centre makes the
 * glyph the muzzle: the flare, the burst and the bolt all leave the same
 * point the eye is holding.
 *
 * The rest position is used rather than the group's live one because the
 * group is swept forward for 0.45 s after every cast — a quick second cast
 * would otherwise spawn its bolt three metres out, well past where the glyph
 * visibly is. The idle bob is a centimetre and is ignored.
 */
const CAST_CIRCLE_OFFSET = new THREE.Vector3(0, -0.1, -1.35);
function castCircleOrigin() {
  return CAST_CIRCLE_OFFSET.clone().applyQuaternion(camera.quaternion).add(camera.position);
}

function showHomingLock() {
  const crosshair = document.getElementById('crosshair');
  crosshair.classList.remove('homing-lock');
  void crosshair.offsetWidth;
  crosshair.classList.add('homing-lock');
}

/** Select visible practice targets or live remote mages, never hidden dummies. */
function homingFor(direction, origin = camera.position) {
  const candidates = state.arenaActive && !state.soloPractice ? net.remotes() : dummies.list;
  const selected = selectHomingTarget(origin, direction, candidates);
  if (!selected) return null;
  // A remote's interpolation vector is live, and the getter drops the lock on
  // death or departure instead of tracking a stale copy of its alive flag.
  const target = selected.id && state.arenaActive && !state.soloPractice ? {
    id: selected.id,
    get position() { return selected.position; },
    get alive() { return net.isRemoteAlive(selected.id); },
  } : selected;
  return { target, turn: HOMING_TURN * naturalBonuses().homingScale, ttl: HOMING_TTL };
}

function fireAbility(analysis) {
  if (state.paused || !state.started) return false;
  if (refuseIfCastLocked()) return false;
  const spell = analysis.spellbookSpell;
  if (!spell) return false;
  if (state.arenaActive && CONSTRUCTS[spell.id]) {
    hud.toast('Constructs and summons are currently available in training only', 'warn', 2500);
    return false;
  }

  const bonuses = progression.passives();

  if (state.castCooldown > 0) return false;

  const now = state.time;
  const readyAt = state.abilityCooldowns[spell.id] || 0;
  if (now < readyAt) {
    hud.toast(`${spell.name} — ${(readyAt - now).toFixed(1)}s`, 'cooldown', 700);
    audio.deny();
    state.castCooldown = 0.25;
    return false;
  }

  /*
   * Magic power is multiplied by the zone you are standing in, on top of any
   * buff. Applied at the moment of firing for the same reason Focus is: a zone
   * that captured its bonus when the card was made would keep paying out after
   * you had walked out of it.
   */
  const zonePower = spells.zoneAt?.(player.position)?.powerScale || 1;
  const damage = Math.round(analysis.damage * bonuses.damage * playerBuffs.powerScale() * naturalBonuses().outputScale * profileAffinityScale(analysis.elements || [analysis.element]) * zonePower);
  /*
   * Ultimate cost is fixed, not discounted.
   *
   * Every other spell still gets the passive `manaCost` multiplier — that is a
   * reward for building into it. An ultimate does not: its price is the point of
   * an ultimate, and a build that could make one cheap would undo the silence
   * that comes with it.
   */
  const schools = schoolsRequired(spell);
  const isUltimate = spell.tier === 'ultimate';
  /*
   * Ultimate cost and lockout both scale with how many schools it draws on.
   *
   * A monoelement ultimate is 60 mana and two seconds of silence; a three-school
   * great work is 95 and four. The deeper the spell, the longer the mage is
   * spent — which is what makes reaching for a triple a commitment rather than
   * simply a bigger number.
   */
  const ult = isUltimate ? ultimateCosts(schools.length) : null;
  const manaCost = isUltimate
    ? ult.cost
    : Math.max(1, Math.round(spell.mana * bonuses.manaCost * (1 + playerStatus.manaTax())));
  const consecutive = wantsConsecutive(state.lastSubmittedText) && consecutiveEligible(spell) && !moveKind(spell);
  const shots = consecutive ? consecutiveVolley() : [];
  const mainDamage = consecutive ? consecutiveDamage(damage, shots.length).main : damage;
  const charge = (consecutive ? consecutivePlan({ manaCost }).totalCost : manaCost) + chantManaSurcharge(state.lastSubmittedText);
  // The same gate as every other cast: over the requirement is refused by
  // rule, and the 100–130 band is castable at the price of the strain.
  const spent = spendManaForCast(charge);
  if (!spent) {
    hud.toast('Cast refused', 'warn', 900, 'mana');
    audio.deny();
    return false;
  }
  /*
   * Every cast silences regeneration for two seconds; an ultimate silences it for
   * longer. `beginLockout` keeps the *larger* of the two, so an ultimate's four
   * seconds are not shortened to two by the general rule — and an ordinary spell
   * cast during an ultimate's lockout cannot extend it either, because it asks
   * for less.
   */
  beginLockout(manaState, CAST_SILENCE);
  if (isUltimate) {
    beginLockout(manaState, ult.lockout);
    hud.toast(`Ultimate · no mana recovery for ${ult.lockout}s`, 'warn', 2000);
  }

  state.abilityCooldowns[spell.id] = now + spell.cooldown * (1 - affinityBonus(readPlayerProfile().affinities || [], spell.elements || [spell.element]));
  const info = ELEMENT_INFO[spell.element] || ELEMENT_INFO.arcane;

  /*
   * Movement magic leaves the strike path entirely.
   *
   * A blink or a dash is not an attack that happens to be aimed where you are
   * looking: its target is *you*. Running it through `spells.strike` threw a
   * projectile and left the caster standing still, which is why every teleport in
   * the game was really a firework. It resolves to a destination instead, checks
   * that destination against cover and the arena, moves the caster, and marks both
   * ends with a rift so the jump is something you can see.
   */
  const move = moveKind(spell);
  if (move) {
    const result = performMove(spell, player, {
      limit: PLAYER_BOUNDARY_RADIUS,
      // Check at the caster's actual height, including on floating platforms.
      blocked: (x, z) => Boolean(cover.blockedAtHeight(x, player.position.y - EYE_HEIGHT + 1.0, z)),
      // "Behind the target" has to mean the same target the aiming reticle does.
      target: aimTarget(player.getAimDirection()),
    });
    if (result) {
      /*
       * Two ends, in the right places.
       *
       * The tear opens where the mage *left* — it has to be built from the
       * recorded origin, because `performMove` has already moved them by the time
       * this runs. The arrival end is a ring on the ground under the new
       * position, with no seam, because a seam there would sit inside the camera.
       */
      const exitAt = new THREE.Vector3(result.from.x, player.position.y, result.from.z);
      const at = new THREE.Vector3(result.to.x, player.position.y, result.to.z);
      rifts.push(buildRift(scene, exitAt, info.css, { radius: 1.5, seam: true }));
      rifts.push(buildRift(scene, at, info.css, { radius: 1.25, seam: false }));
      /*
       * A dash drags everyone it passes. That is the promise Hurricane Dash
       * makes in its own description, and it is the difference between a dash
       * and a blink: one is movement, the other is movement that hits.
       */
      if (result.kind === 'dash' && damage > 0) {
        spells.strike({
          element: spell.element,
          elements: spell.tiers || spell.elements || [spell.element],
          delivery: 'nova',
          damage,
          origin: at.clone().setY(at.y + 1.0),
          direction: player.getAimDirection(),
          radius: Math.max(2.5, spell.radius || 3),
          radiusScale: naturalBonuses().manaControlScale,
          range: 3,
          title: spell.name,
          spellId: spell.id,
          archetype: spell.archetype,
          life: spell.effectLife,
        });
      }
      audio.cast(spell.element, 0.9);
      hud.flashScreen(info.css);
      magicCircle.burst(0.8);
      wand.kick(0.8, 'self', spell.element);
      hud.toast(
        result.distance < 0.5
          ? `${spell.name} — nowhere to go`
          : `${spell.name} · ${result.distance.toFixed(0)}m`,
        spell.element,
        1200,
      );
      /*
       * A blink is a *cast*, so it ends the chant like every other success.
       *
       * This branch returns early instead of falling through to the shared tail
       * at the bottom of this function, and it was the one success path that
       * never closed the composer. The reported symptom was Mana Zone — "after
       * casting Mana Zone I get locked in chanting mode" — but the same hole was
       * under every movement spell too; Mana Zone is simply the one that is hard
       * to miss because its cast is loud and its result is loud and the composer
       * staying open on top of both is unmistakable.
       */
      discovery.record({ id: spell.id, name: spell.name, element: spell.element });
      endChant();
      return true;
    }
  }

  // A healing ability is a self-buff, like the basic Heal.
  if (analysis.healTotal > 0 && spell.delivery === 'self') {
    state.regen = createRegen(analysis.healTotal, analysis.healDuration || 5);
    audio.cast(spell.element, analysis.power);
    hud.flashScreen(info.css);
    hud.toast(`${spell.name} · ${analysis.healTotal} health over ${analysis.healDuration || 5}s`, spell.element, 1800);
    magicCircle.burst(0.7);
    wand.kick(0.5, 'self', spell.element);
  } else {
    const origin = castCircleOrigin();
    const direction = player.getAimDirection();
    const homing = ['bolt', 'slash', 'spear'].includes(spell.delivery) ? homingFor(direction, origin) : null;
    if (homing) showHomingLock();
    state.lastFiredAnalysis = analysis;

    // Measure what the strike actually took off the dummies, so the training
    // ledger reports the real number rather than the intended one.
    const before = dummies.list.map((d) => d.hp);
    const hitCount = spells.strike({
      element: spell.element,
      // Every school the ability belongs to: a fusion is two or three, and the
      // status system needs all of them to pick the right signature effect.
      elements: spell.tiers || spell.elements || (spell.element ? [spell.element] : []),
      delivery: spell.delivery,
      damage: mainDamage,
      origin,
      direction,
      homing,
      radius: spell.radius,
      radiusScale: naturalBonuses().manaControlScale,
      range: spell.range,
      title: spell.name,
      spellId: spell.id,
      /*
       * The form the spell promised in its own description, plus how long its
       * effect should stand. The renderer draws `archetype.form` and keeps it
       * alive for `life` seconds, so a spell that says it raises a pool of
       * healing actually leaves a pool on the ground for its duration.
       */
      archetype: spell.archetype,
      life: spell.effectLife,
      duration: spell.duration,
      constructDuration: spell.duration,
      ownerId: net.getState().you || null,
      tier: spell.tier,
      circle: spell.circle,
      analysis,
      speed: spell.speed || 34,
    });

    /*
     * A shaped ability is a cast too: the other client draws it with the same
     * delivery, and contact damage is the node's own — filed by the other
     * client's spell system when the projectile touches a body.
     */
    state.lastCastAt = state.time;
    state.lastCastDamage = mainDamage;
    state.lastCastElement = spell.element;
    net.sendCast({
      element: spell.element,
      title: spell.name,
      kind: spell.delivery,
      power: 1,
      damage: mainDamage,
      spellId: spell.id,
      origin,
      direction, homing, speed: spell.speed || 34, range: projectileRange(spell.delivery, spell.range),
      abilityBolt: spell.delivery === 'bolt',
    });

    const dealt = dummies.list.reduce((sum, d, i) => sum + Math.max(0, before[i] - d.hp), 0);
    if (dealt > 0) {
      training.record({
        title: spell.name, element: spell.element, damage: dealt,
        strength: analysis.strength, bare: analysis.bare, targets: hitCount,
      });
    } else if (!CONSTRUCTS[spell.id] && !['bolt', 'slash', 'spear'].includes(spell.delivery)) {
      training.recordMiss({ title: spell.name, element: spell.element });
    }

    if (hitCount === 0 && !CONSTRUCTS[spell.id] && !['bolt', 'slash', 'spear'].includes(spell.delivery)) {
      // A shaped spell that reached nothing still cost its mana; say so quietly
      // rather than letting the player wonder whether it fired at all.
      hud.toast(`${spell.name} — nothing in reach`, 'info', 900);
    }

    if (consecutive) {
      magicCircle.openVolley?.();
      launchConsecutiveVolley({ element: spell.element, elements: spell.schools,
        power: analysis.power, damage, title: spell.name, spellId: spell.id,
        analysis, shots, speed: spell.speed || 34, abilitySpell: spell });
    }

    audio.cast(spell.element, analysis.power);
    wand.kick(Math.min(1, 0.45 + analysis.power * 0.16), spell.delivery, spell.element);
    player.shakeCamera(Math.min(0.55, 0.12 + analysis.power * 0.05));
    magicCircle.burst(analysis.power);
    hud.flashScreen(info.css);
  }

  // A cast is a cast: it still earns mastery for its school.
  const beforeLevel = progression.masteryOf(spell.element);
  const gain = progression.recordCast(spell.element, analysis.power);
  discovery.record({ id: spell.id, name: spell.name, element: spell.element });
  if (gain.character?.points && !gain.character.levels) hud.toast(`+${gain.character.points} skill points`, 'good', 1800);
  if (gain.levels > 0) {
    hud.toast(`${info.name} mastery ${gain.level} · +${gain.points} skill point${gain.points === 1 ? '' : 's'}`, 'mastery', 2200, 'mastery');
    audio.rhyme();
  } else if (beforeLevel === 0) {
    hud.toast(`${info.name} path opened · see the Skill Tree`, 'info', 2000, 'path');
  }
  syncSkillCounters();

  // Spend the card it came from.
  if (activeSlot >= 0) {
    slots.take(activeSlot);
    activeSlot = -1;
  }
  state.heldSpell = null;
  state.castCooldown = FIRE_COOLDOWN;
  hud.setHeldSpell(null);
  endChant();
  refreshBelt();
  return true;
}

// ---------------------------------------------------------------------------
// Basic spells
// ---------------------------------------------------------------------------

/**
 * Cast one of the five spells every mage starts with.
 *
 * These bypass the chant pipeline entirely: no words, no analysis, no belt. They
 * are the floor the skill tree is built on, so they must always work, and they
 * must never be lost by spending a card or cancelling a chant.
 */
function castBasic(spell, { quiet = false, strength = null, consecutive = false, chantText = '' } = {}) {
  if (!spell || state.paused || !state.started) return false;
  if (refuseIfCastLocked()) return false;
  const carriedStrength = strength;

  const now = state.time;
  const readyAt = state.basicCooldowns[spell.id] || 0;
  if (now < readyAt) {
    // Silent for held-down keys; a click on a cooling spell explains itself.
    if (!quiet) hud.toast(`${spell.name} — ${(readyAt - now).toFixed(1)}s`, 'cooldown', 650);
    return false;
  }

  const bonuses = progression.passives();
  /*
   * A basic spell fired from a stored card keeps the strength its words earned;
   * one pressed from the bar (there are no keys any more, but a test or a future
   * UI may call this directly) is bare and therefore half.
   */
  const analysis = basicAnalysis(spell, {
    damageMultiplier: bonuses.damage,
    strength: carriedStrength,
  });
  const info = analysis.elementInfo;
  const manaCost = Math.max(1, Math.round(spell.mana * bonuses.manaCost));
  /*
   * A basic spell said with "consecutive" pays the surcharge exactly like any
   * other: the echoes are the same spell thrown twice more, and a mage should not
   * get them free by saying a cheap spell's name.
   */
  const plan = consecutive && spell.kind !== 'regen' ? consecutivePlan({ power: analysis.power, manaCost }) : null;
  const shots = plan ? consecutiveVolley() : [];
  const mainDamage = plan ? consecutiveDamage(analysis.damage, shots.length).main : analysis.damage;
  const charge = (plan ? plan.totalCost : manaCost) + chantManaSurcharge(chantText);

  // The gate, as on every other path: refused over the requirement, strained
  // inside the band.
  const spent = spendManaForCast(charge);
  if (!spent) {
    hud.toast('Cast refused', 'warn', 900, 'mana');
    audio.deny();
    return false;
  }
  // A basic spell is cheap, not free: it silences regeneration like any other.
  beginLockout(manaState, CAST_SILENCE);

  state.basicCooldowns[spell.id] = now + spell.cooldown * (1 - affinityBonus(readPlayerProfile().affinities || [], [spell.element]));

  // ------------------------------------------------------------ healing
  if (spell.kind === 'regen') {
    discovery.record({ id: spell.id, name: spell.name, element: spell.element });
    // Regeneration is an effect over time, not an instant top-up. A second cast
    // replaces the first rather than stacking, so it cannot be spammed to full.
    state.regen = createRegen(analysis.healTotal, spell.healDuration);
    audio.cast(spell.element, analysis.power);
    hud.flashScreen(info.css);
    hud.toast(
      `${spell.name} · ${analysis.healTotal} health over ${spell.healDuration}s`,
      spell.element,
      1800,
    );
    magicCircle.burst(0.7);
    wand.kick(0.5, 'self', spell.element);
    return true;
  }

  // ----------------------------------------------------------- projectile
  const origin = castCircleOrigin();
  const direction = player.getAimDirection();

  const homing = homingFor(direction, origin);
  if (homing) showHomingLock();

  state.lastFiredAnalysis = analysis;
  spells.cast({
    element: spell.element,
    elements: spell.tiers || spell.elements || (spell.element ? [spell.element] : []),
    delivery: spell.delivery,
    power: spell.power,
    damage: mainDamage,
    origin,
    direction,
    homing,
    radiusScale: naturalBonuses().manaControlScale,
    speed: spell.speed,
    title: spell.name,
    spellId: spell.id,
    analysis,
    ownerId: net.getState().you || null,
  });

  /*
   * Remember the cast for two reasons that both argue for keeping it here
   * rather than in the network code: the hit claim needs the damage and element
   * of the spell that is actually in the air, and the other client needs to be
   * told to draw it.
   */
  /*
   * Consecutive from the basic path: the same volley the chant path opens,
   * sharing `consecutiveVolley` so a cheap spell and an
   * expensive one storm identically apart from their power.
   */
  if (plan) {
    launchConsecutiveVolley({
      element: spell.element,
      elements: spell.tiers || spell.elements || (spell.element ? [spell.element] : []),
      delivery: spell.delivery,
      power: spell.power,
      damage: analysis.damage,
      title: spell.name,
      spellId: spell.id,
      analysis,
      shots,
      speed: spell.speed,
    });
  }

  state.lastCastAt = state.time;
  state.lastCastDamage = mainDamage;
  state.lastCastElement = spell.element;
  net.sendCast({
    element: spell.element,
    title: spell.name,
    kind: 'bolt',
    power: spell.power,
    damage: mainDamage,
    spellId: spell.id,
    origin,
    direction, homing, speed: spell.speed,
  });

  // Basic spells still earn mastery for their school: the tree should reward
  // the school you actually play, whether you got there by chanting or not.
  const beforeLevel = progression.masteryOf(spell.element);
  const gain = progression.recordCast(spell.element, spell.power);
  discovery.record({ id: spell.id, name: spell.name, element: spell.element });
  if (spell.id === 'fireball') lessonAction({
    type: 'cast', spellId: spell.id, keywordWeight: chantStrength(chantText, { named: true }).keywordWeight, consecutive: Boolean(plan),
  });
  if (gain.character?.points && !gain.character.levels) hud.toast(`+${gain.character.points} skill points`, 'good', 1800);
  if (gain.levels > 0) {
    hud.toast(
      `${info.name} Mastery ${gain.level} · +${gain.points} skill point${gain.points === 1 ? '' : 's'}`,
      'mastery',
      2200,
      'mastery',
    );
    audio.rhyme();
  } else if (beforeLevel === 0) {
    hud.toast(`${info.name} path opened · see the Skill Tree`, 'info', 2000, 'path');
  }
  syncSkillCounters();

  audio.cast(spell.element, spell.power);
  wand.kick(0.55, spell.id === 'windcutter' ? 'slash' : 'bolt', spell.element);
  player.shakeCamera(0.12);
  magicCircle.burst(spell.power * 0.45);
  hud.flashScreen(info.css);
  return true;
}

// ---------------------------------------------------------------------------
// Settings
// ---------------------------------------------------------------------------

/**
 * Push the chosen cosmetics onto the things that show them.
 *
 * Cosmetic values never enter a damage or mana calculation; this function and
 * the two applyLook methods are the only places the colours are used.
 */
function applyLook() {
  const look = resolveLook(settings.get('look') || {});
  // The aura is part of the resolved look: `resolveLook` has already turned the
  // chosen id into a shape name and two colours, and character.applyLook picks
  // it up alongside the hat.
  character.applyLook(look);
  wand.applyLook(look);
  // The circle's resting accent is the sigil colour; a chant still overrides it.
  magicCircle.setRestingAccent?.(look.sigil);
  return look;
}

function applyQuality() {
  const preset = QUALITY_PRESETS[settings.get('quality')] || QUALITY_PRESETS.high;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, preset.pixelRatio));
  const shadowsChanged = renderer.shadowMap.enabled !== preset.shadows;
  renderer.shadowMap.enabled = preset.shadows;
  postfx.setQuality(preset);
  world.setQuality(preset);
  spells.setQuality(preset);
  // Only a shadow toggle requires material recompilation.
  if (shadowsChanged) scene.traverse((obj) => {
    if (!obj.isMesh || !obj.material) return;
    const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
    for (const m of mats) m.needsUpdate = true;
  });
  renderer.setSize(window.innerWidth, window.innerHeight);
}

settings.onChange((state, changed) => {
  if (changed.includes('sensitivity')) player.sensitivity = state.sensitivity;
  if (changed.includes('invertY')) player.invertY = state.invertY;
  if (changed.includes('volume')) audio.setVolume(state.volume);
  if (changed.includes('quality')) applyQuality();
  if (changed.includes('look')) applyLook();
});

// Push the loaded settings into the systems that care.
player.sensitivity = settings.get('sensitivity');
player.invertY = settings.get('invertY');
audio.setVolume(settings.get('volume'));
applyQuality();
applyLook();

// ---------------------------------------------------------------------------
// Chant / input flow
// ---------------------------------------------------------------------------

function beginTyping() {
  if (!state.started || state.paused) return;
  if (document.pointerLockElement) document.exitPointerLock?.();
  hud.setTyping(true);
  hud.setLockHint(false);
  audio.openChant();
  lastRhymePairs = 0;
  lastChargeBucket = -1;
}

/**
 * Close the composer and throw the chant away.
 *
 * This is what releasing Shift does, and what Escape does. Binding a spell is a
 * separate, deliberate act — a left-click while the words are still up — so a
 * slipped finger on Shift can never commit a half-written chant. Enter stays
 * what it has always been: a new line, because rhymes at line ends are rewarded.
 */
function cancelChant({ quiet = false } = {}) {
  if (!hud.typing && !state.shiftDown) return;

  const hadText = hud.el.chantInput.value.trim().length > 0;
  // One ending, in `endChant`, so the four ways a chant can finish cannot drift
  // apart again. This wrapper only adds the "you threw away words" complaint.
  endChant();
  if (hadText && !quiet) {
    audio.deny();
    hud.toast('Chant cancelled', 'warn', 1100);
  }
}

/**
 * End a chant, cleanly, in one place.
 *
 * The composer is the game's only modal state: while it is open the movement
 * keys belong to a textarea, so *every* way a chant can finish has to close it
 * and drop the flag that says a chant is running. There were four of those, and
 * they had already drifted — the Mana Zone refusal returned without closing
 * anything, which left the player unable to move and unable to see why.
 *
 * `state.chanting` was the other half of the problem: it was written in four
 * places and read in none, so nothing could notice it was wrong. It is now
 * derived from the composer rather than tracked beside it, and this function is
 * the only thing that turns the composer off outside a Shift release.
 *
 * @param {{ keepWords?: boolean }} [opts] keep the typed words for the player to
 *   correct rather than eating them
 */
function endChant({ keepWords = false } = {}) {
  state.chanting = false;
  state.shiftDown = false;
  /*
   * The composer always closes. What differs is what happens to the words.
   *
   * An earlier version kept the composer *open* on a refusal, on the reasoning
   * that closing and reopening in one tick would tear the textarea down and lose
   * the text. That reasoning was about the old `setTyping`, which wiped the box
   * on every open — so the "fix" for losing words was to never close, and the
   * cost was a modal state that stayed up after the chant had already failed.
   * That is exactly what "after casting Mana Zone I get locked in chanting mode"
   * described, and it is also what made item 4 impossible to honour: you cannot
   * require Shift to be held for chanting and then leave chanting on after Shift
   * is released.
   *
   * `setTyping(false)` now stashes whatever is in the box, so closing is free:
   * a refusal keeps the words and reopens with them next time, a success clears
   * them. Chanting is therefore exactly true while the composer is open, and the
   * composer is open exactly while Shift is held.
   */
  if (keepWords) {
    // Leave the text in the box so `setTyping(false)` stashes it.
    showPreview(state.heldSpell || analyzeChant(hud.el.chantInput.value || ''));
    hud.setHeldSpell?.(state.heldSpell);
    hud.setTyping(false);
    return;
  }
  hud.setTyping(false);
  hud.clearDraft?.();
  hud.resetChant?.();
  showPreview(state.heldSpell || analyzeChant(''));
  hud.setHeldSpell?.(state.heldSpell);
}

/** Open the composer and make sure the very next keystroke lands in it. */
function armComposer() {
  if (hud.typing) {
    hud.primeInput();
    return;
  }
  if (state.paused || !state.started) return;
  /*
   * Chanting requires Shift to be *held*, not merely to have been pressed.
   *
   * This is the invariant the whole composer rests on, and it is checked here
   * because this is the only way in. `state.shiftDown` is set by the keydown
   * handler immediately before it calls this, so the check is a guard against
   * every other future caller rather than against the one that exists — a chant
   * with no Shift behind it is a modal state the player did not ask for and has
   * no obvious way out of.
   *
   * The physical key is still down at this point, which is why the guard reads
   * the *logical* flag and not `e.shiftKey`: the logical flag is what the keyup
   * handler clears, so the two agree about when a chant is legal.
   */
  if (!state.shiftDown) return;
  state.chanting = true;
  beginTyping();
  hud.primeInput();
}

/**
 * Shift is a one-shot modifier, not a hold.
 *
 * The physical key stays down while the mage types, which would otherwise turn
 * every letter into a capital (or a symbol, with Shift+number). So rather than
 * leaving Shift "held", we consume the first Shift keystroke to open the
 * composer and then let go of it logically. The real keyup only cancels when no
 * typing has started yet, which means a quick tap is a clean no-op instead of
 * flashing an empty composer.
 */
/*
 * Capture phase.
 *
 * The composer's textarea calls `stopPropagation` so that typing "f" does not
 * raise the guard — correct for letters, and it means a bubble-phase listener
 * here would never see *any* key while a chant is open. The two keys that get a
 * player out of a chant are let through by the textarea itself, and this listener
 * runs in the capture phase so it sees them before anything else can.
 */
window.addEventListener('keydown', (e) => {
  if (!document.getElementById('journal-screen').classList.contains('hidden')) {
    if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); closeJournal(); }
    return;
  }
  if (e.key === 'Tab' && net.getState().room && state.started && !hud.typing) { e.preventDefault(); scoreboardHeld = true; return; }
  if (skillTree.isOpen() && e.key !== 'Escape') return; // the tree owns the keyboard
  if (!hud.typing && !document.getElementById('arena-leaderboard').hidden && (e.key === 'PageDown' || e.key === 'PageUp')) {
    e.preventDefault();
    const board = document.getElementById('arena-leaderboard');
    board.scrollTop += e.key === 'PageDown' ? 240 : -240;
    return;
  }

  if (e.key === 'Shift') {
    /*
     * Shift pressed *while* the composer is open means "I am done here".
     *
     * It used to be swallowed outright, on the reasoning that a live Shift key
     * must not shadow the letters being typed — the physical key is still down
     * after it opens the composer, and every letter would arrive capitalised.
     * That reasoning is right about the key that *opened* the composer and wrong
     * about every press after it: an open composer with a refused chant in it had
     * no exit at all except Escape, because the release handler only fires on a
     * keyup that a swallowed keydown never produces.
     *
     * Now a fresh Shift press closes the chant and keeps the words, which is the
     * one gesture a player is already reaching for.
     */
    // Key repeat is still the original physical press, not a second press.
    // Never let it toggle the composer while Shift remains held.
    if (ignoreShiftPress(e, state.shiftDown)) { e.preventDefault(); return; }
    if (hud.typing) {
      e.preventDefault();
      cancelChant({ quiet: false });
      return;
    }
    state.shiftDown = true;
    if (state.started && !state.paused) armComposer();
    e.preventDefault();
    return;
  }

  /*
   * The guard is the only basic ability on a key.
   *
   * The five basic spells are deliberately *not* bound to hotkeys: casting one
   * means speaking its name in a chant, which is the whole premise of the game.
   * A row of one-press buttons would let a player skip the chant entirely and
   * never learn the words, so the only way to throw a Fireball is to say
   * "fireball". Guard stays on F because it is held rather than aimed, and
   * holding a key to raise a shield is not the same act as casting.
   *
   * Guarded while composing and while paused, so the key cannot be stolen from
   * a chant in progress.
   */
  if (!hud.typing && state.started && !state.paused) {
    if (e.code === 'KeyR' && state.soloPractice && parkour.checkpoint > 0 && !e.repeat && !e.target?.closest?.('input, textarea, [contenteditable=true]')) {
      const point = parkour.layout[parkour.checkpoint];
      player.reset(new THREE.Vector3(point.x, 0, point.z), player.yaw);
      player.position.y = point.top + EYE_HEIGHT;
      player.syncCollisionOrigin();
      hud.toast(`Returned to checkpoint ${point.stage}`, 'info', 1800);
      e.preventDefault();
      return;
    }
    if (e.code === 'KeyF') {
      e.preventDefault();
      state.shieldHeld = true;
      return;
    }
  }

  /*
   * 1 / 2 / 3 raise a stored spell.
   *
   * Guarded while the composer is open, or the digits would be stolen from the
   * words being typed ("3 dragons" must type a 3, not swap slots). Also guarded
   * before the game starts and while paused, since nothing can be cast then.
   */
  if (!hud.typing && state.started && !state.paused) {
    const slotIndex = slotForKey(e.code);
    if (slotIndex >= 0) {
      e.preventDefault();
      if (!e.repeat) recallSlot(slotIndex);
      return;
    }
  }

  if (e.code === 'Escape') {
    /*
     * A drawer eats the first Escape.
     *
     * The settings drawer closes itself on Escape in the capture phase; this
     * guard is the belt-and-braces for anything that gets past it. Without it,
     * one press closed the drawer *and* resumed the game, which is a violent
     * surprise while reading a slider.
     */
    if (settingsUi?.isOpen?.() || cosmeticsUi?.isOpen?.() || skillTree.isOpen()) return;
    if (arenaUi?.isOpen?.()) {
      // Closing the lobby must not also resume the game behind it.
      arenaUi.close();
      return;
    }

    if (hud.typing) {
      endChant();
      return;
    }
    /*
     * One Escape press pauses. It used to require two: the first only dropped
     * pointer lock and returned, so the pause menu never appeared and clicking
     * its Skill Tree button was impossible — the pointer was still captured by
     * the canvas, so the button could not receive a click at all. Pausing already
     * releases the lock, so the separate step is redundant.
     */
    if (state.started) {
      togglePause(!state.paused);
    }
  }
}, true);

/**
 * Shift released: submit if the words name a real spell, cancel if they do not.
 *
 * Shift is the *holding breath* of a chant. Letting go is the statement that you
 * have finished speaking, so it has to do one of two definite things and never
 * a third:
 *
 *   - The chant names a spell the player actually has. Store it, and raise it
 *     into the hand so the next click fires it immediately. This is the whole
 *     point of the composer: speak, let go, fire.
 *   - Anything else — a half-finished name, unrecognised prose, or an
 *     empty box — is thrown away. Not filed as a weak approximation: a chant
 *     that resolved to nothing should cost nothing and store nothing, and the
 *     player should be able to tell the difference at a glance.
 *
 * The composer accepts a recognised typo as well as an exact painted name;
 * the cast receipt explains its 10% penalty.
 *
 * Pressing Shift again from the belt starts a fresh chant, and 1 / 2 / 3 raise
 * a stored card back into the hand — so the loop is speak, fire, or speak,
 * switch, fire.
 */
function releaseShift() {
  /*
   * The guard here used to be `if (!state.shiftDown) return`.
   *
   * Shift is consumed as a *one-shot* when the composer opens (see the keydown
   * handler), so `shiftDown` is already false by the time the player lets go of
   * the physical key. The early return therefore fired on every release and the
   * function did nothing at all — which is exactly what was reported: "releasing
   * shift did cancel casting", because letting go of Shift was a no-op and the
   * composer stayed open with the movement keys swallowed by a textarea.
   *
   * The correct guard is the composer, not the modifier: if the composer is open,
   * a Shift release is the player saying they have finished speaking, whatever
   * the logical modifier state says.
   */
  /*
   * Item-4 invariant, enforced from the release rather than the press: when
   * Shift is not held, chanting is not active. There is no path that keeps a
   * chant alive after its modifier is gone.
   */
  if (!hud.typing) {
    state.shiftDown = false;
    state.chanting = false;
    return;
  }
  state.shiftDown = false;
  state.chanting = false;

  const outcome = hud.chantOutcome?.() || { state: 'none' };

  if (outcome.state !== 'exact') {
    // Nothing was named: close quietly and keep nothing. A partial name gets a
    // nudge first, because "you were nearly there" is worth one line of text.
    if (outcome.state === 'partial') {
      hud.toast('Half a name — finish it to bind the spell', 'info', 1600);
    }
    cancelChant({ quiet: true });
    return;
  }

  const text = hud.el.chantInput.value;
  const stored = submitChant(text);
  if (!stored) {
    // The name was real but the spell could not be filed. Keep the words so they
    // are not silently lost.
    hud.refocus?.();
    return;
  }

  /*
   * Raising the spell into the hand is what "equip it so you can instantly fire"
   * means. `submitChant` deliberately empties the grip so the card is the only
   * way to cast it; on this path the player has *just* spoken the name and is
   * waiting to fire, so the card goes straight back up.
   */
  const index = slots.all().findIndex((c) => c && c.text === String(text).trim());
  if (index >= 0) recallSlot(index);
}

// Capture phase so the composer textarea can't swallow the Shift release.
window.addEventListener('keyup', (e) => {
  if (e.key === 'Tab') scoreboardHeld = false;
  if (e.key !== 'Shift' && e.code !== 'ShiftLeft' && e.code !== 'ShiftRight') return;
  releaseShift();
}, true);

// Lowering the guard. Capture phase for the same reason as Shift: the composer
// textarea must not be able to swallow the keyup and leave the shield stuck up.
window.addEventListener(
  'keyup',
  (e) => {
    if (e.code === 'KeyF') state.shieldHeld = false;
  },
  true,
);

// A window that loses focus never delivers the keyup, which would leave the
// guard raised forever. Drop it whenever focus leaves.
window.addEventListener('blur', () => {
  scoreboardHeld = false;
  state.shieldHeld = false;
});

// Fallback: if the keyup is lost (focus changes, window blur), poll the physical
// key state once gameplay input resumes.
window.addEventListener('blur', () => {
  if (state.shiftDown && hud.typing) endChant({ keepWords: true });
  state.shiftDown = false;
  state.chanting = false;
});

/**
 * Bind the chant currently being composed and hold it.
 *
 * There are no named spells to trigger on, so committing is explicit: while the
 * composer is open, left-click binds what you have written. Elements still come
 * from the words themselves, so a chant with no elemental weight is refused.
 */
function commitChant() {
  if (!hud.typing) return false;
  const text = hud.el.chantInput.value;
  if (!text.trim()) {
    audio.deny();
    return false;
  }
  return !!submitChant(text);
}

// ---------------------------------------------------------------------------
// Pointer lock & mouse
// ---------------------------------------------------------------------------

/*
 * Pointer lock, and the rule about losing it.
 *
 * The mouse must stay captured for the whole session. It is released in exactly
 * two situations, and both are deliberate:
 *
 *   1. **The player pressed Escape.** That is how you pause; the pause menu
 *      releases the pointer because a captured pointer cannot click a button.
 *   2. **The composer is open.** A textarea cannot receive keystrokes while the
 *      pointer is captured, so typing a chant has to release it.
 *
 * Everywhere else — clicking, casting, the browser's own Esc-to-exit-lock — the
 * lock must come straight back. The browser's exit is the awkward one: pressing
 * Esc *always* unlocks, and the page cannot prevent it. What the page can do is
 * notice and re-acquire, which is safe because Escape also pauses — so the
 * pause flag is already set by the time the unlock lands, and the re-acquire is
 * skipped. A lock lost any other way is restored on the next click and, for the
 * unlocked gap, the hint tells the player what to do.
 */
let lockLostWhilePlaying = false;

function requestLock() {
  if (!state.started || state.paused) return;
  if (hud.typing) return;
  if (document.pointerLockElement === canvas) return;
  const promise = canvas.requestPointerLock?.({ unadjustedMovement: true });
  if (promise && promise.catch) {
    promise.catch(() => {
      /*
       * `unadjustedMovement` is refused on some platforms and in some browsers
       * when the pointer is already locked or the gesture is stale. Falling back
       * to a plain request is what keeps the mouse captured on those, rather
       * than leaving the player unlooked and blaming the game.
       */
      canvas.requestPointerLock?.();
    });
  }
}

document.addEventListener('pointerlockchange', () => {
  const locked = document.pointerLockElement === canvas;
  document.body.classList.toggle('locked', locked);

  if (locked) {
    lockLostWhilePlaying = false;
    hud.setLockHint(false);
    return;
  }

  /*
   * The lock has gone. Decide whether that was allowed.
   *
   * Paused, or composing: allowed, and the hint stays off because the player is
   * looking at a panel they opened on purpose. Anything else — including the
   * browser's Esc exit arriving a frame before the pause handler runs — is an
   * unwanted release, and it is repaired on the next chance the browser gives us.
   */
  const allowed = state.paused || hud.typing || !state.started;
  if (allowed) {
    hud.setLockHint(false);
    return;
  }

  lockLostWhilePlaying = true;
  hud.setLockHint(true, 'Click to look around');

  /*
   * Try to take it straight back.
   *
   * A request issued without a user gesture is refused by every browser, so this
   * succeeds only when the unlock happened during one (a click, a key). When it
   * is refused, the click handler on the canvas requests it instead — which is
   * why the hint is shown rather than an error.
   */
  requestLock();
});

/*
 * The composer closing is a gesture, so it is the one non-click moment the lock
 * can be taken back immediately. Without this the player finishes a chant and
 * stands there unable to turn until they click.
 */
document.getElementById('chant-overlay')?.addEventListener('transitionend', () => {
  if (!state.started || state.paused || hud.typing) return;
  if (document.pointerLockElement !== canvas) requestLock();
});

/*
 * While the composer is open, left-click has to bind the chant — but the
 * composer is a full-screen overlay sitting above the canvas, so a click during
 * typing never reaches the canvas listener below. That made "LMB binds" true
 * only on paper: clicking while composing silently did nothing, the chant never
 * resolved, and nothing ever reached the spell belt. Listen on the overlay
 * itself, in the capture phase, so the click is caught wherever inside it lands.
 */
document.getElementById('chant-overlay')?.addEventListener(
  'click',
  () => {
    if (!state.started || state.paused) return;
    if (!hud.typing) return;
    commitChant();
  },
  true,
);

// A single left-click does the obvious thing in whatever state you are in:
// while composing it binds the chant, otherwise it casts and restores mouse look.
canvas.addEventListener('click', () => {
  if (!state.started || state.paused) return;
  if (hud.typing) {
    commitChant();
    return;
  }
  /*
   * A click always restores look, and only fires if look was already restored.
   *
   * The two used to be unconditional, which meant a click that recovered the
   * pointer also threw a spell at whatever the crosshair happened to be on. The
   * player meant one of the two, and the harmless one is the safe guess: recover
   * the mouse, do not cast. The next click casts.
   */
  if (document.pointerLockElement !== canvas) {
    lockLostWhilePlaying = false;
    requestLock();
    return;
  }
  fireHeldSpell();
});

// ---------------------------------------------------------------------------
// Start / pause
// ---------------------------------------------------------------------------

/**
 * Begin play, in the arena or in the training yard.
 *
 * The two modes share the same map, the same spells and the same rules; the only
 * difference is that training turns on the damage ledger and puts you among the
 * dummies rather than at the arena's edge.
 */
function startGame({ mode = 'arena' } = {}) {
  if (!accounts.active) {
    hud.showStartScreen(true);
    if (accountNote) accountNote.textContent = 'Enter a name before starting a game.';
    accountNameInput?.focus();
    return false;
  }
  syncSkillCounters();
  audio.resume();
  audio.ui();
  if (skillTree.isOpen()) skillTree.show(false);
  state.started = true;
  state.mode = mode;
  hud.showStartScreen(false);
  hud.showMenu(false);
  hud.setPlaying(true);
  if (mode === 'training') net.disconnect();
  training.setActive(mode === 'training');
  if (mode === 'training') training.reset();

  /*
   * A local session starts with the practice yard intact, whatever it followed.
   *
   * `arena` and `training` are both single-player views of the same ground, and
   * the training yard wants the dummies back on the field. A player can also
   * quit straight into training from the shared arena without a disconnect
   * message arriving first, so the scenery is put back explicitly here rather
   * than relied on. Without this the dummies exist but are invisible, and the
   * first cast in the training yard has nothing to hit.
   *
   * The multiplayer path turns the yard off again the moment a session enters
   * the arena, in `enterArena`.
   */
  if (!state.arenaActive) {
    state.soloPractice = false;
    parkour.setEnabled(false);
    setOnlineScenery(false);
    syncSoloPractice(net.getState());
  }

  if (mode === 'training') {
    // Stand among the dummies, facing the middle, so the first cast has a target.
    player.reset(new THREE.Vector3(0, 0, 17), Math.PI);
    hud.toast('Training yard — every cast is measured. Chant, then cast.', 'info', 4200);
  } else {
    player.reset(new THREE.Vector3(0, 0, 10.5), Math.PI);
    hud.toast('Hold Shift, then name a spell — try "fireball"', 'info', 3600);
  }

  requestLock();
  hud.setLockHint(true, 'Click to look around');
}

function togglePause(paused) {
  if (!state.started) return;
  state.paused = paused;
  hud.showMenu(paused);
  hud.setLockHint(false);
  if (paused) {
    if (hud.typing) endChant();
    document.exitPointerLock?.();
  } else {
    requestLock();
  }
}

/*
 * The account gate.
 *
 * A name is required before play, because every save in the game is namespaced
 * under it. The gate hides itself once a profile is active, so a returning player
 * goes straight to the arena, and it remembers the choice for the session.
 */
const accountGate = document.getElementById('account-gate');
const accountNameInput = document.getElementById('account-name');
const accountGo = document.getElementById('account-go');
const accountNote = document.getElementById('account-note');
const accountCurrent = document.getElementById('account-current');

const ownerCodeInput = document.getElementById('owner-code');
const ownerGoButton = document.getElementById('owner-go');
const ownerNote = document.getElementById('owner-note');

const accountResetRow = document.getElementById('account-reset-row');
const accountResetButton = document.getElementById('account-reset');
const accountResetNote = document.getElementById('account-reset-note');

/*
 * Resetting an account is the one unrecoverable action in the game, so it takes
 * two clicks: the first arms the button and says exactly what will be lost, the
 * second carries it out. Anything else is a click away from deleting a save that
 * may be hours old — and the button sits directly under the name field, which is
 * where a hand already is.
 *
 * Arming expires on its own, so a button left armed and forgotten about cannot be
 * finished off by a stray click ten minutes later.
 */
let resetArmedUntil = 0;
/*
 * Twelve seconds, not the six it started as.
 *
 * The window exists so a button left armed cannot be finished off by a stray
 * click much later — but it also has to survive a person reading the sentence
 * that appears next to it, which costs a few seconds on its own. Six was short
 * enough that a careful player timed out and the button silently re-armed
 * instead of confirming, which reads as the button being broken.
 */
const RESET_ARM_MS = 12000;

function disarmReset() {
  resetArmedUntil = 0;
  accountResetButton?.classList.remove('is-armed');
  if (accountResetNote) {
    accountResetNote.textContent = '';
    accountResetNote.classList.remove('is-warning');
  }
}

/**
 * Delete the active profile and everything saved under it.
 *
 * The tree, wardrobe and spellbook were all built against the old profile, so
 * they are rebuilt rather than trusted: leaving them holding another profile's
 * unlocks is how a fresh save appears to start with someone else's spells.
 */
function resetAccount() {
  const active = accounts.active;
  if (!active) return false;

  const now = Date.now();
  if (now > resetArmedUntil) {
    resetArmedUntil = now + RESET_ARM_MS;
    accountResetButton?.classList.add('is-armed');
    if (accountResetNote) {
      accountResetNote.textContent =
        `Deletes “${active.name}” and every save under it. Click again to confirm.`;
      accountResetNote.classList.add('is-warning');
    }
    audio.deny?.();
    return false;
  }

  disarmReset();
  const name = active.name;
  accounts.remove(name);

  // Everything downstream was holding the deleted profile's state.
  progression.reload?.();
  wardrobe.reload?.();
  refreshSpellbook?.();
  hud.setNameSources?.(nameCatalogue());
  if (accountNameInput) accountNameInput.value = '';
  if (accountNote) accountNote.textContent = 'Your progress is saved on this device under your name.';
  refreshAccountUi();
  hud.toast(`Account “${name}” deleted.`, 'info', 2600);
  audio.ui?.();
  return true;
}

/**
 * Unlock the owner code.
 *
 * This is the title screen's separate line: the name above it decides whose save
 * you are on, and this decides whether that save has commands. Keeping them apart
 * means the owner can play as any name and still have /kick and the full set.
 */
function submitOwnerCode() {
  const raw = ownerCodeInput ? ownerCodeInput.value : '';
  if (!accounts.active) {
    if (ownerNote) ownerNote.textContent = 'Pick a name first, then unlock.';
    return false;
  }
  const result = accounts.unlockOwner(raw);
  if (!result.ok) {
    if (ownerNote) ownerNote.textContent = 'That code is not the owner code.';
    if (ownerCodeInput) ownerCodeInput.value = '';
    audio.deny?.();
    return false;
  }
  if (ownerNote) ownerNote.textContent = 'Owner powers unlocked on this profile.';
  if (ownerCodeInput) ownerCodeInput.value = '';
  refreshAccountUi();
  grantAdminPowers();
  audio.ui?.();
  return true;
}

function refreshAccountUi() {
  const active = accounts.active;
  if (accountCurrent) {
    accountCurrent.textContent = active
      ? `Playing as ${active.name}${accounts.isAdmin() ? ' · owner' : ''}`
      : '';
    accountCurrent.classList.toggle('hidden', !active);
  }
  if (accountGate) accountGate.classList.toggle('hidden', Boolean(active));
  const ownerGate = document.getElementById('owner-gate');
  if (ownerGate) ownerGate.classList.toggle('is-owner', accounts.isAdmin());
  if (ownerNote) {
    ownerNote.textContent = accounts.isAdmin()
      ? 'Owner powers unlocked · /kick and /ban are live in chat.'
      : 'Only the arena owner needs this.';
  }
  /*
   * There is nothing to reset before a profile exists, and a disabled-looking
   * control under the name field reads as a step you have failed to complete.
   */
  if (accountResetRow) accountResetRow.classList.toggle('hidden', !active);
  if (!active) disarmReset();
  if (active) grantAdminPowers();
}

const setupOverlay = document.getElementById('profile-setup');
const wheelRoot = document.getElementById('natural-wheel');
const affinityRoot = document.getElementById('affinity-picks');
const remainingLabel = document.getElementById('natural-remaining');
const setupContinue = document.getElementById('profile-continue');
const tutorialOverlay = document.getElementById('tutorial-screen');
const tutorialCopy = document.getElementById('tutorial-copy');
let setupBuild = {};
let setupAffinities = [];
let selectedNaturalStat = 'health';

const profileStorageKey = 'mage-arena.player-profile.v1';

function readPlayerProfile() {
  try {
    const profile = JSON.parse(accounts.storage()?.getItem(profileStorageKey) || 'null') || {};
    profile.affinities = Array.isArray(profile.affinities) ? profile.affinities.slice(0, 1) : [];
    return profile;
  } catch {
    return { affinities: [] };
  }
}
function writePlayerProfile(profile) {
  try { accounts.storage()?.setItem(profileStorageKey, JSON.stringify(profile)); } catch { /* local storage may be unavailable */ }
}
function renderProfileSetup() {
  if (!wheelRoot || !affinityRoot) return;
  setupBuild = normalizeNaturalBuild(setupBuild);
  const spent = Object.values(setupBuild).reduce((a, b) => a + b, 0);
  const icons = { health: '♥', agility: '⌁', manaOutput: '✦', manaCapacity: '◈', regeneration: '⟳', manaControl: '◎' };
  wheelRoot.innerHTML = Object.entries(NATURAL_STATS).map(([key, stat]) => {
    const count = setupBuild[key] || 0;
    return `<article class="natural-stat ${selectedNaturalStat === key ? 'is-selected' : ''}" data-stat-card="${key}"><button type="button" class="natural-select" data-select-stat="${key}" aria-pressed="${selectedNaturalStat === key}"><span class="stat-glyph" aria-hidden="true">${icons[key]}</span><b>${stat.label}</b><small>Lv. ${count}</small></button><div class="wheel-counter"><button type="button" data-stat="${key}" data-delta="-1" aria-label="Remove a ${stat.label} point" ${count ? '' : 'disabled'}>−</button><strong>${count}</strong><button type="button" data-stat="${key}" data-delta="1" aria-label="Add a ${stat.label} point" ${spent >= NATURAL_SKILL_POINTS ? 'disabled' : ''}>+</button></div></article>`;
  }).join('');
  remainingLabel.textContent = `${NATURAL_SKILL_POINTS - spent}`;
  const stat = NATURAL_STATS[selectedNaturalStat];
  const allocated = setupBuild[selectedNaturalStat] || 0;
  const total = naturalStatValue(selectedNaturalStat, allocated);
  const next = naturalStatValue(selectedNaturalStat, allocated + 1) - total;
  const currentBase = selectedNaturalStat === 'health' ? 200 : selectedNaturalStat === 'manaCapacity' ? BASE_MAX_MANA : selectedNaturalStat === 'regeneration' ? 3.5 : selectedNaturalStat === 'agility' ? 100 : 100;
  const formatBonus = (amount) => {
    if (selectedNaturalStat === 'health') return `+${Math.round(amount)} HP`;
    if (selectedNaturalStat === 'manaCapacity') return `+${Math.round(amount)} MANA`;
    if (selectedNaturalStat === 'agility') return `+${(amount * 100).toFixed(1)}% move · +${(amount * 40).toFixed(1)}% jump`;
    if (selectedNaturalStat === 'manaControl') return `+${(amount * 100).toFixed(1)}% hitbox · +${(amount * 80).toFixed(1)}% homing`;
    return `+${(amount * 100).toFixed(1)}%`;
  };
  const value = formatBonus(total);
  const nextValue = formatBonus(next);
  const currentLabel = selectedNaturalStat === 'health' ? 'Maximum health' : selectedNaturalStat === 'manaCapacity' ? 'Maximum mana' : selectedNaturalStat === 'agility' ? 'Movement & jump' : selectedNaturalStat === 'regeneration' ? 'Health & mana recovery' : selectedNaturalStat === 'manaControl' ? 'Hitbox size & homing' : 'Spell damage & effects';
  const inspector = document.getElementById('stat-inspector-content');
  if (inspector) inspector.innerHTML = `<div class="inspector-title"><span class="stat-glyph" aria-hidden="true">${icons[selectedNaturalStat]}</span><div><h3>${stat.label}</h3><small>Natural level ${allocated + 1}</small></div></div><p class="inspector-description">${stat.detail}. Every point is permanent, with diminishing returns for each later investment.</p><div class="inspector-values"><div><span>Current ${currentLabel}</span><b>${selectedNaturalStat === 'health' || selectedNaturalStat === 'manaCapacity' ? Math.round(currentBase + total) : value}</b></div><div><span>Next level</span><b>${nextValue}</b></div></div><p class="inspector-total">Allocated benefit <strong>${value}</strong></p>`;
  affinityRoot.innerHTML = Object.entries(ELEMENT_INFO).filter(([key]) => key !== 'arcane').map(([key, info]) => `<button type="button" data-affinity="${key}" aria-pressed="${setupAffinities.includes(key)}">${info.name}</button>`).join('');
  setupContinue.disabled = spent !== NATURAL_SKILL_POINTS || setupAffinities.length === 0;
}
function openProfileSetup() {
  const profile = readPlayerProfile();
  if (profile.naturalBuild && Array.isArray(profile.affinities) && profile.affinities.length) {
    if (profile.tutorialComplete === false) beginTutorial();
    return false;
  }
  setupBuild = normalizeNaturalBuild(profile.naturalBuild || {});
  setupAffinities = Array.isArray(profile.affinities) ? profile.affinities.slice(0, 1) : [];
  renderProfileSetup();
  setupOverlay?.classList.remove('hidden');
  return true;
}
function finishTutorial() {
  const profile = readPlayerProfile();
  profile.tutorialComplete = true;
  writePlayerProfile(profile);
  tutorialOverlay?.classList.add('hidden');
}

function naturalBonuses() {
  const build = normalizeNaturalBuild(readPlayerProfile().naturalBuild || {});
  return {
    maxHealth: 200 + naturalStatValue('health', build.health),
    moveScale: 1 + naturalStatValue('agility', build.agility),
    jumpScale: 1 + naturalStatValue('agility', build.agility) * 0.4,
    outputScale: 1 + naturalStatValue('manaOutput', build.manaOutput),
    maxMana: BASE_MAX_MANA + naturalStatValue('manaCapacity', build.manaCapacity),
    regenScale: 1 + naturalStatValue('regeneration', build.regeneration),
    manaControlScale: 1 + naturalStatValue('manaControl', build.manaControl),
    homingScale: 1 + naturalStatValue('manaControl', build.manaControl) * 0.8,
  };
}

function profileAffinityScale(elements) {
  const profile = readPlayerProfile();
  return 1 + affinityBonus(profile.affinities || [], elements || []);
}
function beginTutorial() {
  document.getElementById('tutorial-title').textContent = 'Your first lesson';
  tutorialCopy.textContent = 'Learn movement, casting, blocking, keywords and consecutive volleys in the offline Training Yard. You can skip now or pause and skip at any time. Your cast discoveries are saved to this profile. Dummies can strike back at close range.';
  tutorialOverlay?.classList.remove('hidden');
}
const lessonPanel = document.getElementById('practice-lesson');
let lessonStartPosition = null;
function renderLesson() {
  const steps = [
    ['1 / 6 · Move', 'Use WASD to move. Click the world to look around.'],
    ['2 / 6 · Bind', 'Hold Shift, type fireball, then release Shift to bind it.'],
    ['3 / 6 · Cast', 'Aim at a dummy. Click the world to regain mouse look if needed, then click to cast Fireball.'],
    ['4 / 6 · Guard', 'Hold F to raise your shield, then release it. Guard halves damage from the front; attacks from behind bypass it. Holding and blocking use mana.'],
    ['5 / 6 · Keywords', 'Hold Shift and type burning fireball. Release Shift, then click to cast. Burning is a power word that boosts a named spell. Repeating a power word gives diminishing returns; element words such as fire shape chants.'],
    ['6 / 6 · Consecutive', 'Hold Shift and type consecutive fireball. Release Shift, then click to cast. The main shot deals 90% of normal damage; each of seven echoes deals 40% of normal damage over 3.5 seconds. The volley costs twice the spell mana, plus any long-line surcharge.'],
  ];
  const current = steps[lesson.step];
  lessonPanel.hidden = !current;
  document.getElementById('pause-skip-lesson').hidden = !current;
  if (current) {
    document.getElementById('lesson-title').textContent = current[0];
    document.getElementById('lesson-copy').textContent = current[1];
  }
}
function lessonAction(action) {
  if (!state.started || state.mode !== 'training' || state.paused || lesson.step < 0) return;
  const result = lesson.action(action);
  if (result === 'complete') {
    finishTutorial();
    hud.toast('Lesson complete! Keep experimenting in the Training Yard.', 'good', 3500);
  }
  if (result) renderLesson();
}
function startLesson() {
  tutorialOverlay.classList.add('hidden');
  if (!accounts.active) return;
  if (state.started) returnToMenu();
  startGame({ mode: 'training' });
  lesson.start();
  lessonStartPosition = player.position.clone();
  renderLesson();
}
document.getElementById('tutorial-next').addEventListener('click', startLesson);
document.getElementById('tutorial-skip').addEventListener('click', finishTutorial);
document.getElementById('replay-tutorial').addEventListener('click', () => {
  if (!accounts.active) { if (accountNote) accountNote.textContent = 'Enter a name before practice.'; return; }
  beginTutorial();
});
document.getElementById('pause-skip-lesson').addEventListener('click', () => {
  lesson.stop(); renderLesson(); finishTutorial();
});

const journalScreen = document.getElementById('journal-screen');
let journalOpener = null;
function openJournal() {
  if (!accounts.active) { if (accountNote) accountNote.textContent = 'Enter a name to view your journal.'; return; }
  journalOpener = document.activeElement;
  const records = discovery.list();
  const starters = document.getElementById('journal-starters');
  const discoveries = document.getElementById('journal-discoveries');
  starters.replaceChildren(); discoveries.replaceChildren();
  for (const spell of BASIC_SPELLS) {
    const li = document.createElement('li');
    const entry = records.find((r) => r.id === spell.id);
    li.textContent = `${spell.name} · ${spell.element} · ${entry ? `cast ${entry.casts} time${entry.casts === 1 ? '' : 's'}` : 'not cast yet'}${spell.kind === 'regen' ? ' · restores health over time on recall' : ''}`;
    starters.append(li);
  }
  for (const entry of records) {
    const li = document.createElement('li');
    const mastery = spellMastery(entry.casts);
    li.textContent = `${entry.name} · ${entry.element} · ${entry.casts} cast${entry.casts === 1 ? '' : 's'} · ${mastery.title}${mastery.next ? ` (next at ${mastery.next})` : ''}`;
    discoveries.append(li);
  }
  if (!records.length) { const li = document.createElement('li'); li.textContent = 'No casts recorded yet. Try a starter spell in the Training Yard.'; discoveries.append(li); }
  document.getElementById('journal-summary').textContent = `${records.length} unique named spell${records.length === 1 ? '' : 's'} cast · ${BASIC_SPELLS.filter((s) => records.some((r) => r.id === s.id)).length} / ${BASIC_SPELLS.length} starters discovered`;
  const achievements = document.getElementById('journal-achievements');
  achievements.replaceChildren();
  for (const goal of discoveryAchievements(records, BASIC_SPELLS.map((spell) => spell.id))) {
    const li = document.createElement('li');
    li.textContent = `${goal.progress >= goal.goal ? '✓' : '○'} ${goal.name} — ${goal.detail} (${goal.progress}/${goal.goal})`;
    achievements.append(li);
  }
  document.getElementById('journal-mastery').textContent = ['fire', 'water', 'earth', 'air', 'light', 'dark'].map((school) => `${ELEMENT_INFO[school].name} ${progression.masteryOf(school)}`).join(' · ');
  journalScreen.classList.remove('hidden');
  document.getElementById('close-journal').focus();
}
function closeJournal() { journalScreen.classList.add('hidden'); journalOpener?.focus(); journalOpener = null; }
document.getElementById('open-journal').addEventListener('click', openJournal);
document.getElementById('pause-journal').addEventListener('click', openJournal);
document.getElementById('close-journal').addEventListener('click', closeJournal);
wheelRoot?.addEventListener('click', (event) => {
  const selector = event.target.closest('button[data-select-stat]');
  if (selector) {
    selectedNaturalStat = selector.dataset.selectStat;
    renderProfileSetup();
    return;
  }
  const button = event.target.closest('button[data-stat]');
  if (!button) return;
  const key = button.dataset.stat;
  selectedNaturalStat = key;
  setupBuild[key] = Math.max(0, (setupBuild[key] || 0) + Number(button.dataset.delta));
  renderProfileSetup();
});
affinityRoot?.addEventListener('click', (event) => {
  const button = event.target.closest('button[data-affinity]');
  if (!button) return;
  const key = button.dataset.affinity;
  setupAffinities = [key];
  renderProfileSetup();
});
setupContinue?.addEventListener('click', () => {
  const profile = readPlayerProfile();
  profile.naturalBuild = normalizeNaturalBuild(setupBuild);
  profile.affinities = [...setupAffinities];
  profile.tutorialComplete = false;
  writePlayerProfile(profile);
  setupOverlay?.classList.add('hidden');
  beginTutorial();
});

function submitAccountName() {
  const raw = accountNameInput ? accountNameInput.value : '';
  const name = String(raw || '').trim();
  if (!name) {
    if (accountNote) accountNote.textContent = 'Pick a name — it is how your save is found.';
    accountNameInput?.focus();
    return false;
  }
  const result = accounts.create(name);
  if (!result.ok) {
    if (accountNote) accountNote.textContent = 'That name cannot be used.';
    return false;
  }
  if (accountNote) {
    accountNote.textContent = result.existing
      ? `Welcome back, ${result.account.name}.`
      : `Save created for ${result.account.name} on this device.`;
  }
  // The tree and wardrobe were built before a profile existed, so they are
  // re-read rather than assumed current: signing in switches which save is live.
  progression.reload?.();
  wardrobe.reload?.();
  refreshAccountUi();
  refreshSpellbook();
  hud.setNameSources?.(nameCatalogue());
  openProfileSetup();
  return true;
}

accountGo?.addEventListener('click', submitAccountName);
accountNameInput?.addEventListener('keydown', (e) => {
  e.stopPropagation();
  if (e.key === 'Enter') {
    e.preventDefault();
    submitAccountName();
  }
});
accountNameInput?.addEventListener('keyup', (e) => e.stopPropagation());

ownerGoButton?.addEventListener('click', submitOwnerCode);
ownerCodeInput?.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') {
    e.preventDefault();
    submitOwnerCode();
  }
});
ownerCodeInput?.addEventListener('keyup', (e) => e.stopPropagation());

accountResetButton?.addEventListener('click', (e) => {
  e.preventDefault();
  resetAccount();
});
/*
 * Do not disarm on blur.
 *
 * Blurring was the obvious way to cancel, and it is wrong: pressing a button
 * with a pointer focuses it on mousedown, and the click then arrives after that
 * focus change. A blur handler therefore cancels the very click that was meant
 * to confirm, and the button looks broken — it arms, then silently disarms
 * before the confirming click is read. The timer and any other click that lands
 * elsewhere are enough to cancel, and both are handled.
 */
document.addEventListener('pointerdown', (e) => {
  if (!resetArmedUntil) return;
  if (e.target === accountResetButton) return;
  disarmReset();
}, true);

refreshAccountUi();
if (accounts.active) openProfileSetup();

document.getElementById('start-button').addEventListener('click', () => {
  /*
   * Entering the arena without a name is refused here rather than at save time.
   * Failing at the button is instant feedback; failing at the first save is a
   * mystery an hour into a session.
   */
  if (!accounts.active) {
    if (accountNote) accountNote.textContent = 'Enter a name first — it is where your progress goes.';
    accountNameInput?.focus();
    return;
  }
  /*
   * Entering the arena now also enters the arena.
   *
   * There used to be a second step: open the multiplayer panel, host a room, read out a
   * five-character code, and have the other person type it in. That is a LAN-party
   * ritual, and in practice it meant most sessions were empty. The server keeps one
   * public room open at all times, so pressing Enter puts you in it — and if the
   * server is not running, the game still plays solo rather than refusing to start.
   */
  startGame({ mode: 'arena' });
  net.enterPublic(accounts.active.name);
});
document.getElementById('train-button').addEventListener('click', () => startGame({ mode: 'training' }));
document.getElementById('open-tree-button').addEventListener('click', () => {
  audio.ui();
  openSkillTree();
});
document.getElementById('pause-tree-button').addEventListener('click', () => {
  audio.ui();
  openSkillTree();
});
document.getElementById('resume-button').addEventListener('click', () => {
  togglePause(false);
  requestLock();
});
document.getElementById('pause-quit-button').addEventListener('click', () => {
  audio.ui();
  returnToMenu();
});
/*
 * The in-game exit button. It reaches `returnToMenu` directly — no pause step
 * first, because the states it can actually be clicked in (cursor free, game
 * running or not locked) are exactly the states where pausing then unpausing
 * would flash a menu on the way out. The click never reaches the canvas, so
 * it cannot double as a cast or a lock request.
 */
document.getElementById('hud-menu-button').addEventListener('click', () => {
  audio.ui();
  returnToMenu();
});

// ---------------------------------------------------------------------------
// Resize
// ---------------------------------------------------------------------------

function onResize() {
  const w = window.innerWidth;
  const h = window.innerHeight;
  renderer.setSize(w, h);
  const preset = QUALITY_PRESETS[settings.get('quality')] || QUALITY_PRESETS.high;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, preset.pixelRatio));
  postfx.setSize(w, h);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}
window.addEventListener('resize', onResize);

// ---------------------------------------------------------------------------
// Main loop
// ---------------------------------------------------------------------------

const timer = new THREE.Timer();
let fpsAccum = 0;
let fpsFrames = 0;
const projected = new THREE.Vector3();
const ambient = { cooldown: 0, orbitalAngle: Math.random() * 6.28 };

function updateCircleLight(result) {
  if (!result) return;
  circleLight.color.copy(result.color);
  circleLight.intensity = result.lightIntensity;
  // Place the light a bit in front of the camera.
  const dir = new THREE.Vector3();
  camera.getWorldDirection(dir);
  circleLight.position.copy(camera.position).addScaledVector(dir, 2.2);
  circleLight.position.y += 0.4;
}

let lastRhymePairs = 0;
let lastChargeBucket = -1;
let lastTypedLength = 0;

/*
 * When the skill tree has been covering the screen long enough that the arena
 * behind it is invisible, stop rendering the 3D scene altogether.
 *
 * The tree is a full-screen overlay with a near-opaque background, so every
 * frame spent drawing the world behind it was a frame stolen from the thing
 * the player is actually looking at — panning and zooming a few thousand DOM
 * nodes. The first moments after opening keep rendering so the overlay's
 * fade-in reveals a live scene; `treeFreezeAt` is the timestamp at which the
 * scene may go still, and it resets the moment the tree closes.
 */
let treeFreezeAt = 0;

function animate() {
  requestAnimationFrame(animate);
  timer.update();
  const dt = Math.min(0.05, timer.getDelta());
  state.time += dt;

  // Player
  player.enabled = !hud.typing && !state.paused && state.started;
  if (state.soloPractice && !state.paused) parkour.update(dt, player, EYE_HEIGHT);
  player.update(dt);
  if (state.soloPractice && parkour.updateCheckpoint(player.position, player.onGround, EYE_HEIGHT)) {
    hud.toast(`Checkpoint ${parkour.checkpoint + 1} reached · press R to return`, 'good', 3000);
  }
  if (lesson.step === 0 && lessonStartPosition && Math.hypot(player.position.x - lessonStartPosition.x, player.position.z - lessonStartPosition.z) >= 0.5) lessonAction('move');

  /*
   * Status effects tick after movement, so a Chill applied this frame already
   * affects this frame's step, and the damage a burn deals lands on the same
   * clock as everything else. A dead player stops ticking — otherwise a burn
   * could keep dealing damage during the respawn and the health bar would
   * flicker back down as it refilled.
   */
  /*
   * `state.started` is the flag that actually means "in the arena"; there is no
   * `state.playing`, and the first version of this block tested one, so the
   * whole status tick was dead code and nothing ever expired.
   */
  if (state.started && !state.arenaDead) {
    const ticked = playerStatus.tick(dt);
    if (ticked.damage > 0 && !net.getState().room) {
      /*
       * Applied as a fraction, not banked into whole points.
       *
       * Health is a float and the bar rounds for display, so there is no reason
       * to accumulate: a first attempt banked `bleedOff` and only paid out once
       * it reached 1, which meant a single stack of Burn — 4.4 damage spread
       * over 4 seconds — never landed a point at all and the bar sat still while
       * the fire ate you. Small sips are also exactly what a DoT should look
       * like: a slow drain rather than a metronome.
       */
      hud.vitals.damage(ticked.damage * playerBuffs.damageTakenScale() * playerStatus.damageTakenScale());
    }
    for (const id of ticked.expired) {
      hud.toast(`${EFFECTS[id].name} faded`, 'info', 900);
    }
    playerBuffs.tick(dt);
  }

  // Enemies carry their own status bags; tick them here so a burn you applied
  // finishes the job while you reload.
  // Mirror the simulation into the HUD once per frame. Cheap when nothing is
  // running, because `setEffects` only touches the DOM when the set changes.
  hud.setEffects(playerStatus.list(), playerBuffs.list());

  for (const d of dummies.list) {
    if (!d.status) continue;
    const ticked = d.status.tick(dt);
    if (ticked.damage > 0 && d.alive) {
      const dealt = Math.floor(ticked.damage);
      if (dealt > 0) {
        d.hp = Math.max(0, d.hp - dealt);
        if (d.hp <= 0) {
          d.alive = false;
          if (d.onDeath) d.onDeath();
        }
      }
    }
  }

  // Body follows the player. In first person the camera sits *inside* the head,
  // so rendering the model would fill the screen with the inside of a hood.
  // The head is hidden in first person; the body remains visible below the camera.
  const speedNow = Math.hypot(player.velocity.x, player.velocity.z);
  // Sit the body under and slightly behind the camera. In first person you
  // should see your own chest and robe when you look down, never your face.
  const back = new THREE.Vector3(Math.sin(player.yaw), 0, Math.cos(player.yaw));
  character.group.position.set(
    camera.position.x + back.x * 0.12,
    camera.position.y - 1.42,
    camera.position.z + back.z * 0.12,
  );
  character.group.rotation.y = player.yaw + Math.PI;

  // Simple walk cycle: arms swing out of phase with the stride.
  const walkPhase = state.time * (6 + speedNow * 0.6);
  const swing = Math.min(1, speedNow / 6) * (player.onGround ? 1 : 0.25);
  character.arms.left.group.rotation.x = Math.sin(walkPhase) * 0.55 * swing;
  character.arms.right.group.rotation.x = -Math.sin(walkPhase) * 0.55 * swing;
  character.arms.left.group.rotation.z = 0.08 + swing * 0.06;
  character.arms.right.group.rotation.z = -0.08 - swing * 0.06;
  character.group.position.y += Math.abs(Math.sin(walkPhase)) * 0.03 * swing;
  character.updateAura(state.time);

  // The sky follows the same spherical domain check as its gameplay effects.
  world.setAltitude(player.position.y, state.soloPractice, dt);
  world.setZoneNight(spells.zoneAt(camera.position).inside, dt);
  // World ambience
  for (const u of world.updaters) u(state.time);

  // Dummies
  dummies.update(dt, camera.position, state.time, spells.minions(), { canAttack: !state.soloPractice });

  /*
   * The guard. F is held, so the shield follows the physical key rather than a
   * toggle — letting go drops it, and losing focus is treated as letting go.
   * Damage is halved by `damageMultiplier`, which is the single place the 50%
   * lives; the flare below is only feedback.
   */
  let shieldUp = state.shieldHeld && !hud.typing && !state.paused && state.started;
  if (shieldUp) {
    const holdSpend = hud.vitals.spendMana(shieldManaCost(dt));
    if (!holdSpend || holdSpend.exhausted) {
      state.shieldHeld = false;
      shieldUp = false;
      hud.toast('Shield dropped · not enough mana', 'warn', 1100, 'shield-mana');
    }
  }
  shield.update(shieldUp, dt);
  if (shieldUp && shield.blocking) lessonAction('guard-raised');

  // Keep the guard readout in step with the physical key.
  if (hud.setGuarding) hud.setGuarding(shieldUp);

  /*
   * There is no basic-spell bar to repaint any more.
   *
   * The cooldowns themselves still exist — `state.basicCooldowns` is what the
   * cast path checks — they simply have nowhere to be drawn. The guard readout
   * is handled above by `hud.setGuarding`, which drives the docked chip.
   */

  /*
   * Incoming swings. Every hit passes through the guard multiplier, so the
   * shield is meaningful without any caller having to know it exists.
   */
  /*
   * Standing in a Mana Zone is 30% less damage taken.
   *
   * Read from the zone itself rather than carried as a buff, because the rule is
   * about *where you are standing*: step out and it stops, with no timer to wait
   * down and nothing to remember. `zoneAt` answers for every zone at once and the
   * strongest wins, so two overlapping zones do not stack into immunity.
   */
  const playerZone = spells.zoneAt?.(player.position) || { damageScale: 1 };
  let shieldCanBlock = shield.blocking;
  for (const hit of dummies.drainHits()) {
    const shieldWasBlocking = shieldCanBlock && facesSource(player.position, player.yaw, hit.from);
    const shieldScale = damageMultiplier(shieldWasBlocking);
    const buffDamageScale = playerBuffs.damageTakenScale?.() ?? 1;
    const statusDamageScale = playerStatus.damageTakenScale();
    if (shieldWasBlocking) {
      const blockedDamage = hit.damage * (1 - shieldScale) * playerZone.damageScale * buffDamageScale * statusDamageScale;
      const blockSpend = hud.vitals.spendMana(shieldManaCost(0, blockedDamage));
      if (!blockSpend || blockSpend.exhausted) {
        state.shieldHeld = false;
        shieldCanBlock = false;
        hud.toast('Shield broken · not enough mana', 'warn', 1100, 'shield-mana');
      }
    }
    /*
     * Two different defences, applied in the order that makes them two
     * mechanics rather than one.
     *
     * The guard and the `damageTaken` buffs *scale* the blow; the absorb pools
     * then *spend themselves* on whatever is left. Applying absorb first would
     * let a percentage reduction soak a blow that a pool had already paid for,
     * and the pool would appear to absorb more than its own size.
     *
     * Absorb is what "tanks damage for you" means: a 40-point pool against a
     * 70-point hit absorbs 40 and the mage takes the remaining 30 (scaled by the
     * guard and zone first). A percentage reduction can never do that — it makes
     * the number smaller without ever fully standing between the blow and you.
     */
    const scaled = hit.damage * shieldScale * playerZone.damageScale * buffDamageScale;
    const soak = playerBuffs.absorbDamage ? playerBuffs.absorbDamage(scaled) : { absorbed: 0, overflow: scaled, broken: [] };
    const taken = soak.overflow;

    if (soak.absorbed > 0) {
      /*
       * Absorbed damage is *felt* but not taken: the screen still shakes, the
       * shield still chimes, and the bar does not move. Saying nothing would
       * make a big hit under an Aegis look like a bug.
       */
      player.shakeCamera(0.08);
      audio.impact('light', 0.45, 0);
      hud.toast(`Absorbed ${Math.round(soak.absorbed)}`, 'light', 700, 'absorb');
    }
    for (const brokenId of soak.broken || []) {
      const name = (playerBuffs.defOf?.(brokenId) || {}).name || 'Shield';
      hud.toast(`${name} shattered`, 'warn', 1100, 'absorb');
      audio.impact('earth', 0.4, 0);
    }

    hud.vitals.damage(taken * playerStatus.damageTakenScale());
    if (shieldWasBlocking) {
      shield.deflect();
      // A short, bright chime and a nudge on the screen: the blow was felt but
      // not taken, and that difference has to be audible and visible.
      player.shakeCamera(0.06);
      // A bright, high chime: the blow landed on the guard, not on you.
      audio.impact('light', 0.5, 0);
    } else if (taken > 0) {
      player.shakeCamera(0.16);
    }
  }

  /*
   * Regeneration from the Heal spell.
   *
   * Health is paid out in even ticks across the duration rather than all at
   * once, so the bar climbs visibly and a hit taken mid-regen still matters. The
   * budget is decremented as it is spent, which keeps the total exact even if a
   * frame is long or short.
   */
  if (state.regen && !net.getState().room) {
    const paid = stepRegen(state.regen, dt);
    if (paid > 0) hud.vitals.heal(paid);
    if (regenDone(state.regen)) state.regen = null;
  }

  // The magic circle always needs its per-frame update; while composing we
  // additionally refresh it with the live analysis of the chant.
  if (hud.typing) {
    const live = currentAnalysis();
    showPreview(live);
    hud.updateLivePreview(live);

    // Tactile feedback while composing.
    const input = hud.el.chantInput;
    if (input.value.length > lastTypedLength) audio.type();
    lastTypedLength = input.value.length;

    if (live.rhymePairs > lastRhymePairs) audio.rhyme();
    lastRhymePairs = live.rhymePairs;

    const bucket = Math.floor(live.charge * 6);
    if (bucket > lastChargeBucket && live.wordCount) audio.charge(live.charge);
    lastChargeBucket = bucket;
  } else {
    lastTypedLength = 0;
  }
  updateCircleLight(magicCircle.update(dt, state.time));

  // Movement rifts live for half a second and then dispose themselves.
  for (let i = rifts.length - 1; i >= 0; i--) {
    if (!rifts[i].update(dt, camera)) rifts.splice(i, 1);
  }

  // The wand breathes, bobs while walking, lifts while chanting, and kicks
  // when a spell leaves it.
  const speed = Math.hypot(player.velocity.x, player.velocity.z);
  wand.update(dt, {
    moving: speed > 0.6 && player.onGround ? 1 : 0,
    speed,
    typing: hud.typing,
    charging: hud.typing ? currentAnalysis().charge : 0,
  });

  /*
   * Multiplayer. `net.update` streams our pose and animates the other mages;
   * `updateArenaHud` keeps the scoreboard honest. Both are no-ops outside the
   * shared arena.
   *
   * Damage is not swept here any more: it is computed inside `spells.update`
   * below, the moment one projectile physically touches another mage's body.
   */
  net.update(dt, state.time);
  updateArenaHud();
  updateParkourGuide();

  // Spells + impacts
  spells.update(dt, state.time);
  // Damage received by dummies is distinct from the swings they land on us.
  for (const hit of dummies.drainDamage()) {
    if (!hit.point || !(hit.amount > 0)) continue;
    confirmHitFeedback();
    projected.copy(hit.point).project(camera);
    if (projected.z < 1) {
      hud.damageNumber(hit.point, { x: (projected.x * 0.5 + 0.5) * window.innerWidth,
        y: (-projected.y * 0.5 + 0.5) * window.innerHeight }, hit.amount, hit.element);
    }
  }
  /*
   * Mana Zone payouts.
   *
   * The zone decides *when* a grant is due (that is arithmetic, and it lives in
   * `skills/ancients.js`); this decides what a grant means in the world — a card
   * on the belt and a spell in the air. Keeping the split there means the timer
   * is testable without a scene and the payout can change without touching the
   * rule.
   */
  for (const event of spells.zoneEvents.splice(0)) {
    if (event.type === 'grant' && event.spell) payZoneGrant(event.spell);
  }
  for (const event of spells.drainEvents()) {
    player.shakeCamera(event.screenShake || 0);
    audio.impact(event.element, event.power || 1, camera.position.distanceTo(event.point));
    // Damage numbers at hit targets
    if (event.hits && event.hits.length) {
      for (const hit of event.hits) {
        const world = hit.target.position.clone();
        world.y += 2.15;
        projected.copy(world).project(camera);
        if (projected.z < 1) {
          const sx = (projected.x * 0.5 + 0.5) * window.innerWidth;
          const sy = (-projected.y * 0.5 + 0.5) * window.innerHeight;
          hud.damageNumber(world, { x: sx, y: sy }, hit.damage, event.element);
        }
      }
      /*
       * One projectile is one cast, however many dummies it clipped, so the
       * training ledger gets the event's own total rather than a row per target.
       */
      const dealt = event.hits.reduce((sum, h) => sum + h.damage, 0);
      const carried = state.lastFiredAnalysis;
      training.record({
        title: event.title || (carried && carried.title) || 'Spell',
        element: event.element,
        damage: dealt,
        strength: carried ? carried.strength : null,
        bare: carried ? carried.bare : false,
        targets: event.hits.length,
      });
    }

    // Player damage numbers are shown only after server confirmation.
  }

  // A cast in progress builds, may be broken, and finally fires.
  stepCast(dt);
  rituals.update(dt);

  // Cooldowns
  if (state.castCooldown > 0) state.castCooldown -= dt;

  /*
   * Vitals. Mana trickles back constantly; health only recovers out of combat,
   * after REGEN_DELAY seconds without taking damage, at REGEN_PER_SECOND. That
   * delay is what makes a fight feel like it has an end, and what stops the
   * player out-sustaining a dummy by simply standing there.
   *
   * The regeneration from the Heal spell is separate and much faster.
   */
  /*
   * Vision is a status too. Mana Overuse closes the fog in at half range —
   * the far ground and the far mages fade a half again sooner — and the same
   * scale runs every frame, so lifting the effect lifts the fog with it. At
   * 1× the values are exactly the world's resting constants.
   */
  const visionScale = playerStatus.visionScale();
  if (scene.fog) {
    scene.fog.near = FOG_NEAR * visionScale;
    scene.fog.far = FOG_FAR * visionScale;
  }

  /*
   * Mana comes back at `BASE_REGEN` per second — halved while Mana Overuse
   * runs, and not at all during a cast lockout or while the guard is active.
   * Count both the initial raise and the blocking fade-out; the separate cast
   * lockout still ticks down while guarding.
   */
  const shielding = shieldUp || shield.blocking;
  const restored = manaRegenStep(manaState, dt, {
    rate: BASE_REGEN * playerStatus.regenScale(),
    max: hud.vitals.maxMana,
    current: hud.vitals.mana,
    shielding,
  });
  if (restored > 0) hud.vitals.restoreMana(restored);
  // A lockout is worth showing: the bar ticks down on its own, but the reason
  // it is *not* moving is invisible unless the HUD says so.
  hud.setManaLockout?.(manaState.lockout, shielding);
  if (!net.getState().room) hud.vitals.tick(dt);

  /*
   * Skip the 3D render while the skill tree fully covers the screen (see
   * `treeFreezeAt`). Everything else in this loop keeps running — the netcode,
   * the vitals and the cast state must not freeze just because the map is up —
   * only the draw call is elided, and it resumes on the very next frame once
   * the tree closes.
   */
  if (skillTree.isOpen()) {
    if (!treeFreezeAt) treeFreezeAt = performance.now() + 450;
  } else if (treeFreezeAt) {
    treeFreezeAt = 0;
  }
  if (shouldRenderScene(performance.now(), treeFreezeAt)) {
    postfx.render();
  }

  // FPS
  fpsAccum += dt;
  fpsFrames += 1;
  if (fpsAccum > 0.5) {
    hud.setFps(Math.round(fpsFrames / fpsAccum));
    fpsAccum = 0;
    fpsFrames = 0;
  }
}

animate();

// Expose for debugging in the console.
// Paint the counters once the page is wired, so the title screen shows the real
// purse rather than the placeholder baked into the HTML.
syncSkillCounters();

window.__mageArena = {
  fireHeldSpell,
  state,
  scene,
  camera,
  player,
  spells,
  dummies,
  magicCircle,
  rituals,
  wand,
  hud,
  shield,
  cosmeticsUi,
  wardrobe,
  summonUi,
  character,
  cover,
  training,
  // Status effect handles, so a probe (and the console) can see exactly what is
  // running on the player and on any dummy without reading private state.
  playerStatus,
  playerBuffs,
  accounts,
  chat,
  net,
  progression,
  // Re-reads the bound spellbook after the tree changes underneath it.
  refreshSpellbook,
  // Exposed so a probe (or the console) can drive a chant end to end without
  // synthesising a keyboard release event.
  submitChant,
  armComposer,
  world,
  skillTree,
  previewMove,
  nameCatalogue,
  fireAbility,
  // The cast pipeline, so a probe can watch a wind-up without simulating input.
  beginCast,
  breakCast,
  castTimeFor,
  stepCast,
  performMove,
  recallSlot,
  effectsFor,
  buffsFor,
  spellbook: () => spellbook,
  refreshSpellbook,
  abilityAnalysis,
  slots,
  castBasic,
  BASIC_SPELLS,
  settings,
  progression,
  skillTree,

  settingsUi,
  net,
  arenaUi,
  analyzeChant,
  spellNameMatches,
  ELEMENT_INFO,
  ARENA_RADIUS,
  groundHeight,
};
