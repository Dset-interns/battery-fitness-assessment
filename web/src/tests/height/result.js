// Height, one recording: the number and its band from the frames that passed the checks
// (src/tests/height/measure.js). Moved from the Height part of computeAttemptResultCore in
// web/index.html, with the same window, trim, limits and reasons. A4 only (owner decision 23 Dec 2026):
// a frame with no A4 scale never gets this far, so the "no reference", "athlete's own height" and wall-mark
// branches are gone. Pure: frames in, a result out.
import { HEIGHT_GREEN_ROLL_DEG, HEIGHT_GREEN_SPREAD_CM, HEIGHT_VALID_SPREAD_CM } from "../../scoring/bands.js";
import { reason } from "../../scoring/reasons.js";
import { ceilTo, median } from "../../shared/numeric.js";
import { VERTEX_DISAGREE_MAX_CM, headVerdict, vertexVerdict } from "../../vision/heightVertex.js";

/**
 * The phone may lean sideways this far (degrees) for green: at 8 degrees the virtual tests (27 Dec 2026) read 2
 * cm too short. Own design.
 */
export const HEIGHT_MAX_LEAN_DEG = 3;

/** The phone may look up or down this far (degrees); the page asks for the same before recording (phoneLevel). */
export const HEIGHT_MAX_PITCH_DEG = 8;

/**
 * The steadiest window is this share of the frames with a reading, at least this many frames. Provisional (from
 * computeAttemptResultCore).
 */
export const WINDOW_SHARE = 0.55;
export const WINDOW_MIN = 6;

/** Inside the window the middle 60 % is kept (20 % cut from each end). Provisional. */
export const TRIM = 0.2;

/**
 * @param {Array<Record<string, any>>} ok the frames that passed the checks, in order
 * @param {{buildId: string, tilt?: {pitchUp: number|null, roll: number|null}|null}} ctx tilt: the phone's, null
 *   when it gave none; left out, nothing is claimed and the confidence meter counts it as not checked
 * @returns {{reject: string} | Record<string, any>} {reject: code} when there is nothing to measure (the page
 *   turns it into a rejection)
 */
export function heightAttemptResult(ok, { buildId, tilt }) {
  const withCm = ok.filter(f => f.cm !== null && Number.isFinite(f.cm));
  const vals = withCm.map(f => f.cm);
  if (!vals.length) return { reject: "HEIGHT_NO_READING" };

  // The steadiest stretch: the athlete may walk in at the start and step away at the end
  let bestWindow = vals;
  let windowFrames = withCm;
  const winLen = Math.max(WINDOW_MIN, Math.min(vals.length, Math.round(vals.length * WINDOW_SHARE)));
  if (vals.length > winLen) {
    let bestSpread = Infinity;
    for (let i = 0; i <= vals.length - winLen; i++) {
      const sub = vals.slice(i, i + winLen).sort((a, b) => a - b);
      const l0 = Math.floor(sub.length * 0.15);
      const h0 = Math.max(Math.ceil(sub.length * 0.85), l0 + 1);
      const sp = sub[h0 - 1] - sub[l0];
      if (sp < bestSpread) {
        bestSpread = sp;
        bestWindow = vals.slice(i, i + winLen);
        windowFrames = withCm.slice(i, i + winLen);
      }
    }
  }
  const s = [...bestWindow].sort((a, b) => a - b);
  const lo = Math.floor(s.length * TRIM);
  const hi = Math.max(Math.ceil(s.length * (1 - TRIM)), lo + 1);
  const core = s.slice(lo, hi);
  const h = median(core);
  const spread = core.length > 1 ? core[core.length - 1] - core[0] : 0;

  const vtx = vertexVerdict(windowFrames);
  const head = headVerdict(windowFrames);
  const roll = head.roll;
  const medDistM = median(ok.map(f => f.estDistM || 0));
  const medCmPerPx = median(ok.map(f => f.cmPerPx));
  const postureVerified = ok.filter(f => f.postureVerified !== false).length >= 0.8 * ok.length;
  // Fail closed: a frame not measured against the A4 sheet cannot make the result green (the frame check already
  // stops those; this is the second guard)
  const allA4 = ok.every(f => f.calibMethod === "a4");
  // Green needs: every frame on the A4 scale, the head top measured (not estimated) and agreeing with the
  // estimate, a steady reading, a small head tilt that was seen, the eyes seen, and the posture checked.
  const pitch = tilt && typeof tilt.pitchUp === "number" ? tilt.pitchUp : null;
  const lean = tilt && typeof tilt.roll === "number" ? tilt.roll : null;
  const tiltUnknown = tilt !== undefined && (pitch === null || lean === null);
  const leans =
    pitch !== null && lean !== null && (Math.abs(lean) > HEIGHT_MAX_LEAN_DEG || Math.abs(pitch) > HEIGHT_MAX_PITCH_DEG);
  const band =
    allA4 &&
    !tiltUnknown &&
    !leans &&
    !vtx.estimated &&
    !vtx.disagrees &&
    spread <= HEIGHT_GREEN_SPREAD_CM &&
    head.rollKnown &&
    /** @type {number} */ (roll) <= HEIGHT_GREEN_ROLL_DEG &&
    head.eyesSeen &&
    postureVerified
      ? "GREEN"
      : "AMBER";
  const valid = spread <= HEIGHT_VALID_SPREAD_CM;
  const hCm = Number(h.toFixed(1));

  const whyAmber = [];
  if (tiltUnknown) whyAmber.push(reason("PHONE_TILT_UNKNOWN"));
  else if (leans) {
    const side = Math.abs(/** @type {number} */ (lean)) > HEIGHT_MAX_LEAN_DEG;
    whyAmber.push(
      reason("PHONE_LEANS", {
        deg: ceilTo(Math.abs(/** @type {number} */ (side ? lean : pitch)), 1),
        maxDeg: side ? HEIGHT_MAX_LEAN_DEG : HEIGHT_MAX_PITCH_DEG,
      }),
    );
  }
  if (!allA4) whyAmber.push(reason("HEIGHT_NO_REFERENCE"));
  if (vtx.estimated) whyAmber.push(reason("HEIGHT_VERTEX_ESTIMATED"));
  else if (vtx.disagrees)
    whyAmber.push(
      reason("HEIGHT_VERTEX_DISAGREE", {
        diffCm: ceilTo(/** @type {number} */ (vtx.disagreeCm), 1),
        maxCm: VERTEX_DISAGREE_MAX_CM,
      }),
    );
  if (!(spread <= HEIGHT_GREEN_SPREAD_CM))
    whyAmber.push(reason("HEIGHT_SPREAD", { spread: ceilTo(spread, 2), maxCm: HEIGHT_GREEN_SPREAD_CM }));
  if (!head.rollKnown) whyAmber.push(reason("HEIGHT_HEAD_ROLL_UNVERIFIED"));
  else if (!(/** @type {number} */ (roll) <= HEIGHT_GREEN_ROLL_DEG))
    whyAmber.push(
      reason("HEIGHT_HEAD_ROLL", { roll: ceilTo(/** @type {number} */ (roll), 2), maxDeg: HEIGHT_GREEN_ROLL_DEG }),
    );
  if (!head.eyesSeen) whyAmber.push(reason("HEIGHT_EYES_NOT_SEEN"));
  if (!postureVerified) whyAmber.push(reason("HEIGHT_POSTURE_UNVERIFIED"));

  /** @type {Array<{code: string, params?: Record<string, unknown>, valid: boolean}>} */
  const audit = [
    {
      code: "AUDIT_HEIGHT",
      params: {
        h: hCm,
        distM: Number(medDistM.toFixed(2)),
        bodyPx: Math.round(median(ok.map(f => f.bodyPx))),
        cmPerPx: Number(medCmPerPx.toFixed(4)),
        vertex: vtx.source,
        spread: Number(spread.toFixed(2)),
        build: buildId,
      },
      valid,
    },
  ];
  if (!postureVerified) audit.push({ code: "AUDIT_HEIGHT_POSTURE_UNVERIFIED", valid: false });

  /** @type {import("../../scoring/confidenceMeter.js").Proof[]} */
  const proof = [{ row: "second", used: spread / HEIGHT_GREEN_SPREAD_CM }];
  if (!vtx.estimated && typeof vtx.disagreeCm === "number")
    proof.push({ row: "second", used: vtx.disagreeCm / VERTEX_DISAGREE_MAX_CM });
  if (pitch !== null && lean !== null)
    proof.push({
      row: "phone",
      used: Math.max(Math.abs(lean) / HEIGHT_MAX_LEAN_DEG, Math.abs(pitch) / HEIGHT_MAX_PITCH_DEG),
    });
  return {
    valid,
    ...(valid ? { proof } : {}),
    value: valid ? hCm : null,
    unit: "cm",
    confidence: valid ? band : "RED",
    ...(valid ? {} : { rejectKind: "nothing" }),
    reasons: valid
      ? whyAmber
      : [reason("HEIGHT_UNSTEADY", { spread: ceilTo(spread, 2), maxCm: HEIGHT_VALID_SPREAD_CM })],
    method: valid
      ? reason("METHOD_HEIGHT_A4", { h: hCm, distM: Number(medDistM.toFixed(2)), frames: vals.length })
      : null,
    audit,
  };
}
