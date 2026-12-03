/**
 * MAGE ARENA — post-processing: bloom, and the cast flare that rides on it.
 *
 * The whole game is painted with light: additive spell glows, emissive runes,
 * a magic circle made of bright lines, impact flashes. Rendered straight to
 * the canvas, every one of those clips at white — the eye reads "bright", but
 * never "blinding", because there is nowhere for the brightness to *go*.
 *
 * Bloom gives it somewhere to go. The scene is rendered into a half-float
 * target (values above 1.0 survive instead of clipping), the brightest parts
 * bleed outward through a mip chain, and the result is tone-mapped and
 * converted at the very end by an OutputPass — the modern three.js order, and
 * the reason this module leaves `renderer.toneMapping` alone: the renderer
 * skips tone mapping when it draws into a target, and OutputPass applies it
 * once, after the glow has been added.
 *
 * Quality gating lives in the presets (settings.js): `bloomStrength` 0 means
 * no composer at all and a direct `renderer.render`, so the performance
 * preset pays nothing for this file. Switching presets tears the chain down
 * and rebuilds it; nothing leaks across.
 *
 * `pulse(power)` is the flare: every spell release pushes the bloom strength
 * up for a fraction of a second, so a cast — and an ultimate — visibly swells
 * the light of the whole world for a beat. It decays exponentially and is
 * capped, so rapid-fire casts brighten the scene without ever strobing it.
 */
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

export function createPostFX(renderer, scene, camera) {
  let composer = null;
  let bloom = null;
  let enabled = false;

  // Tuned against a bright daylight scene: the sky sits below the threshold
  // and stays crisp, the sun disc sits well above it and glows, and the
  // additive spell layers *accumulate* past it in the half-float target —
  // overlapping glows bloom even when a single one would not.
  const base = { strength: 0.6, radius: 0.55, threshold: 0.8 };

  let pulseAmount = 0;
  let lastNow = performance.now() / 1000;

  function build(samples) {
    const css = renderer.getSize(new THREE.Vector2());
    const pr = renderer.getPixelRatio();
    /*
     * The canvas' own `antialias` flag stops covering the scene once a
     * composer is in the loop — the scene draws into this target, not the
     * screen — so the target carries the multisampling instead.
     */
    const target = new THREE.WebGLRenderTarget(
      Math.max(1, Math.round(css.x * pr)),
      Math.max(1, Math.round(css.y * pr)),
      { type: THREE.HalfFloatType, samples: samples || 0 },
    );
    composer = new EffectComposer(renderer, target);
    composer.setPixelRatio(pr);
    composer.setSize(css.x, css.y);
    composer.addPass(new RenderPass(scene, camera));
    bloom = new UnrealBloomPass(new THREE.Vector2(css.x, css.y), base.strength, base.radius, base.threshold);
    composer.addPass(bloom);
    composer.addPass(new OutputPass());
    enabled = true;
  }

  function teardown() {
    if (!composer) return;
    for (const pass of composer.passes) pass.dispose?.();
    composer.dispose?.();
    composer = null;
    bloom = null;
    enabled = false;
  }

  return {
    /** True when the scene is actually going through the composer. */
    get active() {
      return enabled;
    },

    /**
     * Apply a quality preset. `bloomStrength` of 0 (or absent) means no
     * composer; anything else builds one at that strength.
     */
    setQuality(preset) {
      const strength = preset?.bloomStrength ?? 0;
      if (!(strength > 0)) {
        teardown();
        return;
      }
      base.strength = strength;
      base.radius = preset?.bloomRadius ?? 0.55;
      base.threshold = preset?.bloomThreshold ?? 0.8;
      if (!enabled) build(preset?.samples ?? 4);
      else if (bloom) {
        bloom.strength = base.strength;
        bloom.radius = base.radius;
        bloom.threshold = base.threshold;
      }
    },

    /** Keep the chain in step with the renderer's size and pixel ratio. */
    setSize(width, height) {
      if (!enabled || !composer) return;
      composer.setPixelRatio(renderer.getPixelRatio());
      composer.setSize(width, height);
    },

    /**
     * The cast flare: swell the world's glow for a beat. Called from the
     * magic circle's burst, which every release path passes through.
     */
    pulse(power = 1) {
      pulseAmount = Math.min(1.3, pulseAmount + 0.28 + Math.min(1.6, power || 1) * 0.16);
    },

    /** One frame. Falls back to a plain render when bloom is off. */
    render() {
      const now = performance.now() / 1000;
      const dt = Math.min(0.1, Math.max(0, now - lastNow));
      lastNow = now;
      if (pulseAmount > 0.002) pulseAmount *= Math.exp(-dt * 3.4);
      else pulseAmount = 0;

      if (enabled && composer && bloom) {
        bloom.strength = base.strength + pulseAmount * 0.5;
        composer.render();
      } else {
        renderer.render(scene, camera);
      }
    },
  };
}