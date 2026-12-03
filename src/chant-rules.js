/**
 * MAGE ARENA — what a chant must contain to reach a spell.
 *
 * A player does not type a spell name to cast a spell. They speak verse, and the
 * verse has to be *enough* for what they are reaching for. A basic spell answers
 * to a word. An advanced spell wants a line. An ultimate wants two.
 *
 * The same idea applies to breadth: a spell built from two schools should need
 * the player to have actually named both, and a three-school work all three —
 * otherwise a Fire+Water ultimate could be reached by saying "fire" three times,
 * which makes the combining of schools meaningless.
 *
 * Kept as a pure function of (spell, chant) so every rule here is provable in a
 * test without a browser, and so the refusal message and the rule can never
 * disagree: the message is generated from the same numbers the rule checked.
 */

/** Lines of verse each tier demands. */
export const LINES_REQUIRED = {
  basic: 0,
  intermediate: 0,
  advanced: 1,
  master: 1,
  ultimate: 2,
  transformation: 2,
};

/**
 * Lines required for a spell.
 *
 * Ultimates demand two because they are the top of the tree: a single line can
 * be one noun, and letting the most expensive spells in the game answer to one
 * word made everything below them pointless to build toward.
 */
export function linesRequired(spell) {
  if (!spell) return 0;
  const tier = spell.tier || 'basic';
  return LINES_REQUIRED[tier] ?? 0;
}

/**
 * The schools a spell draws on.
 *
 * A fusion carries `schools`/`tiers`/`elements` depending on where it came from;
 * a monoelement spell has one. Normalised here so the caller does not have to
 * know which shape it is holding.
 */
export function schoolsRequired(spell) {
  if (!spell) return [];
  const raw = spell.schools || spell.tiers || spell.elements || (spell.element ? [spell.element] : []);
  // Dedupe: a spell's own element is often first in its school list too.
  return [...new Set(raw.filter(Boolean))];
}

/**
 * Which of a spell's schools the chant actually named.
 *
 * A school counts as named when the analyser scored it at all — the same
 * scoring the suggestion column uses, so what lights up the column and what
 * satisfies the requirement are the same thing.
 *
 * @param {string[]} schools
 * @param {Record<string, number>} elementScores
 * @returns {string[]} the missing schools, empty when all were named
 */
export function missingSchools(schools, elementScores) {
  if (!Array.isArray(schools) || !schools.length) return [];
  const scores = elementScores || {};
  return schools.filter((el) => !(Number(scores[el]) > 0));
}

/**
 * Judge a chant against a spell.
 *
 * Returns `{ ok, reason, need }` where `reason` is a sentence fit to show a
 * player and `need` is the structured form of the same complaint. `ok` is true
 * when the chant satisfies every requirement.
 *
 * The two checks are reported in the order a player can act on them: naming more
 * schools is a different edit from writing a second line, and a message that
 * mentions both at once reads as noise.
 *
 * @param {object} spell  the spell the chant is reaching for
 * @param {{ lineCount?: number, elementScores?: Record<string, number> }} chant
 * @returns {{ ok: boolean, reason?: string, need?: object }}
 */
export function checkChant(spell, chant = {}) {
  if (!spell) return { ok: true };

  const lines = Math.max(0, Number(chant.lineCount) || 0);
  const needLines = linesRequired(spell);
  if (lines < needLines) {
    const plural = needLines === 1 ? 'line' : 'lines';
    return {
      ok: false,
      reason: `${spell.name} needs ${needLines} ${plural} of verse — you have ${lines}.`,
      need: { lines: needLines, missingSchools: [] },
    };
  }

  /*
   * The element rule is about *combining*, so it starts at two schools.
   *
   * A single-school spell is already identified by its name — demanding that a
   * player also say "air" to cast Blink would make naming a spell a puzzle rather
   * than a choice. A spell that draws on two or more schools is a different
   * thing: the whole point of it is that both were woven, so both have to be in
   * the verse.
   */
  const schools = schoolsRequired(spell);
  if (schools.length < 2) return { ok: true, need: { lines: needLines, missingSchools: [] } };

  const missing = missingSchools(schools, chant.elementScores);
  if (missing.length) {
    /*
     * Named individually rather than as a count: "name water" is actionable and
     * "name 2 elements" is a puzzle. They are joined in reading order so the
     * sentence scans.
     */
    const names = missing.map((s) => s.charAt(0).toUpperCase() + s.slice(1));
    const list = names.length === 1
      ? names[0]
      : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
    return {
      ok: false,
      reason: `${spell.name} draws on ${names.length === 1 ? 'a school' : 'schools'} you have not named: ${list}.`,
      need: { lines: needLines, missingSchools: missing },
    };
  }

  return { ok: true, need: { lines: needLines, missingSchools: [] } };
}
