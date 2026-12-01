// When a scale reference (tape, wall mark, A4 sheet, a person of known height) may be trusted. A result is rated green only with a valid,
// fresh reference; an old or mismatched one is ignored, so the result falls back to the assumed-distance scale and is rated amber.
//
// Pure: no DOM, no clock (the caller passes the time).

/**
 * How long a reference set by hand stays valid. Own design: the references are set up per station for one session, and an old one
 * means the phone or the station has probably moved. Two hours covers a session; to be tuned with the pilot data.
 */
export const CALIBRATION_MAX_AGE_MS = 2 * 60 * 60 * 1000;
/** The picture must have the same shape as when the reference was set; a different aspect ratio means a different camera mode. */
export const ASPECT_TOLERANCE = 0.01;

/**
 * @typedef {Object} Calibration
 * @property {number} cmPerPx   centimetres per pixel at the reference
 * @property {string} [method]  tape, person, wall, sticky150, a4marker, or distance (assumed, not measured)
 * @property {number} [frameW]  frame size when set
 * @property {number} [frameH]
 * @property {number} [at]      ms since the epoch when set
 */

/**
 * @typedef {"ok"|"none"|"assumed"|"stale"|"size_changed"|"invalid"} CalibrationState
 *   ok            a measured reference, fresh, same picture shape
 *   none          nothing stored
 *   assumed       the reference is only the assumed camera distance: usable for a scale, never for green
 *   stale         older than CALIBRATION_MAX_AGE_MS, or set at an unknown time (fails closed)
 *   size_changed  the picture has a different shape than when it was set
 *   invalid       not a usable number
 */

/**
 * @param {Calibration|null|undefined} c
 * @param {number} nowMs
 * @param {number} W  current frame width
 * @param {number} H  current frame height
 * @returns {CalibrationState}
 */
export function calibrationState(c, nowMs, W, H) {
  if (!c) return "none";
  if (!(typeof c.cmPerPx === "number" && Number.isFinite(c.cmPerPx) && c.cmPerPx > 0)) return "invalid";
  if (c.method === "distance") return "assumed";
  if (!(typeof c.at === "number" && Number.isFinite(c.at)) || nowMs - c.at > CALIBRATION_MAX_AGE_MS || nowMs < c.at) return "stale";
  if (c.frameW && c.frameH && W && H && Math.abs(c.frameW / c.frameH - W / H) > ASPECT_TOLERANCE * (c.frameW / c.frameH)) return "size_changed";
  return "ok";
}

/**
 * The reference to use now: the stored one, scaled to the current picture size, or null when it may not be trusted.
 * @param {Calibration|null|undefined} c
 * @param {number} nowMs
 * @param {number} W
 * @param {number} H
 * @returns {Calibration|null}
 */
export function usableCalibration(c, nowMs, W, H) {
  if (calibrationState(c, nowMs, W, H) !== "ok") return null;
  const cc = /** @type {Calibration} */ (c);
  if (cc.frameW === W && cc.frameH === H) return cc;
  return cc.frameH && H ? { ...cc, cmPerPx: cc.cmPerPx * (cc.frameH / H) } : cc;
}
