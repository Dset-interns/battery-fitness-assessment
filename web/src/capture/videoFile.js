// @ts-nocheck
// The video file of a recording: written piece by piece, put together, thrown away, or reported as not saved.
import { nav } from "../app/navigation.js";
import { toast } from "../app/render.js";
import { rig } from "../camera/rig.js";
import { stopCamera } from "../camera/stopCamera.js";
import { recordingBitrate } from "../protocol/limits.js";
import { t } from "../shared/i18n.js";
import { errText, logEvent, logOnce } from "../shared/log.js";
import { chunkPrefix, journalKey, saveChunk } from "../storage/attemptStore.js";
import { VDB } from "../storage/videoStore.js";

// One video per attempt, saved BEFORE its result is counted (src/storage/attemptStore.js). The raw camera stream is
// recorded
// with a bitrate budget from the test's size limit (rulings C27, C37). Every second the recorder's piece is also
// written to the phone's storage, so a kill of the app loses at most the last second; the whole video is written
// and checked when the recording ends.
export function startRecorder(cap) {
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
