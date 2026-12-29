// @ts-nocheck
// After a recording: read it, score it, sign it, save it, show the result.
import { BUILD_ID } from "../app/buildId.js";
import { nav } from "../app/navigation.js";
import { toast } from "../app/render.js";
import { cellKey } from "../app/roster.js";
import { countAttempt, showCounted, tellTakeBreak } from "../app/save.js";
import { state } from "../app/state.js";
import { VW } from "../app/view.js";
import { turn as camTurnNow } from "../camera/camWorld.js";
import { rig } from "../camera/rig.js";
import { stopCamera } from "../camera/stopCamera.js";
import { applyCameraSource } from "../integrity/cameraSource.js";
import { applyTakeBreak, firstReportedBreak, takeSummary } from "../integrity/continuity.js";
import { buildSidecar, declarationGps } from "../integrity/gps.js";
import { sha256Blob } from "../integrity/sha256.js";
import { signDeclaration } from "../integrity/signer.js";
import { applyShortClip, durationState } from "../protocol/limits.js";
import { applyVideoQuality } from "../protocol/videoQuality.js";
import { appendAttempt, cellResult } from "../scoring/attempts.js";
import { applyPhoneLimits, deviceTier, effectiveFps } from "../scoring/confidence.js";
import { applyMeter } from "../scoring/confidenceMeter.js";
import { reason as rsn, withReasons } from "../scoring/reasons.js";
import { rejected } from "../scoring/rejected.js";
import { t } from "../shared/i18n.js";
import { errText, logEvent } from "../shared/log.js";
import { finalizeRecord } from "../storage/attemptStore.js";
import { VDB } from "../storage/videoStore.js";
import { SYNC_AFTER_RESULT_MS, scheduleSync } from "../sync/syncNow.js";
import { analyseThrow } from "../tests/ball-throw/live.js";
import { TESTS } from "../tests/batteryTests.js";
import { analyseBroadJump, bgFrames } from "../tests/broad-jump/live.js";
import { rereadHeight } from "../tests/height/live.js";
import { withReread } from "../tests/height/reread.js";
import { getAthleteRefHeightCm } from "../tests/shared/athleteHeight.js";
import { camMove } from "../tests/shared/motionTiming.js";
import { analyseReach } from "../tests/sit-reach/live.js";
import { analyseSitups, writeSitTrace } from "../tests/sit-ups/live.js";
import { jumpChecklist } from "../tests/vertical-jump/checklist.js";
import { analyseVerticalJump, failNoJump, jgEnd } from "../tests/vertical-jump/live.js";
import { checksHtml } from "../tests/vertical-jump/overlay.js";
import { jumpTrace } from "../tests/vertical-jump/trace.js";
import { busyBox } from "./analysis.js";
import { computeAttemptResult } from "./attemptResult.js";
import { segMs } from "./evaluateFrame.js";
import { blobDurationMs, saveFailed, stopRecorder } from "./recorder.js";
import { currentCalib } from "./scale.js";
import { capHint } from "./screen.js";
import { closeTake, judgeTake } from "./takeWatch.js";

// What was checked, with its numbers, kept for the result sheet of this attempt (SCR.saved): a folded list there,
// no page of its own.
function jgKeepChecks(cap, att, camShiftMaxPx, key, n) {
  const lang = state.lang === "hi" ? "hi" : "en";
  const an = att && att.meta ? att.meta.analysis : null;
  const rows = jumpChecklist(cap.run.log, {
    cmPerPx: (an && an.cmPerPx) || cap.run.cmPerPx || 0.25,
    scaleTapped: false,
    byHeight: true,
    refHeightCm: getAthleteRefHeightCm(cap.athlete),
    camShiftMaxPx: camShiftMaxPx ?? null,
    analysis: an,
  });
  const why = (att && att.reasons) || [];
  const codes = why.map(x => x.code).filter(Boolean);
  VW.checks = { key, n, html: checksHtml(rows, { codes }, lang) }; // the sheet itself says the reasons
}

export async function scoreAndSave(cap) {
  // Can be reached from the timer, the Stop button and the Sit & Reach auto-stop: score the attempt only once
  if (cap.finishedOnce) return;
  cap.finishedOnce = true;
  if (
    cap.test.key === "vertical_jump" &&
    durationState(cap.test.key, rig.captureElapsed) === "at_max" &&
    cap.jgLastPhase !== "landed" &&
    cap.jgLastPhase !== "done"
  )
    return failNoJump(cap, cap.jgLastPhase);
  cap.isRecording = false;
  const takeEvidence = closeTake(cap); // here, before the scoring below takes its time
  jgEnd(cap);
  const recEndAt = performance.now();
  const calibUsed = cap.isSprint ? { trackLines: (state.trackLines || {})[cap.test.key] } : currentCalib(cap);
  const key = cellKey(cap.athlete.id, cap.test.key);
  const prevHistory = state.results[key]?.attemptsHistory || [];
  const attemptNo = prevHistory.length + 1;
  // ticked for this attempt only; read before the screen changes
  const srSetup = cap.test.key === "sit_and_reach" && !!document.getElementById("chkSrSetup")?.checked;
  busyBox(cap, "save");
  const wholeVideo = stopRecorder(cap); // the camera must not stop before the recorder has
  stopCamera();
  let scored =
    cap.test.key === "sit_and_reach" || cap.isBall
      ? null
      : computeAttemptResult(
          cap.test,
          cap.athlete,
          cap.isBroad ? bgFrames(cap) : cap.recordedFrames,
          cap.fps,
          calibUsed,
          {
            goMs: cap.sitUi ? (cap.sitUi.goMs ?? Infinity) : null,
            standEnds: cap.isBroad ? cap.bgStands.slice() : null,
            scaleMode: cap.isBroad ? "height" : undefined,
            frameW: cap.frameW,
            tilt:
              cap.test.key === "height"
                ? cap._planes
                  ? { pitchUp: cap._planes.pitchUp, roll: cap._planes.roll }
                  : null
                : undefined,
            camera: cap.isBroad ? cap.bjCam : null,
          },
        );
  // vertical jump: the numbers of the pass over the saved clip (meta.analysis); its result replaces the live one,
  // which stays as the fallback
  let analysisNote = null;
  if (cap.test.key === "vertical_jump") {
    try {
      const A = await analyseVerticalJump(cap, await wholeVideo);
      scored = A.scored;
      analysisNote = A.note;
    } catch (e) {
      logEvent("warn", "CLIP_ANALYSIS_FAILED", { message: errText(e) });
      analysisNote = { ok: false, failed: String(e && e.message) };
      if (scored && scored.valid) scored = { ...withReasons(scored, rsn("VJ_CLIP_NOT_READ")), confidence: "AMBER" };
    }
  }
  if (cap.isBroad) {
    try {
      const A = await analyseBroadJump(cap, await wholeVideo, scored);
      scored = A.scored;
      analysisNote = A.note;
    } catch (e) {
      logEvent("error", "BROAD_JUMP_READ_FAILED", { message: errText(e) });
      analysisNote = { ok: false, failed: errText(e) };
      scored = rejected(cap.test, "BJ_CLIP_NOT_READ");
    }
  }
  if (cap.isBall) {
    try {
      const A = await analyseThrow(cap, await wholeVideo);
      scored = A.scored;
      analysisNote = A.note;
    } catch (e) {
      logEvent("error", "BALL_THROW_READ_FAILED", { message: errText(e) });
      analysisNote = { ok: false, failed: errText(e) };
      scored = rejected(cap.test, "BALL_CLIP_NOT_READ");
    }
  }
  if (cap.test.key === "sit_ups") {
    try {
      const A = await analyseSitups(cap, await wholeVideo, scored);
      scored = A.scored;
      analysisNote = A.note;
    } catch (e) {
      logEvent("error", "SITUPS_READ_FAILED", { message: errText(e) });
      analysisNote = { ok: false, failed: errText(e) };
      if (scored && scored.valid) scored = { ...withReasons(scored, rsn("SITUP_CLIP_NOT_READ")), confidence: "AMBER" };
    }
  }
  if (cap.test.key === "sit_and_reach") {
    try {
      const A = await analyseReach(cap, srSetup);
      scored = A.scored;
      analysisNote = A.note;
    } catch (e) {
      logEvent("error", "SITREACH_READ_FAILED", { message: errText(e) });
      analysisNote = { ok: false, failed: errText(e) };
      scored = rejected(cap.test, "SITREACH_SIT_NOT_READ");
    }
  }
  if (cap.test.key === "height" && scored && scored.valid) {
    try {
      const A = await rereadHeight(cap, await wholeVideo, scored, cap._planes, cap.recordedFrames, camTurnNow());
      scored = A.scored;
      analysisNote = A.note;
    } catch (e) {
      logEvent("warn", "HEIGHT_REREAD_FAILED", { message: errText(e) });
      analysisNote = { ok: false, failed: errText(e) };
      scored = withReread(scored, { reasons: [rsn("HEIGHT_CLIP_NOT_READ")], proof: [] });
    }
  }
  writeSitTrace(cap, attemptNo); // debug builds only: a no-op when there is no trace
  // A clip shorter than the minimum is still analysed (ruling C27), but a green result is capped at amber and says why.
  // when the recording stopped, not when the reading of it after it ended
  const clipSec = (recEndAt - cap.recStartedAt) / 1000;
  const shortened = applyShortClip(scored, cap.test.key, clipSec);
  const shortClip = !!(scored && scored.valid && shortened !== scored);
  // The phone's own limits (Concept Note 8.2): the frame rate the analysis really saw and the device tier can cap
  // a green result at amber.
  const fpsSeen =
    (cap.test.key === "vertical_jump" || cap.test.key === "sit_ups") &&
    analysisNote &&
    analysisNote.ok &&
    analysisNote.winFps
      ? analysisNote.winFps
      : cap.isBall
        ? (analysisNote && analysisNote.winFps) || null
        : effectiveFps(cap.recordedFrames);
  const tier = deviceTier(rig.poseDevice); // vertical jump: the clip it was read from
  let attemptOut = applyCameraSource(
    applyVideoQuality(
      applyPhoneLimits(shortened, { testKey: cap.test.key, fps: cap.isReach ? null : fpsSeen, tier }),
      cap.vq,
    ),
    cap.camSource,
    // below 720p / 30 fps: capped at amber; sit and reach is read from single pictures, so how fast the model ran
    // live says nothing about it
  );
  // Record what is needed to judge a result later: which code ran, the frame rate, and how many frames were usable
  if (attemptOut) {
    // when the attempt was recorded: an earlier Height or Weight reading keeps its time in the audit
    attemptOut.atMs = Date.now();
    attemptOut.meta = {
      build: BUILD_ID,
      fps: Math.round(cap.fps),
      frames: cap.recordedFrames.length,
      usableFrames: cap.recordedFrames.filter(f => f.postureOk).length,
      clipSec: Math.round(clipSec * 10) / 10,
      fpsEffective: fpsSeen === null ? null : Math.round(fpsSeen * 10) / 10,
      tier,
      poseMs: rig.poseMsAvg === null ? null : Math.round(rig.poseMsAvg),
      camW: cap.vq.width,
      camH: cap.vq.height,
      camFps: cap.vq.fps === null ? null : Math.round(cap.vq.fps * 10) / 10,
      maskOn: rig.poseMaskOn,
      poses: rig.poseCount,
      loopMs: rig.loopMsAvg === null ? null : Math.round(rig.loopMsAvg),
      segMs: Object.fromEntries(Object.entries(segMs).map(([k, v]) => [k, v === null ? null : Math.round(v)])),
      model: rig.poseDevice ? rig.poseDevice.model : null,
      delegate: rig.poseDevice ? rig.poseDevice.delegate : null,
    };
    if (cap.test.key === "height" && cap._planes) {
      // numbers only: which plane was off, for comparing recordings later
      const n = (/** @type {any} */ v, d = 1) =>
        typeof v === "number" && Number.isFinite(v) ? Number(v.toFixed(d)) : null;
      const q = cap._planes;
      attemptOut.meta.planes = {
        pitchUp: n(q.pitchUp, 2),
        roll: n(q.roll, 2),
        refPx: n(q.refPx),
        corners: q.corners ? q.corners.map(c => [n(c.x), n(c.y)]) : null,
        topY: n(q.topY, 0),
        soleY: n(q.groundY, 0),
        noseY: n(q.noseY, 0),
        headNod: n(q.headNod),
        plainCm: n(q.plainCm),
        tiltCm: n(q.tiltCm),
        wallCm: n(q.wallCm),
        groundFrom: q.groundFrom,
        yaw: n(q.yaw),
        cm: n(q.cm),
      };
    }
    if (cap.sitUi && cap.sitUi.goMs !== null) attemptOut.meta.goMs = Math.round(cap.sitUi.goMs);
    // Camera movement of every attempt, accepted ones too, for the calibration tables (export only, no rule reads
    // it): the sway of the motion centre in percent (timed tests, the same camMove the HAND_HELD rule uses) and
    // the largest shift of the picture against the first frame in pixels (pose tests).
    const usable = cap.recordedFrames.filter(f => f.postureOk);
    if (usable.some(f => f.gx != null && isFinite(f.gx)))
      attemptOut.meta.camPct = Math.round(camMove(usable) * 100) / 100;
    let shiftMax = null;
    for (const f of cap.recordedFrames)
      if (f.camShift) {
        const d = Math.hypot(f.camShift.x, f.camShift.y);
        if (isFinite(d) && (shiftMax === null || d > shiftMax)) shiftMax = d;
      }
    if (shiftMax !== null) attemptOut.meta.camShiftMaxPx = Math.round(shiftMax * 10) / 10;
    if (analysisNote) attemptOut.meta.analysis = analysisNote;
    if (cap.test.key === "vertical_jump") attemptOut.meta.guide = cap.run.phases.slice(0, 60);
    if (cap.isBroad || cap.isBall) attemptOut.meta.guide = cap.bgPhases.slice(0, 60);
    if (cap.rr) attemptOut.meta.guide = cap.rr.log.slice(0, 10);
    // the quarter turn the frames were read with (the saved video is as the camera saw it) // the broad jump's
    // steps and when (frame time, ms), for tracing a walk-up or a missed jump // which step the athlete was in,
    // and when (ms), for tracing a stall
    attemptOut.meta.turn = camTurnNow();
    if (cap.test.key === "vertical_jump")
      // the numbers behind the result, for tracing a rejection
      attemptOut.meta.why = jumpTrace(cap.recordedFrames, calibUsed, getAthleteRefHeightCm(cap.athlete));
    if (cap.frameW > 0 && cap.frameH > 0) {
      attemptOut.meta.camFrameW = cap.frameW;
      attemptOut.meta.camFrameH = cap.frameH;
    } // the analysis picture the shift is in
  }
  // The video is stored and read back BEFORE the result is counted. If it cannot be kept, the attempt is not
  // counted at all.
  let videoMeta;
  try {
    const blob = await wholeVideo;
    await Promise.all(cap.pendingSaves);
    videoMeta = await finalizeRecord(
      VDB,
      cap.recKey,
      { blob: /** @type {Blob} */ (blob), durationSec: rig.captureElapsed, decl: cap.curDecl },
      cap.recMeta,
    );
  } catch (e) {
    saveFailed(cap, e);
    return;
  }
  if (cap.test.key === "height" && attemptOut) {
    // the picture with the lines, kept beside the video on this phone; without it the result still counts
    try {
      const shot = await cap.shots.nearest(attemptOut.valid ? attemptOut.value : null);
      if (shot) {
        await VDB.put(cap.recKey + ":lines", {
          blob: shot.blob,
          mime: "image/jpeg",
          sizeBytes: shot.blob.size,
          athleteId: cap.athlete.id,
          testKey: cap.test.key,
          savedAt: Date.now(),
          sum: { ...shot.s },
        });
        attemptOut.meta = { ...(attemptOut.meta || {}), lines: cap.recKey + ":lines" };
      }
    } catch (e) {
      logEvent("warn", "LINES_PICTURE_NOT_SAVED", { message: errText(e) });
    }
    cap.shots.reset();
  }
  const linesShot =
    cap.test.key === "vertical_jump"
      ? cap.jgShot
      : cap.isBroad || cap.isBall || cap.test.key === "sit_ups"
        ? cap.bjShot
        : null;
  if (attemptOut && (attemptOut.valid || cap.test.key === "sit_ups") && linesShot) {
    try {
      await VDB.put(cap.recKey + ":lines", {
        blob: linesShot.blob,
        mime: "image/jpeg",
        sizeBytes: linesShot.blob.size,
        athleteId: cap.athlete.id,
        testKey: cap.test.key,
        savedAt: Date.now(),
        sum: linesShot.sum,
      });
      attemptOut.meta = { ...(attemptOut.meta || {}), lines: cap.recKey + ":lines" };
    } catch (e) {
      logEvent("warn", "LINES_PICTURE_NOT_SAVED", { message: errText(e) });
    }
  }
  // Was it one continuous take? Judged now that the stored file can say how long it is. Kept with the attempt and
  // logged; the result is not changed.
  const takeCheck = judgeTake(cap, takeEvidence, takeEvidence ? await blobDurationMs(cap, await wholeVideo) : null);
  // a break the phone reported caps a green result at amber
  if (takeCheck && attemptOut) attemptOut = applyTakeBreak(attemptOut, takeCheck);
  if (takeCheck && attemptOut) attemptOut.meta = { ...(attemptOut.meta || {}), take: takeSummary(takeCheck) };
  // last: the points of everything that was checked decide green, amber or not saved
  // (src/scoring/confidenceMeter.js)
  attemptOut = applyMeter(attemptOut, cap.test.key);
  if (attemptOut)
    attemptOut.meta = {
      ...(attemptOut.meta || {}),
      camera: { status: cap.camSource.status, label: cap.camSource.label },
    };
  if (takeCheck && takeCheck.continuous === false)
    logEvent("warn", "TAKE_NOT_CONTINUOUS", {
      testKey: cap.test.key,
      codes: takeCheck.findings.map(f => f.code),
      maxFrameGapMs: takeCheck.stats.maxFrameGapMs,
      fileMissingMs: takeCheck.stats.missingMs,
    });
  // The signed declaration (Concept Note 6.3, ruling C43): the SHA-256 of the stored video and the location
  // sidecar's hash (or the reason there is no fix) are inside the document the Keystore signs. If it cannot be
  // signed the attempt is still counted on the phone, but it is marked UNSIGNED with the reason and is never sent
  // to the server as if it were signed (src/integrity/signer.js).
  let declaration;
  try {
    capHint(cap, t("Saving the recording and signing it…", "रिकॉर्डिंग सहेजी और हस्ताक्षरित की जा रही है…"));
    const sha = await sha256Blob(/** @type {Blob} */ (await VDB.get(cap.recKey).then(r => r && r.blob)));
    const locOk = !!(cap.athlete.consent && cap.athlete.consent.items && cap.athlete.consent.items.location);
    const pos = locOk && cap.positionAsked ? await cap.positionAsked : { fix: null, failure: null };
    const side = buildSidecar({
      consent: locOk,
      fix: pos.fix,
      failure: pos.failure,
      recordedAtMs: cap.recMeta.startedAt,
    });
    // The sidecar text is kept next to the video (same athlete, so a withdrawal removes it too); its hash is
    // inside the signed declaration.
    if (side.ok)
      await VDB.put(cap.recKey + ":gps", {
        text: side.text,
        sha256: side.sha256,
        athleteId: cap.athlete.id,
        testKey: cap.test.key,
        savedAt: Date.now(),
      });
    const r = await signDeclaration({
      bridge: window.AndroidBridge,
      subtle: crypto.subtle,
      input: {
        athleteLocalId: String(cap.athlete.id),
        testKey: cap.test.key,
        attemptNo: cap.recMeta.attemptNo,
        recordedAtMs: cap.recMeta.startedAt,
        athleteConfirmed: !!(cap.curDecl && cap.dst.ath),
        coachConfirmed: !!(cap.curDecl && cap.dst.coach),
        minor: cap.athlete.age < 18,
        assessor: state.assessor,
        video: { sha256: sha, bytes: videoMeta.sizeBytes, mime: videoMeta.mime, durationSec: rig.captureElapsed },
        gps: declarationGps(side),
        build: BUILD_ID,
        result: attemptOut.valid
          ? { value: attemptOut.value, unit: attemptOut.unit, confidence: attemptOut.confidence }
          : undefined,
      },
    });
    declaration = r.signed
      ? {
          signed: true,
          canonical: r.canonical,
          signatureDer: r.signatureDer,
          publicKeyRaw: r.publicKeyRaw,
          videoSha256: sha,
        }
      : { signed: false, reason: r.reason, detail: r.detail, videoSha256: sha };
    if (!r.signed) logEvent("warn", "DECLARATION_UNSIGNED", { reason: r.reason, detail: r.detail });
  } catch (e) {
    logEvent("error", "DECLARATION_FAILED", { message: errText(e) });
    declaration = { signed: false, reason: "SIGN_FAILED", detail: errText(e) };
  }
  attemptOut.video = {
    ...videoMeta,
    decl: cap.curDecl,
    oversize: videoMeta.sizeBytes > cap.test.maxMB * 1048576 * 1.5,
  };
  attemptOut.declaration = declaration;
  // The attempt joins the history only if one is allowed (KHOJ: the first N count; ruling C23: a retake frees
  // one), and the stored result is made from the attempts that count. If none is allowed now (this should not
  // happen: the camera refuses to start without one) the attempt is not counted and the assessor is told.
  const ap = appendAttempt(prevHistory, attemptOut, cap.permittedN);
  if (!ap.ok) {
    logEvent("error", "ATTEMPTS_FULL_AT_COUNT", { test: cap.test.key, permitted: cap.permittedN });
    nav("cell");
    return toast(
      t(
        "All permitted attempts were already used, so this attempt was not counted. The video is kept.",
        "अनुमत सभी प्रयास पहले ही हो चुके थे, इसलिए यह प्रयास गिना नहीं गया। वीडियो रखा गया है।",
      ),
    );
  }
  const notSaved = await countAttempt(cap.recKey, key, cellResult(cap.test.key, ap.history, cap.permittedN));
  if (cap.test.key === "vertical_jump")
    jgKeepChecks(
      cap,
      attemptOut,
      attemptOut && attemptOut.meta && attemptOut.meta.analysis && attemptOut.meta.analysis.alignShare >= 0.3
        ? attemptOut.meta.analysis.shakePx
        : null,
      key,
      ap.history.length,
      // the shake of the background in the standing reach and the jump; null: the wall had nothing to follow, so it
      // was not measured
    );
  showCounted(notSaved, shortClip, cap.test.key);
  if (!notSaved) tellTakeBreak(firstReportedBreak(takeCheck));
  // a result is saved: send it a few seconds from now, when the assessor is not recording
  if (!notSaved) scheduleSync(SYNC_AFTER_RESULT_MS);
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
