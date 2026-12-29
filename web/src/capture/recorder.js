// @ts-nocheck
// Start and end of a recording.
import { cellKey } from "../app/roster.js";
import { state } from "../app/state.js";
import { tellBars } from "../app/systemBars.js";
import { tuningChanges } from "../app/tuning.js";
import { rig } from "../camera/rig.js";
import { enableTiltSensor } from "../camera/tilt.js";
import { newTake } from "../integrity/continuity.js";
import { readPosition } from "../integrity/position.js";
import { attemptsView } from "../scoring/attempts.js";
import { t } from "../shared/i18n.js";
import { errText, logEvent } from "../shared/log.js";
import { beginRecord } from "../storage/attemptStore.js";
import { VDB } from "../storage/videoStore.js";
import { tgStart } from "../tests/ball-throw/live.js";
import { bgStart } from "../tests/broad-jump/live.js";
import { newReady } from "../tests/height/ready.js";
import { unlockAudio } from "../tests/shared/cues.js";
import { rrStart } from "../tests/sit-reach/live.js";
import { startSitUpCues } from "../tests/sit-ups/live.js";
import { jgStart, ovStart } from "../tests/vertical-jump/live.js";
import { leave } from "../ui/motion/leave.js";
import { readyOk, syncDecl } from "./declarations.js";
import { STOP_FROM_SEC, recordingSecond } from "./recordingClock.js";
import { scoreAndSave } from "./scoreAndSave.js";
import { capHint } from "./screen.js";
import { startStream } from "./stream.js";
import { unwatchTake, watchTake } from "./takeWatch.js";
import { discardRecording, saveFailed, startRecorder } from "./videoFile.js";

const attemptsOf = cap => state.results[cellKey(cap.athlete.id, cap.test.key)]?.attemptsHistory || [];

/**
 * Why nothing can be recorded now, in words, or null. Fails closed: no attempt left (the permitted number is used and
 * none was set aside by a retake, ruling C23), or no recorder: a result without its video is never counted.
 */
function cannotRecord(cap) {
  if (!attemptsView(attemptsOf(cap), cap.permittedN).canRecord) {
    logEvent("warn", "ATTEMPTS_FULL", { test: cap.test.key, permitted: cap.permittedN });
    return t(
      `All ${cap.permittedN} permitted attempt(s) are used, so nothing was recorded. Close the camera and, if the athlete did not get a fair opportunity, mark the attempt as a retake.`,
      `अनुमत सभी ${cap.permittedN} प्रयास हो चुके हैं, इसलिए कुछ रिकॉर्ड नहीं हुआ। कैमरा बंद करें और यदि एथलीट को निष्पक्ष अवसर नहीं मिला तो प्रयास को “दोबारा लें” चिह्नित करें।`,
    );
  }
  if (window.MediaRecorder && rig.mediaStream) return null;
  logEvent("error", "NO_RECORDER", {});
  return t(
    "This phone cannot record video here, so the test cannot be recorded.",
    "यह फ़ोन यहाँ वीडियो रिकॉर्ड नहीं कर सकता, इसलिए टेस्ट रिकॉर्ड नहीं हो सकता।",
  );
}

/** Who and what this recording is of. */
function describeRecording(cap) {
  const attemptNo = attemptsOf(cap).length + 1;
  cap.curDecl = {
    v: 1,
    athlete: cap.athlete.name,
    minor: cap.athlete.age < 18,
    assessor: state.assessor.trim(),
    at: Date.now(),
  };
  // unique per recording, so resetting attempts can never overwrite earlier evidence
  cap.recKey = `v:${cap.athlete.id}:${cap.test.key}:${attemptNo}:${Date.now().toString(36)}`;
  cap.recMeta = { athleteId: cap.athlete.id, testKey: cap.test.key, attemptNo, mime: "", startedAt: Date.now() };
}

/** The live guide of the test starts. */
function startGuide(cap) {
  if (cap.test.key === "vertical_jump") jgStart(cap);
  else if (cap.isBroad) bgStart(cap);
  else if (cap.isBall) tgStart(cap);
  else if (cap.isReach) rrStart(cap);
  else ovStart(cap);
}

/** Nothing of an earlier recording is left. */
function clearFrames(cap) {
  cap.recStartedAt = performance.now();
  cap.take = newTake(cap.recStartedAt);
  rig.captureElapsed = 0;
  cap.validSec = 0; // height: seconds stood correctly
  if (cap.test.key === "height") {
    cap.ready = newReady();
    cap.readyCtx = cap.readyCtx || unlockAudio();
  }
  cap.shots.reset();
  cap.recordedFrames.length = 0;
  cap.lastAlign = null;
  cap.alignCount = 0;
  cap.shuttleLengths = 0;
  if (cap.test.key === "sit_ups") return startSitUpCues(cap);
  cap.liveSit = null;
  cap.sitUi = null;
}

function stopQuietly(rec) {
  if (!rec || rec.state === "inactive") return;
  rec.ondataavailable = null;
  try {
    rec.stop();
  } catch (err) {
    logEvent("warn", "RECORDER_STOP_FAILED", { message: errText(err) });
  }
}

/** The phone cannot even note the recording: it stops at once, nothing is counted. */
function notNoted(cap, e) {
  if (cap.finishedOnce) return;
  cap.finishedOnce = true;
  cap.isRecording = false;
  unwatchTake(cap);
  cap.take = null;
  const rec = cap.recorder;
  cap.recorder = null;
  stopQuietly(rec);
  cap.recKey = null;
  saveFailed(cap, e);
}

function startRecording(cap) {
  cap.canvasEl.style.pointerEvents = "none";
  if (!readyOk(cap)) return syncDecl(cap);
  const why = cannotRecord(cap);
  if (why) return capHint(cap, why);
  // a recording made with changed limits says so in the log
  const changed = tuningChanges(rig.TUNE);
  if (Object.keys(changed).length) logEvent("info", "TUNING_IN_FORCE", { test: cap.test.key, ...changed });
  describeRecording(cap);
  cap.isRecording = true;
  startGuide(cap);
  clearFrames(cap);
  if (!startRecorder(cap)) {
    cap.isRecording = false;
    cap.recKey = null;
    syncDecl(cap);
    return capHint(cap, t("The recording could not start on this phone.", "इस फ़ोन पर रिकॉर्डिंग शुरू नहीं हो सकी।"));
  }
  cap.recMeta.mime = cap.recMime;
  watchTake(cap);
  // Location is optional and only with the person's own consent: without it nothing is asked of the phone.
  const { consent } = cap.athlete;
  cap.positionAsked = consent && consent.items && consent.items.location ? readPosition(navigator.geolocation) : null;
  beginRecord(VDB, cap.recKey, cap.recMeta).catch(e => notNoted(cap, e));
  cap.btnRec.disabled = true;
  cap.btnRec.textContent = `${t("Recording...", "रिकॉर्डिंग...")} (${cap.test.minSec}s min)`;
  rig.captureTimer = setInterval(() => {
    if (recordingSecond(cap)) finishRecording(cap);
  }, 1000);
}

/** The camera is given back and the recording leaves nothing behind. */
export function cancelRecording(cap) {
  const rec = cap.recorder;
  cap.recorder = null;
  stopQuietly(rec);
  cap.isRecording = false;
  cap.finishedOnce = true;
  unwatchTake(cap);
  cap.take = null;
  discardRecording(cap);
}

/** The round button starts the recording, and stops it. */
export function bindRecord(cap) {
  cap.btnRec.onclick = () => {
    enableTiltSensor();
    if (!cap.isRecording) return startRecording(cap);
    if (rig.captureElapsed >= STOP_FROM_SEC) finishRecording(cap);
  };
  startStream(cap);
}

// The end of every recording: scoreAndSave scores, saves and opens the next page; whatever happens in it, the
// loading screen goes.
export async function finishRecording(cap) {
  if (cap.finishedOnce) return;
  try {
    await scoreAndSave(cap);
  } finally {
    const box = document.getElementById("jgBusy");
    if (box) {
      leave(document, box);
      tellBars();
    }
  }
}
