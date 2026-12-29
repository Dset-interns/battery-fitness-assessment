// @ts-nocheck
// Vertical jump: the guided steps while the camera is open, and the reading after the recording.
import { nav } from "../../app/navigation.js";
import { toast } from "../../app/render.js";
import { state } from "../../app/state.js";
import { tiltFor, tiltIn } from "../../camera/camTurn.js";
import { turn as camTurnNow } from "../../camera/camWorld.js";
import { picturesAt, readJumpClip, readStand } from "../../camera/readPictures.js";
import { rig } from "../../camera/rig.js";
import { stopCamera } from "../../camera/stopCamera.js";
import { cameraPitchUp, frontCam } from "../../camera/tilt.js";
import { busyBox, busyShare, openAnalysisPose } from "../../capture/analysis.js";
import { finishRecording } from "../../capture/recorder.js";
import { bjCameraNow } from "../../capture/scale.js";
import { unwatchTake } from "../../capture/takeWatch.js";
import { discardRecording } from "../../capture/videoFile.js";
import { rejected } from "../../scoring/rejected.js";
import { t } from "../../shared/i18n.js";
import { errText, logEvent } from "../../shared/log.js";
import { noDash } from "../../ui/parts/html.js";
import { maskReader } from "../../vision/bodyMask.js";
import { typicalFocalPx } from "../../vision/groundPlane.js";
import { getAthleteRefHeightCm, refHeightInfo } from "../shared/athleteHeight.js";
import { jgBeep } from "../shared/beep.js";
import { unlockAudio } from "../shared/cues.js";
import { GUIDE_HOLD_MS } from "./guide.js";
import { PHASE_ORDER, overlayText } from "./overlay.js";
import { linesPicture } from "./pictures.js";
import { gyroCalStore, jumpFromClip, recordedPitch, standTimes } from "./read.js";
import { readWindow } from "./readWindow.js";
import { liveScale, newJumpRun, stepJumpRun } from "./run.js";
import { jumpSample } from "./sample.js";
import { jumpLeans } from "./setup.js";

function gyroStore(cap) {
  return gyroCalStore(localStorage, (code, message) => logEvent("warn", code, { message }));
}

export function ovStart(cap) {
  window.scrollTo(0, 0);
  const wrap = document.querySelector(".cam-wrap");
  const ov = document.getElementById("jgOverlay");
  if (!wrap || !ov) return;
  wrap.classList.remove("rd");
  wrap.classList.add("fs");
  document.getElementById("jgTitle").textContent = state.lang === "hi" ? cap.test.nameHi : cap.test.nameEn;
  document.getElementById("jgSub").textContent = "";
  document.getElementById("jgTimer").textContent = "";
  ov.className = "jg t-wait";
  const timerEl = document.getElementById("hudTimer");
  if (timerEl) {
    const sync = () => {
      const txt = noDash(timerEl.textContent || "");
      const warn = /stops in|रुकेगा/.test(txt);
      document.getElementById("jgTimer").textContent = warn ? "" : txt.split(" / ")[0];
      document.getElementById("jgHint").textContent = warn ? txt.replace("⚠", "").trim() : "";
    };
    const o = new MutationObserver(sync);
    o.observe(timerEl, { childList: true, characterData: true, subtree: true });
    cap.ovObs.push(o);
    sync();
  }
}

export function jgStart(cap) {
  window.scrollTo(0, 0); // the page never starts a recording scrolled sideways or down
  cap.run = newJumpRun(performance.now());
  cap.run.pitch0 = cameraPitchUp();
  cap.jgLastPhase = "";
  cap.jgCount = 0;
  cap.jgAudio = unlockAudio();
  const cam = bjCameraNow(cap);
  cap.jgLens = cam ? cam.fPx : typicalFocalPx(cap.frameW, cap.frameH);
  cap.jgTiltOn = e => {
    if (e.beta != null)
      cap.run.tilt.push({
        at: e.timeStamp || performance.now(),
        beta: e.beta,
        pitch: tiltFor(tiltIn(e.beta, e.gamma || 0, camTurnNow()), frontCam()).pitchUp,
      });
  };
  window.addEventListener("deviceorientation", cap.jgTiltOn);
  const wrap = document.querySelector(".cam-wrap");
  const ov = document.getElementById("jgOverlay");
  if (wrap) wrap.classList.remove("rd");
  if (wrap && ov) wrap.classList.add("fs");
}

export function jgEnd(cap) {
  cap.ovObs.forEach(o => o.disconnect());
  cap.ovObs = [];
  if (cap.jgTiltOn) {
    window.removeEventListener("deviceorientation", cap.jgTiltOn);
    cap.jgTiltOn = null;
  }
  const wrap = document.querySelector(".cam-wrap");
  if (wrap) {
    wrap.classList.remove("fs");
    wrap.classList.remove("rd");
  }
  document.body.style.overflow = "";
}

export function jgLines(cap) {
  return {
    y1: cap.run.line1,
    y2: cap.run.line2,
    cm:
      cap.run.line1 !== null && cap.run.line2 !== null && cap.run.cmPerPx
        ? (cap.run.line1 - cap.run.line2) * cap.run.cmPerPx
        : null,
    about: true,
  };
} // on the screen only; the result is read from the recording

export function jgTick(cap, lm, W, H, now) {
  const ov = document.getElementById("jgOverlay");
  if (!ov || !cap.isRecording) return;
  const s = jumpSample(lm || [], W, H);
  const heightCm = getAthleteRefHeightCm(cap.athlete);
  const cmPerPx = liveScale(cap.run, s, heightCm) ?? (heightCm * 0.78) / Math.max(1, s.bodyPx || H * 0.5);
  const r = stepJumpRun(cap.run, s, now, { cmPerPx, recStartedAt: cap.recStartedAt, standFirst: true });
  cap.jgLastPhase = r.phase;
  // side-on the athlete does not see the screen: 3, 2, 1 and "jump" are heard too
  const left = r.phase === "hold" && r.holdLeftMs !== null ? Math.ceil(r.holdLeftMs / 1000) : 0;
  if (left && left !== cap.jgCount) jgBeep(cap, 700);
  if (r.changed && r.phase === "jump") jgBeep(cap, 1300);
  cap.jgCount = left;
  const o = overlayText(r.phase, r.why, r.holdLeftMs, state.lang === "hi" ? "hi" : "en", r.jumpLeftMs, r.hint);
  if (jumpLeans(cameraPitchUp()) && !["jump", "landed", "done"].includes(r.phase))
    Object.assign(o, {
      title: t("The phone is leaning", "फ़ोन झुका है"),
      sub: t("Stand it up straight", "इसे सीधा खड़ा करें"),
      tone: "fix",
    }); // said while it can still be put right
  document.getElementById("jgTitle").textContent = o.title;
  document.getElementById("jgSub").textContent = o.sub;
  document.getElementById("jgStep").textContent = o.step;
  document.getElementById("jgHint").textContent = o.hint;
  document.getElementById("jgTimer").textContent = o.timer || "";
  const fill = document.getElementById("jgBarFill");
  if (fill)
    fill.style.width =
      r.phase === "hold" && r.holdLeftMs !== null ? Math.round((1 - r.holdLeftMs / GUIDE_HOLD_MS) * 100) + "%" : "0%";
  // prefixed: a bare "wait" or "done" class is also a global style elsewhere in this page (.wait is a 22 px dashed
  // circle) and shrank the overlay to it
  ov.className = `jg t-${o.tone} p-${r.phase}`;
  const at = PHASE_ORDER.indexOf(/** @type {any} */ (r.phase));
  [...document.querySelectorAll("#jgDots i")].forEach((d, i) => {
    d.className = i < at ? "on" : i === at ? "now" : "";
  });
  if (r.changed && navigator.vibrate && (r.phase === "jump" || r.phase === "hold")) navigator.vibrate(60);
  if (r.phase === "done" && rig.captureElapsed >= cap.test.minSec) setTimeout(() => finishRecording(cap), 0);
}

export async function analyseVerticalJump(cap, blob) {
  busyBox(cap, "measure");
  cap.analysing = true;
  let pl = null;
  try {
    const o0 = performance.now();
    pl = await openAnalysisPose(cap);
    const openMs = Math.round(performance.now() - o0);
    const heightNow = refHeightInfo(cap.athlete);
    const win = readWindow(cap.run.marks, 0);
    cap.jgShot = null;
    const { clip, film } = await readJumpClip(blob, {
      pose: pl,
      window: win,
      onProgress: p => busyShare(cap, p * 0.9),
      onFallback: message => logEvent("warn", "CLIP_FRAMES_NOT_DECODED", { message }),
    });
    // The size: a few standing pictures, read again with the body's outline. Without them the result is an
    // estimate (amber).
    const stands = [];
    try {
      const times = standTimes(clip.frames, clip.W, clip.H, {
        heightCm: heightNow.cm,
        untilMs: win ? win.strideUntilMs : clip.durationMs,
      });
      if (times.length) {
        pl.close();
        pl = null;
        pl = await openAnalysisPose(cap, { masks: true, poses: 1, mode: "IMAGE" });
        await picturesAt(blob, film, times, c => {
          const s = readStand(c, pl, maskReader);
          if (s) stands.push(s);
          busyShare(cap, 0.9 + (0.1 * stands.length) / times.length);
        });
      }
    } catch (e) {
      logEvent("warn", "JUMP_SIZE_NOT_READ", { message: errText(e) });
    }
    const J = jumpFromClip(clip, {
      openMs,
      marks: cap.run.marks,
      tilt: cap.run.tilt.map(x => ({ t: x.at - cap.recStartedAt, beta: x.beta })),
      gyroCal: gyroStore(cap),
      scale: null,
      stands,
      fPx: cap.jgLens,
      refHeightCm: heightNow.cm,
      heightMeasured: heightNow.fromTest1,
      tiltDeg: recordedPitch(
        cap.run.tilt.map(x => ({ t: x.at - cap.recStartedAt, pitch: x.pitch })),
        clip.window,
        cap.run.pitch0 ?? null,
      ),
      pictureShifted: false,
    });
    cap.run.log = J.log;
    const N = J.note;
    if (J.result && N.topMs !== undefined) {
      // the picture of the highest point with both lines, for checking by eye
      try {
        await picturesAt(blob, film, [N.topMs], async c => {
          const dy = N.topCamY || 0;
          const pic = await linesPicture(
            c,
            { y1: N.reachY + dy, y2: N.topY + dy, cm: J.result.value, about: false },
            state.lang,
          );
          if (pic)
            cap.jgShot = {
              blob: pic,
              sum: {
                jump: true,
                cm: J.result.value,
                heightCm: heightNow.cm,
                distCm: N.size ? N.size.distCm : null,
                airCm: N.gravity && N.gravity.ok ? N.gravity.jumpCm : null,
              },
            };
        });
      } catch (e) {
        logEvent("warn", "LINES_PICTURE_NOT_SAVED", { message: errText(e) });
      }
    }
    return {
      scored: J.reject ? rejected(cap.test, J.reject.code, J.reject.params) : { ...J.result, unit: cap.test.unit },
      cmPerPx: J.cmPerPx,
      note: J.note,
    };
  } finally {
    cap.analysing = false;
    try {
      if (pl) pl.close();
    } catch (e) {
      logEvent("warn", "POSE_CLOSE_FAILED", { message: String(e && e.message) });
    }
    busyBox(cap, "save");
  }
}

// The time ran out before the jump was done (still raising the arm, holding it, or waiting to jump): there is
// nothing to analyse. No attempt is counted and no clip is read; the assessor is told why in one line, and the
// camera opens again for the next try.
export function failNoJump(cap, phase) {
  const rec = cap.recorder;
  cap.recorder = null;
  if (rec && rec.state !== "inactive") {
    rec.ondataavailable = null;
    try {
      rec.stop();
    } catch (e) {
      logEvent("warn", "RECORDER_STOP_FAILED", { message: errText(e) });
    }
  }
  cap.isRecording = false;
  unwatchTake(cap);
  cap.take = null;
  discardRecording(cap);
  jgEnd(cap);
  stopCamera();
  logEvent("info", "VJ_TIME_UP_BEFORE_JUMP", { phase });
  nav("cell");
  toast(
    phase === "jump"
      ? t("Failed: no jump was seen in time. Try again.", "असफल: समय पर कूद नहीं दिखी। फिर कोशिश करें।")
      : phase === "hold"
        ? t(
            "Failed: the hand was not held still for the full time. Try again.",
            "असफल: हाथ पूरे समय स्थिर नहीं रहा। फिर कोशिश करें।",
          )
        : t(
            "Failed: the hand was not raised side-on to the wall in time. Try again.",
            "असफल: समय पर हाथ दीवार के बगल में ऊपर नहीं उठा। फिर कोशिश करें।",
          ),
  );
  setTimeout(() => document.getElementById("btnStartCapture")?.click(), 700);
}
