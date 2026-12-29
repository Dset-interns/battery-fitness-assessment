// @ts-nocheck
// Height: the live steps, the still-hold and the A4 sheet in the live picture.
import { persist } from "../../app/save.js";
import { state } from "../../app/state.js";
import { busyBox, busyShare, openAnalysisPose } from "../../capture/analysis.js";
import { phoneTilt } from "../../capture/scale.js";
import { HOLD_REQUIRED } from "../../protocol/limits.js";
import { rejected } from "../../scoring/rejected.js";
import { t } from "../../shared/i18n.js";
import { errText, logEvent } from "../../shared/log.js";
import { maskReader } from "../../vision/bodyMask.js";
import { horizonRow, typicalFocalPx } from "../../vision/groundPlane.js";
import { freshState as liveFresh } from "../../vision/sheet/liveA4.js";
import { playCue } from "../shared/cues.js";
import { tiltCmWords, tiltWords, wallCmWords } from "./pictureLines.js";
import { createShots } from "./pictures.js";
import { readHeightClip } from "./read.js";
import { newReady, nextReady, readyLeft } from "./ready.js";
import { judgeReread, withReread } from "./reread.js";

export function prepareHeight(cap) {
  // The scale picker (src/vision/sheet/scalePick.js): two handles dragged onto the ends of something of known length, a
  // magnifier above the finger, one card at the bottom.
  cap.spPts = null; // the two ends in picture px, kept for the next time the picker opens
  // The A4 sheet is the one physical reference for the height, and it is looked for again in the live picture
  // (src/vision/sheet/liveA4.js): 5 agreeing pictures lock the scale to it, then it is looked at about every 5 s and
  // the
  // scale follows what is seen there. The sheet being seen where it was is also the proof that the camera has not
  // moved. No sheet, no scale: the result is then amber. Everything set earlier by another way (a sticky note, a
  // photo, a known height, the distance, a hand-set scale) is dropped when the height camera opens.
  if (cap.test.key === "height" && state.calib?.[cap.test.key] && !state.calib[cap.test.key].live) {
    delete state.calib[cap.test.key];
    persist();
  }
  // Height: the floor, the sheet's wall and the student as planes (src/tests/height/heightPlanes.js), from the
  // last good frame; saved with the attempt
  cap._planes = /** @type {any} */ (null);
  cap.ready = newReady();
  // Height: the countdown before anything is measured (src/tests/height/ready.js), and its sound
  cap.readyCtx = /** @type {any} */ (null);
  // pictures of the measurement with its lines (src/tests/height/pictures.js)
  cap.shots = createShots(() => document.createElement("canvas"));
  // the Height camera set-up overlay (src/tests/height/setup.js)
  cap.hsUi = /** @type {{refresh: () => void}|null} */ (null);
  cap._a4LogAt = -Infinity;
  cap._badShape = /** @type {{shape: number|null, at: number}|null} */ (null);
  cap.a4Faint = false; // the sheet was last seen by the averaged search
  cap.a4SeenAt = -Infinity; // when the sheet was last really seen in this camera view
  cap.liveSt = liveFresh();
  cap.liveAt = 0;
  cap.liveCv = null;
  cap._liveLm = null;
  cap._liveN = 0;
  // The camera now, for the ground plane (src/vision/groundPlane.js): the focal length (from the Android app's lens
  // list for the camera in use, or the typical value), the pitch and the roll from the tilt sensor. Null when
  // there is no tilt reading.
  cap._lenses = /** @type {Array<{facing: string, focalMm: number[], sensorMm: number[]}>|null|undefined} */ (
    undefined
  );
  cap.TURN_LOOK_MS = 1200;
  cap.TURN_BODY_AWAY = 0.27;
  // with nobody in the picture yet: a student of this height, this share of the picture's width beside the sheet
  // (own design)
  cap.TURN_BODY_CM = 165;
  cap._turnAt = -Infinity;
  cap._turns = /** @type {Array<number|null>} */ ([]);
}

// Height: the same recording measured a second time, everything anew (src/tests/height/reread.js). The live
// number stays; it is confirmed, made amber, or refused.
export async function rereadHeight(cap, blob, scored, planes, frames, turnQ) {
  busyBox(cap, "measure");
  cap.analysing = true;
  let pl = null;
  try {
    if (!blob || !planes || !planes.corners) throw new Error("no recording or no sheet to compare with");
    const fr = frames.filter(f => f.postureOk);
    const t0 = frames[0].t;
    const len = frames[frames.length - 1].t - t0 || 1; // the part in which the athlete was measured
    pl = await openAnalysisPose(cap, { masks: true, poses: 2 });
    const c = planes.corners;
    const mid = { x: c.reduce((s, q) => s + q.x, 0) / 4, y: c.reduce((s, q) => s + q.y, 0) / 4 };
    const r = await readHeightClip(blob, {
      pose: pl,
      readMask: maskReader,
      turn: turnQ,
      from: (fr[0].t - t0) / len,
      to: (fr[fr.length - 1].t - t0) / len,
      live: { refPx: planes.refPx, refCm: planes.refCm, mid },
      horizonY: horizonRow(planes.pitchUp || 0, typicalFocalPx(cap.frameW, cap.frameH), cap.frameH),
      onProgress: p => busyShare(cap, p),
    });
    const j = judgeReread(r, {
      value: scored.value,
      groundY: planes.groundY,
      pitchUp: planes.pitchUp,
      refCm: planes.refCm,
    });
    logEvent("info", "HEIGHT_REREAD", { ...j.note, code: j.reject ? j.reject.code : null });
    return {
      scored: j.reject ? rejected(cap.test, j.reject.code, j.reject.params) : withReread(scored, j),
      note: j.note,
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

export function readyText(cap) {
  const n = readyLeft(cap.ready, performance.now());
  return n === null ? "" : String(n);
}

export function heldText(cap, /** @type {number} */ sec) {
  return `${sec} ${t("s", "से")} / ${HOLD_REQUIRED.height.sec} ${t("s", "से")}`;
} // the seconds measured, with their unit, so they do not look like the countdown

export function readyStep(cap, /** @type {boolean} */ ok) {
  const was = cap.ready.phase;
  cap.ready = nextReady(cap.ready, ok, performance.now());
  if (cap.ready.phase !== was && cap.ready.phase !== "wait")
    playCue(cap.ready.phase === "count" ? "ready" : "hold", { ctx: cap.readyCtx, lang: state.lang });
  const el = document.getElementById("hudTimer");
  const txt = cap.ready.phase !== "go" ? readyText(cap) : was !== "go" ? heldText(cap, 0) : null;
  if (el && txt !== null && el.textContent !== txt && !el.classList.contains("warn")) el.textContent = txt;
}

export function readPlanes(cap, ev) {
  const c = cap.test.key === "height" ? state.calib?.height : null;
  const tl = phoneTilt(cap);
  if (!c || !ev.postureOk || !cap.frameW) return;
  cap._planes = {
    at: performance.now(),
    words: [
      tiltWords(tl ? tl.pitchUp : null, tl ? tl.roll : null, state.lang),
      tiltCmWords(ev, state.lang),
      wallCmWords(ev, state.lang),
    ],
    pitchUp: tl ? tl.pitchUp : null,
    roll: tl ? tl.roll : null,
    refPx: c.refPx,
    refCm: c.refCm,
    corners: c.corners || null,
    topY: ev.vertexY,
    groundY: ev.soleY,
    noseY: ev.noseY,
    headNod: ev.headNod ?? null,
    plainCm: ev.plainCm,
    tiltCm: ev.tiltCm,
    wallCm: ev.wallCm,
    cm: ev.cm,
    tiltKnown: ev.tiltKnown,
    groundFrom: ev.groundFrom,
  };
}
