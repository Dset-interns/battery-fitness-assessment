// @ts-nocheck
// After a recording: read it, score it, sign it, save it, show the result.
import { nav } from "../app/navigation.js";
import { toast } from "../app/render.js";
import { cellKey } from "../app/roster.js";
import { countAttempt, showCounted, tellTakeBreak } from "../app/save.js";
import { state } from "../app/state.js";
import { VW } from "../app/view.js";
import { rig } from "../camera/rig.js";
import { stopCamera } from "../camera/stopCamera.js";
import { applyCameraSource } from "../integrity/cameraSource.js";
import { applyTakeBreak, firstReportedBreak, takeSummary } from "../integrity/continuity.js";
import { applyShortClip, durationState } from "../protocol/limits.js";
import { applyVideoQuality } from "../protocol/videoQuality.js";
import { appendAttempt, cellResult } from "../scoring/attempts.js";
import { applyPhoneLimits, deviceTier, effectiveFps } from "../scoring/confidence.js";
import { applyMeter } from "../scoring/confidenceMeter.js";
import { t } from "../shared/i18n.js";
import { logEvent } from "../shared/log.js";
import { finalizeRecord } from "../storage/attemptStore.js";
import { VDB } from "../storage/videoStore.js";
import { SYNC_AFTER_RESULT_MS, scheduleSync } from "../sync/syncNow.js";
import { TESTS } from "../tests/batteryTests.js";
import { getAthleteRefHeightCm } from "../tests/shared/athleteHeight.js";
import { writeSitTrace } from "../tests/sit-ups/live.js";
import { jumpChecklist } from "../tests/vertical-jump/checklist.js";
import { failNoJump, jgEnd } from "../tests/vertical-jump/live.js";
import { checksHtml } from "../tests/vertical-jump/overlay.js";
import { busyBox } from "./analysis.js";
import { attemptMeta } from "./attemptMeta.js";
import { keepLinesPicture } from "./linesPicture.js";
import { readRecording } from "./readRecording.js";
import { currentCalib } from "./scale.js";
import { signAttempt } from "./signAttempt.js";
import { closeTake, judgeTake } from "./takeWatch.js";
import { blobDurationMs, saveFailed, stopRecorder } from "./videoFile.js";

/**
 * The vertical jump's checks with their numbers, kept for the result sheet of this attempt (a folded list there, no
 * page of its own).
 */
function jgKeepChecks(cap, att, key, n) {
  const lang = state.lang === "hi" ? "hi" : "en";
  const an = att && att.meta ? att.meta.analysis : null;
  const rows = jumpChecklist(cap.run.log, {
    cmPerPx: (an && an.cmPerPx) || cap.run.cmPerPx || 0.25,
    scaleTapped: false,
    byHeight: true,
    refHeightCm: getAthleteRefHeightCm(cap.athlete),
    // the shake of the background in the standing reach and the jump; null: the wall had nothing to follow
    camShiftMaxPx: an && an.alignShare >= 0.3 ? (an.shakePx ?? null) : null,
    analysis: an,
  });
  const why = (att && att.reasons) || [];
  const codes = why.map(x => x.code).filter(Boolean);
  VW.checks = { key, n, html: checksHtml(rows, { codes }, lang) }; // the sheet itself says the reasons
}

/** The time ran out before the athlete had landed. */
const noJumpSeen = cap =>
  cap.test.key === "vertical_jump" &&
  durationState(cap.test.key, rig.captureElapsed) === "at_max" &&
  cap.jgLastPhase !== "landed" &&
  cap.jgLastPhase !== "done";

/** The frame rate the analysis really saw: of the clip where the result was read from it, else of the live frames. */
function frameRateSeen(cap, note) {
  if (cap.isBall) return (note && note.winFps) || null;
  const fromClip = cap.test.key === "vertical_jump" || cap.test.key === "sit_ups";
  return fromClip && note && note.ok && note.winFps ? note.winFps : effectiveFps(cap.recordedFrames);
}

/**
 * Caps a green result at amber for what the phone could not do: a clip shorter than the minimum (still analysed,
 * ruling C27), its frame rate and tier (Concept Note 8.2), a video below 720p / 30 fps, a doubtful camera source.
 */
function capForPhone(cap, shortened, fpsSeen, tier) {
  // sit and reach is read from single pictures, so how fast the model ran live says nothing about it
  const fps = cap.isReach ? null : fpsSeen;
  const limited = applyPhoneLimits(shortened, { testKey: cap.test.key, fps, tier });
  return applyCameraSource(applyVideoQuality(limited, cap.vq), cap.camSource);
}

/**
 * Stores the video and reads it back. Done BEFORE the result is counted: if the video cannot be kept, the attempt is
 * not counted at all (null).
 */
async function storeVideo(cap, wholeVideo) {
  try {
    const blob = await wholeVideo;
    await Promise.all(cap.pendingSaves);
    return await finalizeRecord(
      VDB,
      cap.recKey,
      { blob: /** @type {Blob} */ (blob), durationSec: rig.captureElapsed, decl: cap.curDecl },
      cap.recMeta,
    );
  } catch (e) {
    saveFailed(cap, e);
    return null;
  }
}

function logTakeBreak(cap, takeCheck) {
  if (!takeCheck || takeCheck.continuous !== false) return;
  logEvent("warn", "TAKE_NOT_CONTINUOUS", {
    testKey: cap.test.key,
    codes: takeCheck.findings.map(f => f.code),
    maxFrameGapMs: takeCheck.stats.maxFrameGapMs,
    fileMissingMs: takeCheck.stats.missingMs,
  });
}

/** A break in the recording, then the confidence meter: together they decide green, amber or not saved. */
function finalResult(cap, attempt, takeCheck) {
  let out = attempt;
  if (takeCheck && out) out = applyTakeBreak(out, takeCheck); // a break the phone reported caps a green result at amber
  if (takeCheck && out) out.meta = { ...(out.meta || {}), take: takeSummary(takeCheck) };
  out = applyMeter(out, cap.test.key); // last: the points of everything that was checked
  const camera = { status: cap.camSource.status, label: cap.camSource.label };
  if (out) out.meta = { ...(out.meta || {}), camera };
  logTakeBreak(cap, takeCheck);
  return out;
}

/** This should not happen: the camera refuses to start when no attempt is left. */
function noAttemptLeft(cap) {
  logEvent("error", "ATTEMPTS_FULL_AT_COUNT", { test: cap.test.key, permitted: cap.permittedN });
  nav("cell");
  return toast(
    t(
      "All permitted attempts were already used, so this attempt was not counted. The video is kept.",
      "अनुमत सभी प्रयास पहले ही हो चुके थे, इसलिए यह प्रयास गिना नहीं गया। वीडियो रखा गया है।",
    ),
  );
}

/**
 * The attempt joins the history only if one is allowed (KHOJ: the first N count; ruling C23: a retake frees one), and
 * the stored result is made from the attempts that count.
 */
async function countAndShow(cap, key, prevHistory, attempt, { shortClip, takeCheck }) {
  const ap = appendAttempt(prevHistory, attempt, cap.permittedN);
  if (!ap.ok) return noAttemptLeft(cap);
  const notSaved = await countAttempt(cap.recKey, key, cellResult(cap.test.key, ap.history, cap.permittedN));
  if (cap.test.key === "vertical_jump") jgKeepChecks(cap, attempt, key, ap.history.length);
  showCounted(notSaved, shortClip, cap.test.key);
  if (notSaved) return;
  tellTakeBreak(firstReportedBreak(takeCheck));
  scheduleSync(SYNC_AFTER_RESULT_MS); // sent a few seconds from now, when the assessor is not recording
}

export async function scoreAndSave(cap) {
  // Can be reached from the timer, the Stop button and the Sit & Reach auto-stop: score the attempt only once
  if (cap.finishedOnce) return;
  cap.finishedOnce = true;
  if (noJumpSeen(cap)) return failNoJump(cap, cap.jgLastPhase);
  cap.isRecording = false;
  const takeEvidence = closeTake(cap); // here, before the scoring below takes its time
  jgEnd(cap);
  const recEndAt = performance.now();
  const calibUsed = cap.isSprint ? { trackLines: (state.trackLines || {})[cap.test.key] } : currentCalib(cap);
  const key = cellKey(cap.athlete.id, cap.test.key);
  const prevHistory = state.results[key]?.attemptsHistory || [];
  // ticked for this attempt only; read before the screen changes
  const srSetup = cap.test.key === "sit_and_reach" && !!document.getElementById("chkSrSetup")?.checked;
  busyBox(cap, "save");
  const wholeVideo = stopRecorder(cap); // the camera must not stop before the recorder has
  stopCamera();

  const { scored, analysisNote } = await readRecording(cap, wholeVideo, calibUsed, srSetup);
  writeSitTrace(cap, prevHistory.length + 1); // debug builds only: a no-op when there is no trace
  // when the recording stopped, not when the reading of it after it ended
  const clipSec = (recEndAt - cap.recStartedAt) / 1000;
  const shortened = applyShortClip(scored, cap.test.key, clipSec);
  const shortClip = !!(scored && scored.valid && shortened !== scored);
  const fpsSeen = frameRateSeen(cap, analysisNote);
  const tier = deviceTier(rig.poseDevice);
  let attemptOut = capForPhone(cap, shortened, fpsSeen, tier);
  if (attemptOut) {
    // when the attempt was recorded: an earlier Height or Weight reading keeps its time in the audit
    attemptOut.atMs = Date.now();
    attemptOut.meta = attemptMeta(cap, { clipSec, fpsSeen, tier, analysisNote, calibUsed });
  }

  const videoMeta = await storeVideo(cap, wholeVideo);
  if (!videoMeta) return;
  await keepLinesPicture(cap, attemptOut);
  // Was it one continuous take? Judged now that the stored file can say how long it is.
  const takeCheck = judgeTake(cap, takeEvidence, takeEvidence ? await blobDurationMs(cap, await wholeVideo) : null);
  attemptOut = finalResult(cap, attemptOut, takeCheck);
  const declaration = await signAttempt(cap, attemptOut, videoMeta);
  const oversize = videoMeta.sizeBytes > cap.test.maxMB * 1048576 * 1.5;
  attemptOut.video = { ...videoMeta, decl: cap.curDecl, oversize };
  attemptOut.declaration = declaration;
  await countAndShow(cap, key, prevHistory, attemptOut, { shortClip, takeCheck });
}

export const vidStats = a => {
  let n = 0;
  let d = 0;
  TESTS.forEach(te =>
    (a.r[te.id].attempts || []).forEach(x => {
      if (x.video && x.video.sizeBytes) {
        n++;
        if (x.video.decl) d++;
      }
    }),
  );
  return { n, d };
};
