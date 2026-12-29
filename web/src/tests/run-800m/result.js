// @ts-nocheck
// 800 m run: from the frames of the recording to the time and the laps, always amber.
import { reason as rsn } from "../../scoring/reasons.js";
import { GREEN_FRAME_MS, GREEN_MIN_START_RATIO } from "../../scoring/bands.js";
import { rejected } from "../../scoring/rejected.js";
import { ceilTo, floorTo } from "../../shared/numeric.js";
import { HANDHELD_PCT, camMove } from "../shared/motionTiming.js";
import { enduranceAnalyze } from "./measure.js";

export function enduranceResult(test, ok, lines) {
  const an = enduranceAnalyze(ok, lines);
  const R = (code, params) => rejected(test, code, params);
  if (an.err === "lines") return R("LINES_NOT_SET_RUN");
  if (an.err === "short") return R("RECORDING_TOO_SHORT_RUN");
  if (an.err === "shake") return R("PHONE_NOT_STEADY");
  if (an.err === "nostart") return R("NO_START");
  if (an.err === "laps") return R("RUN_LAPS_SEEN", { seen: an.seen, laps: an.laps });
  if (an.time < 80 || an.time > 1020) return R("TIME_NOT_REALISTIC_RUN", { time: an.time });
  const cam = camMove(ok);
  const whyAmber = [rsn("RUN_IDENTITY_UNVERIFIED")]; // always amber: the camera counts whoever crosses the line
  if (an.uneven) whyAmber.push(rsn("LAPS_UNEVEN"));
  if (!(an.frameMs <= GREEN_FRAME_MS))
    whyAmber.push(rsn("FRAME_TIME_HIGH", { frameMs: ceilTo(an.frameMs, 2), maxMs: GREEN_FRAME_MS }));
  if (!(an.ratio >= GREEN_MIN_START_RATIO))
    whyAmber.push(rsn("START_SIGNAL_WEAK", { ratio: floorTo(an.ratio, 2), minRatio: GREEN_MIN_START_RATIO }));
  if (!(cam <= HANDHELD_PCT)) whyAmber.push(rsn("HAND_HELD", { camPct: cam }));
  return {
    valid: true,
    value: Number(an.time.toFixed(2)),
    unit: "s",
    confidence: "AMBER",
    reasons: whyAmber,
    // 1.8 times is "uneven" (enduranceAnalyze)
    proof: [{ row: "second", used: (Math.max(...an.lapTimes) / Math.min(...an.lapTimes) - 1) / 0.8 }],
    method: rsn("METHOD_ENDURANCE", { laps: an.laps, lapM: an.lapM, frameMs: Math.round(an.frameMs) }),
    audit: [
      { code: "AUDIT_TIMING_RUN", params: { time: an.time, lapTimes: an.lapTimes, ratio: an.ratio }, valid: true },
    ],
  };
}
