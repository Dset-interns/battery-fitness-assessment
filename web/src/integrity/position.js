// Reading the phone's position for the location sidecar, only when the person ticked the optional location item of
// the consent form. The geolocation object is passed in (the browser's `navigator.geolocation`), so the tests can
// give it every answer a phone can give. Never throws and never waits longer than the time limit; the answer is a
// fix, or the reason there is none (gps.js turns it into the sidecar).

/**
 * The longest to wait for a position, in ms. The recording does not wait for it: it is asked for when recording
 * starts and read when it ends. Own design.
 */
export const FIX_TIMEOUT_MS = 8_000;

/**
 * @typedef {object} Geo the part of navigator.geolocation that is used
 * @property {(ok: (p: {coords: {latitude: number, longitude: number, accuracy: number}, timestamp: number}) =>
 *   void, err: (e: {code?: number}) => void, opt?: object) => void} getCurrentPosition
 */

/**
 * @param {Geo|null|undefined} geo
 * @param {{timeoutMs?: number}} [opt]
 * @returns {Promise<{fix: import("./gps.js").RawFix, failure: null} | {fix: null, failure:
 *   "denied"|"unavailable"|"timeout"}>}
 */
export function readPosition(geo, { timeoutMs = FIX_TIMEOUT_MS } = {}) {
  return new Promise(resolve => {
    if (!geo || typeof geo.getCurrentPosition !== "function") return resolve({ fix: null, failure: "unavailable" });
    let done = false;
    const finish = (/** @type {any} */ r) => {
      if (!done) {
        done = true;
        clearTimeout(timer);
        resolve(r);
      }
    };
    const timer = setTimeout(() => finish({ fix: null, failure: "timeout" }), timeoutMs);
    try {
      geo.getCurrentPosition(
        p =>
          finish({
            fix: {
              latitude: p.coords.latitude,
              longitude: p.coords.longitude,
              accuracy: p.coords.accuracy,
              timestamp: p.timestamp,
            },
            failure: null,
          }),
        e =>
          finish({ fix: null, failure: e && e.code === 1 ? "denied" : e && e.code === 3 ? "timeout" : "unavailable" }),
        { enableHighAccuracy: true, timeout: timeoutMs, maximumAge: 30_000 },
      );
    } catch {
      finish({ fix: null, failure: "unavailable" });
    }
  });
}
