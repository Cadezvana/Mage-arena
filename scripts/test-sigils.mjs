/**
 * Headless tests for the consecutive sigil rig in `circle.js`.
 *
 * The sigils are the on-screen halves of the consecutive volley: two smaller
 * circles that snap in beside the hero circle when the word is spoken, stay
 * for the volley window, kick when a shot leaves through them, and fold away
 * on their own when the window is up. They wear the main circle's *base
 * colour* — one hue, live — while the gold belongs to the word itself (the
 * typed word in the chant mirror, the halo around the hero circle). The bolts
 * they throw are arithmetic (see `test-sphere.mjs`); this file is the
 * *picture's* contract:
 *
 *   - they exist, hidden, built once at construction;
 *   - `openVolley` makes them appear beside the hero circle, in its base
 *     colour — `setAnalysis` recolouring the hero drags them with it;
 *   - a *rest* analysis that lands while the volley lives never washes the
 *     palette out — the fireball stays red through the whole stream, and a
 *     fresh chant always wins the palette back;
 *   - `volleyMuzzle(side)` is a real place in front of the camera, one sigil
 *     left and one right — where a bolt's origin is read from;
 *   - `volleyWindow(seconds)` streams for that long and folds away by itself;
 *   - `closeVolley` withdraws them at once, and nothing ever goes NaN.
 *
 * The rune discs bake canvas textures, so a minimal 2D-context stub stands in
 * for the DOM: every call the generator makes is a no-op, and only gradients
 * need to report colour stops.
 *
 * Run with: npm run test:sigils
 */
import assert from 'node:assert/strict';

// --- the stub ----------------------------------------------------------------
const ctxStub = () =>
  new Proxy(
    {},
    {
      get(_t, prop) {
        if (prop === 'createRadialGradient' || prop === 'createLinearGradient') {
          return () => ({ addColorStop() {} });
        }
        if (prop === 'measureText') return () => ({ width: 10 });
        if (typeof prop === 'symbol') return undefined;
        return () => {};
      },
      set() {
        return true;
      },
    },
  );

globalThis.document = {
  createElement(tag) {
    if (tag !== 'canvas') throw new Error(`unexpected element: ${tag}`);
    return { width: 0, height: 0, getContext: () => ctxStub() };
  },
};

const THREE = await import('three');
const { createMagicCircle, CONSECUTIVE_SIGIL_X } = await import('../src/circle.js');

const results = [];
let failed = 0;

function test(name, fn) {
  try {
    fn();
    results.push({ name, ok: true });
  } catch (err) {
    failed += 1;
    results.push({ name, ok: false, err });
  }
}

/** A camera at the origin looking down -Z, and the circle rig on it. */
function rig() {
  const camera = new THREE.PerspectiveCamera(75, 16 / 9, 0.1, 500);
  const api = createMagicCircle(camera);
  camera.updateMatrixWorld(true);
  // The sigils are the two groups parked at x = ±CONSECUTIVE_SIGIL_X.
  const sides = api.group.children.filter(
    (c) => c.isGroup && Math.abs(Math.abs(c.position.x) - CONSECUTIVE_SIGIL_X) < 1e-9,
  );
  return { camera, api, sides };
}

function step(api, frames, dt = 1 / 60) {
  for (let i = 0; i < frames; i++) api.update(dt, i * dt);
}

function opacities(group) {
  const out = [];
  group.traverse((obj) => {
    if (obj.material && typeof obj.material.opacity === 'number') out.push(obj.material.opacity);
  });
  return out;
}

test('each sigil is the hero circle itself, smaller', () => {
  const { api, sides } = rig();
  for (const side of sides) {
    // The hero's resting stack: core bloom, outer rune disc, mid disc, inner
    // sigil — four textured planes.
    let planes = 0;
    let sprites = 0;
    let points = 0;
    side.traverse((obj) => {
      if (obj.isSprite) sprites += 1;
      else if (obj.isPoints) points += 1;
      else if (obj.isMesh && obj.geometry?.type === 'PlaneGeometry') planes += 1;
    });
    assert.equal(planes, 4, 'core, outer, mid and inner — the same four layers as the hero');
    assert.equal(sprites, 8, 'the shard constellation');
    assert.equal(points, 1, 'the particle halo');
    // A third of the hero's size, give or take the breath.
    assert.ok(side.scale.x > 0.35 && side.scale.x < 0.5, `sigil scale ${side.scale.x}`);
  }
});

test('the sigils are built hidden, one to a side', () => {
  const { api, sides } = rig();
  assert.equal(sides.length, 2, 'two sigils, built once at construction');
  for (const side of sides) {
    assert.equal(side.visible, false, 'hidden until the word is spoken');
    for (const o of opacities(side)) assert.equal(o, 0);
  }
  step(api, 30);
  assert.equal(sides[0].visible, false, 'and they stay hidden with no volley');
});

test('openVolley lights them beside the hero circle, in its own colour', () => {
  const { api, sides } = rig();
  api.openVolley();
  step(api, 40);
  for (const side of sides) {
    assert.equal(side.visible, true, 'the sigil is on screen');
    const ops = opacities(side);
    assert.ok(Math.max(...ops) > 0.3, `the sigil actually shows (max opacity ${Math.max(...ops)})`);
    for (const o of ops) {
      assert.ok(Number.isFinite(o) && o >= 0 && o <= 1, 'opacity stays legal');
    }
    // One hue, live: the whole rig wears the main circle's base colour —
    // every layer the same colour, because there is only one colour to wear.
    const colors = [];
    side.traverse((obj) => {
      if (obj.material?.color) colors.push(obj.material.color.getHex());
    });
    assert.ok(colors.length > 0, 'the sigil has painted parts');
    for (const hex of colors) {
      assert.equal(hex, colors[0], `every layer wears the same hue (got ${hex} vs ${colors[0]})`);
    }
    // With no chant named yet, that hue is the hero circle's resting base.
    assert.equal(colors[0], 0x9a7cff, 'the arcane resting base');
  }
});

test('recolouring the hero circle drags the sigils with it', () => {
  const { api, sides } = rig();
  api.openVolley();
  step(api, 40);
  api.setAnalysis({
    element: 'fire',
    elementInfo: { id: 'fire' },
    wordCount: 4,
    charge: 0.8,
    power: 2,
    tier: 'master',
  });
  step(api, 10);
  for (const side of sides) {
    const colors = [];
    side.traverse((obj) => {
      if (obj.material?.color) colors.push(obj.material.color.getHex());
    });
    assert.ok(colors.includes(0xff3b00), 'the sigils wear the fire base colour');
    for (const hex of colors) {
      assert.equal(hex, 0xff3b00, `one hue, live — no layer left behind (got ${hex})`);
    }
  }
});

test('the rest analysis at fire time never washes the volley colour out', () => {
  // The exact game flow: the word opens the sigils, the chant names fire,
  // the spell fires — and firing clears the composer, which lands in
  // setAnalysis as an empty rest analysis in the same tick. The stream is
  // still in the air, the hero circle is held alight, and the palette must
  // not snap to the resting violet mid-flight.
  const { api, sides } = rig();
  api.openVolley();
  api.setAnalysis({
    element: 'fire', elementInfo: { id: 'fire' },
    wordCount: 4, charge: 0.8, power: 2,
  });
  api.volleyWindow(3);
  step(api, 30);
  api.setAnalysis({
    element: 'arcane', elementInfo: { id: 'arcane' },
    wordCount: 0, charge: 0, power: 1,
  });
  step(api, 10);
  for (const side of sides) {
    const colors = [];
    side.traverse((obj) => {
      if (obj.material?.color) colors.push(obj.material.color.getHex());
    });
    assert.ok(colors.length > 0, 'the sigil has painted parts');
    for (const hex of colors) {
      assert.equal(hex, 0xff3b00, `still the fire base after the rest (got ${hex})`);
    }
  }
});

test('a fresh chant mid-volley wins the palette back', () => {
  const { api, sides } = rig();
  api.openVolley();
  api.setAnalysis({
    element: 'fire', elementInfo: { id: 'fire' },
    wordCount: 4, charge: 0.8, power: 2,
  });
  api.volleyWindow(3);
  step(api, 20);
  // The player is already typing the next spell: words, an element — this
  // always beats the hold, because the player has moved on.
  api.setAnalysis({
    element: 'water', elementInfo: { id: 'water' },
    wordCount: 3, charge: 0.5, power: 1,
  });
  step(api, 10);
  for (const side of sides) {
    const colors = [];
    side.traverse((obj) => {
      if (obj.material?.color) colors.push(obj.material.color.getHex());
    });
    for (const hex of colors) {
      assert.equal(hex, 0x0088ff, `the new chant recolours the sigils (got ${hex})`);
    }
  }
});

test('once the volley has folded, the rest analysis recolors again', () => {
  const { api } = rig();
  api.openVolley();
  api.setAnalysis({
    element: 'fire', elementInfo: { id: 'fire' },
    wordCount: 4, charge: 0.8, power: 2,
  });
  api.volleyWindow(0.3);
  step(api, 90); // the window, the hold and the fold all expire
  api.setAnalysis({
    element: 'arcane', elementInfo: { id: 'arcane' },
    wordCount: 0, charge: 0, power: 1,
  });
  step(api, 10);
  // The gate is lifted: a new volley opens in the resting colour, because
  // the cosmetic resting base is back in charge.
  api.openVolley();
  step(api, 40);
  const side = api.group.children.find(
    (c) => c.isGroup && Math.abs(Math.abs(c.position.x) - CONSECUTIVE_SIGIL_X) < 1e-9,
  );
  const colors = [];
  side.traverse((obj) => {
    if (obj.material?.color) colors.push(obj.material.color.getHex());
  });
  for (const hex of colors) {
    assert.equal(hex, 0x9a7cff, `back to the resting base (got ${hex})`);
  }
});

test('the muzzle is a real place in front of the camera, one sigil to a side', () => {
  const { api } = rig();
  api.openVolley();
  step(api, 40);
  const left = api.volleyMuzzle(-1);
  const right = api.volleyMuzzle(1);
  assert.ok(left.isVector3 && right.isVector3);
  for (const m of [left, right]) {
    assert.ok(Number.isFinite(m.x) && Number.isFinite(m.y) && Number.isFinite(m.z));
    assert.ok(m.z < -1, 'the muzzle is in front of the camera, not behind it');
  }
  assert.ok(left.x < -0.5, 'the left sigil is to the left');
  assert.ok(right.x > 0.5, 'the right sigil is to the right');
  assert.ok(Math.abs(left.x) > 0.8 && Math.abs(right.x) > 0.8, 'well clear of the hero circle');
});

test('a shot kicks its sigil without breaking the fade', () => {
  const { api, sides } = rig();
  api.openVolley();
  step(api, 40);
  const before = Math.max(...opacities(sides[0]));
  api.volleyKick(-1);
  step(api, 2);
  const after = Math.max(...opacities(sides[0]));
  assert.ok(after >= before, 'the kick brightens the sigil that fired');
  step(api, 60);
  for (const side of sides) {
    for (const o of opacities(side)) {
      assert.ok(Number.isFinite(o) && o >= 0 && o <= 1, 'the kick decays back inside legal range');
    }
  }
});

test('the typed word makes the main circle glow gold', () => {
  const { api } = rig();
  const halo = api.group.children.find(
    (c) => c.isMesh && Math.abs(c.position.z + 0.04) < 1e-9,
  );
  assert.ok(halo, 'the halo exists, behind the hero disc');
  assert.equal(halo.visible, false, 'dark while the word is not being typed');
  api.setConsecutiveGlow(true);
  step(api, 30);
  assert.equal(halo.visible, true, 'the word lights it');
  assert.ok(halo.material.opacity > 0.02, 'and it actually shows');
  assert.equal(halo.material.color.getHex(), 0xffd166, 'in gold');
  api.setConsecutiveGlow(false);
  step(api, 60);
  assert.ok(halo.material.opacity < 0.01, 'deleting the word lets it breathe out');
});

test('the main circle stays active through the fire time', () => {
  const { api } = rig();
  api.setAnalysis({
    element: 'fire', elementInfo: { id: 'fire' },
    wordCount: 3, charge: 0.6, power: 1,
  });
  step(api, 30);
  api.burst(1);
  api.volleyWindow(3);
  step(api, 30); // half a second into the stream
  assert.ok(api.visible > 0.4, `the circle is still lit mid-stream (${api.visible})`);
  assert.ok(api.group.position.z > -2.5, 'and it never made the burst forward jump');
  step(api, 260); // past the window and the fade
  assert.ok(api.visible < 0.1, 'and it fades once the fire time is up');
});

test('closing the volley lifts the hold at once', () => {
  const { api } = rig();
  api.setAnalysis({
    element: 'fire', elementInfo: { id: 'fire' },
    wordCount: 3, charge: 0.6, power: 1,
  });
  step(api, 20);
  api.burst(1);
  api.volleyWindow(5);
  step(api, 20);
  assert.ok(api.visible > 0.4, 'held mid-stream');
  api.closeVolley();
  step(api, 60);
  assert.ok(api.visible < 0.15, 'and the hold is lifted the moment the promise is withdrawn');
});

test('the window streams, then the sigils fold away on their own', () => {
  const { api, sides } = rig();
  api.openVolley();
  api.volleyWindow(0.5);
  step(api, 20); // 0.33 s in: still streaming
  assert.equal(sides[0].visible, true);
  step(api, 90); // past the window and the fade
  for (const side of sides) {
    assert.equal(side.visible, false, 'the volley is over and the sigils are gone');
  }
});

test('closeVolley withdraws them at once — a broken cast, a death, a menu', () => {
  const { api, sides } = rig();
  api.openVolley();
  step(api, 40);
  api.closeVolley();
  step(api, 40);
  for (const side of sides) {
    assert.equal(side.visible, false, 'withdrawn');
  }
  // And they can be opened again for the next word.
  api.openVolley();
  step(api, 40);
  assert.equal(sides[0].visible, true, 'and reopen cleanly');
});

for (const r of results) {
  const mark = r.ok ? '\u001b[32m ok \u001b[0m' : '\u001b[31mFAIL\u001b[0m';
  console.log(`  ${mark}  ${r.name}`);
  if (!r.ok) console.error(r.err);
}
console.log(`\n\u001b[1m${results.length - failed} passed\u001b[0m${failed ? `, \u001b[31m${failed} failed\u001b[0m` : ''}`);
process.exit(failed ? 1 : 0);