// Counting stored attempts again after an update of the rules.
import { attemptsView, cellResult } from "./attempts.js";
import { reason, withReasons } from "./reasons.js";

/**
 * Results stored before the attempt limit existed may hold more than the permitted number of attempts, with the
 * score taken from one beyond it. This recounts such a cell from the first N, loudly: the result gets the
 * reason ATTEMPTS_LEGACY_RECOUNT with the old and the new value (and is capped at amber), the history is kept
 * whole, and `changes` lists every cell with attempts beyond N so the page can log it and tell the assessor. A
 * cell whose extra attempts did not change the score is left as it was. Cells with no more than N attempts are
 * never touched.
 * @template {Record<string, any>} R
 * @param {Record<string, R>} results as stored, by cell key
 * @param {(cellKey: string) => number|null} permittedOf the permitted count of that cell's test, null when it
 *   cannot be told
 * @returns {{results: Record<string, R>, changes: Array<{key: string, recorded: number, permitted: number, was:
 *   number|null, now: number|null, changed: boolean}>}}
 */
export function recountResults(results, permittedOf) {
  /** @type {Record<string, R>} */ const out = {};
  /**
   * @type {Array<{key: string, recorded: number, permitted: number, was: number|null, now: number|null,
   *   changed: boolean}>}
   */ const changes = [];
  for (const [key, r] of Object.entries(results || {})) {
    out[key] = r;
    const hist = r && Array.isArray(r.attemptsHistory) ? r.attemptsHistory : null;
    const permitted = hist ? permittedOf(key) : null;
    if (!hist || permitted === null) continue;
    const view = attemptsView(hist, permitted);
    if (view.notCounted === 0) continue;
    const testKey = key.slice(key.indexOf(":") + 1);
    const fresh = cellResult(testKey, hist, permitted);
    if (!fresh) continue;
    const was = r.valid && typeof r.value === "number" ? r.value : null;
    const now = fresh.valid && typeof fresh.value === "number" ? fresh.value : null;
    const recorded = view.counted.length + view.notCounted;
    const changed = was !== now;
    changes.push({ key, recorded, permitted, was, now, changed });
    if (!changed) continue;
    const marked = withReasons(fresh, reason("ATTEMPTS_LEGACY_RECOUNT", { recorded, permitted, was, now }));
    out[key] = /** @type {any} */ (
      marked.valid && marked.confidence === "GREEN" ? { ...marked, confidence: "AMBER" } : marked
    );
  }
  return { results: out, changes };
}
