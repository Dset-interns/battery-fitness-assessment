// @ts-nocheck
// What is kept of one camera frame while a pose test is recorded.
import { frameSource as camSrcOf } from "../camera/camWorld.js";
import { currentOrientation } from "../camera/tilt.js";
import { t } from "../shared/i18n.js";
import { groundNow } from "../tests/height/evaluate.js";
import { newSitUpCount, stepSitUpCount } from "../tests/sit-ups/counter.js";
import { REACH_CLEAR } from "../tests/sit-ups/judge.js";
import { onSitUpEvent, sitGuideTick } from "../tests/sit-ups/live.js";
import { sprGray, sprShift } from "../vision/frameMotion.js";
import { alignPose } from "../vision/poseModel.js";
import { seg } from "./evaluateFrame.js";

/** Height: the picture is kept with the numbers its lines are drawn from. */
function keepHeightPicture(cap, ev, W) {
  const g = groundNow();
  const numbers = {
    ...cap._planes,
    slope: g ? g.slope : 0,
    bodyX: g ? g.x : W / 2,
    heels: ev.heels || [],
    words: undefined,
  };
  cap.shots.keep(numbers, { head: t("Head line", "सिर की रेखा"), ground: t("Ground line", "ज़मीन की रेखा") });
}

/**
 * Hand-held: puts the frame back on the first frame's grid. Reading the camera frame into a canvas costs about 32 ms
 * on a test phone (13 Dec), as much as the pose model itself, so the shift against the first frame is found on every
 * ALIGN_EVERY_N_FRAMESth recorded frame and the last one is reused between (the phone is on a stand, so the shift
 * changes slowly).
 */
function putBackOnFirstFrame(cap, rec, W, H) {
  const tG = performance.now();
  const inTheAir = cap.test.key === "vertical_jump" && ["jump", "landed"].includes(cap.jgLastPhase);
  const refresh = !cap.lastAlign || (!inTheAir && cap.alignCount++ % cap.ALIGN_EVERY_N_FRAMES === 0);
  const grey = refresh ? sprGray(camSrcOf(cap.videoEl)) : cap.lastAlign;
  seg("gray", tG);
  if (refresh) {
    if (!cap.poseRef || cap.poseRef.w !== grey.w || cap.poseRef.h !== grey.h) {
      cap.poseRef = grey;
      grey.G = { x: 0, y: 0, okx: true, oky: true };
    } else grey.G = sprShift(cap.poseRef, grey);
    cap.lastAlign = grey;
  }
  alignPose(rec, grey.G, W, H, grey.w, grey.h);
}

/** "Go" was said: the count starts at this frame. */
function startCount(cap, tFrame) {
  cap.sitUi.goPending = false;
  cap.sitUi.goMs = tFrame;
  cap.liveSit = newSitUpCount({
    windowSec: cap.sitUi.windowSec,
    goMs: tFrame,
    thresholds: { ELBOW_KNEE_MAX_RATIO: REACH_CLEAR },
  });
}

function countSitUp(cap, rec, ev, person, { W, H, tFrame }) {
  cap.sitUi.lastT = tFrame;
  if (cap.sitUi.goMs === null) sitGuideTick(cap, ev, person, W, H, tFrame);
  const goNow = cap.sitUi.goPending;
  if (goNow) startCount(cap, tFrame);
  let event = null;
  if (cap.liveSit) {
    const r = stepSitUpCount(cap.liveSit, rec);
    cap.liveSit = r.state;
    event = r.event;
    if (event) onSitUpEvent(cap, event);
  }
  if (!cap.sitTrace) return;
  const { mod, rows } = cap.sitTrace;
  rows.push(mod.traceRow(rec, cap.liveSit ? cap.liveSit.phase : "PRE", goNow ? "go" : mod.eventLabel(event)));
}

/** @param {any} cap @param {any} ev @param {any} person @param {{W: number, H: number, tFrame: number}} at */
export function recordFrame(cap, ev, person, at) {
  // The phone's tilt is kept with each frame so a result can be rejected when the phone itself moved
  const rec = { ...ev, t: at.tFrame, ori: currentOrientation() };
  if (cap.test.key === "height" && cap.ready.phase !== "go" && rec.postureOk) {
    rec.postureOk = false; // getting ready: not measured
    rec.gate = "GATE_HOLD_STILL";
  }
  if (cap.test.key === "height" && rec.postureOk && cap._planes) keepHeightPicture(cap, ev, at.W);
  if (cap.test.key === "vertical_jump" || cap.test.key === "broad_jump") putBackOnFirstFrame(cap, rec, at.W, at.H);
  cap.recordedFrames.push(rec);
  if (cap.sitUi) countSitUp(cap, rec, ev, person, at);
}
