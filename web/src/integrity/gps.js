// The location sidecar that may accompany a recording: where the test was done, kept with the video and bound to
// it by hash in the signed declaration (declaration.js). Location is optional and only with the person's own
// consent (the "location" item of the consent form): without that consent no position is ever read or kept, and
// the sidecar says so. A position that could not be had is not an error: the declaration then carries the reason
// instead of a hash ("no fix"). Pure: the page reads the position and passes it in.
import { canonicalJson } from "./declaration.js";
import { sha256Hex } from "./sha256.js";

/** Why there is no position. Each is a stable code the server and the report understand. */
export const NO_FIX_REASONS = Object.freeze({
  NO_CONSENT: "consent_not_given", // the person did not tick the location item: nothing was read
  DENIED: "permission_denied", // the phone's location permission was refused
  UNAVAILABLE: "position_unavailable", // no GPS signal, location switched off, or the phone has no location sensor
  TIMEOUT: "timeout", // no position arrived in time
});

/** A position older than this at the moment of recording does not say where the test was done. Own design. */
export const MAX_FIX_AGE_MS = 60_000;

/**
 * A position less accurate than this (metres) is kept but flagged: it cannot tell one field from the next. Own
 * design.
 */
export const MAX_GOOD_ACCURACY_M = 100;

/**
 * @typedef {object} RawFix  what the browser's geolocation gives
 * @property {number} latitude
 * @property {number} longitude
 * @property {number} accuracy  metres
 * @property {number} timestamp  ms since the epoch
 */

/**
 * The sidecar for one recording.
 * @param {{consent: boolean, fix: RawFix|null, failure?: "denied"|"unavailable"|"timeout"|null, recordedAtMs:
 *   number}} a
 * @returns {{ok: true, sidecar: Record<string, unknown>, text: string, sha256: string} | {ok: false, noFix:
 *   string}} ok false: there is no usable position, and `noFix` is the reason to put in the declaration
 */
export function buildSidecar({ consent, fix, failure = null, recordedAtMs }) {
  // fail closed: a missing or doubtful consent is no consent, and any fix is discarded
  if (consent !== true) return { ok: false, noFix: NO_FIX_REASONS.NO_CONSENT };
  if (!fix)
    return {
      ok: false,
      noFix:
        failure === "denied"
          ? NO_FIX_REASONS.DENIED
          : failure === "timeout"
            ? NO_FIX_REASONS.TIMEOUT
            : NO_FIX_REASONS.UNAVAILABLE,
    };
  const good =
    Number.isFinite(fix.latitude) &&
    Math.abs(fix.latitude) <= 90 &&
    Number.isFinite(fix.longitude) &&
    Math.abs(fix.longitude) <= 180 &&
    Number.isFinite(fix.accuracy) &&
    fix.accuracy >= 0 &&
    Number.isFinite(fix.timestamp);
  if (!good) return { ok: false, noFix: NO_FIX_REASONS.UNAVAILABLE };
  if (Math.abs(recordedAtMs - fix.timestamp) > MAX_FIX_AGE_MS) return { ok: false, noFix: NO_FIX_REASONS.UNAVAILABLE };
  const sidecar = {
    v: 1,
    lat: Math.round(fix.latitude * 1e6) / 1e6,
    lon: Math.round(fix.longitude * 1e6) / 1e6, // 6 decimals is about 0.1 m, more than the phone knows
    accuracy_m: Math.round(fix.accuracy),
    fixed_at: new Date(fix.timestamp).toISOString(),
    ...(fix.accuracy > MAX_GOOD_ACCURACY_M ? { low_accuracy: true } : {}),
  };
  const text = canonicalJson(sidecar);
  return { ok: true, sidecar, text, sha256: sha256Hex(new TextEncoder().encode(text)) };
}

/**
 * The declaration's gps field for a built sidecar, or for no fix.
 * @param {ReturnType<typeof buildSidecar>} r
 * @returns {{sha256: string}|{noFix: string}}
 */
export const declarationGps = r => (r.ok ? { sha256: r.sha256 } : { noFix: r.noFix });
