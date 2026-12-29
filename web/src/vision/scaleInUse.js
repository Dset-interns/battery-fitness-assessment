// @ts-nocheck
// The saved scale of each test and whether it may still be used.
import { sessionStamp } from "../app/roster.js";
import { state } from "../app/state.js";
import { frameSource as camSrcOf } from "../camera/camWorld.js";
import { t } from "../shared/i18n.js";
import { logEvent } from "../shared/log.js";
import { trackRefDrop, trackRefSave } from "../storage/videoStore.js";
import { usableCalibration } from "./calibration.js";
import { sprGray } from "./frameMotion.js";

// A shift of the picture (a tilt or a sideways move, as of a phone held in the hand) does not change the cm per
// pixel at the wall; only a change of distance would. So the vertical jump keeps its scale through shifts: the
// shake is measured and corrected in the clip pass instead (src/vision/bgShift.js, gyroShift.js).
export const scaleMovedCounts = (/** @type {string} */ key) => key !== "vertical_jump";

// test key -> the camera was seen to move after the reference was set (cleared when it is set again)
export const calibMoved = {};

export function stampCalib(key, video) {
  const c = state.calib && state.calib[key];
  if (!c) return;
  c.session = sessionStamp();
  calibMoved[key] = false;
  trackRefDrop("cal_" + key);
  if (video && video.videoWidth) {
    try {
      trackRefSave("cal_" + key, sprGray(camSrcOf(video)));
    } catch (e) {
      logEvent("warn", "CALIB_REF_SAVE_FAILED", { message: String(e && e.message) });
    }
  }
}

export function getCalib(testKey, W, H) {
  // A reference older than two hours, set at an unknown time, or for another picture shape is not used
  // (src/vision/calibration.js): the result then falls back to the assumed-distance scale and cannot be rated
  // green.
  const u = usableCalibration(state.calib?.[testKey], Date.now(), W, H, {
    sessionId: sessionStamp(),
    moved: testKey !== "vertical_jump" && testKey !== "height" && !!calibMoved[testKey],
    // height: the live sheet is the proof of movement (liveA4Look); the vertical jump keeps its scale through
    // picture shifts (see scaleMovedCounts)
  });
  if (u) return u;
  // For Height, fallback to Rung 4 Portrait Long-Edge Pinhole Optics:
  // Smartphone sensors have a 4:3 aspect ratio (43.27mm 35mm-eq diagonal -> 34.61mm × 25.96mm),
  // NOT a 3:2 DSLR 36mm × 24mm frame! In iOS WebRTC video mode (f_eq ≈ 25.4mm),
  // portrait vfovFactor = 34.61 / 25.4 = 1.3626 (gives 0.2661 cm/px at 2.50 m, fixing the +10 cm DSLR 36mm bias!).
  if (testKey === "height") {
    const distCm = (state.cameraDistanceM || 2.5) * 100.0;
    const vfovFactor = H >= W ? 34.61 / 25.4 : 25.96 / 25.4;
    const planeHeightCm = distCm * vfovFactor;
    return {
      cmPerPx: planeHeightCm / H,
      refCm: Number(planeHeightCm.toFixed(1)),
      refPx: H,
      method: "distance",
      rung: 4,
      confidence: "AMBER",
      frameW: W,
      frameH: H,
    };
  }
  return null;
}

// How the scale was set, in plain words (shown on the setup screen).
export function calibLabel(c) {
  if (!c) return "";
  if (c.method === "sticky150")
    return t(
      `Wall mark (${c.refLabel || (c.markCm || 150) + " cm"})`,
      `दीवार का निशान (${c.refLabel || (c.markCm || 150) + " cm"})`,
    );
  if (c.method === "wall")
    return t(
      `Wall stadiometer (mark ${c.markCm} cm, lens ${c.camHcm} cm)`,
      `दीवार स्टैडियोमीटर (निशान ${c.markCm} cm, लेंस ${c.camHcm} cm)`,
    );
  if (c.method === "person")
    return t(
      `Known height (${c.refCm} cm = ${c.refPx.toFixed(0)} px)`,
      `ज्ञात ऊँचाई (${c.refCm} cm = ${c.refPx.toFixed(0)} px)`,
    );
  if (c.method === "tape")
    return t(
      `A4 or tape (${c.refCm} cm = ${c.refPx.toFixed(0)} px)`,
      `A4 या टेप (${c.refCm} cm = ${c.refPx.toFixed(0)} px)`,
    );
  if (c.method === "distance")
    return t(
      `Camera distance (${(state.cameraDistanceM || 2.5).toFixed(2)} m)`,
      `कैमरे की दूरी (${(state.cameraDistanceM || 2.5).toFixed(2)} m)`,
    );
  return t(`Scale ${c.cmPerPx.toFixed(4)} cm/px`, `स्केल ${c.cmPerPx.toFixed(4)} cm/px`);
}

// TEST 1: STANDING HEIGHT. The checks and the reading are in src/tests/height/measure.js (A4 sheet only, owner
// decision 23 Dec 2026); this wires the page's state into it: the A4 scale in use, the previous frame (for "stand
// still") and a recent floor row.
export function isA4Scale(c) {
  return !!(
    c &&
    c.method === "tape" &&
    c.cmPerPx > 0 &&
    (Math.abs(c.refCm - 29.7) < 0.05 || Math.abs(c.refCm - 21) < 0.05)
  );
}
