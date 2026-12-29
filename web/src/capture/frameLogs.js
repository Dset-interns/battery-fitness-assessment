// @ts-nocheck
// Height: numbers of the live check kept on the phone, once a second, the last 20. No picture. Read when a fault is
// traced.
import { sessionStamp } from "../app/roster.js";
import { state } from "../app/state.js";
import { cameraPitchUp } from "../camera/tilt.js";
import { errText, logOnce } from "../shared/log.js";
import { soleLogLine } from "../tests/height/groundAndSheet.js";
import { maskFeetBottomY } from "../vision/bodyMask.js";
import { calibrationState } from "../vision/calibration.js";
import { calibMoved } from "../vision/scaleInUse.js";
import { bjCameraNow, currentCalib } from "./scale.js";

const LOG_EVERY_MS = 1000;
const LOG_KEEP = 20;

function addLine(key, line, failCode) {
  try {
    const lines = JSON.parse(localStorage.getItem(key) || "[]");
    localStorage.setItem(key, JSON.stringify([...lines, line].slice(-LOG_KEEP)));
  } catch (err) {
    logOnce("warn", failCode, { message: errText(err) });
  }
}

const due = last => performance.now() - (last || 0) > LOG_EVERY_MS;

/** Where the soles were read (localStorage "bfa.soleLog"): src/tests/height/groundAndSheet.js soleLogLine. */
export function logSoles(cap, ev, lm, mask, { W, H }) {
  if (cap.test.key !== "height" || !ev.postureOk || !Number.isFinite(ev.soleLmY) || !due(window.__soleLogAt)) return;
  window.__soleLogAt = performance.now();
  const hc = state.calib?.height;
  const line = soleLogLine({
    ev,
    lm,
    W,
    H,
    cam: bjCameraNow(cap),
    toeY: (x0, x1, from, to) => maskFeetBottomY(mask, W, H, x0, x1, from, to),
    pitchUp: cameraPitchUp(),
    refPx: hc?.refPx || 0,
    atMs: Date.now(),
    scaleState: calibrationState(hc, Date.now(), cap.frameW, cap.frameH, {
      sessionId: sessionStamp(),
      moved: !!calibMoved.height,
    }),
  });
  addLine("bfa.soleLog", line, "SOLE_LOG_FAILED");
}

const LOGGED_POINTS = {
  nose: 0,
  shL: 11,
  shR: 12,
  hipL: 23,
  hipR: 24,
  kneeL: 25,
  kneeR: 26,
  ankL: 27,
  ankR: 28,
  heelL: 29,
  heelR: 30,
};

/** Why the height gate said "feet blocked" (localStorage "bfa.gateLog"). */
export function logFeetBlocked(cap, ev, lm, { W, H }) {
  if (ev.gate !== "GATE_FEET_BLOCKED" || !due(window.__gateLogAt)) return;
  window.__gateLogAt = performance.now();
  const point = i => (lm[i] ? { y: Math.round(lm[i].y * H), v: Number((lm[i].visibility ?? 0).toFixed(2)) } : null);
  const points = Object.fromEntries(Object.entries(LOGGED_POINTS).map(([name, i]) => [name, point(i)]));
  const line = {
    at: Date.now(),
    W,
    H,
    calib: currentCalib(cap)?.method,
    vertexY: Math.round(ev.vertexY),
    soleY: Math.round(ev.soleY),
    ...points,
  };
  addLine("bfa.gateLog", line, "GATE_LOG_FAILED");
}
