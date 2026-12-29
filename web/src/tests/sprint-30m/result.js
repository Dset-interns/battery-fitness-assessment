// @ts-nocheck
// 30 m run: from the frames of the recording to the time, green or amber, with the reasons.
import { reason as rsn } from "../../scoring/reasons.js";
import { GREEN_FRAME_MS, GREEN_MAX_GAPS, GREEN_MIN_START_RATIO } from "../../scoring/bands.js";
import { rejected } from "../../scoring/rejected.js";
import { ceilTo, floorTo } from "../../shared/numeric.js";
import { TIMING_MAX_STALL_MS, longestStallMs } from "../shared/frozenPicture.js";
import { FINISH_AGREE_MS, HANDHELD_PCT, START_WATCH_MS, camMove } from "../shared/motionTiming.js";
import { sprintAnalyze } from "./measure.js";
import { finishAudit } from "../shared/runFinish.js";

export function sprintResult(test, ok, lines) {
  const an = sprintAnalyze(ok, lines);
  const R = (code, params) => rejected(test, code, params);
  if (an.err === "lines") return R("LINES_NOT_SET_SPRINT");
  if (an.err === "short") return R("RECORDING_TOO_SHORT_SPRINT");
  if (an.err === "shake") return R("PHONE_NOT_STEADY");
  if (an.err === "nostart") return R("NO_START");
  if (an.err === "nofinish") return R("NO_FINISH");
  if (an.time < 2.5 || an.time > 20) return R("TIME_NOT_REALISTIC", { time: an.time, lineM: 30 });
  // The clock stops at the torso midpoint (C48). Without a pose reading at the line the motion centre stands in
  // and the result is capped at amber.
  // a freeze just before the start hides the real start
  const stallMs = longestStallMs(ok, an.startT - START_WATCH_MS, an.finishT);
  const cam = camMove(ok);
  const good =
    an.finishSource === "pose" &&
    an.frameMs <= GREEN_FRAME_MS &&
    an.gaps <= GREEN_MAX_GAPS &&
    stallMs <= TIMING_MAX_STALL_MS &&
    an.ratio >= GREEN_MIN_START_RATIO &&
    cam <= HANDHELD_PCT;
  const fin = finishAudit(an);
  // Why it is not green: each of the six conditions of `good`, written as its exact opposite
  const whyAmber = [];
  if (!(stallMs <= TIMING_MAX_STALL_MS))
    whyAmber.push(rsn("TIMING_PICTURE_FROZE", { forSec: ceilTo(stallMs / 1000, 1) }));
  if (an.finishSource !== "pose") whyAmber.push(rsn(fin.code, fin.params));
  if (!(an.frameMs <= GREEN_FRAME_MS))
    whyAmber.push(rsn("FRAME_TIME_HIGH", { frameMs: ceilTo(an.frameMs, 2), maxMs: GREEN_FRAME_MS }));
  if (!(an.gaps <= GREEN_MAX_GAPS)) whyAmber.push(rsn("TRACKING_GAPS", { gaps: an.gaps, maxGaps: GREEN_MAX_GAPS }));
  if (!(an.ratio >= GREEN_MIN_START_RATIO))
    whyAmber.push(rsn("START_SIGNAL_WEAK", { ratio: floorTo(an.ratio, 2), minRatio: GREEN_MIN_START_RATIO }));
  if (!(cam <= HANDHELD_PCT)) whyAmber.push(rsn("HAND_HELD", { camPct: cam }));
  return {
    valid: true,
    value: Number(an.time.toFixed(2)),
    unit: "s",
    confidence: good ? "GREEN" : "AMBER",
    reasons: whyAmber,
    proof: [
      { row: "seen", used: Math.max(an.gaps / GREEN_MAX_GAPS, GREEN_MIN_START_RATIO / an.ratio) },
      { row: "second", used: an.finishSource === "pose" ? Math.abs(an.finishDeltaMs || 0) / FINISH_AGREE_MS : 1 },
      { row: "phone", used: cam / HANDHELD_PCT },
    ],
    method: rsn(an.finishSource === "pose" ? "METHOD_SPRINT_TORSO" : "METHOD_SPRINT_MOTION", {
      frameMs: Math.round(an.frameMs),
    }),
    audit: [
      {
        code: "AUDIT_TIMING_SPRINT",
        params: { time: an.time, frames: an.i1 - an.s0 + 1, gaps: an.gaps, ratio: an.ratio },
        valid: true,
      },
      fin,
    ],
  };
}
