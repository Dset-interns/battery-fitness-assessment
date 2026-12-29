// @ts-nocheck
// Ball throw: the guided steps while the camera is open, and the reading after the recording.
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
import { refHeightInfo } from "../shared/athleteHeight.js";
import { jgBeep } from "../shared/beep.js";
import { unlockAudio } from "../shared/cues.js";
import { THROW_PHASES, newThrowGuide, stepThrow, throwSample, throwWords } from "./guide.js";
import { throwPictureOf } from "./pictures.js";
import { readThrow } from "./read.js";
import { throwResult } from "./result.js";

export function throwKg(cap) {
  return cap.athlete.gender === "M" ? 2 : cap.athlete.gender === "F" ? 1 : null;
}

export function tgStart(cap) {
  window.scrollTo(0, 0);
  cap.tg = newThrowGuide();
  cap.tgStand = null;
  cap.tgSquare = null;
  cap.bgPhases = [];
  cap.bjShot = null;
  cap.bjCam = bjCameraNow(cap);
  cap.jgCount = 0;
  cap.jgAudio = unlockAudio();
  const wrap = document.querySelector(".cam-wrap");
  const ov = document.getElementById("jgOverlay");
  if (wrap) wrap.classList.remove("rd");
  if (wrap && ov) wrap.classList.add("fs");
}

export function tgTick(cap, lm, W, H, now) {
  const ov = document.getElementById("jgOverlay");
  if (!ov || !cap.isRecording) return;
  const was = cap.tg.phase;
  const r = stepThrow(cap.tg, throwSample(lm, W, H), now, refHeightInfo(cap.athlete).cm);
  cap.tg = r.state;
  if (was === "ready" && r.phase === "throw") {
    cap.tgStand = now;
    cap.bjCam = bjCameraNow(cap) || cap.bjCam;
    const q = cap.tgCrop.square();
    cap.tgSquare = q ? { ...q, w: W } : null;
  }
  // side-on the athlete does not see the screen: the seconds and "throw" are heard too
  const left = r.phase === "ready" && r.leftMs !== null ? Math.ceil(r.leftMs / 1000) : 0;
  if (left && left !== cap.jgCount) jgBeep(cap, 700);
  if (was !== r.phase && r.phase === "throw") jgBeep(cap, 1300);
  cap.jgCount = left;
  if (r.phase !== was) cap.bgPhases.push([r.phase + (r.why ? ":" + r.why : ""), Math.round(now)]);
  const o = throwWords(r.phase, r.why, r.leftMs, state.lang === "hi" ? "hi" : "en");
  const waits = r.phase === "done" ? Math.max(0, cap.test.minSec - rig.captureElapsed) : 0;
  if (waits)
    o.sub = t(
      `Leave the phone where it is. The recording ends in ${waits} s`,
      `फ़ोन को वहीं रहने दें। रिकॉर्डिंग ${waits} सेकंड में रुकेगी`,
    );
  document.getElementById("jgTitle").textContent = o.title;
  document.getElementById("jgSub").textContent = o.sub;
  document.getElementById("jgStep").textContent = o.step;
  document.getElementById("jgHint").textContent = "";
  document.getElementById("jgTimer").textContent = o.timer;
  ov.className = `jg t-${o.tone} p-${r.phase}`;
  const at = r.phase === "done" ? THROW_PHASES.length : THROW_PHASES.indexOf(/** @type {any} */ (r.phase));
  [...document.querySelectorAll("#jgDots i")].forEach((d, i) => {
    d.className = i < at ? "on" : i === at ? "now" : "";
  });
  if (r.phase === "done" && rig.captureElapsed >= cap.test.minSec) setTimeout(() => finishRecording(cap), 0);
}

export async function analyseThrow(cap, blob) {
  busyBox(cap, "measure");
  cap.analysing = true;
  let pose = null;
  let still = null;
  try {
    const clip = (/** @type {number} */ t) => t - cap.bgClock - cap.recStartedAt;
    const go = cap.tg.letGo;
    const sw = cap.tg.swing;
    const h = refHeightInfo(cap.athlete);
    const cam = cap.bjCam;
    const tilt = { pitchUpDeg: cam ? cam.pitchUp : 0, rollDeg: cam ? cam.roll : 0 };
    const fPx = cam ? cam.fPx : typicalFocalPx(cap.frameW, cap.frameH);
    pose = await openAnalysisPose(cap, { masks: false, poses: 1 });
    still = await openAnalysisPose(cap, { masks: true, poses: 1, mode: "IMAGE" });
    const r =
      cap.tgStand === null || (go === null && sw === null)
        ? { ok: /** @type {const} */ (false), why: "guide", note: {} }
        : await readThrow(blob, {
            pose,
            still,
            readMask: maskReader,
            turn: camTurnNow(),
            standMs: clip(cap.tgStand),
            swingMs: sw && [clip(sw.from), clip(sw.to)],
            releaseMs: go === null ? null : clip(go),
            heightCm: h.cm,
            ...tilt,
            fPx,
            kg: throwKg(cap) || 2,
            square: cap.tgSquare,
            onProgress: p => busyShare(cap, p),
            onFallback: message => logEvent("warn", "CLIP_FRAMES_NOT_DECODED", { message }),
          });
    const J = throwResult(r, { heightCm: h.cm, heightMeasured: h.fromTest1, tiltKnown: !!cam, ...tilt });
    const note = {
      ...r.note,
      ok: r.ok,
      why: r.ok ? null : r.why,
      ...tilt,
      fPx: Math.round(fPx),
      heightCm: h.cm,
      at: [cap.tgStand, sw && sw.from, sw && sw.to, go].map(v => (v === null ? null : Math.round(clip(v)))),
    };
    logEvent("info", "BALL_THROW_READ", { ok: r.ok, why: note.why, cm: r.ok ? r.note.cm : null });
    if (r.ok && r.pic && "result" in J) {
      try {
        const pic = await throwPictureOf(r.pic, r.draw, J.result.value, state.lang);
        if (pic)
          cap.bjShot = {
            blob: pic,
            sum: {
              throw: true,
              cm: J.result.value,
              releaseCm: r.note.releaseCm,
              heightCm: h.cm,
              distCm: r.note.depthCm,
              gravityPct: Math.abs(100 * r.note.gravityShare),
            },
          };
      } catch (e) {
        logEvent("warn", "LINES_PICTURE_NOT_SAVED", { message: errText(e) });
      }
    }
    return { scored: "reject" in J ? rejected(cap.test, J.reject, J.params) : J.result, note };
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
