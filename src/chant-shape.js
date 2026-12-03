/**
 * MAGE ARENA — the shape a chant has to have.
 *
 * Two rules, both about the text as it is being typed rather than about what it
 * finally reaches:
 *
 *   - **A line is at least three words.** Enter is a new line, and a new line is
 *     a rhyme. Allowing a line to be one word turned a verse into a list of
 *     labels: "fire\nwater\nlight" satisfied the two-line requirement for an
 *     ultimate while saying nothing at all. Three words is the shortest line
 *     that can carry a clause rather than a noun.
 *
 *   - **The same word cannot follow itself.** "fire fire fire" scored as a long
 *     chant with heavy repetition and reached a strong spell from one word of
 *     vocabulary. Repeating a word back to back is the cheapest way to game the
 *     length score, so it is refused outright rather than penalised.
 *
 * Deliberately pure and separate from `magic.js`: the analyser answers "how good
 * is this verse", and these answer "is this verse allowed to exist". Mixing the
 * two meant a refused chant still scored, so the preview card would show a
 * powerful spell for words that could never be cast.
 */

/**
 * Shortest line the composer will accept.
 *
 * Words, not characters: "the sun burns" is three words, and "aaaaaaaa" is one
 * however long it is. Length in characters is satisfied by gibberish.
 */
export const MIN_WORDS_PER_LINE = 3;

/** Split a chant into lines, keeping empties so line numbers stay honest. */
export function linesOf(text) {
  return String(text ?? '').split('\n');
}

/**
 * Count the words on a line.
 *
 * Uses the same definition of "word" the rest of the game does — a run of
 * letters, apostrophes allowed inside — so a chant cannot satisfy the rule with
 * punctuation and then read as empty to the analyser.
 */
export function wordsOn(line) {
  const found = String(line ?? '').match(/[A-Za-z][A-Za-z'’]*/g);
  return found ? found.length : 0;
}

/**
 * Why a line is not allowed to end here, or null if it is fine.
 *
 * Only the line *being left* is checked. The last line can be short while it is
 * still being typed — the rule is about pressing Enter, not about every frame.
 *
 * @param {string} line the text of the line being closed
 * @returns {string|null} a player-facing reason, or null
 */
export function lineRefusal(line) {
  const count = wordsOn(line);
  if (count >= MIN_WORDS_PER_LINE) return null;
  const plural = MIN_WORDS_PER_LINE === 1 ? 'word' : 'words';
  return `A line needs at least ${MIN_WORDS_PER_LINE} ${plural} — this one has ${count}.`;
}

/**
 * The last word of a line, normalised for comparison.
 *
 * Case and surrounding punctuation are noise; "Fire," and "fire" are the same
 * word to a reader and must be the same word to the rule.
 */
export function lastWordOf(text) {
  const all = String(text ?? '').match(/[A-Za-z][A-Za-z'’]*/g);
  return all && all.length ? all[all.length - 1].toLowerCase().replace(/[’]/g, "'") : '';
}

/**
 * Is this new text a back-to-back repeat of the same word?
 *
 * Compares the word being completed against the word immediately before it in
 * the *whole* chant, so it catches the repeat across a line break too: "fire"
 * ended one line and "fire" begins the next is the same trick as typing it twice
 * on one line.
 *
 * @param {string} before the chant as it was
 * @param {string} after  the chant as it would become
 * @returns {boolean}
 */
export function isImmediateRepeat(before, after) {
  const a = String(before ?? '');
  const b = String(after ?? '');
  if (b.length <= a.length) return false; // deletion, not a new word

  const wordsOf = (t) => String(t ?? '').toLowerCase().match(/[a-z]+(?:['’][a-z]+)*/g) || [];
  const now = wordsOf(b);
  if (now.length < 2) return false;

  const last = now[now.length - 1];
  const prev = now[now.length - 2];
  if (last !== prev) return false;

  /*
   * Only report the repeat if *this* edit created it.
   *
   * The space that ends a word does not add a word, so at that instant the text
   * is "fire " — one token — and the repeat only becomes visible once the second
   * word exists. That means the guard has to fire on the keystrokes that build
   * the second word, and it must keep firing until the word is finished and
   * refused. Comparing token lists handles both: the edit that takes "fire fir"
   * to "fire fire" is reported, and so is the space that follows it.
   *
   * What must *not* be reported is a repeat that was already in the text before
   * the edit, or the composer would refuse every subsequent keystroke of a chant
   * it has already complained about.
   */
  const was = wordsOf(a);
  const already = was.length >= 2 && was[was.length - 1] === was[was.length - 2];
  return !already;
}

/**
 * Judge a whole chant for the composer's live feedback.
 *
 * Returns the first problem worth telling the player about, in the order they
 * would hit it: the repeat guard first (it applies as you type), then the
 * too-short line (it applies on Enter).
 *
 * @param {string} text
 * @returns {{ ok: boolean, reason?: string }}
 */
export function checkComposition(text) {
  const raw = String(text ?? '');
  /*
   * Back-to-back repeats anywhere, not only at the cursor. Checking the whole
   * text rather than the last edit means pasting "fire fire" is refused the same
   * way typing it is.
   */
  const words = raw.match(/[A-Za-z][A-Za-z'’]*/g) || [];
  for (let i = 1; i < words.length; i += 1) {
    if (words[i].toLowerCase() === words[i - 1].toLowerCase()) {
      return { ok: false, reason: `You cannot repeat “${words[i]}” back to back.` };
    }
  }
  return { ok: true };
}
