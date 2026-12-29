// The test instructions as short bullet points with a "More detail" part (UX minimum, owner decision 8 Dec 2026).
// Pure: splits the protocol text of a test into sentences; the first few are shown, the rest are behind "More
// detail". The text itself is not changed.

/** How many bullets are shown before "More detail". */
export const GUIDE_LEAD_BULLETS = 3;

/**
 * Sentences of a protocol text. A sentence ends at . ! ? or the Devanagari danda followed by a space; a full
 * stop inside a number ("2.5 m") or an abbreviation ("e.g.", "i.e.", "approx.", "vs.") does not end one.
 * @param {string} text @returns {string[]}
 */
export function guideSentences(text) {
  const parts = String(text || "")
    .trim()
    .split(/(?<=[.!?।])\s+/);
  /** @type {string[]} */
  const out = [];
  for (const p of parts) {
    const prev = out[out.length - 1];
    if (prev && /(?:\be\.g\.|\bi\.e\.|\bapprox\.|\bvs\.)$/i.test(prev)) out[out.length - 1] = prev + " " + p;
    else out.push(p);
  }
  return out.map(x => x.trim()).filter(Boolean);
}

/**
 * @param {string} text @param {number} [lead]
 * @returns {{lead: string[], more: string[]}} the bullets shown, and the bullets behind "More detail" (empty
 *   when the text is short)
 */
export function guideBullets(text, lead = GUIDE_LEAD_BULLETS) {
  const all = guideSentences(text);
  return { lead: all.slice(0, lead), more: all.slice(lead) };
}
