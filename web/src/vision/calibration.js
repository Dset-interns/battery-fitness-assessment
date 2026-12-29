// When a scale reference (tape, wall mark, A4 sheet, a person of known height) may be trusted. A result is rated
// green only with a valid, fresh reference; an old or mismatched one is ignored, so the result falls back to the
// assumed-distance scale and is rated amber.
//
// Pure: no DOM, no clock (the caller passes the time).

/**
 * How long a reference set by hand stays valid. Own design: the references are set up per station for one
 * session, and an old one means the phone or the station has probably moved. Two hours covers a session; to be
 * tuned with the pilot data.
 */
export const CALIBRATION_MAX_AGE_MS = 2 * 60 * 60 * 1000;

/**
 * How far the picture may have shifted, as a share of its width or height, since the reference was set before
 * the reference is no longer trusted: the phone or the stand has moved. Own design: 2% is 14 px of a 720 px
 * frame, and at 2.5 m about 5 cm on the wall. To be tuned from the pilot.
 */
export const CAMERA_MOVE_MAX_FRACTION = 0.02;

/**
 * The picture must have the same shape as when the reference was set; a different aspect ratio means a
 * different camera mode.
 */
export const ASPECT_TOLERANCE = 0.01;

/**
 * @typedef {Object} Calibration
 * @property {number} cmPerPx   centimetres per pixel at the reference
 * @property {string} [method]  tape, person, wall, sticky150, a4marker, or distance (assumed, not measured)
 * @property {number} [frameW]  frame size when set
 * @property {number} [frameH]
 * @property {number} [at]      ms since the epoch when set
 * @property {string} [session] the session it was set in (state.session), so a new session does not inherit it
 */

/**
 * @typedef {"ok"|"none"|"assumed"|"stale"|"size_changed"|"other_session"|"moved"|"invalid"} CalibrationState
 *   ok            a measured reference, fresh, same picture shape
 *   none          nothing stored
 *   assumed       the reference is only the assumed camera distance: usable for a scale, never for green
 *   stale         older than CALIBRATION_MAX_AGE_MS, or set at an unknown time (fails closed)
 *   size_changed  the picture has a different shape than when it was set
 *   other_session set in another session, or with no session recorded (fails closed)
 *   moved         the camera has shifted since it was set (cameraMoved)
 *   invalid       not a usable number
 */

/**
 * @param {Calibration|null|undefined} c
 * @param {number} nowMs
 * @param {number} W current frame width
 * @param {number} H current frame height
 * @param {{sessionId?: string, moved?: boolean}} [ctx] the session now, and whether the camera has been seen to
 *   move since the reference was set. Without a context only age, shape and validity are checked.
 * @returns {CalibrationState}
 */
export function calibrationState(c, nowMs, W, H, ctx = {}) {
  if (!c) return "none";
  if (!(typeof c.cmPerPx === "number" && Number.isFinite(c.cmPerPx) && c.cmPerPx > 0)) return "invalid";
  if (c.method === "distance") return "assumed";
  if (!(typeof c.at === "number" && Number.isFinite(c.at)) || nowMs - c.at > CALIBRATION_MAX_AGE_MS || nowMs < c.at)
    return "stale";
  if (ctx.sessionId !== undefined && c.session !== ctx.sessionId) return "other_session";
  if (
    c.frameW &&
    c.frameH &&
    W &&
    H &&
    Math.abs(c.frameW / c.frameH - W / H) > ASPECT_TOLERANCE * (c.frameW / c.frameH)
  )
    return "size_changed";
  if (ctx.moved) return "moved";
  return "ok";
}

/**
 * The reference to use now: the stored one, scaled to the current picture size, or null when it may not be trusted.
 * @param {Calibration|null|undefined} c
 * @param {number} nowMs
 * @param {number} W
 * @param {number} H
 * @param {{sessionId?: string, moved?: boolean}} [ctx]
 * @returns {Calibration|null}
 */
export function usableCalibration(c, nowMs, W, H, ctx = {}) {
  if (calibrationState(c, nowMs, W, H, ctx) !== "ok") return null;
  const cc = /** @type {Calibration} */ (c);
  if (cc.frameW === W && cc.frameH === H) return cc;
  return cc.frameH && H ? { ...cc, cmPerPx: cc.cmPerPx * (cc.frameH / H) } : cc;
}

/**
 * Has the camera moved since the reference was set? From the shift of the current picture against the picture
 * saved with the reference (sprShift in frameMotion.js, in analysis pixels). An axis that could not be measured
 * (a picture with too little texture) is not counted: a missing measurement is not evidence of movement. Only a
 * shift is seen, not a turn or a change of zoom.
 * @param {{x:number, y:number, okx?:boolean, oky?:boolean}|null|undefined} shift
 * @param {number} w width of the analysis picture
 * @param {number} h height of the analysis picture
 * @param {number} [maxFraction] the shift allowed; field tuning (src/app/tuning.js) may change it, the default
 *   is CAMERA_MOVE_MAX_FRACTION
 */
export function cameraMoved(shift, w, h, maxFraction = CAMERA_MOVE_MAX_FRACTION) {
  if (!shift) return false;
  return !!((shift.okx && Math.abs(shift.x) / w > maxFraction) || (shift.oky && Math.abs(shift.y) / h > maxFraction));
}
