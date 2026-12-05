/**
 * MAGE ARENA — the ritual layer.
 *
 * The geometry lives in `fieldfx.js` (`buildRitualTether`, `buildRitualEcho`).
 * This file is the *booking*: who owns those sets, when one is allowed to exist,
 * and what happens to it when a cast is interrupted, fired, or simply lost.
 *
 * It exists as its own module for one reason. A cast can end in four ways —
 * completed, broken by fast movement, interrupted by damage, or dropped because the
 * player died mid-wind-up — and every one of those paths already lives in
 * `main.js` among a dozen other concerns. Putting the "and take the circles down"
 * step in each of them is how you end up with a ring of light left standing in
 * the arena after a death. The bookkeeping is centralised so a new ending only
 * has to say `finish()`.
 *
 * Nothing here allocates while idle: with no cast running the update is a
 * length check on an empty array.
 */

import { buildRitualTether, buildRitualEcho, ritualForTier, hasRitual } from './fieldfx.js';

/**
 * How far in front of the caster the echo's leading circles are placed, as a
 * multiple of the spell's own radius. Kept here so the shape of a ritual is one
 * number, not a scatter of offsets in the call site.
 */
const ECHO_SPREAD = 1.7;

/** @param {THREE.Scene} scene */
export function createRituals(scene) {
  /** The tether bound to the cast in progress, or null. */
  let tether = null;
  /** Echoes that are still playing out. */
  const echoes = [];
  /** Guards against starting a tether twice for one cast. */
  let castKey = null;

  /**
   * Begin the ritual for a cast that is winding up.
   *
   * Does nothing for tiers below the band — `hasRitual` is the single place that
   * decides, so the cast time and the circles cannot disagree about whether a
   * spell is major.
   *
   * @param {{ tier?: string, color?: number, accent?: number, position?: {x:number,y:number,z:number}, reach?: number }} spec
   * @returns {boolean} whether a tether was created
   */
  function begin({ tier, color = 0xffffff, accent = 0xffffff, position = null, reach = 1.6 } = {}) {
    if (!hasRitual(tier)) return false;
    if (tether) return false;
    const key = `${tier}:${Math.round((position?.x || 0) * 10)}:${Math.round((position?.z || 0) * 10)}`;
    if (castKey === key) return false;
    castKey = key;

    tether = buildRitualTether(scene, { color, accent, tier, reach });
    if (position) tether.group.position.set(position.x, 0, position.z);
    return true;
  }

  /**
   * Advance the tether with the cast.
   *
   * The tether is parented to the world, not to the player, so it has to be told
   * where the caster stands — a circle drawn on the floor that then slides out
   * from under your feet is worse than no circle at all.
   *
   * @param {number} dt
   * @param {number} k completion 0..1
   * @param {{x:number,y:number,z:number}} position the caster's feet
   */
  function step(dt, k, position) {
    if (!tether) return;
    if (position) tether.group.position.set(position.x, 0, position.z);
    tether.update(dt, k);
  }

  /**
   * The spell fired. Hand the tether its flare and open the echo in the world.
   *
   * @param {{ tier?: string, color?: number, accent?: number,
   *           caster?: {x:number,z:number}, at?: Array<{x:number,z:number}>,
   *           radius?: number }} spec
   */
  function release({ tier, color = 0xffffff, accent = 0xffffff, caster = null, at = [], radius = 2.2 } = {}) {
    castKey = null;
    if (tether) {
      tether.release();
      // It now runs its own death animation; `update` retires it.
      if (echoes) echoes.push({ kind: 'tether', set: tether, life: 0.5 });
      tether = null;
    }

    const spec = ritualForTier(tier);
    if (spec.echo <= 0) return null;
    if (!caster) return null;

    /*
     * Grand tiers draw grander circles on the ground.
     *
     * The `radius` handed in is sized for the caster's own ritual; an ultimate
     * or ancient's release field is scaled by how much wider its tether ring
     * opens (normalised against the old ultimate value), so the ground record
     * of a Worldbreaker is a field of big circles rather than the master-sized
     * one. Master and below get `1` — unchanged.
     */
    const ringScale = Math.max(1, spec.ring / 2.5);
    const echoRadius = radius * ringScale;

    /*
     * Where the echo's circles go.
     *
     * The caster's own circle is always the first, because the ground under the
     * caster is the one piece of floor they are guaranteed to be looking at.
     * The rest are spread around the thing the spell was aimed at, on a ring of
     * their own, so a nuke leaves a *field* of circles rather than a single ring.
     */
    /*
     * The caster's own circle is placed a little *behind* them, not under them.
     *
     * Under the feet is the geometrically obvious choice and the worst one to
     * look at: the camera sits about 1.7m above the head, so a two-metre circle
     * centred on the player fills the lower half of the frame and hides the
     * thing it is decorating. Pushed back along the direction the camera came
     * from, it reads as the ritual's anchor behind you while the circles that
     * matter — the ones at the impact — are all in front.
     */
    const positions = [{
      x: caster.x - (caster.facing?.x || 0) * 1.9,
      y: 0,
      z: caster.z - (caster.facing?.z || 0) * 1.9,
    }];
    const centers = Array.isArray(at) ? at.filter(Boolean) : [];
    if (centers.length) {
      const c = centers[0];
      const n = Math.max(1, Math.min(spec.echo - 1, 6));
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2 + 0.4;
        positions.push({
          x: c.x + Math.cos(a) * echoRadius * ECHO_SPREAD * 0.55,
          y: 0,
          z: c.z + Math.sin(a) * echoRadius * ECHO_SPREAD * 0.55,
        });
      }
    } else {
      // No aim point — the spell fired into the air or landed on the caster.
      const n = Math.max(0, Math.min(spec.echo - 1, 4));
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2 + 0.6;
        positions.push({
          x: caster.x + Math.cos(a) * echoRadius * ECHO_SPREAD,
          y: 0,
          z: caster.z + Math.sin(a) * echoRadius * ECHO_SPREAD,
        });
      }
    }

    const echo = buildRitualEcho(scene, {
      color,
      accent,
      tier,
      // The anchor behind the caster is drawn a little smaller than the rest so
      // it cannot dominate the frame from close range.
      radius: echoRadius,
      life: 1.5,
      at: positions,
      scales: positions.map((_, i) => (i === 0 ? 0.5 : 1)),
    });
    echoes.push({ kind: 'echo', set: echo, life: 1.5 });
    return echo;
  }

  /**
   * The cast ended without firing — moved too quickly, interrupted, or dropped.
   *
   * The tether is taken down immediately rather than flared: a break should read
   * as the ritual *failing*, and a bright flare would be indistinguishable from
   * a success at a glance.
   */
  function abort() {
    castKey = null;
    if (tether) {
      tether.dispose();
      tether = null;
    }
  }

  /**
   * Advance everything that is still on screen.
   *
   * Echoes and dying tethers retire themselves when their own animation says
   * they are finished, so nothing here needs a timer of its own.
   */
  function update(dt) {
    if (tether) tether.update(dt, tether.progress);
    for (let i = echoes.length - 1; i >= 0; i--) {
      const e = echoes[i];
      if (e.kind === 'tether') {
        e.set.tickRelease(dt);
        if (e.set.finished || e.life <= 0) {
          e.set.dispose();
          echoes.splice(i, 1);
        } else {
          e.life -= dt;
        }
      } else {
        e.set.update(dt);
        if (e.set.finished) {
          e.set.dispose();
          echoes.splice(i, 1);
        }
      }
    }
  }

  function clear() {
    castKey = null;
    if (tether) {
      tether.dispose();
      tether = null;
    }
    for (const e of echoes) e.set.dispose?.();
    echoes.length = 0;
  }

  return {
    begin,
    step,
    release,
    abort,
    update,
    clear,
    /** Whether a tether is currently bound to a cast. */
    get active() {
      return Boolean(tether);
    },
    /** How many circles are currently drawn on the floor, for tests and probes. */
    get circlesOnFloor() {
      const live = tether ? tether.count : 0;
      return live + echoes.reduce((n, e) => n + (e.set.count || e.set.group?.children?.length || 0), 0);
    },
    get echoCount() {
      return echoes.length;
    },
  };
}
