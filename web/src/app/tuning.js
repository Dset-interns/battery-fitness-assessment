// Field tuning for testing (owner request 23 Dec 2026): a few limits the assessor can change on the phone from the
// debug settings of the camera set-up, saved on the phone only. The defaults are the values in the code (each
// cites its own file); nothing here changes a default, and a value out of its range is not used. Every attempt's
// audit can name the values in force (TUNE_AUDIT). Pure: storage text in, numbers out.
import { HEAD_NOD_MAX_DEG } from "../tests/height/headNod.js";
import { HEEL_ABOVE_FLOOR_CM, STILL_DX, STILL_DY } from "../tests/height/measure.js";
import { CAMERA_MOVE_MAX_FRACTION } from "../vision/calibration.js";
import { LOCK_SAMPLES } from "../vision/sheet/liveA4.js";

/** The key the values are kept under in the phone's storage. */
export const TUNE_KEY = "bfa.tune";

/**
 * @typedef {{moveFraction: number, lockSamples: number, stillDy: number, stillDx: number, heelCm: number,
 *   nodDeg: number, exposureGuard: boolean}} Tuning
 */

/** @type {Readonly<Tuning>} */
export const TUNE_DEFAULTS = Object.freeze({
  moveFraction: CAMERA_MOVE_MAX_FRACTION,
  lockSamples: LOCK_SAMPLES,
  stillDy: STILL_DY,
  stillDx: STILL_DX,
  heelCm: HEEL_ABOVE_FLOOR_CM,
  nodDeg: HEAD_NOD_MAX_DEG,
  exposureGuard: true,
});

/** What each value means, its range and step, in English and Hindi. Shares are shown as percent. */
export const TUNE_FIELDS = Object.freeze([
  {
    key: "heelCm",
    pct: false,
    min: 0,
    max: 6,
    step: 0.1,
    en: "Heel point above the floor, cm",
    hi: "फ़र्श से एड़ी बिंदु की ऊँचाई, सेमी",
  },
  {
    key: "nodDeg",
    pct: false,
    min: 5,
    max: 90,
    step: 1,
    en: "Chin up or down allowed, degrees (90: not checked)",
    hi: "ठुड्डी ऊपर या नीचे अनुमत, डिग्री (90: जाँच नहीं)",
  },
  {
    key: "moveFraction",
    pct: true,
    min: 0.005,
    max: 0.1,
    step: 0.005,
    en: "Phone moved: picture shift allowed",
    hi: "फ़ोन हिला: तस्वीर का खिसकना अनुमत",
  },
  {
    key: "lockSamples",
    pct: false,
    min: 2,
    max: 15,
    step: 1,
    en: "A4 sheet: frames in a row to lock it",
    hi: "A4 शीट: लॉक के लिए लगातार फ़्रेम",
  },
  {
    key: "stillDy",
    pct: true,
    min: 0.002,
    max: 0.05,
    step: 0.001,
    en: "Stand still: head move allowed per frame",
    hi: "स्थिर: हर फ़्रेम में सिर का हिलना अनुमत",
  },
  {
    key: "stillDx",
    pct: true,
    min: 0.002,
    max: 0.05,
    step: 0.001,
    en: "Stand still: shoulder move allowed per frame",
    hi: "स्थिर: हर फ़्रेम में कंधे का हिलना अनुमत",
  },
]);

/**
 * The values in force: the saved ones that are in range, the defaults for the rest.
 * @param {string|null|undefined} saved  the stored text
 * @returns {Tuning}
 */
export function readTuning(saved) {
  /** @type {Record<string, unknown>} */ let o = {};
  try {
    const p = saved ? JSON.parse(saved) : {};
    if (p && typeof p === "object") o = p;
  } catch {
    o = {};
  } // unreadable text: the defaults
  /** @type {Tuning} */ const t = { ...TUNE_DEFAULTS };
  for (const f of TUNE_FIELDS) {
    const v = o[f.key];
    if (typeof v === "number" && Number.isFinite(v) && v >= f.min && v <= f.max)
      /** @type {any} */ (t)[f.key] = f.key === "lockSamples" ? Math.round(v) : v;
  }
  if (typeof o.exposureGuard === "boolean") t.exposureGuard = o.exposureGuard;
  return t;
}

/**
 * The values that differ from the defaults (empty when none), for the audit and the log.
 * @param {Tuning} t
 * @returns {Partial<Tuning>}
 */
export function tuningChanges(t) {
  /** @type {Record<string, unknown>} */ const out = {};
  for (const k of /** @type {(keyof Tuning)[]} */ (Object.keys(TUNE_DEFAULTS)))
    if (t[k] !== TUNE_DEFAULTS[k]) out[k] = t[k];
  return /** @type {Partial<Tuning>} */ (out);
}
