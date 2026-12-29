// Which attempts count for a test, and what the cell's stored result is. Pure: no DOM, no clock, never changes
// what it is given.
//
// KHOJ: the score is the best of the PERMITTED attempts (3 for Sit and Reach, the two jumps and the ball; 2 for 30
// m; 1 for the shuttle,
// the sit-ups and the 800 m: src/protocol/profiles.js). Only the first N count, a fouled attempt still uses its
// attempt.
// C23: it is up to the assessor to retake an attempt, with a separate video for each. An attempt the assessor
// marks "retake: not a fair
// opportunity" (with a reason from src/protocol/retake.js) is set aside: it keeps its record and its video, it no
// longer uses an
// attempt, and the next attempt replaces it. The audit lines name the one replaced.
//
// 8 Dec 2026 (owner): a TECHNICAL rejection (phone moved, athlete not in frame, lines not set, ...) does not use
// an attempt; an athlete foul does
// (src/protocol/rejections.js, by reason code). Height and Weight have no limit: the LATEST valid value stands,
// every earlier one stays, with its
// time, marked "superseded" (permitted = Infinity). An attempt is one entry of `attemptsHistory`; the history only
// ever grows (nothing is deleted), so an attempt's number is its place in it. A set-aside attempt carries `retake:
// {code, atMs, by}`; its replacement carries `replaces: <attempt number>`.
import { attemptUsesSlot } from "../protocol/rejections.js";
import { isRetakeReason } from "../protocol/retake.js";
import { bestAttempt } from "./best.js";
import { reason, withReasons } from "./reasons.js";

/**
 * @typedef {{valid?: boolean, value?: number|null, unit?: string, confidence?: string, reasons?: any[], audit?:
 *   any[], retake?: {code: string, atMs: number, by: string}, replaces?: number, [k: string]: any}} Attempt
 */
/**
 * @typedef {"counted"|"retaken"|"not_counted"|"technical"|"superseded"|"earlier"} AttemptStatus counted: uses
 *   an attempt and counts; retaken: set aside by the assessor; not_counted: beyond the permitted number (old
 *   results); technical: a technical rejection, uses no attempt; superseded: an earlier Height or Weight reading,
 *   replaced by a later one; earlier: from an assessment before this one (src/scoring/newSession.js), kept but not
 *   counted.
 */
/**
 * @typedef {Object} View
 * @property {Array<{no: number, attempt: Attempt, status: AttemptStatus, replaces: number|null, replacedBy:
 *   number|null}>} entries every attempt, numbered from 1
 * @property {Attempt[]} counted the first `permitted` attempts that were not set aside
 * @property {number} permitted Infinity for Height and Weight
 * @property {boolean} latest no limit, the latest valid value stands (permitted is Infinity)
 * @property {number} slotsUsed attempts used (counted ones; fouled and rejected attempts use one too)
 * @property {number} slotsLeft
 * @property {boolean} canRecord an attempt may be recorded now
 * @property {number} retakes attempts set aside
 * @property {number} notCounted attempts beyond the permitted number (only in results made before the limit
 *   existed)
 * @property {number|null} awaiting the number of the earliest set-aside attempt that has no replacement yet
 */

/** @param {unknown} n @returns {number} the permitted number, or an error: a wrong count must never be guessed */
function checkPermitted(n) {
  if (typeof n !== "number" || (n !== Infinity && (!Number.isInteger(n) || n < 1)))
    throw new Error(`permitted attempts must be a whole number of 1 or more, got ${String(n)}`);
  return n;
}

/**
 * How the attempts of one test stand.
 * @param {Attempt[]} history  all attempts, in the order made
 * @param {number} permitted   from the rules in force (permittedAttempts)
 * @returns {View}
 */
export function attemptsView(history, permitted) {
  const N = checkPermitted(permitted);
  const latest = N === Infinity;
  const list = Array.isArray(history) ? history : [];
  let slot = 0;
  const entries = /** @type {View["entries"]} */ (
    list.map((attempt, i) => {
      /** @type {AttemptStatus} */ let status;
      if (attempt && attempt.earlier)
        status = "earlier"; // an earlier assessment's attempt uses no attempt of this one
      else if (attempt && attempt.retake) status = "retaken";
      else if (!attemptUsesSlot(attempt)) status = "technical";
      else {
        slot++;
        status = slot <= N ? "counted" : "not_counted";
      }
      return {
        no: i + 1,
        attempt,
        status,
        replaces: typeof attempt?.replaces === "number" ? attempt.replaces : null,
        replacedBy: /** @type {number|null} */ (null),
      };
    })
  );
  if (latest) {
    // the latest valid value stands: every earlier valid one is superseded (and stays, with its time)
    const valid = entries.filter(e => e.status === "counted" && e.attempt.valid && typeof e.attempt.value === "number");
    const last = valid[valid.length - 1];
    for (const e of valid)
      if (e !== last) {
        e.status = "superseded";
        e.replacedBy = last.no;
      }
  }
  // only an attempt that uses an attempt (not a technical recording) can be the replacement of a set-aside attempt
  for (const e of entries)
    if (e.replaces !== null && e.status !== "technical") {
      const target = entries[e.replaces - 1];
      if (target && target.status === "retaken" && target.replacedBy === null) target.replacedBy = e.no;
    }
  const counted = entries.filter(e => e.status === "counted").map(e => e.attempt);
  const awaiting = entries.find(e => e.status === "retaken" && e.replacedBy === null);
  return {
    entries,
    counted,
    permitted: N,
    latest,
    slotsUsed: counted.length,
    slotsLeft: N - counted.length,
    canRecord: counted.length < N,
    retakes: entries.filter(e => e.status === "retaken").length,
    notCounted: entries.filter(e => e.status === "not_counted").length,
    awaiting: awaiting ? awaiting.no : null,
  };
}

/**
 * The best of the permitted attempts: the first N attempts that were not set aside, then the test's own rule (best.js).
 * @param {string} testKey
 * @param {Attempt[]} history
 * @param {number} permitted
 * @returns {Attempt|null} null when none of them is valid with a number
 */
export function bestOfPermitted(testKey, history, permitted) {
  return bestAttempt(testKey, attemptsView(history, permitted).counted);
}

/**
 * Add a new attempt, if one is allowed. The new attempt replaces the earliest set-aside attempt that has no
 * replacement yet, and says so in its audit.
 * @param {Attempt[]} history
 * @param {Attempt} attempt
 * @param {number} permitted
 * @returns {{ok: true, history: Attempt[], no: number} | {ok: false, code: "ATTEMPTS_FULL"}}
 */
export function appendAttempt(history, attempt, permitted) {
  const view = attemptsView(history, permitted);
  if (!view.canRecord) return { ok: false, code: "ATTEMPTS_FULL" };
  const no = view.entries.length + 1;
  let next = attempt;
  if (view.awaiting !== null && attemptUsesSlot(attempt)) {
    // a technical recording does not replace the set-aside attempt: the next real one does
    const why = view.entries[view.awaiting - 1].attempt.retake?.code;
    next = {
      ...attempt,
      replaces: view.awaiting,
      audit: [
        ...(attempt.audit || []),
        { code: "AUDIT_REPLACES", params: { n: no, replaces: view.awaiting, why }, valid: null },
      ],
    };
  }
  return { ok: true, history: [...(Array.isArray(history) ? history : []), next], no };
}

/**
 * The assessor sets an attempt aside: "retake: not a fair opportunity", with a reason. The attempt, its video
 * and its numbers stay; it stops counting and stops using an attempt.
 * @param {Attempt[]} history
 * @param {number} no the attempt's number, from 1
 * @param {string} code one of RETAKE_REASON_CODES
 * @param {{atMs: number, by: string}} who when, and the assessor's name as the page holds it
 * @returns {{ok: true, history: Attempt[]} | {ok: false, code:
 *   "RETAKE_BAD_REASON"|"RETAKE_NO_ATTEMPT"|"RETAKE_ALREADY"|"RETAKE_TECHNICAL"}}
 */
export function markRetake(history, no, code, who) {
  if (!isRetakeReason(code)) return { ok: false, code: "RETAKE_BAD_REASON" };
  const list = Array.isArray(history) ? history : [];
  const target = Number.isInteger(no) && no >= 1 ? list[no - 1] : undefined;
  if (!target) return { ok: false, code: "RETAKE_NO_ATTEMPT" };
  if (target.retake) return { ok: false, code: "RETAKE_ALREADY" };
  // a technical rejection used no attempt: there is nothing to give back
  if (!attemptUsesSlot(target)) return { ok: false, code: "RETAKE_TECHNICAL" };
  const set = {
    ...target,
    retake: { code, atMs: who.atMs, by: who.by },
    audit: [
      ...(target.audit || []),
      {
        code: "AUDIT_RETAKE",
        params: {
          n: no,
          why: code,
          value: target.valid && typeof target.value === "number" ? target.value : null,
          unit: target.unit || "",
        },
        valid: false,
      },
    ],
  };
  return { ok: true, history: list.map((x, i) => (i === no - 1 ? set : x)) };
}

/**
 * The result the cell stores at the top level, beside the whole history: the best counted attempt; when none is
 * valid the latest counted attempt (so its rejection and reason show), else the latest technical rejection;
 * when every attempt was set aside, a rejection with the reason RETAKE_PENDING (never the value of a set-aside
 * attempt). Null when there is no attempt at all.
 * @param {string} testKey
 * @param {Attempt[]} history
 * @param {number} permitted
 * @returns {(Attempt & {attemptsHistory: Attempt[]}) | null}
 */
export function cellResult(testKey, history, permitted) {
  const list = Array.isArray(history) ? history : [];
  if (!list.length) return null;
  const view = attemptsView(list, permitted);
  const best = bestAttempt(testKey, view.counted);
  if (best) return { ...best, attemptsHistory: list };
  if (view.counted.length) return { ...view.counted[view.counted.length - 1], attemptsHistory: list };
  const tech = view.entries.filter(e => e.status === "technical");
  // a technical rejection used no attempt: show why nothing counts yet
  if (tech.length) return { ...tech[tech.length - 1].attempt, attemptsHistory: list };
  const last = view.entries[view.entries.length - 1];
  if (view.entries.every(e => e.status === "earlier")) {
    // a new assessment has begun and this test is not recorded in it yet
    return {
      valid: false,
      value: null,
      unit: last.attempt.unit || "",
      confidence: "RED",
      reasons: [],
      method: null,
      audit: [],
      earlierOnly: true,
      ...(last.attempt.photo ? { photo: last.attempt.photo } : {}),
      attemptsHistory: list,
    };
  }
  const why = reason("RETAKE_PENDING", { n: view.awaiting ?? last.no });
  return {
    valid: false,
    value: null,
    unit: last.attempt.unit || "",
    confidence: "RED",
    rejectKind: "nothing",
    reasons: [why],
    method: null,
    audit: [{ ...why, valid: false }],
    retakePending: true,
    attemptsHistory: list,
  };
}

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

/**
 * The photo of the scale display a new Weight reading may keep from the earlier one: only when the number is
 * the same. A photo shows one number; a reading with another number must not inherit it (the earlier reading
 * keeps its own photo).
 * @template {object} P
 * @param {P|undefined|null} prevPhoto the photo stored with the earlier reading
 * @param {number|null|undefined} prevValue the earlier reading
 * @param {number} newValue
 * @returns {P|undefined}
 */
export function photoForReading(prevPhoto, prevValue, newValue) {
  return prevPhoto && typeof prevValue === "number" && prevValue === newValue ? prevPhoto : undefined;
}
