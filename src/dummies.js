/**
 * MAGE ARENA — practice targets.
 *
 * Straw training dummies on wooden posts. They wobble when hit, show a damage
 * number, and respawn after a short delay. This gives the spell system something
 * to hit without needing a full combat loop.
 */
import * as THREE from 'three';
import { groundHeight, ARENA_RADIUS } from './world.js';

const MAX_HP = 320;

// Dummy melee. Deliberately gentle and slow: these are training targets, not
// an enemy wave. The point is that damage exists and can be blocked, not that
// the arena is lethal.
const ATTACK_RANGE = 3.4;
const ATTACK_DAMAGE = 12;
const ATTACK_INTERVAL = 2.6;

function createDummy(x, z, index) {
  const group = new THREE.Group();
  const y = Math.max(0, groundHeight(x, z));
  group.position.set(x, y, z);

  const woodMat = new THREE.MeshStandardMaterial({ color: 0x7c5a35, roughness: 0.95 });
  const strawMat = new THREE.MeshStandardMaterial({ color: 0xd9c17a, roughness: 1 });
  const clothMat = new THREE.MeshStandardMaterial({ color: 0x9a6a48, roughness: 0.9 });

  // Post
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 2.1, 8), woodMat);
  post.position.y = 1.05;
  post.castShadow = true;
  group.add(post);

  // Crossbar
  const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 1.5, 8), woodMat);
  bar.rotation.z = Math.PI / 2;
  bar.position.y = 1.75;
  bar.castShadow = true;
  group.add(bar);

  // Body (swings from the post)
  const body = new THREE.Group();
  body.position.y = 1.72;
  group.add(body);

  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.34, 0.7, 4, 10), strawMat);
  torso.position.y = -0.15;
  torso.castShadow = true;
  body.add(torso);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.25, 12, 10), strawMat);
  head.position.y = 0.62;
  head.castShadow = true;
  body.add(head);

  const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.14, 12), clothMat);
  belt.position.y = -0.32;
  body.add(belt);

  // Arms
  for (const side of [-1, 1]) {
    const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.09, 0.62, 3, 8), strawMat);
    arm.position.set(side * 0.42, 0.02, 0);
    arm.rotation.z = side * 0.45;
    arm.castShadow = true;
    body.add(arm);
  }

  // Target rings on the chest
  const targetMat = new THREE.MeshStandardMaterial({
    color: 0xc94b3a,
    roughness: 0.8,
    emissive: 0x300a05,
    emissiveIntensity: 0.2,
  });
  const targetRing = new THREE.Mesh(new THREE.TorusGeometry(0.19, 0.035, 8, 20), targetMat);
  targetRing.position.set(0, 0.22, 0.33);
  body.add(targetRing);
  const bullseye = new THREE.Mesh(new THREE.CircleGeometry(0.07, 12), targetMat);
  bullseye.position.set(0, 0.22, 0.36);
  body.add(bullseye);

  const healthBack = new THREE.Mesh(
    new THREE.PlaneGeometry(1, 0.1),
    new THREE.MeshBasicMaterial({ color: 0x1a1a1a, transparent: true, opacity: 0.65 }),
  );
  healthBack.position.y = 2.6;
  healthBack.rotation.y = 0;
  group.add(healthBack);

  const healthBar = new THREE.Mesh(
    new THREE.PlaneGeometry(1, 0.1),
    new THREE.MeshBasicMaterial({ color: 0x9ff06a }),
  );
  healthBar.position.y = 2.6;
  healthBar.position.z = 0.001;
  group.add(healthBar);

  const state = {
    index,
    position: group.position.clone(),
    group,
    body,
    healthBar,
    healthBack,
    hp: MAX_HP,
    maxHp: MAX_HP,
    alive: true,
    radius: 0.6,
    hitHeight: 1.8,
    swing: 0,
    swingVel: 0,
    tilt: 0,
    tiltVel: 0,
    deadTimer: 0,
    flash: 0,
    bobPhase: Math.random() * Math.PI * 2,
    // A training dummy that is standing there doing nothing makes a shield
    // meaningless, so each one takes a slow swing at anything within reach.
    attackCd: 1.2 + Math.random() * 2.4,
    lunge: 0,
    // Swings landed this frame, drained by the game loop each tick.
    hits: [],
  };

  state.damage = (amount, meta = {}) => {
    if (!state.alive) return;
    state.hp = Math.max(0, state.hp - amount);
    state.flash = 0.22;
    // Knockback wobble, direction derived from hit.
    const dir = meta.direction || new THREE.Vector3(0, 0, 1);
    const local = dir.clone().setY(0).normalize();
    const side = local.x * -Math.sin(group.rotation.y) + local.z * -Math.cos(group.rotation.y);
    state.swingVel += (side || (Math.random() - 0.5)) * Math.min(0.4, amount * 0.004 + 0.14);
    state.tiltVel += (Math.random() - 0.5) * 0.2 + 0.05;
    if (state.hp <= 0) {
      state.alive = false;
      state.deadTimer = 2.8;
    }
  };

  state.healthRatio = () => state.hp / state.maxHp;

  state.setHealthVisible = (vis) => {
    state.healthBar.visible = vis;
    state.healthBack.visible = vis;
  };
  state.setHealthVisible(false);

  state.update = (dt, cameraPos, elapsed, minions = [], canAttack = true) => {
    if (!state.alive) {
      state.deadTimer -= dt;
      const k = Math.max(0, Math.min(1, state.deadTimer / 0.5));
      group.rotation.z += (1.42 - group.rotation.z) * Math.min(1, dt * 7);
      body.scale.setScalar(Math.max(0.001, k));
      body.visible = k > 0.01;
      if (state.deadTimer <= 0) {
        state.alive = true;
        state.hp = MAX_HP;
        group.rotation.z = 0;
        body.scale.setScalar(1);
        body.visible = true;
        state.flash = 0;
      }
      return;
    }

    // Spring physics for the swinging torso.
    state.swingVel += -state.swing * 34 * dt - state.swingVel * 3.4 * dt;
    state.swing += state.swingVel * dt;
    body.rotation.x = -state.swing;

    state.tiltVel += -state.tilt * 22 * dt - state.tiltVel * 3.0 * dt;
    state.tilt += state.tiltVel * dt;
    body.rotation.z = state.tilt;

    body.position.y = 1.72 + Math.sin(elapsed * 1.6 + state.bobPhase) * 0.02;

    // Flash white when hit.
    if (state.flash > 0) {
      state.flash = Math.max(0, state.flash - dt);
      const f = state.flash / 0.22;
      strawMat.emissive.setRGB(f * 0.9, f * 0.65, f * 0.2);
      strawMat.emissiveIntensity = 1;
    } else {
      strawMat.emissiveIntensity = 0;
    }

    // ---------------------------------------------------------- melee
    // A dummy within arm's reach of the player winds up and swings on a slow
    // cycle. The lunge is purely cosmetic; the damage is reported in `hits`
    // for the caller to apply, so all the damage maths stays in one place.
    const toPlayer = cameraPos.clone().setY(group.position.y);
    let reach = toPlayer.distanceTo(group.position);
    let victim = null;
    for (const minion of minions) {
      if (!minion.alive) continue;
      const distance = Math.hypot(minion.position.x - group.position.x, minion.position.z - group.position.z);
      if (distance < reach) { reach = distance; victim = minion; }
    }
    state.lunge = Math.max(0, state.lunge - dt * 4);
    if (canAttack && reach < ATTACK_RANGE) {
      state.attackCd -= dt;
      if (state.attackCd <= 0) {
        state.attackCd = ATTACK_INTERVAL;
        state.lunge = 1;
        if (victim) victim.takeDamage(ATTACK_DAMAGE);
        else state.hits.push({
          index: state.index,
          damage: ATTACK_DAMAGE,
          from: group.position.clone(),
        });
      }
    } else {
      // Out of reach: hold the swing rather than banking up attacks, so a
      // player who backs off is not immediately hit on return.
      state.attackCd = Math.max(state.attackCd, ATTACK_INTERVAL * 0.5);
    }
    if (state.lunge > 0) {
      body.rotation.x = -state.swing - state.lunge * 0.22;
    }

    // Hide the body when it falls.
    const dist = cameraPos.distanceTo(group.position);
    state.setHealthVisible(dist < 42 && state.hp < state.maxHp);

    const ratio = state.healthRatio();
    healthBar.scale.x = Math.max(0.001, ratio);
    healthBar.position.x = -(1 - ratio) * 0.5;
    healthBar.material.color.setHSL(0.09 + ratio * 0.24, 0.85, 0.55);

    // Bar faces the player.
    healthBar.quaternion.copy(cameraPos ? group.quaternion : group.quaternion);
    healthBack.quaternion.copy(healthBar.quaternion);
  };

  group.traverse((o) => {
    if (o.isMesh) {
      o.castShadow = true;
      o.receiveShadow = true;
    }
  });

  return state;
}

export function createDummies(scene) {
  const dummies = [];
  const count = 7;
  let enabled = true;

  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2 + 0.32;
    const r = ARENA_RADIUS * 0.55 + (i % 2) * 3.2;
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r;
    const d = createDummy(x, z, i);
    // Turn to face the arena centre.
    d.group.rotation.y = Math.atan2(-x, -z);
    scene.add(d.group);
    dummies.push(d);
  }

  return {
    list: dummies,
    update(dt, cameraPos, elapsed, minions = [], { canAttack = true } = {}) {
      if (!enabled) return;
      for (const d of dummies) d.update(dt, cameraPos, elapsed, minions, canAttack);
    },
    /**
     * Every swing that has landed since the last drain.
     *
     * The queue is cleared *here* rather than at the top of `update`, so a hit
     * pushed by anything else — a scripted test, a future trap — survives the
     * frame instead of being wiped before the game loop reads it.
     */
    drainDamage() {
      const out = [];
      for (const dummy of dummies) {
        if (dummy.receivedHits?.length) out.push(...dummy.receivedHits.splice(0));
      }
      return out;
    },
    drainHits() {
      const out = [];
      for (const d of dummies) {
        if (d.hits.length) {
          out.push(...d.hits);
          d.hits.length = 0;
        }
      }
      return out;
    },
    respawnAll() {
      if (!enabled) return;
      for (const d of dummies) {
        d.alive = true;
        d.hp = d.maxHp;
        d.group.rotation.z = 0;
        d.body.scale.setScalar(1);
        d.body.visible = true;
      }
    },

    /**
     * Show or hide the whole practice yard.
     *
     * A duel is between mages. Leaving six straw men standing in the arena does
     * three kinds of harm at once: they eat spells aimed at the other player,
     * they pad the aim assist (which picks the nearest thing in a cone), and
     * they make it impossible to tell at a glance whether the figure at range is
     * a person. So online play takes them off the field entirely — not just
     * marked dead, which still leaves the bodies drawn.
     *
     * `setEnabled(false)` is the opposite of `respawnAll`: it parks the group out
     * of sight and drops them from the target list, so nothing downstream has to
     * special-case "dead" dummies that are still standing there.
     */
    setEnabled(on) {
      enabled = Boolean(on);
      for (const d of dummies) {
        d.group.visible = enabled;
        d.alive = enabled;
        if (!enabled) {
          d.hits.length = 0;
          if (d.receivedHits) d.receivedHits.length = 0;
        }
        if (enabled) {
          d.hp = d.maxHp;
          d.group.rotation.z = 0;
          d.body.scale.setScalar(1);
          d.body.visible = true;
        }
      }
    },
  };
}
