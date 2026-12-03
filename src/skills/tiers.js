/**
 * MAGE ARENA — the three complexities.
 *
 * The skill tree is one map, but it is not one subject. A mage at level one has
 * no business reading three-school transformations, so the tree is split into
 * three registers, and each note of the codex belongs to exactly one of them:
 *
 *   I    single element. The six schools and everything they teach. This is what
 *        the wheel already was: fire, water, earth, air, light, dark.
 *   II   two elements. Every one of the fifteen pairings, each with its own
 *        cluster — a tree for every combination, no exceptions.
 *   III  three elements. Every one of the twenty triple combinations, plus the
 *        single six-school capstone that only makes sense to read once you have
 *        seen the other nineteen.
 *
 * A node's register is decided by *how many schools it draws on*, which is
 * derived from the data rather than tagged onto it. That means a node can never
 * be filed in the wrong tab: authoring a four-school ability would put it in the
 * highest register automatically, and an ability is never in two tabs at once.
 *
 * This module is deliberately pure — no DOM, no progression. The screen asks it
 * which nodes a tab should show, and how hard that tab is, and nothing else.
 */

/** The three registers, in reading order. */
export const TIERS = [
  {
    id: 1,
    key: 'single',
    numeral: 'I',
    name: 'Single Element',
    blurb: 'One school at a time. The six paths and everything they hold.',
  },
  {
    id: 2,
    key: 'pair',
    numeral: 'II',
    name: 'Two Elements',
    blurb: 'Where two schools meet, and the compromises they make.',
  },
  {
    id: 3,
    key: 'triple',
    numeral: 'III',
    name: 'Three Elements',
    blurb: 'The rarest work. Three schools, or all six at once.',
  },
];

/** How many schools a node draws on. Cores belong to their own school. */
export function schoolCount(node) {
  if (!node) return 0;
  /*
   * Four shapes carry the same information, and they are not interchangeable:
   *
   *   data fusion   `tiers: ['fire','water']`   (an array)
   *   world fusion  `pair:  'fire+water'`       (a string, laid out for drawing)
   *   secret        `elements: [...]`
   *   school node   `element: 'fire'`
   *
   * Reading only `tiers` silently filed every two-school cluster as a
   * single-element ability once the map had laid it out, which emptied the
   * second register and filled the first.
   */
  if (Array.isArray(node.tiers) && node.tiers.length) return node.tiers.length;
  if (Array.isArray(node.elements) && node.elements.length) return node.elements.length;
  if (typeof node.pair === 'string' && node.pair) return node.pair.split('+').filter(Boolean).length;
  if (node.kind === 'core') return 1;
  if (node.element) return 1;
  return 0;
}

/**
 * Which register a node belongs to.
 *
 * Everything above three schools is filed with three: "more than two schools" is
 * the right reading of a six-school capstone, and a fourth register would have
 * one node in it.
 */
export function tierOf(node) {
  const n = schoolCount(node);
  if (n >= 3) return 3;
  if (n === 2) return 2;
  return 1;
}

/**
 * The nodes a register contains, as a predicate the map can filter with.
 *
 * Core circles are kept in every register: they are the wheel the other two
 * tiers are read against, and a pair cluster with no visible parents is a
 * diagram of nothing.
 */
export function filterFor(tierId) {
  /*
   * `sharedAnchor` nodes are kept in every register.
   *
   * They are the handful of school-branch nodes that a higher register's nodes
   * actually hang from — a triple's spoke has to start somewhere. Without them
   * the three-element view drew twenty-one circles joined by nothing.
   */
  const keep = (node) => node.kind === 'core' || node.sharedAnchor === true;
  if (tierId === 1) return (node) => keep(node) || tierOf(node) === 1;
  if (tierId === 2) return (node) => keep(node) || tierOf(node) === 2;
  if (tierId === 3) return (node) => keep(node) || tierOf(node) === 3;
  return () => true;
}

/**
 * A short, honest summary of what a register contains.
 *
 * Used in the tab itself and in the footer, so the count the player reads is
 * always the count the map is showing.
 */
export function describeTier(tierId, tree) {
  const filter = filterFor(tierId);
  const nodes = [...tree.__index.nodes.values()].filter(filter);

  if (tierId === 1) {
    const schools = tree.schools.length;
    return {
      nodes: nodes.length,
      line: `${schools} schools · ${nodes.length} abilities`,
    };
  }
  if (tierId === 2) {
    const pairs = new Set(nodes.filter((n) => n.kind === 'fusion').map((n) => n.pair));
    return {
      nodes: nodes.length,
      line: `all ${pairs.size} pairings · ${nodes.length} abilities`,
    };
  }
  // Every combination, not just the ones with a name worth printing.
  const combos = combinations(tree);
  const secrets = nodes.filter((n) => n.kind === 'secret');
  const triples = secrets.filter((n) => (n.elements || []).length === 3).length;
  return {
    nodes: nodes.length,
    line: `${triples} of ${combos} triple combinations · ${secrets.length} great works`,
  };
}

/** How many three-school combinations the six schools can make (6 choose 3). */
export function combinations(tree) {
  const n = tree.schools.length;
  return (n * (n - 1) * (n - 2)) / 6;
}

/**
 * Is a register *complete* — does it hold a tree for every combination?
 *
 * The player was promised "a tree for every element combination", so this is a
 * fact worth being able to assert rather than admire.
 */
export function coveredCombinations(tree, size) {
  const key = (arr) => [...arr].sort().join('+');
  const have = new Set();
  for (const node of tree.__index.nodes.values()) {
    if (node.kind === 'fusion' && size === 2) have.add(key(node.tiers));
    if (node.kind === 'secret' && size === 3 && (node.elements || []).length === size) {
      have.add(key(node.elements));
    }
  }
  return have;
}

/** The first register that contains nothing above the player's level. */
export function startingTier() {
  return 1;
}
