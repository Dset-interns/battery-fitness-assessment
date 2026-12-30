// The confidence meter: how much of a result was really checked, in points from 0 to 100, and what that makes it:
// green, amber or not saved.
//
// Why: a result used to be green when nothing spoke against it, so a check that was never done looked the same as
// one that passed (virtual tests of 27 Dec 2026). Here green has to be earned. The same six rows for every camera
// test: the ruler, the athlete seen, the phone, the rules, a second way of measuring, one unbroken recording. A
// row gets its points only for what was checked:
// - a reason stored with the result (core/reasons.js) takes a share of the points of its row (COST);
// - a scorer hands over `proof`: how much of a limit was used (0 none, 1 right at the limit). Up to half the limit
// costs nothing, at the limit half the row;
// - a row a test NEEDS that has no proof gets no points and the reason CHECK_NOT_DONE: not checked is never
// "passed". Green: nothing speaks against it and at least METER_GREEN_MIN points. Under METER_AMBER_MIN points
// nothing is saved (technical: no attempt is used). The meter never makes a result better than the scorer did.
//
// The points say how much was checked. They are NOT the chance that the result is right and not an accuracy:
// nobody has measured that yet. Every number is our own design (docs/development/TUNABLES.md, "Confidence meter"), to
// be tuned on real recordings with a tape and a stopwatch.
//
// Pure: no DOM, no clock.
import { COST, NOT_COSTED } from "./confidenceCosts.js";
import { reason } from "./reasons.js";

/** Green needs at least this many points. Own design. */
export const METER_GREEN_MIN = 85;

/** Under this many points the result is not saved. Own design. */
export const METER_AMBER_MIN = 50;

/**
 * Up to this share of a limit a proof costs nothing; from there to the limit it slides down to PROOF_AT_LIMIT.
 * Own design.
 */
export const PROOF_FREE = 0.5;

export const PROOF_AT_LIMIT = 0.5;

/** @typedef {"scale"|"seen"|"phone"|"rules"|"second"|"take"} RowId */
/**
 * @typedef {{row: RowId, used: number, why?: import("./reasons.js").Reason}} Proof used: the share of a limit
 *   that was used; 0 is best, 1 is right at the limit; why: what happened and what to do next time, said when it
 *   costs points
 */
/**
 * @typedef {{id: RowId, got: number, of: number, codes: string[], near?: import("./reasons.js").Reason}}
 *   MeterRow codes: the stored reasons that took points; near: no reason, but this came close to its limit
 */
/**
 * @typedef {{v: 1, score: number, rows: MeterRow[], value?: number}} Meter value: what was read when the result
 *   was not saved for lack of points
 */

/** @type {ReadonlyArray<RowId>} */
export const ROWS = Object.freeze(/** @type {RowId[]} */ (["scale", "seen", "phone", "rules", "second", "take"]));

/**
 * The points of each row, per test (each line adds up to 100). What can spoil a test most weighs most in it.
 * Own design.
 */
/** @type {Readonly<Record<string, Readonly<Record<RowId, number>>>>} */
export const POINTS = Object.freeze({
  height: { scale: 25, seen: 20, phone: 20, rules: 10, second: 20, take: 5 },
  sit_and_reach: { scale: 20, seen: 25, phone: 10, rules: 20, second: 20, take: 5 },
  vertical_jump: { scale: 20, seen: 15, phone: 10, rules: 25, second: 25, take: 5 },
  broad_jump: { scale: 25, seen: 15, phone: 10, rules: 25, second: 20, take: 5 },
  medicine_ball_throw: { scale: 20, seen: 20, phone: 10, rules: 10, second: 35, take: 5 },
  sprint_30m: { scale: 10, seen: 30, phone: 20, rules: 10, second: 25, take: 5 },
  shuttle_run: { scale: 10, seen: 25, phone: 15, rules: 20, second: 25, take: 5 },
  sit_ups: { scale: 5, seen: 25, phone: 10, rules: 35, second: 20, take: 5 },
  endurance_run: { scale: 10, seen: 25, phone: 15, rules: 10, second: 35, take: 5 },
});

/** The rows that must have a proof, per test. */
/** @type {Readonly<Record<string, ReadonlyArray<RowId>>>} */
export const NEEDS = Object.freeze({
  height: ["phone", "second"],
  sit_and_reach: ["seen", "second"],
  vertical_jump: ["rules", "second"],
  broad_jump: ["second"],
  medicine_ball_throw: ["second"],
  sprint_30m: ["seen", "second"],
  shuttle_run: ["second"],
  sit_ups: ["seen", "second"],
  endurance_run: ["second"],
});

/** The words of a row in a sentence (CHECK_NOT_DONE). */
/** @type {Readonly<Record<RowId, string>>} */
const ROW_PART = Object.freeze({
  scale: "CHECK_SCALE",
  seen: "CHECK_SEEN",
  phone: "CHECK_PHONE",
  rules: "CHECK_RULES",
  second: "CHECK_SECOND",
  take: "CHECK_TAKE",
});

/**
 * The share of a row's points a proof leaves.
 * @param {number} used @returns {number} 1 up to half the limit, PROOF_AT_LIMIT at the limit and beyond it; 0
 *   when it is not a number
 */
export function proofShare(used) {
  if (!Number.isFinite(used)) return 0;
  const over = Math.min(1, Math.max(0, (Math.abs(used) - PROOF_FREE) / (1 - PROOF_FREE)));
  return 1 - over * (1 - PROOF_AT_LIMIT);
}

/**
 * The rows and the points of one result.
 * @param {string} testKey
 * @param {{reasons?: Array<{code: string}>, proof?: Proof[]}} result
 * @returns {{score: number, rows: MeterRow[], missing: RowId[]}|null} missing: the rows this test needs a proof
 *   for and has none; null for a test the camera does not measure
 */
export function readMeter(testKey, result) {
  const points = POINTS[testKey];
  if (!points) return null;
  const proof = result.proof || [];
  const codes = [...new Set((result.reasons || []).map(r => r.code))].filter(c => !NOT_COSTED.includes(c));
  /** @type {RowId[]} */ const missing = [];
  const rows = ROWS.map(id => {
    const mine = codes.filter(c => (COST[c] || ["rules", 1])[0] === id);
    const proofs = proof.filter(p => p.row === id);
    let share = proofs.length ? Math.min(...proofs.map(p => proofShare(p.used))) : 1;
    if (!proofs.length && NEEDS[testKey].includes(id)) {
      share = 0;
      missing.push(id);
    }
    for (const c of mine) share *= 1 - (COST[c] || ["rules", 1])[1];
    const got = Math.round(points[id] * share);
    const most =
      got < points[id] && !mine.length && proofs.length
        ? proofs.reduce((a, b) => (proofShare(b.used) < proofShare(a.used) ? b : a))
        : null;
    return { id, got, of: points[id], codes: mine, ...(most && most.why ? { near: most.why } : {}) };
  });
  return { score: rows.reduce((s, r) => s + r.got, 0), rows, missing };
}

/**
 * Judge a finished result by its points. Called once, after every other check has had its say.
 * @template {{valid?: boolean, value?: number|null, confidence?: string, reasons?:
 *   Array<import("./reasons.js").Reason>, proof?: Proof[], [k: string]: any}} R
 * @param {R|null|undefined} result
 * @param {string} testKey
 * @returns {R} a new object with `meter`; an attempt that was already refused, and a test without a meter, come
 *   back as they were
 */
export function applyMeter(result, testKey) {
  if (!result || !result.valid) return /** @type {R} */ (result);
  const m = readMeter(testKey, result);
  if (!m) return result;
  const rest = { ...result };
  delete rest.proof; // the points are kept, not what they were made from
  const reasons = [...(result.reasons || []), ...m.missing.map(id => reason("CHECK_NOT_DONE", { what: ROW_PART[id] }))];
  /** @type {Meter} */ const meter = { v: 1, score: m.score, rows: m.rows };
  if (m.score < METER_AMBER_MIN) {
    const why = reason("CONFIDENCE_LOW", { score: m.score, minScore: METER_AMBER_MIN });
    return /** @type {any} */ ({
      ...rest,
      valid: false,
      value: null,
      confidence: "RED",
      rejectKind: "nothing",
      reasons: [why, ...reasons],
      method: null,
      meter: { ...meter, value: result.value },
    });
  }
  if (result.confidence !== "GREEN") return /** @type {any} */ ({ ...rest, reasons, meter });
  if (m.score >= METER_GREEN_MIN && !m.missing.length) return /** @type {any} */ ({ ...rest, meter });
  // What cost the points comes first, in words, the biggest loss on top; the points alone tell an instructor
  // nothing (user, 28 Dec 2026)
  if (m.score < METER_GREEN_MIN)
    for (const r of m.rows.filter(x => x.near).sort((a, b) => b.of - b.got - (a.of - a.got)))
      reasons.push(/** @type {import("./reasons.js").Reason} */ (r.near));
  if (!reasons.length || m.score < METER_GREEN_MIN)
    reasons.push(reason("CONFIDENCE_SCORE", { score: m.score, minScore: METER_GREEN_MIN }));
  return /** @type {any} */ ({ ...rest, confidence: "AMBER", reasons, meter });
}
