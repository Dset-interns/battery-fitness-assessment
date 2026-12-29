// @ts-nocheck
// Ball throw: the result of the older reading (analyseLive.js), from the live frames.
import { reason as rsn } from "../../scoring/reasons.js";
import { BALL_GREEN_FRAME_MS } from "../../scoring/bands.js";
import { rejected } from "../../scoring/rejected.js";
import { ceilTo } from "../../shared/numeric.js";
import { HANDHELD_PCT, camMove } from "../shared/motionTiming.js";
import { ballAnalyze } from "./analyseLive.js";
import { FLIGHT_SCALE_MAX_OFF } from "./measure.js";

export function liveThrowResult(test, ok, lines) {
  const an = ballAnalyze(ok, lines);
  const R = (code, params) => rejected(test, code, params);
  if (an.err === "lines") return R("LINES_NOT_SET_BALL");
  if (an.err === "short") return R("RECORDING_TOO_SHORT_BALL");
  if (an.err === "shake") return R("SCENE_CHANGED");
  if (an.err === "noball") return R("BALL_NOT_SEEN");
  if (an.err === "noland") return R("BALL_NO_LANDING");
  if (an.err === "range") return R("BALL_DISTANCE_NOT_REALISTIC", { m: an.m });
  const cam = camMove(ok);
  // Why it is amber: the three parts of `an.amber` (beyond the marker, sparse tracking, a slow frame) and a
  // hand-held phone
  const whyAmber = [];
  if (an.beside) whyAmber.push(rsn("BALL_BESIDE_TAPE"));
  if (an.beyond) whyAmber.push(rsn("BALL_BEYOND_MARKER"));
  if (an.sparse) whyAmber.push(rsn("BALL_SPARSE_TRACKING"));
  if (an.frameMs > BALL_GREEN_FRAME_MS)
    whyAmber.push(rsn("FRAME_TIME_HIGH", { frameMs: ceilTo(an.frameMs, 2), maxMs: BALL_GREEN_FRAME_MS }));
  if (cam > HANDHELD_PCT) whyAmber.push(rsn("HAND_HELD", { camPct: cam }));
  return {
    valid: true,
    value: Math.round(an.m * 100),
    unit: "cm",
    confidence: an.amber || cam > HANDHELD_PCT ? "AMBER" : "GREEN",
    reasons: whyAmber,
    proof: an.ratio === null ? [] : [{ row: "second", used: (an.ratio - 1) / FLIGHT_SCALE_MAX_OFF }],
    method: rsn("METHOD_BALL", { m: an.m, refM: lines.refM }),
    audit: [{ code: "AUDIT_LANDING", params: { m: an.m, airPoints: an.airPoints }, valid: true }],
  };
}
