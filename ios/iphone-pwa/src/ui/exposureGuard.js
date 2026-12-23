// Keeps a camera at 30 frames a second in a dim room (the rule is src/core/camExposure.js): once a second, if the automatic exposure has grown past 1/30 s, it is
// set by hand just under it with the gain raised to keep the brightness. A phone that does not take a hand-set exposure is put back to automatic and left alone.
import { exposurePlan, EXPOSURE_TRIGGER } from "../core/camExposure.js";

/** How often the camera is looked at, and how long a new setting is given to take (ms). */
export const GUARD_EVERY_MS = 1000, SETTLE_MS = 700;

/**
 * @param {MediaStream|null} stream
 * @param {(level: "info"|"warn", code: string, data: Record<string, unknown>) => void} log
 * @returns {() => void} stops the guard
 */
export function startExposureGuard(stream, log) {
  const tr = /** @type {any} */ (stream && stream.getVideoTracks ? stream.getVideoTracks()[0] : null), cp = tr && tr.getCapabilities ? tr.getCapabilities() : {};
  if (!tr || !tr.getSettings || !tr.applyConstraints || !cp.exposureTime || !cp.iso || !(cp.exposureMode || []).includes("manual")) return () => {};
  let busy = false;
  const timer = setInterval(async () => {
    if (tr.readyState !== "live") { stop(); return; }
    if (busy) return;
    const st = tr.getSettings(), plan = exposurePlan({ exposureTime: st.exposureTime, iso: st.iso, isoMin: cp.iso.min, isoMax: cp.iso.max });
    if (!plan) return;
    busy = true;
    try {
      await tr.applyConstraints({ advanced: [{ exposureMode: "manual", exposureTime: plan.exposureTime, iso: plan.iso }] });
      await new Promise(res => setTimeout(res, SETTLE_MS));
      const after = tr.getSettings();
      if (after.exposureTime <= EXPOSURE_TRIGGER) log("info", "CAMERA_EXPOSURE_CAPPED", { from: Math.round(st.exposureTime), iso: plan.iso });
      else { stop(); await tr.applyConstraints({ advanced: [{ exposureMode: "continuous" }] }); log("warn", "CAMERA_EXPOSURE_NOT_TAKEN", { asked: plan.exposureTime, got: after.exposureTime }); }
    } catch (e) { stop(); log("warn", "CAMERA_EXPOSURE_FAILED", { message: String(e && /** @type {Error} */ (e).message) }); }
    busy = false;
  }, GUARD_EVERY_MS);
  const stop = () => clearInterval(timer);
  return stop;
}
