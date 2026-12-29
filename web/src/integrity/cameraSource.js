// Is the picture coming from the phone's own camera? (Concept Note 6.3, "video integrity"; the bonus "screen
// recording or a fake source".)
//
// The app records live from the camera, so a pre-recorded or screen-recorded clip can only get in through a
// virtual camera: a program that presents a video as a camera (OBS Virtual Camera, ManyCam, DroidCam and the
// like). Such a program gives itself away by the name it shows the browser, and this module looks for that name.
// It is a weak check and says so: a virtual camera that is given an ordinary name, or a hook that feeds the real
// camera's name, is not found. It never rejects anything and never counts an unreadable name against the phone: no
// name at all (the browser gives none until the camera permission is granted) is "unknown", not "suspect".
//
// What it finds is capped at amber with a reason (applyCameraSource), recorded with the attempt and in the pilot
// CSV. Chrome's own test camera ("fake_device_0", used by the end-to-end tests) is not treated as suspect, so the
// tests keep their results.
//
// Pure: no DOM, no clock.
import { reason, withReasons } from "../scoring/reasons.js";

/**
 * The names of the virtual cameras that are common. Own list, not measured on a phone: add a name when one is
 * found in the field.
 */
export const VIRTUAL_CAMERA_NAME =
  /virtual|\bobs\b|manycam|droidcam|iriun|epoccam|\bcamo\b|snap camera|xsplit|vcam|splitcam|\bndi\b|loopback|screen[ -]?(?:capture|share|cast|record)|fake camera|\bdummy\b/i;

/** The longest name kept with the attempt, in characters. */
export const MAX_LABEL = 60;

/**
 * @param {{label?: unknown, facingMode?: unknown}} [track] what the camera track says about itself
 *   (track.label, track.getSettings().facingMode)
 * @returns {{status: "ok"|"suspect"|"unknown", label: string, facingMode: string|null}}
 */
export function checkCameraSource({ label, facingMode } = {}) {
  const name = typeof label === "string" ? label.trim().replace(/\s+/g, " ").slice(0, MAX_LABEL) : "";
  const facing = typeof facingMode === "string" && facingMode ? facingMode : null;
  if (!name) return { status: "unknown", label: "", facingMode: facing };
  return { status: VIRTUAL_CAMERA_NAME.test(name) ? "suspect" : "ok", label: name, facingMode: facing };
}

/**
 * Cap a green result at amber when the camera looks like a virtual one. Never raises a confidence, never
 * rejects, never changes its input.
 * @template {{valid?: boolean, confidence?: string, reasons?: Array<import("../scoring/reasons.js").Reason>}} R
 * @param {R|null|undefined} result
 * @param {{status: string, label?: string}|null|undefined} check
 * @returns {R}
 */
export function applyCameraSource(result, check) {
  if (!result || !result.valid || result.confidence !== "GREEN" || !check || check.status !== "suspect")
    return /** @type {R} */ (result);
  return { ...withReasons(result, reason("CAMERA_SOURCE_SUSPECT", { label: check.label || "" })), confidence: "AMBER" };
}
