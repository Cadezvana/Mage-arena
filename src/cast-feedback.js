/** First-person gestures are visual only: they never change aim or spell numbers. */
export function castGesture(delivery, element, progress, strength = 1) {
  const p = Math.max(0, Math.min(1, Number(progress) || 0));
  const s = Math.max(0, Math.min(1, Number(strength) || 0));
  // Quick anticipation, a decisive release, then a smooth return to rest.
  const envelope = Math.sin(Math.PI * p) * s;
  const styles = {
    slash: { x: -.09, y: .012, z: 0, pitch: -.12, yaw: -.46, roll: -.42 },
    cone: { x: -.055, y: .025, z: -.025, pitch: -.14, yaw: -.26, roll: -.16 },
    beam: { x: -.035, y: .045, z: -.04, pitch: -.27, yaw: -.04, roll: -.1 },
    spear: { x: -.02, y: .025, z: -.08, pitch: -.3, yaw: .02, roll: -.05 },
    nova: { x: .055, y: .065, z: .015, pitch: .16, yaw: .18, roll: .5 },
    zone: { x: -.03, y: .075, z: .015, pitch: .22, yaw: -.08, roll: .32 },
    chain: { x: -.055, y: .02, z: -.02, pitch: -.13, yaw: -.35, roll: -.25 },
    self: { x: .04, y: .06, z: .025, pitch: .28, yaw: .14, roll: .3 },
    bolt: { x: -.025, y: .02, z: -.065, pitch: -.24, yaw: -.04, roll: -.09 },
  };
  const style = styles[delivery] || styles.bolt;
  // Element gives a subtle signature even for two bolts of the same shape.
  const accent = { fire: .05, water: -.08, air: -.12, earth: .1, light: .08, dark: -.06 }[element] || 0;
  return Object.fromEntries(Object.entries(style).map(([key, value]) => [key, (value + (key === 'roll' ? accent : 0)) * envelope]));
}

/** Display-only per-spell milestones, based on successful recorded casts. */
export function spellMastery(casts) {
  const n = Number.isFinite(casts) ? Math.max(0, Math.floor(casts)) : 0;
  if (n >= 50) return { title: 'Master', next: null };
  if (n >= 20) return { title: 'Adept', next: 50 };
  if (n >= 5) return { title: 'Practiced', next: 20 };
  return { title: 'New', next: 5 };
}

/** Non-expiring goals: no streaks, deadlines, currency or competitive benefit. */
export function discoveryAchievements(records, starterIds) {
  const list = Array.isArray(records) ? records : [];
  const unique = new Set(list.map((r) => r.id));
  const schools = new Set(list.map((r) => r.element));
  const starters = starterIds.filter((id) => unique.has(id)).length;
  const highest = list.reduce((max, r) => Math.max(max, r.casts || 0), 0);
  return [
    { name: 'First Spark', detail: 'Cast a named spell', progress: Math.min(1, unique.size), goal: 1 },
    { name: 'Field Researcher', detail: 'Cast all five starter spells', progress: starters, goal: starterIds.length },
    { name: 'Elemental Explorer', detail: 'Cast spells from four schools', progress: Math.min(4, schools.size), goal: 4 },
    { name: 'Spell Collector', detail: 'Cast ten different named spells', progress: Math.min(10, unique.size), goal: 10 },
    { name: 'Dedicated Caster', detail: 'Cast one spell twenty times', progress: Math.min(20, highest), goal: 20 },
  ];
}

/** Keep drawing through the tree's opening fade, then freeze the hidden scene. */
export function shouldRenderScene(now, freezeAt) {
  return !freezeAt || now < freezeAt;
}
