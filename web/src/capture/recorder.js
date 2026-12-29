// @ts-nocheck
// Start and stop of a recording, and the video file.
import { nav } from "../app/navigation.js";
import { toast } from "../app/render.js";
import { cellKey } from "../app/roster.js";
import { state } from "../app/state.js";
import { tellBars } from "../app/systemBars.js";
import { tuningChanges } from "../app/tuning.js";
import { rig } from "../camera/rig.js";
import { stopCamera } from "../camera/stopCamera.js";
import { enableTiltSensor } from "../camera/tilt.js";
import { newTake } from "../integrity/continuity.js";
import { readPosition } from "../integrity/position.js";
import { HOLD_REQUIRED, durationState, holdProgress, recordingBitrate, secondsLeft } from "../protocol/limits.js";
import { attemptsView } from "../scoring/attempts.js";
import { formatMinSec } from "../shared/format.js";
import { t } from "../shared/i18n.js";
import { errText, logEvent, logOnce } from "../shared/log.js";
import { beginRecord, chunkPrefix, journalKey, saveChunk } from "../storage/attemptStore.js";
import { VDB } from "../storage/videoStore.js";
import { tgStart } from "../tests/ball-throw/live.js";
import { bgStart } from "../tests/broad-jump/live.js";
import { heldText, readyText } from "../tests/height/live.js";
import { newReady } from "../tests/height/ready.js";
import { unlockAudio } from "../tests/shared/cues.js";
import { enduranceAnalyze, shuttleAnalyze, sprintAnalyze } from "../tests/shared/motionTiming.js";
import { REACH_WAIT_SEC, rrStart } from "../tests/sit-reach/live.js";
import { WAIT_MOST_SEC } from "../tests/sit-ups/guide.js";
import { startSitUpCues } from "../tests/sit-ups/live.js";
import { jgStart, ovStart } from "../tests/vertical-jump/live.js";
import { leave } from "../ui/motion/leave.js";
import { noDash } from "../ui/parts/html.js";
import { readyOk, syncDecl } from "./declarations.js";
import { scoreAndSave } from "./scoreAndSave.js";
import { capHint } from "./screen.js";
import { startStream } from "./stream.js";
import { unwatchTake, watchTake } from "./takeWatch.js";
import { trackL } from "./trackLines.js";

export function bindRecord(cap) {
  cap.btnRec.onclick = () => {
    enableTiltSensor();
    if (!cap.isRecording) {
      cap.canvasEl.style.pointerEvents = "none";
      if (!readyOk(cap)) return syncDecl(cap);
      // No attempt left (the permitted number is used and none was set aside by a retake, ruling C23): nothing is
      // recorded. Fails closed.
      const gate = attemptsView(
        state.results[cellKey(cap.athlete.id, cap.test.key)]?.attemptsHistory || [],
        cap.permittedN,
      );
      if (!gate.canRecord) {
        logEvent("warn", "ATTEMPTS_FULL", { test: cap.test.key, permitted: cap.permittedN });
        return capHint(
          cap,
          t(
            `All ${cap.permittedN} permitted attempt(s) are used, so nothing was recorded. Close the camera and, if the athlete did not get a fair opportunity, mark the attempt as a retake.`,
            `अनुमत सभी ${cap.permittedN} प्रयास हो चुके हैं, इसलिए कुछ रिकॉर्ड नहीं हुआ। कैमरा बंद करें और यदि एथलीट को निष्पक्ष अवसर नहीं मिला तो प्रयास को “दोबारा लें” चिह्नित करें।`,
          ),
        );
      }
      {
        const ch = tuningChanges(rig.TUNE);
        if (Object.keys(ch).length) logEvent("info", "TUNING_IN_FORCE", { test: cap.test.key, ...ch });
      } // a recording made with changed limits says so in the log
      cap.curDecl = {
        v: 1,
        athlete: cap.athlete.name,
        minor: cap.athlete.age < 18,
        assessor: state.assessor.trim(),
        at: Date.now(),
      };
      // No recorder, no recording: a result without its video is never counted (the video is stored before the result).
      if (!window.MediaRecorder || !rig.mediaStream) {
        logEvent("error", "NO_RECORDER", {});
        return capHint(
          cap,
          t(
            "This phone cannot record video here, so the test cannot be recorded.",
            "यह फ़ोन यहाँ वीडियो रिकॉर्ड नहीं कर सकता, इसलिए टेस्ट रिकॉर्ड नहीं हो सकता।",
          ),
        );
      }
      const attemptNo0 = (state.results[cellKey(cap.athlete.id, cap.test.key)]?.attemptsHistory?.length || 0) + 1;
      // unique per recording, so resetting attempts can never overwrite earlier evidence
      cap.recKey = `v:${cap.athlete.id}:${cap.test.key}:${attemptNo0}:${Date.now().toString(36)}`;
      cap.recMeta = {
        athleteId: cap.athlete.id,
        testKey: cap.test.key,
        attemptNo: attemptNo0,
        mime: "",
        startedAt: Date.now(),
      };
      cap.isRecording = true;
      if (cap.test.key === "vertical_jump") jgStart(cap);
      else if (cap.isBroad) bgStart(cap);
      else if (cap.isBall) tgStart(cap);
      else if (cap.isReach) rrStart(cap);
      else ovStart(cap);
      cap.recStartedAt = performance.now();
      cap.take = newTake(cap.recStartedAt);
      rig.captureElapsed = 0;
      let validSec = 0;
      if (cap.test.key === "height") {
        cap.ready = newReady();
        cap.readyCtx = cap.readyCtx || unlockAudio();
      }
      cap.shots.reset();
      cap.recordedFrames.length = 0;
      cap.lastAlign = null;
      cap.alignCount = 0;
      cap.shuttleLengths = 0;
      if (cap.test.key === "sit_ups") startSitUpCues(cap);
      else {
        cap.liveSit = null;
        cap.sitUi = null;
      }
      if (!startRecorder(cap)) {
        cap.isRecording = false;
        cap.recKey = null;
        syncDecl(cap);
        return capHint(cap, t("The recording could not start on this phone.", "इस फ़ोन पर रिकॉर्डिंग शुरू नहीं हो सकी।"));
      }
      cap.recMeta.mime = cap.recMime;
      watchTake(cap);
      // Location is optional and only with the person's own consent: without it nothing is asked of the phone.
      cap.positionAsked =
        cap.athlete.consent && cap.athlete.consent.items && cap.athlete.consent.items.location
          ? readPosition(navigator.geolocation)
          : null;
      beginRecord(VDB, cap.recKey, cap.recMeta).catch(e => {
        // the phone cannot even note the recording: stop at once, nothing is counted
        if (cap.finishedOnce) return;
        cap.finishedOnce = true;
        cap.isRecording = false;
        unwatchTake(cap);
        cap.take = null;
        const rec = cap.recorder;
        cap.recorder = null;
        if (rec && rec.state !== "inactive") {
          rec.ondataavailable = null;
          try {
            rec.stop();
          } catch (err) {
            logEvent("warn", "RECORDER_STOP_FAILED", { message: errText(err) });
          }
        }
        cap.recKey = null;
        saveFailed(cap, e);
      });
      cap.btnRec.disabled = true;
      cap.btnRec.textContent = `${t("Recording...", "रिकॉर्डिंग...")} (${cap.test.minSec}s min)`;
      // Every second: a countdown in the timer pill when the recording is near its maximum, and the stop at the
      // maximum (C27, C38).
      const limitWarning = () => {
        if (cap.sitUi && cap.isRecording) {
          if (rig.captureElapsed >= WAIT_MOST_SEC + (cap.sitUi.goMs === null ? 0 : cap.sitUi.windowSec + 10))
            finishRecording(cap);
          return;
        } // sit-ups: lying down takes its time, and the 45 s run from "go"; the counter ends the recording
        const lim = durationState(cap.test.key, rig.captureElapsed);
        // sitting down takes its time: the maximum does not cut the reach off
        if (cap.rr && cap.isRecording && cap.rr.phase() !== "done" && rig.captureElapsed < REACH_WAIT_SEC) return;
        if (lim === "near_max") {
          const left = secondsLeft(cap.test.key, rig.captureElapsed);
          cap.hudTimer.textContent = `⚠ ${t("stops in", "रुकेगा")} ${left >= 60 ? formatMinSec(left) : left + " s"}`;
          cap.hudTimer.classList.add("warn");
        }
        if (lim === "at_max") finishRecording(cap);
      };
      rig.captureTimer = setInterval(() => {
        rig.captureElapsed++;
        if (cap.isSprint && cap.recordedFrames.length > 20 && (!cap.isEndurance || rig.captureElapsed % 3 === 0)) {
          const an = (cap.isEndurance ? enduranceAnalyze : cap.isShuttle ? shuttleAnalyze : sprintAnalyze)(
            cap.recordedFrames,
            trackL(cap),
          );
          if (cap.isEndurance) cap.enduranceLive = an;
          if (cap.isShuttle) cap.shuttleLengths = an.err === "turns" ? an.lengths : an.err ? 0 : 4;
          const doneT = an && (an.finishT || an.landT);
          if (
            doneT &&
            rig.captureElapsed >= cap.test.minSec &&
            cap.recordedFrames[cap.recordedFrames.length - 1].t - doneT > (cap.isEndurance ? 2500 : 1500)
          ) {
            finishRecording(cap);
            return;
          }
        }
        const validCount = cap.recordedFrames.filter(f => f.postureOk).length;
        if (cap.test.key === "height") {
          const isCurrentlyValid = cap.ready.phase === "go" && !!(cap.latestLiveEv && cap.latestLiveEv.postureOk);
          if (isCurrentlyValid) validSec++;
          // The hold the measurement needs (a few seconds standing correctly) is separate from the recording
          // minimum (10 s): the athlete is not asked to stand still for the whole minimum, the recording just runs
          // on to it (docs/TUNABLES.md, HOLD_REQUIRED).
          const hp = holdProgress(cap.test.key, { elapsedSec: rig.captureElapsed, validSec, validFrames: validCount });
          // plain: the seconds stood out of the hold while standing right, nothing while not (the reason is the
          // line at the top) (owner, 23 Dec 2026)
          cap.hudTimer.textContent = isCurrentlyValid
            ? heldText(cap, Math.min(validSec, HOLD_REQUIRED[cap.test.key].sec))
            : readyText(cap);
          if (rig.captureElapsed >= 2) {
            cap.btnRec.disabled = false;
          }
          if (hp.done) {
            finishRecording(cap);
            return;
          } else if (!isCurrentlyValid) {
            cap.btnRec.textContent = `${noDash(cap.latestLiveEv?.liveMetric) || t("Stand against the wall", "दीवार से सटकर खड़े हों")} · ${t("Stop", "रोकें")}`;
          } else if (hp.holdMet) {
            cap.btnRec.textContent = `${t("Done standing. Recording ends in", "खड़े रहना पूरा। रिकॉर्डिंग रुकेगी")} ${hp.minSecLeft} s`;
          } else {
            cap.btnRec.textContent = `${t("Hold still", "स्थिर रहें")} · ${Math.max(1, Math.ceil(hp.holdSecLeft))} s`;
          }
          limitWarning();
          return;
        }
        cap.hudTimer.textContent = cap.isEndurance
          ? `${Math.floor(rig.captureElapsed / 60)}:${String(rig.captureElapsed % 60).padStart(2, "0")} / ${Math.floor(cap.test.maxSec / 60)}:00`
          : `${rig.captureElapsed}s / ${cap.test.minSec}–${cap.test.maxSec}s (${validCount} ${t("valid", "मान्य")})`;
        if (rig.captureElapsed >= 2) cap.btnRec.disabled = false;
        if (rig.captureElapsed >= cap.test.minSec) {
          cap.btnRec.textContent = `■ ${t("Stop & Compute Score", "रोकें और स्कोर निकालें")} (${rig.captureElapsed}s)`;
        } else if (rig.captureElapsed >= 2) {
          cap.btnRec.textContent = `■ ${t("Stop and evaluate", "रोकें और जाँचें")} (${t("recommended", "सुझाया")} ${cap.test.minSec}s)`;
        } else {
          cap.btnRec.textContent = `${t("Recording...", "रिकॉर्डिंग...")}`;
        }
        limitWarning();
      }, 1000);
    } else {
      if (rig.captureElapsed < 2) return;
      finishRecording(cap);
    }
  };

  startStream(cap);
}

// One video per attempt. The raw camera stream is recorded with a bitrate budget derived from the test's size
// limit, so a long recording stays inside the limit instead of being rejected (rulings C27, C37). One video per
// attempt, saved BEFORE its result is counted (src/storage/attemptStore.js). The raw camera stream is recorded
// with a bitrate budget from the test's size limit (rulings C27, C37). Every second the recorder's piece is also
// written to the phone's storage, so a kill of the app loses at most the last second; the whole video is written
// and checked when the recording ends.
function startRecorder(cap) {
  cap.recorder = null;
  cap.memChunks = [];
  cap.pendingSaves = [];
  cap.chunkN = 0;
  if (!window.MediaRecorder || !rig.mediaStream) return false;
  try {
    cap.recMime =
      ["video/mp4;codecs=avc1", "video/mp4", "video/webm;codecs=vp9", "video/webm;codecs=vp8", "video/webm"].find(m =>
        MediaRecorder.isTypeSupported(m),
      ) || "video/webm";
    const bps = recordingBitrate(cap.test.key);
    cap.recorder = new MediaRecorder(rig.mediaStream, { mimeType: cap.recMime, videoBitsPerSecond: bps });
    cap.recorder.ondataavailable = e => {
      if (!e.data || !e.data.size) return;
      const n = cap.chunkN++;
      cap.memChunks.push(e.data);
      cap.pendingSaves.push(
        saveChunk(VDB, cap.recKey, n, e.data, cap.recMeta).then(r => {
          if (!r.ok) logOnce("warn", "VIDEO_PIECE_NOT_SAVED", { code: r.error.code, message: r.error.message });
        }),
      );
    };
    cap.recorder.start(1000);
    return true;
  } catch (e) {
    logEvent("error", "RECORDER_START_FAILED", { message: errText(e) });
    cap.recorder = null;
    return false;
  }
}

// The duration the stored file itself reports, in ms, or null when it gives none in time (a WebM from the recorder
// has none; then that part of the check does not run). Never rejects and never waits longer than the limit:
// reading it must not hold up the result.
export function blobDurationMs(cap, blob, limitMs = 1500) {
  return new Promise(resolve => {
    let url = "";
    let done = false;
    const finish = ms => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      if (url) URL.revokeObjectURL(url);
      resolve(ms);
    };
    const timer = setTimeout(() => finish(null), limitMs);
    try {
      const v = document.createElement("video");
      v.preload = "metadata";
      v.muted = true;
      v.onloadedmetadata = () => finish(Number.isFinite(v.duration) && v.duration > 0 ? v.duration * 1000 : null);
      v.onerror = () => finish(null);
      url = URL.createObjectURL(blob);
      v.src = url;
    } catch (e) {
      logOnce("warn", "TAKE_DURATION_UNREADABLE", { message: errText(e) });
      finish(null);
    }
  });
}

// Stops the recorder; resolves with the whole video (the last piece arrives after stop() is called), or null when
// nothing was recorded.
export function stopRecorder(cap) {
  const rec = cap.recorder;
  cap.recorder = null;
  const whole = () => (cap.memChunks.length ? new Blob(cap.memChunks, { type: cap.recMime }) : null);
  if (!rec || rec.state === "inactive") return Promise.resolve(whole());
  return new Promise(res => {
    rec.onstop = () => res(whole());
    try {
      rec.stop();
    } catch (e) {
      logEvent("error", "RECORDER_STOP_FAILED", { message: errText(e) });
      res(whole());
    }
  });
}

// A recording that is cancelled or cannot be kept must leave nothing behind that the next start would mistake for
// an unfinished recording.
export async function discardRecording(cap) {
  const k = cap.recKey;
  cap.recKey = null;
  if (!k) return;
  try {
    await Promise.all(cap.pendingSaves);
    for (const pk of await VDB.keys(chunkPrefix(k))) await VDB.del(pk);
    await VDB.del(journalKey(k));
    await VDB.del(k);
  } catch (e) {
    logEvent("warn", "RECORDING_DISCARD_FAILED", { message: errText(e) });
  }
}

// The recording could not be kept (storage full or failing): the attempt is NOT counted, the assessor is told, and
// the camera screen closes.
export function saveFailed(cap, e) {
  const full = e && e.code === "STORE_FULL";
  logEvent("error", "VIDEO_STORE_FAILED", { code: e && e.code, message: errText(e) });
  stopCamera();
  nav("cell");
  toast(
    full
      ? t(
          "Storage is full: this attempt was not saved or counted. Free some space on the phone and record it again.",
          "स्टोरेज भर गया है: यह प्रयास सहेजा या गिना नहीं गया। फ़ोन में जगह खाली करें और फिर रिकॉर्ड करें।",
        )
      : t(
          "The recording could not be saved on this phone: this attempt was not counted. Record it again.",
          "रिकॉर्डिंग इस फ़ोन पर सहेजी नहीं जा सकी: यह प्रयास गिना नहीं गया। फिर रिकॉर्ड करें।",
        ),
  );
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
