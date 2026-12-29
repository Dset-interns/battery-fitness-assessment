// @ts-nocheck
// Watches the camera during a recording: was it one continuous take?
import { rig } from "../camera/rig.js";
import { checkContinuity } from "../integrity/continuity.js";
import { errText, logEvent } from "../shared/log.js";

// Continuity of the take (Concept Note 6.3): while recording, the page going to the background, the camera being
// interrupted or lost and the recorder pausing or failing are noted with their time. Nothing is decided here:
// finishRecording keeps the verdict with the attempt (meta.take) and logs a broken take. The result and its
// confidence are not changed. The check must never cost an attempt: if any part of it fails, the recording and its
// result go on without a verdict and the log says so.
export function watchTake(cap) {
  unwatchTake(cap);
  try {
    cap.takeWatch = new AbortController();
    const o = { signal: cap.takeWatch.signal };
    const note = type => () => {
      if (cap.isRecording && cap.take) cap.take.note(type, performance.now());
    };
    document.addEventListener("visibilitychange", () => note(document.hidden ? "hidden" : "visible")(), o);
    const track = rig.mediaStream && rig.mediaStream.getVideoTracks()[0];
    if (track) {
      track.addEventListener("mute", note("track_muted"), o);
      track.addEventListener("unmute", note("track_unmuted"), o);
      track.addEventListener("ended", note("track_ended"), o);
    }
    if (cap.recorder) {
      cap.recorder.addEventListener("pause", note("recorder_paused"), o);
      cap.recorder.addEventListener("resume", note("recorder_resumed"), o);
      cap.recorder.addEventListener("error", note("recorder_error"), o);
    }
  } catch (e) {
    logEvent("warn", "TAKE_WATCH_FAILED", { message: errText(e) });
  }
}

export function unwatchTake(cap) {
  if (cap.takeWatch) {
    cap.takeWatch.abort();
    cap.takeWatch = null;
  }
}

// The recording has stopped: the evidence is closed at this moment. It is judged later (judgeTake), once the
// stored file can say how long it is.
export function closeTake(cap) {
  const tk = cap.take;
  cap.take = null;
  unwatchTake(cap);
  try {
    return tk ? tk.end(performance.now()) : null;
  } catch (e) {
    logEvent("warn", "TAKE_CHECK_FAILED", { message: errText(e) });
    return null;
  }
}

export function judgeTake(cap, evidence, fileDurationMs) {
  try {
    return evidence ? checkContinuity({ ...evidence, fileDurationMs }) : null;
  } catch (e) {
    logEvent("warn", "TAKE_CHECK_FAILED", { message: errText(e) });
    return null;
  }
}
