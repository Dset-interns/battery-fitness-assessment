// @ts-nocheck
// Every second of a recording: the clock, the words on the button, and when it stops by itself.
import { rig } from "../camera/rig.js";
import { HOLD_REQUIRED, durationState, holdProgress, secondsLeft } from "../protocol/limits.js";
import { formatMinSec } from "../shared/format.js";
import { t } from "../shared/i18n.js";
import { heldText, readyText } from "../tests/height/live.js";
import { enduranceAnalyze } from "../tests/run-800m/measure.js";
import { shuttleAnalyze } from "../tests/shuttle/measure.js";
import { REACH_WAIT_SEC } from "../tests/sit-reach/live.js";
import { WAIT_MOST_SEC } from "../tests/sit-ups/guide.js";
import { sprintAnalyze } from "../tests/sprint-30m/measure.js";
import { noDash } from "../ui/parts/html.js";
import { trackL } from "./trackLines.js";

/** The button can stop a recording from this second on. */
export const STOP_FROM_SEC = 2;
/** A running test ends this long after the finish was seen, ms. */
const AFTER_FINISH_MS = 1500;
const AFTER_FINISH_800M_MS = 2500;
/** 800 m: the picture is read again only every so many seconds. */
const LAPS_EVERY_SEC = 3;

/**
 * A countdown in the timer pill when the recording is near its maximum, and the stop at the maximum (C27, C38).
 * @returns {boolean} the maximum is reached
 */
function limitReached(cap) {
  const elapsed = rig.captureElapsed;
  // sit-ups: lying down takes its time, and the 45 s run from "go"; the counter ends the recording
  if (cap.sitUi && cap.isRecording)
    return elapsed >= WAIT_MOST_SEC + (cap.sitUi.goMs === null ? 0 : cap.sitUi.windowSec + 10);
  // sitting down takes its time: the maximum does not cut the reach off
  if (cap.rr && cap.isRecording && cap.rr.phase() !== "done" && elapsed < REACH_WAIT_SEC) return false;
  const limit = durationState(cap.test.key, elapsed);
  if (limit === "near_max") {
    const left = secondsLeft(cap.test.key, elapsed);
    cap.hudTimer.textContent = `⚠ ${t("stops in", "रुकेगा")} ${left >= 60 ? formatMinSec(left) : left + " s"}`;
    cap.hudTimer.classList.add("warn");
  }
  return limit === "at_max";
}

function analyzeRun(cap) {
  if (cap.isEndurance) return enduranceAnalyze(cap.recordedFrames, trackL(cap));
  if (cap.isShuttle) return shuttleAnalyze(cap.recordedFrames, trackL(cap));
  return sprintAnalyze(cap.recordedFrames, trackL(cap));
}

/** Running tests: reads the run so far. @returns {boolean} the finish was seen a moment ago */
function runFinished(cap) {
  if (!cap.isSprint || cap.recordedFrames.length <= 20) return false;
  if (cap.isEndurance && rig.captureElapsed % LAPS_EVERY_SEC !== 0) return false;
  const run = analyzeRun(cap);
  if (cap.isEndurance) cap.enduranceLive = run;
  if (cap.isShuttle) cap.shuttleLengths = run.err === "turns" ? run.lengths : run.err ? 0 : 4;
  const doneT = run && (run.finishT || run.landT);
  if (!doneT || rig.captureElapsed < cap.test.minSec) return false;
  const lastT = cap.recordedFrames[cap.recordedFrames.length - 1].t;
  return lastT - doneT > (cap.isEndurance ? AFTER_FINISH_800M_MS : AFTER_FINISH_MS);
}

/**
 * Height. The hold the measurement needs (a few seconds standing correctly) is separate from the recording minimum
 * (10 s): the athlete is not asked to stand still for the whole minimum, the recording just runs on to it
 * (docs/development/TUNABLES.md, HOLD_REQUIRED).
 * @returns {boolean} stood long enough
 */
function heightSecond(cap, validFrames) {
  const standing = cap.ready.phase === "go" && !!(cap.latestLiveEv && cap.latestLiveEv.postureOk);
  if (standing) cap.validSec++;
  const hold = holdProgress(cap.test.key, { elapsedSec: rig.captureElapsed, validSec: cap.validSec, validFrames });
  // plain: the seconds stood out of the hold while standing right, nothing while not (the reason is the line at the
  // top) (owner, 23 Dec 2026)
  cap.hudTimer.textContent = standing
    ? heldText(cap, Math.min(cap.validSec, HOLD_REQUIRED[cap.test.key].sec))
    : readyText(cap);
  if (hold.done) return true;
  cap.btnRec.textContent = heightButtonText(cap, standing, hold);
  return false;
}

function heightButtonText(cap, standing, hold) {
  if (!standing) {
    const fault = noDash(cap.latestLiveEv?.liveMetric) || t("Stand against the wall", "दीवार से सटकर खड़े हों");
    return `${fault} · ${t("Stop", "रोकें")}`;
  }
  if (hold.holdMet)
    return `${t("Done standing. Recording ends in", "खड़े रहना पूरा। रिकॉर्डिंग रुकेगी")} ${hold.minSecLeft} s`;
  return `${t("Hold still", "स्थिर रहें")} · ${Math.max(1, Math.ceil(hold.holdSecLeft))} s`;
}

function clockText(cap, validFrames) {
  const s = rig.captureElapsed;
  if (cap.isEndurance)
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")} / ${Math.floor(cap.test.maxSec / 60)}:00`;
  return `${s}s / ${cap.test.minSec}–${cap.test.maxSec}s (${validFrames} ${t("valid", "मान्य")})`;
}

function buttonText(cap) {
  const s = rig.captureElapsed;
  if (s >= cap.test.minSec) return `■ ${t("Stop & Compute Score", "रोकें और स्कोर निकालें")} (${s}s)`;
  if (s >= STOP_FROM_SEC)
    return `■ ${t("Stop and evaluate", "रोकें और जाँचें")} (${t("recommended", "सुझाया")} ${cap.test.minSec}s)`;
  return t("Recording...", "रिकॉर्डिंग...");
}

/** @returns {boolean} the recording ends now */
export function recordingSecond(cap) {
  rig.captureElapsed++;
  if (runFinished(cap)) return true;
  const validFrames = cap.recordedFrames.filter(f => f.postureOk).length;
  if (rig.captureElapsed >= STOP_FROM_SEC) cap.btnRec.disabled = false;
  if (cap.test.key === "height") {
    if (heightSecond(cap, validFrames)) return true;
  } else {
    cap.hudTimer.textContent = clockText(cap, validFrames);
    cap.btnRec.textContent = buttonText(cap);
  }
  return limitReached(cap);
}
