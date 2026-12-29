// @ts-nocheck
// Sit-ups: live count, sounds and steps while recording, and the reading after it.
import { cellKey } from "../../app/roster.js";
import { state } from "../../app/state.js";
import { turn as camTurnNow } from "../../camera/camWorld.js";
import { rig } from "../../camera/rig.js";
import { busyBox, busyShare, openAnalysisPose } from "../../capture/analysis.js";
import { finishRecording } from "../../capture/recorder.js";
import { bjCameraNow } from "../../capture/scale.js";
import { rules } from "../../protocol/active.js";
import { saveTextFile } from "../../report/saveFile.js";
import { reason as rsn, withReasons } from "../../scoring/reasons.js";
import { rejected } from "../../scoring/rejected.js";
import { errText, logEvent, logOnce } from "../../shared/log.js";
import { maskReader } from "../../vision/bodyMask.js";
import { typicalFocalPx } from "../../vision/groundPlane.js";
import { playCue, unlockAudio } from "../shared/cues.js";
import { measuredHeightCm } from "../shared/measuredHeight.js";
import { notCountedText } from "./countResult.js";
import { lockOn, newSitupGuide, stepSitupGuide } from "./guide.js";
import { showSitupsLive } from "./liveWords.js";
import { situpsPictureOf } from "./pictures.js";
import { readSitups } from "./read.js";
import { situpsResult } from "./result.js";
import { openSitTrace, sitTraceSettingOn } from "./traceGate.js";

// Sit-ups: the recording is read again and judged (src/tests/sit-ups); the live count was for the screen only.
export async function analyseSitups(cap, blob, live) {
  const S = cap.sitUi;
  const windowSec = rules(cap.athlete).sitUpWindowSec;
  cap.bjShot = null;
  if (windowSec == null) return { scored: live, note: null };
  if (!S || S.goMs === null || !S.lying)
    return {
      scored: rejected(cap.test, "SITUP_NOT_READY"),
      note: { ok: false, why: "ready", missing: S ? S.guide.why : null },
    };
  busyBox(cap, "measure");
  cap.analysing = true;
  let pose = null;
  try {
    const cam = S.cam;
    const tilt = { pitchUpDeg: cam ? cam.pitchUp : 0, rollDeg: cam ? cam.roll : 0 };
    const fPx = cam ? cam.fPx : typicalFocalPx(cap.frameW, cap.frameH);
    const goMs = S.goMs - cap.bgClock - cap.recStartedAt;
    const heightCm = measuredHeightCm(state.results[cellKey(cap.athlete.id, "height")], state.session?.startedAt);
    pose = await openAnalysisPose(cap, { masks: true, poses: 1 });
    const r = await readSitups(blob, {
      pose,
      openTwo: () => openAnalysisPose(cap, { masks: true, poses: 2, mode: "IMAGE" }),
      readMask: maskReader,
      turn: camTurnNow(),
      goMs,
      windowSec,
      lying: S.lying,
      frameW: cap.frameW,
      ...tilt,
      fPx,
      onProgress: p => busyShare(cap, p),
      onFallback: message => logEvent("warn", "CLIP_FRAMES_NOT_DECODED", { message }),
    });
    if (!r.ok)
      return {
        scored: live && live.valid ? { ...withReasons(live, rsn("SITUP_CLIP_NOT_READ")), confidence: "AMBER" } : live,
        note: { ok: false, why: r.why },
      };
    const J = situpsResult(r, { goMs, windowSec, heightCm, tiltKnown: !!cam, ...tilt });
    const note = {
      ...r.note,
      ...J.note,
      ok: true,
      live: live && live.valid ? live.value : 0,
      ...tilt,
      fPx: Math.round(fPx),
      goAtMs: Math.round(goMs),
    };
    logEvent("info", "SITUPS_READ", {
      counted: note.counted,
      reps: note.reps,
      live: note.live,
      byPicture: note.byPicture,
    });
    try {
      const pic = await situpsPictureOf(J.reps, r.tiles, state.lang);
      if (pic)
        cap.bjShot = {
          blob: pic,
          sum: {
            situps: true,
            counted: note.counted,
            reps: note.reps,
            unsure: J.reps.filter(q => q.counted && q.unsure.length).length,
            byPicture: note.byPicture,
          },
        };
    } catch (e) {
      logEvent("warn", "LINES_PICTURE_NOT_SAVED", { message: errText(e) });
    }
    return { scored: J.result, note };
  } finally {
    cap.analysing = false;
    try {
      if (pose) pose.close();
    } catch (e) {
      logEvent("warn", "POSE_CLOSE_FAILED", { message: errText(e) });
    }
    busyBox(cap, "save");
  }
}

// Sit-ups: the live count, the fouls and the time left over the picture, and a word for every completed rep
// (src/tests/sit-ups/liveWords.js).
export function showLiveReps(cap, S) {
  const on = !!cap.liveSit;
  showSitupsLive(document, {
    lang: state.lang,
    phase: S.phase,
    why: S.guide.why,
    counting: on,
    done: on && cap.liveSit.done,
    reps: on ? cap.liveSit.valid : 0,
    fouls: on ? cap.liveSit.reps.filter(r => r.fouls.length).length : 0,
    leftSec: on ? Math.max(0, S.windowSec - (S.lastT - S.goMs) / 1000) : S.windowSec,
    flash: S.flash,
    flashAgeMs: performance.now() - S.flashAt,
  });
}

// Sit-ups: what the screen and the speaker do when the counter reports something.
export function onSitUpEvent(cap, ev) {
  if (ev.type === "rep") {
    cap.sitUi.flash = ev.rep.valid ? { ok: true } : { ok: false, why: notCountedText(ev.rep) };
    cap.sitUi.flashAt = performance.now();
  } else if (ev.type === "time_up") {
    playCue("stop", { ctx: cap.sitUi.ctx, lang: state.lang });
    rig.sitTimers.push(setTimeout(() => finishRecording(cap), 700)); // a moment of video after the stop, then the score
  }
}

// DEBUG BUILDS ONLY: the per-frame angle trace of a sit-up attempt (numbers only), saved as a CSV when the attempt
// ends, to be scored again with tools/validation/situp_replay.mjs. The module is in the debug assets only: in a
// release build the import fails, which is logged once and means "no trace".
function startSitTrace(cap) {
  cap.sitTrace = null;
  // Off unless the debug setting is on (About screen) and the debug module exists (a release build has none:
  // logged once, no trace)
  openSitTrace({
    enabled: sitTraceSettingOn(localStorage),
    load: () => import("../../../debug/situpTrace.js"),
    log: logOnce,
  }).then(tr => {
    if (tr && cap.isRecording) cap.sitTrace = tr;
  });
}

export function writeSitTrace(cap, attemptNo) {
  const tr = cap.sitTrace;
  cap.sitTrace = null;
  // no trace without a "go": nothing was counted
  if (!tr || !tr.rows.length || !cap.sitUi || cap.sitUi.goMs === null) return;
  try {
    // a failed debug trace must never stop the attempt from being scored
    const csv = tr.mod.traceCsv(
      {
        windowSec: cap.sitUi.windowSec,
        goMs: cap.sitUi.goMs,
        cmPerPx: tr.mod.scaleFromLegPx(
          tr.rows,
          measuredHeightCm(state.results[cellKey(cap.athlete.id, "height")], state.session?.startedAt),
        ),
      },
      tr.rows,
    );
    // no name and no id in the file name
    saveTextFile(`situp_trace_attempt${attemptNo}_${Date.now().toString(36)}.csv`, "text/csv", csv);
  } catch (e) {
    logEvent("warn", "SITUP_TRACE_NOT_SAVED", { message: errText(e) });
  }
}

// Pressing Start begins the recording; "ready" and "go" come when the athlete lies ready (src/tests/sit-ups/guide.js).
// Only what comes after "go" is counted.
export function startSitUpCues(cap) {
  cap.liveSit = null;
  startSitTrace(cap);
  cap.sitUi = {
    phase: "lie",
    guide: newSitupGuide(),
    lock: null,
    lying: null,
    cam: null,
    goPending: false,
    goMs: null,
    lastT: 0,
    flash: null,
    flashAt: 0,
    ctx: unlockAudio(),
    windowSec: rules(cap.athlete).sitUpWindowSec ?? 45,
  };
}

export function sitGuideTick(cap, ev, lm, W, H, now) {
  const r = stepSitupGuide(cap.sitUi.guide, ev, now);
  cap.sitUi.guide = r.guide;
  cap.sitUi.phase = r.guide.phase;
  if (r.event === "ready") playCue("ready", { ctx: cap.sitUi.ctx, lang: state.lang });
  if (r.event === "go") {
    playCue("go", { ctx: cap.sitUi.ctx, lang: state.lang });
    cap.sitUi.goPending = true;
    cap.sitUi.lying = lm.map(p => ({ x: p.x, y: p.y, visibility: p.visibility }));
    cap.sitUi.lock = lockOn(lm, W, H);
    cap.sitUi.cam = bjCameraNow(cap);
  }
}
