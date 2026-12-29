// Starting a new assessment. Results are kept per athlete and test, so a "new" assessment used to open with the
// old results in it (field test 23 Dec 2026). Now the attempts of the athletes taking part are marked as belonging
// to an earlier assessment: they stay, with their numbers, videos and values, in the history, the pilot export and
// the audit, but they no longer count or use an attempt (src/scoring/attempts.js), so every test starts empty.
// Attempt numbers go on, so a new video never takes an old one's place. Pure: no DOM, no clock.
import { attemptsView, cellResult } from "./attempts.js";
/** @typedef {import("./attempts.js").Attempt} Attempt */

/** @typedef {{startedAt?: number, date?: string, athleteIds?: number[], mode?: string}} Session */

/** @param {any} r a saved result @returns {Attempt[]} */
const historyOf = r =>
  r && Array.isArray(r.attemptsHistory) && r.attemptsHistory.length ? r.attemptsHistory : r ? [r] : [];

/** @param {any} h */ const current = h => !!h && !h.earlier;

/**
 * How many attempts of a history belong to earlier assessments; an attempt's number in this assessment is its
 * number less this.
 * @param {Attempt[]} hist
 */
export const earlierCount = hist => (hist || []).filter(h => h && h.earlier).length;

/**
 * Which of the athletes already have an attempt in the assessment running today (so starting again would set
 * those results aside).
 * @param {{session: Session|null|undefined, results: Record<string, any>}} state @param {number[]} athleteIds
 *   @param {string} today yyyy-mm-dd
 * @returns {number[]}
 */
export function assessedToday(state, athleteIds, today) {
  if (!state.session || state.session.date !== today) return [];
  return athleteIds.filter(id =>
    Object.entries(state.results).some(([k, r]) => k.startsWith(id + ":") && historyOf(r).some(current)),
  );
}

/**
 * The results with every attempt of these athletes marked as an earlier assessment's. Other athletes are
 * untouched; the given object is not changed.
 * @param {Record<string, any>} results @param {number[]} athleteIds
 * @param {{session: Session|null|undefined, atMs: number, permittedOf: (cellKey: string) => number|null}} o
 *   session: the one that ends now
 * @returns {Record<string, any>}
 */
export function setAsideEarlier(results, athleteIds, { session, atMs, permittedOf }) {
  /** @type {Record<string, any>} */ const out = {};
  for (const [key, r] of Object.entries(results)) {
    const i = key.indexOf(":");
    const n = athleteIds.includes(Number(key.slice(0, i))) ? permittedOf(key) : null;
    const hist = historyOf(r);
    if (n === null || !hist.some(current)) {
      out[key] = r;
      continue;
    }
    const marked = hist.map(h =>
      current(h)
        ? {
            ...h,
            earlier: {
              date: (session && session.date) || null,
              startedAt: (session && session.startedAt) || null,
              atMs,
            },
          }
        : h,
    );
    out[key] = cellResult(key.slice(i + 1), marked, n);
  }
  return out;
}

/**
 * The history as the server should see it: until this assessment has a counted attempt, the last assessment's
 * result still stands there, so starting a new assessment never wipes a result from the server before there is
 * another.
 * @param {Attempt[]} hist @param {number} permitted @returns {Attempt[]}
 */
export function historyForServer(hist, permitted) {
  if (!earlierCount(hist) || attemptsView(hist, permitted).counted.length) return hist;
  // only the most recent earlier assessment comes back
  const at = Math.max(...hist.map(h => (h && h.earlier ? h.earlier.atMs || 0 : -1)));
  return hist.map(h => {
    if (!h || !h.earlier || (h.earlier.atMs || 0) !== at) return h;
    const copy = { ...h };
    delete copy.earlier;
    return copy;
  });
}
