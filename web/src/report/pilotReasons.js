// The numbers and codes of an attempt's reasons, for the pilot CSV.
import { englishLabel } from "../scoring/reasons.js";

/**
 * One number from the audit entry `code` of an attempt, or "" when there is none (a test without that entry, or
 * a number that was not read).
 * @param {{audit?: Array<{code: string, params?: Record<string, unknown>}>}} at @param {string} code @param
 *   {string} key @returns {unknown}
 */
export function auditNumber(at, code, key) {
  const e = (Array.isArray(at.audit) ? at.audit : []).find(x => x && x.code === code);
  const v = e && e.params ? e.params[key] : undefined;
  return typeof v === "number" && Number.isFinite(v) ? v : "";
}

/**
 * The height of a raised heel from the reason VJ_HEELS_RAISED (cm), or "".
 * @param {{reasons?: Array<{code: string, params?: Record<string, unknown>}>}} at
 * @returns {unknown}
 */
export function heelRaiseCm(at) {
  const r = (Array.isArray(at.reasons) ? at.reasons : []).find(x => x && x.code === "VJ_HEELS_RAISED");
  const v = r && r.params ? r.params.cm : undefined;
  return typeof v === "number" && Number.isFinite(v) ? v : "";
}

/**
 * The cm from a reason of the given code, or "".
 * @param {{reasons?: Array<{code: string, params?: Record<string, unknown>}>}} at
 * @param {string} code
 * @returns {unknown}
 */
export function reasonCm(at, code) {
  const r = (Array.isArray(at.reasons) ? at.reasons : []).find(x => x && x.code === code);
  const v = r && r.params ? r.params.cm : undefined;
  return typeof v === "number" && Number.isFinite(v) ? v : "";
}

/**
 * The camera-side toe over the take-off line (cm): from the audit of a scored attempt, from the foul's reason
 * when the attempt was rejected for it.
 * @param {any} at
 * @returns {unknown}
 */
export function toeOverLineCm(at) {
  const a = auditNumber(at, "AUDIT_BJUMP_LINE", "toeOverLineCm");
  return a !== "" ? a : reasonCm(at, "BJ_TOE_OVER_LINE");
}

/**
 * Which way the finish of a 30 m run or shuttle was read, from the method code of the result: "pose", "motion",
 * or "".
 * @param {any} at
 * @returns {string}
 */
export function finishSource(at) {
  const c = at.method && typeof at.method.code === "string" ? at.method.code : "";
  return /^METHOD_(SPRINT|SHUTTLE)_TORSO$/.test(c)
    ? "pose"
    : /^METHOD_(SPRINT|SHUTTLE)_MOTION$/.test(c)
      ? "motion"
      : "";
}

/**
 * A value that is safe to export as a reason parameter: a finite number, a boolean, a code
 * (CAPITAL_LETTERS_DIGITS_UNDERSCORES) or a time m:ss. Never any other text, so no name, id or free text can
 * get in.
 * @param {unknown} v
 * @returns {boolean}
 */
const plainParam = v =>
  (typeof v === "number" && Number.isFinite(v)) ||
  typeof v === "boolean" ||
  (typeof v === "string" && (/^[A-Z][A-Z0-9_]{1,60}$/.test(v) || /^\d{1,3}:\d{2}$/.test(v)));

/**
 * The params of every reason of the attempt as compact JSON keyed by reason code, and under CAMERA_MOVEMENT the
 * movement of the camera during the attempt (camPct: the sway of the motion centre in percent, timed tests;
 * shiftMaxPx: the largest shift of the picture against its first frame, pose tests), recorded for every attempt
 * so that the distribution of accepted attempts can be seen and not only the failures. "" when there is
 * nothing. Export only: nothing here is read back by any rule.
 * @param {any} at @returns {string}
 */
export function reasonParams(at) {
  /** @type {Record<string, Record<string, unknown>>} */ const out = {};
  for (const r of Array.isArray(at.reasons) ? at.reasons : []) {
    if (!r || typeof r.code !== "string" || !r.params || typeof r.params !== "object") continue;
    const p = Object.fromEntries(Object.entries(r.params).filter(([, v]) => plainParam(v)));
    if (Object.keys(p).length) out[r.code] = { ...(out[r.code] || {}), ...p };
  }
  const m = at.meta || {};
  const cam = {};
  if (typeof m.camPct === "number" && Number.isFinite(m.camPct)) cam.camPct = m.camPct;
  if (typeof m.camShiftMaxPx === "number" && Number.isFinite(m.camShiftMaxPx)) cam.shiftMaxPx = m.camShiftMaxPx;
  // The picture size the shift is measured in (analysis frame), so a threshold can be a fraction of the frame,
  // never raw pixels.
  if (
    Object.keys(cam).length &&
    Number.isFinite(m.camFrameW) &&
    m.camFrameW > 0 &&
    Number.isFinite(m.camFrameH) &&
    m.camFrameH > 0
  ) {
    cam.frameW = m.camFrameW;
    cam.frameH = m.camFrameH;
  }
  if (Object.keys(cam).length) out.CAMERA_MOVEMENT = cam;
  return Object.keys(out).length ? JSON.stringify(out) : "";
}

/**
 * "yes" when the assessor confirmed the Sit and Reach set-up for this attempt, "no" for a Sit and Reach attempt
 * without it, "" for other tests.
 * @param {{audit?: Array<{code: string}>}} at
 * @param {string} testKey
 * @returns {string}
 */
export function setupConfirmed(at, testKey) {
  if (testKey !== "sit_and_reach") return "";
  return (Array.isArray(at.audit) ? at.audit : []).some(x => x && x.code === "AUDIT_SITREACH_SETUP_CONFIRMED")
    ? "yes"
    : "no";
}

/**
 * The codes of an attempt's reasons (why it is amber, or why it was rejected), joined with ";".
 * @param {{reasons?: Array<{code: string}>}} at
 * @returns {string}
 */
export const reasonCodes = at => (Array.isArray(at.reasons) ? at.reasons : []).map(r => r.code).join(";");

/**
 * The same reasons as short English labels, joined with "; ": a name a reader of the sheet can follow, never
 * the sentence of a screen.
 * @param {{reasons?: Array<{code: string, params?: Record<string, unknown>}>}} at
 * @returns {string}
 */
export const reasonLabels = at =>
  (Array.isArray(at.reasons) ? at.reasons : []).map(r => englishLabel(r.code, r.params)).join("; ");
