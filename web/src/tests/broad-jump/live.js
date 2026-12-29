// @ts-nocheck
// Broad jump: the guided steps while the camera is open, and the reading after the recording.
import { state } from "../../app/state.js";
import { turn as camTurnNow } from "../../camera/camWorld.js";
import { rig } from "../../camera/rig.js";
import { busyBox, busyShare, openAnalysisPose } from "../../capture/analysis.js";
import { finishRecording } from "../../capture/recorder.js";
import { bjCameraNow } from "../../capture/scale.js";
import { rejected } from "../../scoring/rejected.js";
import { t } from "../../shared/i18n.js";
import { errText, logEvent } from "../../shared/log.js";
import { maskReader } from "../../vision/bodyMask.js";
import { typicalFocalPx } from "../../vision/groundPlane.js";
import { getAthleteRefHeightCm, refHeightInfo } from "../shared/athleteHeight.js";
import { jgBeep } from "../shared/beep.js";
import { unlockAudio } from "../shared/cues.js";
import { BROAD_PHASES, broadOverlayText, broadSample, newBroadGuide, stepBroad } from "./guide.js";
import { broadPictureOf, newBroadLive } from "./pictures.js";
import { readBroad } from "./read.js";
import { broadMoments } from "./moments.js";
import { broadResult } from "./result.js";

export function bgStart(cap) {
  window.scrollTo(0, 0);
  cap.bg = newBroadGuide();
  cap.bgStands = [];
  cap.bgPhases = [];
  cap.bgDoneAt = Infinity;
  cap.bjShot = null;
  cap.bjCam = bjCameraNow(cap);
  cap.bjLive = newBroadLive({ heightCm: refHeightInfo(cap.athlete).cm });
  cap.jgCount = 0;
  cap.jgAudio = unlockAudio();
  const wrap = document.querySelector(".cam-wrap");
  const ov = document.getElementById("jgOverlay");
  if (wrap) wrap.classList.remove("rd");
  if (wrap && ov) wrap.classList.add("fs");
}

export function bgFrames(cap) {
  return cap.recordedFrames.filter(f => f.t <= cap.bgDoneAt);
} // after "done" the phone may be taken away: that is not the jump

export function bgTick(cap, lm, W, H, now) {
  const ov = document.getElementById("jgOverlay");
  if (!ov || !cap.isRecording) return;
  const s = broadSample(lm || [], W, H);
  const cmPerPx = (getAthleteRefHeightCm(cap.athlete) * 0.78) / Math.max(1, s.bodyPx || H * 0.5);
  const was = cap.bg.phase;
  const r = stepBroad(cap.bg, s, now, { cmPerPx, lineX: null });
  cap.bg = r.state;
  if (was === "ready" && r.phase === "jump") {
    // the end of a stand (frame time): the walk-up check starts here, and line 1 is where the toes are now
    cap.bgStands.push(now);
    cap.bjCam = bjCameraNow(cap) || cap.bjCam;
    if (cap.bjLive) cap.bjLive.start(lm, W, H, cap.bjCam || { pitchUp: 0, roll: 0, fPx: typicalFocalPx(W, H) });
  }
  if (was === "air" && r.phase === "landed" && cap.bjLive) cap.bjLive.land(lm, W, H);
  // side-on the athlete does not see the screen: the seconds and "jump" are heard too
  const left = r.phase === "ready" && r.readyLeftMs !== null ? Math.ceil(r.readyLeftMs / 1000) : 0;
  if (left && left !== cap.jgCount) jgBeep(cap, 700);
  if (was !== r.phase && r.phase === "jump") jgBeep(cap, 1300);
  cap.jgCount = left;
  if (r.phase === "done" && was !== "done") cap.bgDoneAt = now;
  if (r.phase !== was) cap.bgPhases.push([r.phase + (r.why ? ":" + r.why : ""), Math.round(now)]);
  const o = broadOverlayText(r.phase, r.why, r.readyLeftMs, state.lang === "hi" ? "hi" : "en", r.hint);
  const waits = r.phase === "done" ? Math.max(0, cap.test.minSec - rig.captureElapsed) : 0;
  if (waits)
    o.sub = t(
      `Leave the phone where it is. The recording ends in ${waits} s`,
      `फ़ोन को वहीं रहने दें। रिकॉर्डिंग ${waits} सेकंड में रुकेगी`,
    );
  document.getElementById("jgTitle").textContent = o.title;
  document.getElementById("jgSub").textContent = o.sub;
  document.getElementById("jgStep").textContent = o.step;
  document.getElementById("jgHint").textContent = o.hint;
  document.getElementById("jgTimer").textContent = o.timer || "";
  ov.className = `jg t-${o.tone} p-${r.phase}`;
  const at = BROAD_PHASES.indexOf(/** @type {any} */ (r.phase));
  [...document.querySelectorAll("#jgDots i")].forEach((d, i) => {
    d.className = i < at ? "on" : i === at ? "now" : "";
  });
  if (r.phase === "done" && rig.captureElapsed >= cap.test.minSec) setTimeout(() => finishRecording(cap), 0);
}

export async function analyseBroadJump(cap, blob, live) {
  if (!live || !live.valid) return { scored: live, note: null }; // a foul, or no jump: nothing to measure
  busyBox(cap, "measure");
  cap.analysing = true;
  let pose = null;
  let still = null;
  try {
    const clip = (/** @type {number} */ t) => t - cap.bgClock - cap.recStartedAt;
    const when = broadMoments({ phases: cap.bgPhases, stands: cap.bgStands, frames: bgFrames(cap) });
    const h = refHeightInfo(cap.athlete);
    const cam = cap.bjCam;
    const tilt = { pitchUpDeg: cam ? cam.pitchUp : 0, rollDeg: cam ? cam.roll : 0 };
    const fPx = cam ? cam.fPx : typicalFocalPx(cap.frameW, cap.frameH);
    pose = await openAnalysisPose(cap, { masks: false, poses: 1 });
    still = await openAnalysisPose(cap, { masks: true, poses: 1, mode: "IMAGE" });
    const r =
      when === null
        ? { ok: /** @type {const} */ (false), why: "still", note: {} }
        : await readBroad(blob, {
            pose,
            still,
            readMask: maskReader,
            turn: camTurnNow(),
            standMs: clip(when.stand),
            airMs: clip(when.air),
            landedMs: clip(when.landed),
            heightCm: h.cm,
            ...tilt,
            fPx,
            onProgress: p => busyShare(cap, p),
            onFallback: message => logEvent("warn", "CLIP_FRAMES_NOT_DECODED", { message }),
          });
    const J = broadResult(live, r, { heightCm: h.cm, heightMeasured: h.fromTest1, tiltKnown: !!cam, ...tilt });
    const note = {
      ...r.note,
      ok: r.ok,
      why: r.ok ? null : r.why,
      liveCm: live.value,
      ...tilt,
      fPx: Math.round(fPx),
      heightCm: h.cm,
      at: when && [when.stand, when.air, when.landed].map(t => Math.round(clip(t))),
    };
    logEvent("info", "BROAD_JUMP_READ", { ok: r.ok, why: note.why, cm: r.ok ? note.cm : null });
    if (r.ok && "result" in J) {
      try {
        const pic = await broadPictureOf(
          r.pictures.land,
          {
            floor: r.floor,
            along: r.mid.along,
            line1: r.mid.line1,
            line2: r.mid.line2,
            cm: J.result.value,
            about: false,
            move: r.pictures.move,
          },
          state.lang,
        );
        if (pic)
          cap.bjShot = {
            blob: pic,
            sum: {
              broad: true,
              cm: J.result.value,
              heightCm: h.cm,
              distCm: r.note.distCm,
              footFromCm: r.note.footFromCm,
              footToCm: r.note.footToCm,
            },
          };
      } catch (e) {
        logEvent("warn", "LINES_PICTURE_NOT_SAVED", { message: errText(e) });
      }
    }
    return { scored: "reject" in J ? rejected(cap.test, J.reject) : "result" in J ? J.result : live, note };
  } finally {
    cap.analysing = false;
    for (const m of [pose, still])
      try {
        if (m) m.close();
      } catch (e) {
        logEvent("warn", "POSE_CLOSE_FAILED", { message: errText(e) });
      }
    busyBox(cap, "save");
  }
}
