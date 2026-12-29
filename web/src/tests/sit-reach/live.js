// @ts-nocheck
// Sit and reach: the guided steps while the camera is open, and the reading after the recording.
import { state } from "../../app/state.js";
import { tiltFor, tiltIn } from "../../camera/camTurn.js";
import { frameSize as camFrameSize, frameSource as camSrcOf, turn as camTurnNow } from "../../camera/camWorld.js";
import { rig } from "../../camera/rig.js";
import { cameraPitchUp, frontCam } from "../../camera/tilt.js";
import { busyBox, busyShare, openAnalysisPose } from "../../capture/analysis.js";
import { finishRecording } from "../../capture/recorder.js";
import { bjCameraNow } from "../../capture/scale.js";
import { sitReachRules } from "../../protocol/sitReach.js";
import { rejected } from "../../scoring/rejected.js";
import { t } from "../../shared/i18n.js";
import { errText, logEvent } from "../../shared/log.js";
import { fail } from "../../shared/result.js";
import { maskReader } from "../../vision/bodyMask.js";
import { typicalFocalPx } from "../../vision/groundPlane.js";
import { refHeightInfo } from "../shared/athleteHeight.js";
import { unlockAudio } from "../shared/cues.js";
import { placeOf } from "./guide.js";
import { forgetStanding, hasStanding, newReachRun } from "./run.js";
import { scoreReachPicture } from "./pictureResult.js";
import { readReach } from "./read.js";

/**
 * Sit and reach: standing, sitting down and reaching may take this long before the recording is stopped (s).
 * Own design.
 */
export const REACH_WAIT_SEC = 90;

// Sit and reach: stand, sit, reach (src/tests/sit-reach/guide.js), on the same screen.
// Nothing is measured live: before the recording the screen says whether the athlete is placed well.
export function reachPlace(cap, lm, W, H) {
  const at = placeOf(lm, W, H);
  const stay = cap.rr || at === "ok" || hasStanding(String(cap.athlete.id));
  if (stay) return { postureOk: true, liveMetric: cap.rr ? "" : t("Placed well", "सही जगह पर"), reason: "" };
  return at === "feet"
    ? fail(
        t("Whole body in the picture", "पूरा शरीर तस्वीर में"),
        t("Head to feet must be seen. Move the phone back.", "सिर से पैर तक दिखना चाहिए। फ़ोन पीछे करें।"),
        { gate: "GATE_FULL_BODY" },
      )
    : fail(
        t("Stand facing the phone", "फ़ोन की ओर मुँह करके खड़े हों"),
        t("Stand where you will sit.", "जहाँ बैठेंगे वहीं खड़े हों।"),
        { gate: "GATE_FULL_BODY" },
      );
}

export function rrStart(cap) {
  window.scrollTo(0, 0);
  const cam = bjCameraNow(cap);
  cap.rrLens = cam ? cam.fPx : typicalFocalPx(cap.frameW, cap.frameH);
  cap.rr = newReachRun({
    heightCm: refHeightInfo(cap.athlete).cm,
    fPx: cap.rrLens,
    who: String(cap.athlete.id),
    video: cap.videoEl,
    source: camSrcOf,
    size: camFrameSize,
    audio: unlockAudio(),
    lang: state.lang === "hi" ? "hi" : "en",
    tilt: () => ({
      pitchUp: cameraPitchUp(),
      roll: rig.deviceTilt
        ? tiltFor(tiltIn(rig.deviceTilt.beta, rig.deviceTilt.gamma || 0, camTurnNow()), frontCam()).roll
        : 0,
    }),
  });
  const wrap = document.querySelector(".cam-wrap");
  if (wrap) {
    wrap.classList.remove("rd");
    wrap.classList.add("fs");
  }
}

export function rrTick(cap, lm, now) {
  const ov = document.getElementById("jgOverlay");
  if (!cap.rr || !ov) return;
  const done = cap.rr.look(lm, now);
  const o = cap.rr.words();
  document.getElementById("jgTitle").textContent = o.title;
  document.getElementById("jgSub").textContent = o.sub;
  document.getElementById("jgStep").textContent = o.step;
  document.getElementById("jgHint").textContent = "";
  document.getElementById("jgTimer").textContent = o.timer;
  ov.className = `jg t-${o.tone} p-${cap.rr.phase()}`;
  if (done && rig.captureElapsed >= cap.test.minSec) setTimeout(() => finishRecording(cap), 0);
}

// Sit and reach: the kept pictures are read (src/tests/sit-reach/read.js).
export async function analyseReach(cap, setupConfirmed) {
  const from = cap.rr ? cap.rr.phase() : "stand";
  const sh = cap.rr ? cap.rr.shots : null;
  if (!cap.rr || !sh || from !== "done" || !sh.stand || !sh.sit)
    return {
      scored: rejected(
        cap.test,
        from === "stand" ? "SITREACH_STAND_NOT_READ" : from === "sit" ? "SITREACH_SIT_NOT_READ" : "SITREACH_NO_REACH",
      ),
      note: { ok: false, stopped: from },
    };
  busyBox(cap, "measure");
  cap.analysing = true;
  let pl = null;
  try {
    pl = await openAnalysisPose(cap, { masks: true, poses: 1, mode: "IMAGE" });
    const tl = cap.rr.tilt();
    const hgt = refHeightInfo(cap.athlete);
    const pic = await readReach(
      { stand: sh.stand, sit: sh.sit, reach: sh.reach },
      {
        pose: pl,
        readMask: maskReader,
        heightCm: hgt.cm,
        pitchUpDeg: tl.pitchUp ?? 0,
        rollDeg: tl.roll,
        fPx: cap.rrLens,
        onProgress: p => busyShare(cap, p),
      },
    );
    if (!pic.ok && (pic.why === "moved" || pic.why === "size")) forgetStanding();
    const r = scoreReachPicture(pic, {
      rules: sitReachRules(),
      heightMeasured: hgt.fromTest1,
      tiltKnown: tl.pitchUp !== null,
      setupConfirmed,
      holdMs: cap.rr.hold.to - cap.rr.hold.from,
    });
    const note = {
      ...pic.note,
      ok: pic.ok,
      why: pic.ok ? null : pic.why,
      cm: pic.ok ? Math.round(pic.cm * 10) / 10 : null,
      spreadCm: pic.ok ? Math.round(pic.spreadCm * 10) / 10 : null,
      tilt: tl,
      fPx: Math.round(cap.rrLens),
      heightCm: hgt.cm,
    };
    logEvent("info", "SITREACH_READ", { ok: note.ok, why: note.why, cm: note.cm });
    return {
      scored: "reject" in r ? rejected(cap.test, r.reject.code, r.reject.params) : { valid: true, unit: "cm", ...r },
      note,
    };
  } finally {
    cap.analysing = false;
    try {
      if (pl) pl.close();
    } catch (e) {
      logEvent("warn", "POSE_CLOSE_FAILED", { message: errText(e) });
    }
    busyBox(cap, "save");
  }
}
