// @ts-nocheck
// The result of an attempt from its live frames: hands them to the scorer of the test, with what the app knows.
import { BUILD_ID } from "../app/buildId.js";
import { cellKey } from "../app/roster.js";
import { state } from "../app/state.js";
import { rules } from "../protocol/active.js";
import { jumpRules } from "../protocol/jumpRules.js";
import { sitReachRules } from "../protocol/sitReach.js";
import { rejected } from "../scoring/rejected.js";
import { liveThrowResult } from "../tests/ball-throw/liveResult.js";
import { broadLiveResult } from "../tests/broad-jump/liveResult.js";
import { heightAttemptResult } from "../tests/height/result.js";
import { enduranceResult } from "../tests/run-800m/result.js";
import { getAthleteRefHeightCm, refHeightReason } from "../tests/shared/athleteHeight.js";
import { measuredHeightCm } from "../tests/shared/measuredHeight.js";
import { shuttleResult } from "../tests/shuttle/result.js";
import { reachLiveResult } from "../tests/sit-reach/result.js";
import { scoreSitUps } from "../tests/sit-ups/measure.js";
import { sprintResult } from "../tests/sprint-30m/result.js";
import { jumpAttemptResult } from "../tests/vertical-jump/result.js";

/** The height the camera measured for this athlete in Test 1 in this session; null without one. */
function heightOfSession(athlete) {
  return measuredHeightCm(state.results[cellKey(athlete.id, "height")], state.session?.startedAt);
}

/** Too few usable frames: a wrong exercise first, then a distance error, then the last gate that failed. */
function nothingUsable(test, frames) {
  const lastWith = has => [...frames].reverse().find(has);
  const wrong = frames.find(f => f.isWrongExercise);
  if (wrong && wrong.gate) return rejected(test, wrong.gate, wrong.gateParams);
  const far = lastWith(f => f.distanceError);
  if (far) return rejected(test, far.distanceError === "TOO_CLOSE" ? "TOO_CLOSE" : "TOO_FAR");
  const last = lastWith(f => f.gate);
  return rejected(test, last ? last.gate : "POSTURE_NOT_DETECTED", last ? last.gateParams : undefined);
}

function broadJump(test, athlete, ok, calib, opts) {
  const height = state.results[cellKey(athlete.id, "height")];
  return broadLiveResult(test, ok, calib, opts, {
    refHeightCm: getAthleteRefHeightCm(athlete),
    refReason: refHeightReason(athlete),
    bodyHeightCm: heightOfSession(athlete),
    heightGreen: !!(height && height.confidence === "GREEN"),
  });
}

function sitUps(test, athlete, frames, opts) {
  const windowSec = rules(athlete).sitUpWindowSec;
  // only under the Concept Note profile, and only when the registration has no age
  if (windowSec == null) return rejected(test, "SITUP_AGE_NEEDED");
  // The heel check needs a scale: a typed height, one from another session and the age table do not count (the check
  // is then amber with a reason).
  const refHeightCm = heightOfSession(athlete);
  const scale = refHeightCm === null ? null : { refHeightCm };
  return scoreSitUps(frames, windowSec, opts.goMs ?? null, { scale });
}

function computeAttemptResultCore(test, athlete, recordedFrames, fps, calib, opts = {}) {
  const ok = recordedFrames.filter(f => f.postureOk);
  if (ok.length < 8) return nothingUsable(test, recordedFrames);
  const lines = calib && calib.trackLines;
  const orReject = r => ("reject" in r ? rejected(test, r.reject, r.params) : r);
  switch (test.key) {
    case "height":
      return orReject(heightAttemptResult(ok, { buildId: BUILD_ID, tilt: opts.tilt }));
    case "sit_and_reach":
      return reachLiveResult(test, ok, {
        hasReference: !!calib && calib.method !== "distance",
        zeroMarkCm: state.boxZeroCm,
        rules: sitReachRules(),
        // the assessor's tick for the V position and the heel gap, read per attempt
        setupConfirmed: !!opts.sitReachSetupConfirmed,
      });
    case "vertical_jump":
      return orReject(
        jumpAttemptResult(ok, {
          calib,
          refHeightCm: getAthleteRefHeightCm(athlete),
          refHeightReason: refHeightReason(athlete),
          heelsDownChecked: jumpRules().verticalHeelsDownChecked,
        }),
      );
    case "broad_jump":
      return broadJump(test, athlete, ok, calib, opts);
    case "medicine_ball_throw":
      return liveThrowResult(test, ok, lines);
    case "sprint_30m":
      return sprintResult(test, ok, lines);
    case "shuttle_run":
      return shuttleResult(test, ok, lines);
    case "sit_ups":
      // all the frames: those with no usable pose count toward the amber "too few usable frames"
      return sitUps(test, athlete, recordedFrames, opts);
    case "endurance_run":
      return enduranceResult(test, ok, lines);
    default:
      return null;
  }
}

/** A rejection that carries no kind is marked "nothing" (informational only, see src/scoring/rejected.js). */
export function computeAttemptResult(test, athlete, recordedFrames, fps, calib, opts = {}) {
  const r = computeAttemptResultCore(test, athlete, recordedFrames, fps, calib, opts);
  if (r && !r.valid && !r.rejectKind) r.rejectKind = "nothing";
  return r;
}
