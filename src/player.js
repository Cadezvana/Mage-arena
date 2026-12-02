/**
 * MAGE ARENA — first-person player controller.
 *
 * Pointer-lock mouse look + WASD movement + jump, with a smooth head-bob and
 * step detection. Movement keys are captured by the input layer so they can be
 * suppressed while the player is typing a chant.
 */
import * as THREE from 'three';
import { groundHeight } from './world.js';

const EYE_HEIGHT = 1.68;
const WALK_SPEED = 6.4;
const SPRINT_SPEED = 10.2;
const ACCEL = 46;
const DAMPING = 11;
/*
 * Tuned against the cover table, not chosen by feel.
 *
 * Apex height is v²/2g, so 6.4 m/s peaked at 1.17 m — under the 1.2 m
 * waist-high walls, which meant a jump could never actually clear one even
 * though the collision comment promised it could.
 *
 * Clearing a wall is not just "apex above the top": the body has to stay clear
 * for the whole crossing, which is the wall's depth plus a radius at each end —
 * 1.64 m for the thinnest low wall. At 6.9 m/s the feet only spent 1.30 m above
 * 1.2 m, so a jump still failed at speed. At 7.2 the apex is 1.42 m and the
 * clearance window is 1.90 m, which is enough to vault a low wall at a run
 * while the 1.4 m pieces and the pillars stay solid, so there is still a real
 * distinction between cover you go over and cover you walk around.
 */
const JUMP_SPEED = 7.2;
const GRAVITY = 17.5;
const MAX_PITCH = Math.PI / 2 - 0.04;

export function createPlayer(camera, domElement) {
  const player = {
    camera,
    position: new THREE.Vector3(0, EYE_HEIGHT, 9.5),
    velocity: new THREE.Vector3(),
    yaw: Math.PI,
    pitch: -0.03,
    onGround: true,
    bobPhase: 0,
    stepDistance: 0,
    enabled: true,
    sensitivity: 0.0021,
    invertY: false,
    fovBase: 74,
    fovTarget: 74,
    shake: 0,
    shakeDecay: 6,

    /*
     * Cover, installed by the game once the arena exists. Kept optional so the
     * player can be constructed (and tested) before there is a map.
     */
    collider: null,
    /*
     * Movement modifiers: `{ speed(), gravity() }`, installed by the game.
     * Optional so the controller still runs headless in tests.
     */
    modifiers: null,
  };

  /** How wide the player is, for pushing off walls. */
  const PLAYER_RADIUS = 0.42;
  /*
   * Capsule height for collision, measured from the feet. A shade under the eye
   * height: the camera sits at the top of the head, and the body ends at the
   * crown rather than at the eyeball.
   */
  const PLAYER_HEIGHT = 1.7;

  // The last position that was not inside a wall. Restoring this is how a
  // collision resolves.
  const lastSafe = { x: player.position.x, z: player.position.z };

  /*
   * Input state is a *set of held keys*, not a running total.
   *
   * These used to be counters incremented on every keydown and decremented on
   * keyup. An operating system repeats keydown while a key is held, so holding W
   * pushed `forward` up to 2, 5, 30... and releasing it ran the counter down by one
   * per keyup, which cannot get back to zero. The character then walked forever in
   * whatever direction was last pressed. Held keys in a Set are idempotent: a
   * repeated keydown is a no-op, and one keyup always clears the key.
   */
  const held = new Set();
  let wantJump = false;

  const FORWARD_KEYS = new Set(['KeyW', 'ArrowUp', 'KeyS', 'ArrowDown']);
  const STRAFE_KEYS = new Set(['KeyA', 'ArrowLeft', 'KeyD', 'ArrowRight']);

  const handlers = {};

  // ------------------------------------------------------------------ input
  function onKeyDown(e) {
    // Auto-repeat must not re-trigger a jump, and must not matter at all to
    // direction, which is derived from the held set.
    const repeat = e.repeat === true;
    if (!repeat) held.add(e.code);
    if (e.code === 'Space') {
      if (!repeat) wantJump = true;
      e.preventDefault();
    }
  }

  function onKeyUp(e) {
    held.delete(e.code);
  }

  function onMouseMove(e) {
    if (!player.enabled) return;
    if (document.pointerLockElement !== domElement) return;
    player.yaw -= e.movementX * player.sensitivity;
    player.pitch -= e.movementY * player.sensitivity * (player.invertY ? -1 : 1);
    player.pitch = Math.max(-MAX_PITCH, Math.min(MAX_PITCH, player.pitch));
  }

  function releaseAll() {
    held.clear();
    wantJump = false;
  }

  /** Forward/strafe axis from the held set: -1, 0 or 1. */
  function axis() {
    let forward = 0;
    let strafe = 0;
    for (const code of held) {
      if (code === 'KeyW' || code === 'ArrowUp') forward += 1;
      else if (code === 'KeyS' || code === 'ArrowDown') forward -= 1;
      else if (code === 'KeyA' || code === 'ArrowLeft') strafe -= 1;
      else if (code === 'KeyD' || code === 'ArrowRight') strafe += 1;
    }
    return { forward: Math.max(-1, Math.min(1, forward)), strafe: Math.max(-1, Math.min(1, strafe)) };
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  document.addEventListener('mousemove', onMouseMove);
  document.addEventListener('pointerlockchange', () => {
    if (document.pointerLockElement !== domElement) releaseAll();
  });
  window.addEventListener('blur', releaseAll);

  // ------------------------------------------------------------------ update
  const desired = new THREE.Vector3();
  const forwardVec = new THREE.Vector3();
  const rightVec = new THREE.Vector3();
  const euler = new THREE.Euler(0, 0, 0, 'YXZ');

  player.shakeCamera = (amount) => {
    player.shake = Math.min(1.4, player.shake + amount);
  };

  player.getHeight = (x, z) => Math.max(0, groundHeight(x, z)) + EYE_HEIGHT;

  player.update = (dt) => {
    const t = performance.now() / 1000;
    /*
     * Whenever movement is not allowed, forget the held keys. Without this, a key
     * held at the moment you start typing (or pause) stays "down" forever and the
     * character walks off the moment input resumes — the same runaway symptom
     * from a different direction.
     */
    if (!player.enabled && held.size) releaseAll();

    // Movement vectors on the ground plane.
    forwardVec.set(-Math.sin(player.yaw), 0, -Math.cos(player.yaw));
    rightVec.set(Math.cos(player.yaw), 0, -Math.sin(player.yaw));

    const ax = axis();
    desired.set(0, 0, 0);
    if (player.enabled) {
      desired.addScaledVector(forwardVec, ax.forward);
      desired.addScaledVector(rightVec, ax.strafe);
    }

    const moving = desired.lengthSq() > 0.0001;
    const sprinting = held.has('ShiftLeft') || held.has('ShiftRight');
    /*
     * Speed comes through a hook so buffs and debuffs can bend it without the
     * controller knowing what a Tailwind is. It composes: `modifiers.speed` is
     * a product of the mover's own effects and returns 1 when nothing is on.
     */
    const speedScale = player.modifiers?.speed ? player.modifiers.speed() : 1;
    const maxSpeed = (sprinting ? SPRINT_SPEED : WALK_SPEED) * speedScale;
    if (moving) desired.normalize().multiplyScalar(maxSpeed);

    // Horizontal acceleration toward the desired velocity.
    const accel = player.onGround ? ACCEL : ACCEL * 0.35;
    player.velocity.x += (desired.x - player.velocity.x) * Math.min(1, accel * dt * 0.14);
    player.velocity.z += (desired.z - player.velocity.z) * Math.min(1, accel * dt * 0.14);
    if (!moving && player.onGround) {
      const damp = Math.max(0, 1 - DAMPING * dt);
      player.velocity.x *= damp;
      player.velocity.z *= damp;
    }

    // Jump + gravity.
    if (wantJump && player.onGround && player.enabled) {
      player.velocity.y = JUMP_SPEED;
      player.onGround = false;
    }
    wantJump = false;
    // Hover softens the fall; Mire pulls harder. Both arrive through the same
    // hook, because "how fast do I fall" is a question the controller should not
    // have an opinion about.
    const gravityScale = (player.modifiers?.gravity?.() ?? 1);
    player.velocity.y -= GRAVITY * gravityScale * dt;

    player.position.addScaledVector(player.velocity, dt);

    // Keep the player inside the arena grounds.
    const maxRadius = 118;
    const distFromCenter = Math.hypot(player.position.x, player.position.z);
    if (distFromCenter > maxRadius) {
      const k = maxRadius / distFromCenter;
      player.position.x *= k;
      player.position.z *= k;
    }

    /*
     * Cover is solid, and it is *swept*.
     *
     * The previous version asked "am I inside stone now?" after moving, and if
     * so teleported back to the last position that was clear. Three things were
     * wrong with that, all of them felt in play:
     *
     *   - walking into a wall at any angle stopped you dead, because the whole
     *     move was undone rather than the part pointing into the wall;
     *   - a corner could trap you, since every direction out of it was still
     *     inside stone and so every direction was rejected;
     *   - a fast strafe could step straight over a 0.7 m wall, because only the
     *     arrival point was tested and never the line crossed to reach it.
     *
     * Now the movement segment is cast against the walls, the player is placed
     * at the contact point, and the remaining distance is re-projected along the
     * wall's face. That is ordinary slide collision: you keep your footing along
     * a wall, you cannot pass through one at speed, and a corner simply lets you
     * out at the nearest free surface.
     */
    if (player.collider) {
      // Start from open air: a spawn or a shove can leave us already embedded.
      /*
       * Height matters here, not just for the cast below but for the push-out:
       * a player mid-jump is legitimately above a waist-high wall and must not
       * be shoved sideways by it. `feet` is the eye position minus eye height,
       * so it is the ground contact point of the capsule.
       */
      const feet = player.position.y - EYE_HEIGHT;
      const fixed = player.collider.depenetrateAt(
        player.position.x, player.position.z, PLAYER_RADIUS, feet, PLAYER_HEIGHT,
      );
      player.position.x = fixed.x;
      player.position.z = fixed.z;

      /*
       * Cast the horizontal part of this frame's movement. The vertical part is
       * untouched — jumping over a low wall works because the wall's own height
       * test lives in `blockedAtHeight`, not here.
       */
      const mx = player.position.x - lastSafe.x;
      const mz = player.position.z - lastSafe.z;
      if (mx * mx + mz * mz > 1e-8) {
        const hit = player.collider.circleCastAt(
          lastSafe.x, lastSafe.z, mx, mz, PLAYER_RADIUS, feet, PLAYER_HEIGHT,
        );
        if (hit && hit.t < 1) {
          // Stop just shy of the surface so we are never exactly on it.
          const skin = 1 - Math.min(1, 0.0015 / Math.max(1e-6, Math.hypot(mx, mz)));
          const t = Math.max(0, hit.t * skin);
          let nx2 = lastSafe.x + mx * t;
          let nz2 = lastSafe.z + mz * t;

          if (hit.nx || hit.nz) {
            /*
             * Slide: remove the component of the *remaining* movement that
             * points into the face, then move along what is left.
             *
             * The body is first lifted a hair off the surface along the normal.
             * Without that nudge the next cast starts exactly on the boundary,
             * `circleCast` reports an immediate overlap at t = 0, and every
             * slide is cancelled — the player sticks to the wall instead of
             * running along it, which is the very complaint this rewrite is
             * meant to fix.
             */
            const SKIN = 0.004;
            nx2 += hit.nx * SKIN;
            nz2 += hit.nz * SKIN;

            const remX = mx * (1 - t);
            const remZ = mz * (1 - t);
            const into = remX * hit.nx + remZ * hit.nz;
            if (into < 0) {
              const slideX = remX - hit.nx * into;
              const slideZ = remZ - hit.nz * into;
              // A second cast catches a wall met while sliding around a corner.
              const again = player.collider.circleCastAt(
                nx2, nz2, slideX, slideZ, PLAYER_RADIUS, feet, PLAYER_HEIGHT,
              );
              /*
               * A hit at t = 0 from a standing start means we are still touching;
               * treat it as "no progress along that axis" rather than as a wall
               * in front of us, and let the next frame try again from the nudged
               * position.
               */
              const k = again && again.t < 1 ? Math.max(0, again.t) : 1;
              nx2 += slideX * k;
              nz2 += slideZ * k;
            }
          }
          player.position.x = nx2;
          player.position.z = nz2;
        }
      }

      lastSafe.x = player.position.x;
      lastSafe.z = player.position.z;
    }

    const floor = player.getHeight(player.position.x, player.position.z);
    if (player.position.y <= floor) {
      player.position.y = floor;
      if (player.velocity.y < 0) player.velocity.y = 0;
      player.onGround = true;
    } else {
      player.onGround = false;
    }

    // Head bob while walking.
    const horizontalSpeed = Math.hypot(player.velocity.x, player.velocity.z);
    const movingFast = horizontalSpeed > 0.6 && player.onGround;
    player.bobPhase += dt * (movingFast ? 7.6 + horizontalSpeed * 0.7 : 1.3);
    player.stepDistance += horizontalSpeed * dt;
    const bobAmount = movingFast ? Math.min(0.075, horizontalSpeed * 0.011) : 0.012;
    const bobY = Math.sin(player.bobPhase * 2) * bobAmount;
    const bobX = Math.cos(player.bobPhase) * bobAmount * 0.6;
    const idle = Math.sin(t * 1.2) * 0.008;

    // Camera FOV kick when sprinting.
    player.fovTarget = player.fovBase + (sprinting && movingFast ? 7 : 0);
    camera.fov += (player.fovTarget - camera.fov) * Math.min(1, dt * 6);
    camera.updateProjectionMatrix();

    // Screen shake.
    player.shake = Math.max(0, player.shake - player.shakeDecay * dt);
    const shakeMag = player.shake * player.shake * 0.09;
    const shakeX = (Math.random() - 0.5) * shakeMag;
    const shakeY = (Math.random() - 0.5) * shakeMag;

    camera.position.set(
      player.position.x + bobX + shakeX,
      player.position.y + bobY + idle + shakeY,
      player.position.z,
    );
    euler.set(player.pitch + shakeY * 0.6, player.yaw, shakeX * 0.5);
    camera.quaternion.setFromEuler(euler);

    if (handlers.onStep && player.onGround) {
      const threshold = sprinting ? 2.1 : 1.65;
      if (player.stepDistance > threshold && movingFast) {
        player.stepDistance = 0;
        handlers.onStep(sprinting);
      }
    }
  };

  player.reset = (position = new THREE.Vector3(0, EYE_HEIGHT, 9.5), yaw = Math.PI) => {
    player.position.copy(position);
    player.position.y = player.getHeight(position.x, position.z);
    player.velocity.set(0, 0, 0);
    player.yaw = yaw;
    player.pitch = -0.03;
    player.onGround = true;
  };

  // Aim ray from the eye through the camera's forward direction.
  const aimDir = new THREE.Vector3();
  player.getAimDirection = () => {
    camera.getWorldDirection(aimDir);
    return aimDir.clone();
  };

  /** World position ~1.1m in front of the face, where spells originate. */
  player.getCastOrigin = () => {
    camera.getWorldDirection(aimDir);
    const origin = camera.position.clone().addScaledVector(aimDir, 1.15);
    origin.add(new THREE.Vector3(0, -0.12, 0));
    return origin;
  };

  player.handlers = handlers;
  player.dispose = () => {
    window.removeEventListener('keydown', onKeyDown);
    window.removeEventListener('keyup', onKeyUp);
    document.removeEventListener('mousemove', onMouseMove);
    window.removeEventListener('blur', releaseAll);
  };

  return player;
}
