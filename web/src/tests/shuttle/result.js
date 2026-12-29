// @ts-nocheck
// 4 x 10 m shuttle run: from the frames of the recording to the time and the four legs, always amber.
import { reason as rsn } from "../../scoring/reasons.js";
import { rejected } from "../../scoring/rejected.js";
import { ceilTo } from "../../shared/numeric.js";
import { TIMING_MAX_STALL_MS, longestStallMs } from "../shared/frozenPicture.js";
import { FINISH_AGREE_MS, HANDHELD_PCT, START_WATCH_MS, camMove } from "../shared/motionTiming.js";
import { shuttleAnalyze } from "./measure.js";
import { finishAudit } from "../shared/runFinish.js";

export function shuttleResult(test, ok, lines) {
  const an = shuttleAnalyze(ok, lines);
  const R = (code, params) => rejected(test, code, params);
  if (an.err === "lines") return R("LINES_NOT_SET_SHUTTLE");
  if (an.err === "short") return R("RECORDING_TOO_SHORT_SHUTTLE");
  if (an.err === "shake") return R("PHONE_NOT_STEADY");
  if (an.err === "nostart") return R("NO_START");
  if (an.err === "turns") return R("SHUTTLE_TURNS", { lengths: an.lengths });
  if (an.time < 7 || an.time > 30) return R("TIME_NOT_REALISTIC", { time: an.time, lineM: 10 });
  const cam = camMove(ok);
  const fin = finishAudit(an);
  const stallMs = longestStallMs(ok, an.startT - START_WATCH_MS, an.finishT);
  // Always amber: touching the lines cannot be verified from video. The other notes explain a time that may be
  // less sure.
  const whyAmber = [rsn("SHUTTLE_LINES_UNVERIFIED")];
  if (!(stallMs <= TIMING_MAX_STALL_MS))
    whyAmber.push(rsn("TIMING_PICTURE_FROZE", { forSec: ceilTo(stallMs / 1000, 1) }));
  if (an.finishSource !== "pose") whyAmber.push(rsn(fin.code, fin.params));
  if (cam > HANDHELD_PCT) whyAmber.push(rsn("HAND_HELD", { camPct: cam }));
  return {
    valid: true,
    value: Number(an.time.toFixed(2)),
    unit: "s",
    // the four runs, each ending at the turn (the last at the start line)
    legs: an.legs.map(x => Number(x.toFixed(2))),
    confidence: "AMBER", // touching the lines cannot be verified from video
    reasons: whyAmber,
    proof: [
      { row: "second", used: an.finishSource === "pose" ? Math.abs(an.finishDeltaMs || 0) / FINISH_AGREE_MS : 1 },
    ],
    method: rsn(an.finishSource === "pose" ? "METHOD_SHUTTLE_TORSO" : "METHOD_SHUTTLE_MOTION", {
      frameMs: Math.round(an.frameMs),
    }),
    audit: [
      { code: "AUDIT_TIMING_SHUTTLE", params: { time: an.time, legs: an.legs, ratio: an.ratio }, valid: true },
      fin,
    ],
  };
}
