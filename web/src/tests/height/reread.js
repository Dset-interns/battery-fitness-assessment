// Height: the recording is read again after it has stopped (src/tests/height/read.js) and must agree with the live
// reading. The second reading measures everything anew: the A4 sheet in the full picture, the head line, the line
// where the wall meets the floor, and one thing the live reading cannot see: whether the phone was turned to one
// side (wallTurn.js). The live number stays the result; this pass only confirms it, makes it amber, or refuses it.
// A result that nobody could confirm is never green. Pure: the numbers of the second pass in, reasons and proofs
// out.
import { reason } from "../../scoring/reasons.js";
import { ceilTo, median } from "../../shared/numeric.js";
import { linesHeight } from "./pictureLines.js";
import { SHAPE_TOL, sheetShape } from "./sheetShape.js";
import { turnCm } from "./wallTurn.js";

/** The two readings may differ by this much for green, and by this much before nothing is saved (cm). Own design. */
export const REREAD_GREEN_CM = 1;
export const REREAD_MAX_CM = 3;

/**
 * Pictures of the athlete standing right that the second reading needs, and pictures the sheet must be seen in.
 * Own design.
 */
export const REREAD_STANDS_MIN = 6;
export const SHEET_LOOKS_MIN = 6;

/**
 * The sheet's length may vary by this share over the recording (10th to 90th of 100 looks). 1 % is about 1.6 cm
 * of height. Own design (docs/development/TUNABLES.md).
 */
export const SHEET_VARY_MAX = 0.01;

/**
 * The floor line found in the first and in the second half of the recording may differ by this much (cm). Own
 * design.
 */
export const GROUND_VARY_CM = 1;

/**
 * What the phone's sideways turn may add to the height: for green, and before nothing is saved (cm). Own
 * design; the wrong 167.5 cm of 27 Dec 2026 had 2.4 cm.
 */
export const TURN_GREEN_CM = 1;
export const TURN_MAX_CM = 2;

/**
 * When the room shows no edges the turn is not known. It is then taken to be up to this much (degrees); a sheet
 * close beside the athlete makes it harmless. The largest seen was 4.
 */
export const TURN_ASSUMED_DEG = 5;

/**
 * The athlete must stand within this share of the picture's width from its middle: the lens is not straight at
 * the edge (a recording at 0.37 read 2 to 3 cm too tall). Own design.
 */
export const EDGE_MAX_SHARE = 0.3;

/** @typedef {{x: number, y: number}} Pt */
/** @typedef {{px: number, ends: Pt[], corners: Pt[]}} SheetLook */
/**
 * @typedef {object} Reread
 * @property {Array<{stands: boolean, topY: number|null, heelX: number|null, sheet: SheetLook|null}>} looks one
 *   for each picture read
 * @property {{y: number}|null} ground the floor line at the athlete, over all pictures @property {Array<{y:
 *   number}|null>} halves the same from the first and the second half
 * @property {{turn: number, lean: number, edges: number, error: number}|null} turn
 * @property {number} W @property {number} H @property {number} readMs
 */

/** @param {number[]} v @param {number} q */
const at = (v, q) => {
  const s = [...v].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.floor(q * s.length))];
};

/** @param {number} v @param {number} d */
const n = (v, d) => Number(v.toFixed(d));

/**
 * @param {Reread} r
 * @param {{value: number, groundY: number, pitchUp: number|null, refCm: number, heelsOnly?: boolean}} live the
 *   live result and what it was measured with
 * @returns {{reject: {code: string, params?: Record<string, any>}|null, reasons:
 *   Array<import("../../scoring/reasons.js").Reason>, proof: import("../../scoring/confidenceMeter.js").Proof[],
 *   note: Record<string, any>}}
 */
export function judgeReread(r, live) {
  const { W, H } = r;
  const stands = r.looks.filter(l => l.stands && l.topY !== null && l.heelX !== null);
  /** @type {Array<import("../../scoring/reasons.js").Reason>} */ const reasons = [];
  /** @type {import("../../scoring/confidenceMeter.js").Proof[]} */ const proof = [];
  /** @type {Record<string, any>} */ const note = {
    ok: false,
    readMs: r.readMs,
    looks: r.looks.length,
    stands: stands.length,
  };
  const done = (/** @type {{code: string, params?: Record<string, any>}|null} */ reject = null) => ({
    reject,
    reasons,
    proof,
    note,
  });
  if (stands.length < REREAD_STANDS_MIN) {
    reasons.push(reason("HEIGHT_CLIP_NOT_READ"));
    return done();
  }

  // the sheet: seen often enough, always the same length, the shape of an A4
  const sheets = /** @type {SheetLook[]} */ (stands.map(l => l.sheet).filter(Boolean));
  note.sheets = sheets.length;
  if (sheets.length < SHEET_LOOKS_MIN) {
    reasons.push(reason("HEIGHT_SHEET_NOT_SEEN", { seen: sheets.length, total: stands.length }));
    return done();
  }
  const px = sheets.map(s => s.px);
  const refPx = median(px);
  const vary = (at(px, 0.9) - at(px, 0.1)) / refPx;
  const mid = (/** @type {"ends"|"corners"} */ k, /** @type {number} */ i) => ({
    x: median(sheets.map(s => s[k][i].x)),
    y: median(sheets.map(s => s[k][i].y)),
  });
  const ends = [0, 1].map(i => mid("ends", i));
  const corners = [0, 1, 2, 3].map(i => mid("corners", i));
  const shape = sheetShape(corners, live.pitchUp, W, H);
  const off = shape === null ? 1 : Math.abs(shape / Math.SQRT2 - 1);
  Object.assign(note, { refPx: n(refPx, 2), varyPct: n(vary * 100, 2), shape: shape === null ? null : n(shape, 3) });
  if (off > SHAPE_TOL) return done({ code: "HEIGHT_SHEET_WRONG" });
  if (vary > SHEET_VARY_MAX)
    reasons.push(reason("HEIGHT_SHEET_VARIES", { pct: ceilTo(vary * 100, 1), maxPct: SHEET_VARY_MAX * 100 }));
  proof.push({ row: "scale", used: vary / SHEET_VARY_MAX }, { row: "scale", used: off / SHAPE_TOL });

  // the ground line: found again, and at the same place in both halves
  const cmPerPx = live.refCm / refPx;
  const [a, b] = r.halves;
  const apart = a && b ? Math.abs(a.y - b.y) * cmPerPx : null;
  Object.assign(note, {
    groundY: r.ground ? n(r.ground.y, 1) : null,
    groundVaryCm: apart === null ? null : n(apart, 2),
  });
  if (!r.ground || apart === null || apart > GROUND_VARY_CM) reasons.push(reason("HEIGHT_GROUND_UNSURE"));
  else proof.push({ row: "seen", used: apart / GROUND_VARY_CM });

  // the height again, and against the live one
  const topY = median(stands.map(l => /** @type {number} */ (l.topY)));
  const bodyX = median(stands.map(l => /** @type {number} */ (l.heelX)));
  const groundY = r.ground ? r.ground.y : live.groundY;
  const again = linesHeight({
    topY,
    groundY,
    refPx,
    refCm: live.refCm,
    ends,
    pitch0: live.pitchUp,
    pitchNow: live.pitchUp,
    W,
    H,
  });
  if (!again) {
    reasons.push(reason("HEIGHT_CLIP_NOT_READ"));
    return done();
  }
  const diff = Math.abs(again.cm - live.value);
  Object.assign(note, { ok: true, cm: n(again.cm, 1), diffCm: n(diff, 2), topY: n(topY, 1), bodyX: n(bodyX, 0) });
  if (diff > REREAD_MAX_CM)
    return done({ code: "HEIGHT_REREAD_MISMATCH", params: { diffCm: ceilTo(diff, 1), maxCm: REREAD_MAX_CM } });
  if (diff > REREAD_GREEN_CM)
    reasons.push(reason("HEIGHT_REREAD_DIFFERS", { diffCm: ceilTo(diff, 1), maxCm: REREAD_GREEN_CM }));
  proof.push({ row: "second", used: diff / REREAD_GREEN_CM });

  // the phone's turn to one side
  const sheetX = (ends[0].x + ends[1].x) / 2;
  const turned = r.turn ? turnCm(r.turn.turn, sheetX, bodyX, again.cm, W, H) : null;
  const worst = Math.max(
    ...[-1, 1].map(s =>
      Math.abs(turnCm(s * Math.tan((TURN_ASSUMED_DEG * Math.PI) / 180), sheetX, bodyX, again.cm, W, H)),
    ),
  );
  Object.assign(note, {
    turnDeg: r.turn ? n((Math.atan(r.turn.turn) * 180) / Math.PI, 2) : null,
    turnCm: turned === null ? null : n(turned, 2),
    turnWorstCm: n(worst, 2),
    sheetX: n(sheetX, 0),
  });
  if (turned !== null) {
    const t = Math.abs(turned);
    if (t > TURN_MAX_CM) return done({ code: "HEIGHT_PHONE_TURNED", params: { cm: ceilTo(t, 1), maxCm: TURN_MAX_CM } });
    if (t > TURN_GREEN_CM)
      reasons.push(reason("HEIGHT_PHONE_TURNED_LITTLE", { cm: ceilTo(t, 1), maxCm: TURN_GREEN_CM }));
    proof.push({ row: "phone", used: t / TURN_GREEN_CM });
  } else if (worst > TURN_GREEN_CM) reasons.push(reason("HEIGHT_TURN_UNKNOWN", { cm: ceilTo(worst, 1) }));

  if (Math.abs(bodyX - W / 2) > EDGE_MAX_SHARE * W) reasons.push(reason("HEIGHT_NEAR_EDGE"));
  return done();
}

/**
 * The live result after the second reading. The number stays; reasons and proofs are added, and any reason
 * makes it amber.
 * @template {{valid?: boolean, confidence?: string, reasons?: Array<import("../../scoring/reasons.js").Reason>,
 *   proof?: import("../../scoring/confidenceMeter.js").Proof[], [k: string]: any}} R
 * @param {R} result @param {{reasons: Array<import("../../scoring/reasons.js").Reason>, proof:
 *   import("../../scoring/confidenceMeter.js").Proof[]}} j
 * @returns {R}
 */
export const withReread = (result, j) => ({
  ...result,
  reasons: [...(result.reasons || []), ...j.reasons],
  proof: [...(result.proof || []), ...j.proof],
  ...(j.reasons.length ? { confidence: "AMBER" } : {}),
});
