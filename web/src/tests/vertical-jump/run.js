// Standing vertical jump: the guide of one recording (src/tests/vertical-jump/guide.js) and what is remembered of it:
// when
// each step began, one row per frame for the checklist, and the phone's tilt. Moved from jgStart and jgTick in
// web/index.html with nothing changed. No page in here; the page shows the step.
import { median } from "../../shared/numeric.js";
import { newGuide, stepGuide } from "./guide.js";
import { NOSE_TO_SOLE } from "./sample.js";

/**
 * marks: the guide's times (camera clock): when the recording began, the arm step, the last hold and the jump
 * step began, the landing was seen. phases: [step, ms since the recording started] at each change, for the
 * attempt record. tilt: [{at (ms, page clock), beta (degrees)}], for taking hand shake out of a plain wall.
 * @typedef {{guide: ReturnType<typeof newGuide>, log: any[], phases: Array<[string, number]>, marks: {start:
 *   number|null, stand: number|null, arm: number|null, hold: number|null, jump: number|null, landed:
 *   number|null}, lastPhase: string, lastWhy: string, tilt: Array<{at: number, beta: number}>, bodies: number[],
 *   cmPerPx: number|null, tips: number[], line1: number|null, line2: number|null, lookedAt: number}} JumpRun
 *   bodies, cmPerPx: the live size, from standing; line1, line2: the standing and the jump reach on the screen
 *   (px)
 */

/**
 * While recording the pose model looks only this often (ms): the phone's work goes to the recording, and
 * everything is measured afterwards on every frame. A flight of 0.4 s still gives four looks. Own design.
 */
export const LOOK_MS = 100;

/** Is it time for a look? @param {JumpRun} run  changed in place @param {number} now  page clock (ms) */
export function lookDue(run, now) {
  if (now - run.lookedAt < LOOK_MS - 8) return false;
  run.lookedAt = now;
  return true;
}

/**
 * The live size (cm per px) from the standing athlete, nose to sole; null before anybody stood.
 * @param {JumpRun} run
 * @param {ReturnType<typeof import("./sample.js").jumpSample>} s
 * @param {number} heightCm
 */
export function liveScale(run, s, heightCm) {
  if (["", "side", "arm"].includes(run.lastPhase) && s.present && s.whole && !s.armUp && s.noseY && s.soleY) {
    run.bodies = [...run.bodies, s.soleY - s.noseY].slice(-10);
    run.cmPerPx = (heightCm * NOSE_TO_SOLE) / median(run.bodies);
  }
  return run.cmPerPx;
}

/**
 * The two lines on the screen: line 1 follows the fingertip in the hold and stays, line 2 is the highest
 * fingertip of the jump.
 * @param {JumpRun} run
 * @param {{tipY: number|null}} s
 * @param {string} phase
 * @param {boolean} changed
 */
function liveLines(run, s, phase, changed) {
  if (phase === "side" || phase === "arm") {
    run.tips = [];
    run.line1 = null;
    run.line2 = null;
    return;
  }
  if (phase === "hold") {
    if (changed) run.tips = [];
    if (s.tipY !== null) {
      run.tips.push(s.tipY);
      run.line1 = median(run.tips.slice(-15));
    }
    return;
  }
  if (s.tipY !== null && run.line1 !== null && s.tipY < run.line1 && phase !== "done")
    run.line2 = run.line2 === null ? s.tipY : Math.min(run.line2, s.tipY);
}

/**
 * A new recording: the student is already in the picture (the first step is "side-on").
 * @param {number} now
 * @returns {JumpRun}
 */
export function newJumpRun(now) {
  return {
    guide: { ...newGuide(), phase: "side", since: now },
    log: [],
    phases: [],
    marks: { start: null, stand: null, arm: null, hold: null, jump: null, landed: null },
    lastPhase: "",
    lastWhy: "",
    tilt: [],
    bodies: [],
    cmPerPx: null,
    tips: [],
    line1: null,
    line2: null,
    lookedAt: -Infinity,
  };
}

/**
 * One camera frame.
 * @param {JumpRun} run changed in place
 * @param {ReturnType<typeof import("./sample.js").jumpSample>} s @param {number} now the frame's time (ms)
 * @param {{cmPerPx: number, recStartedAt: number, standFirst?: boolean}} o
 * @returns {ReturnType<typeof stepGuide> & {changed: boolean}} the guide's answer; changed: a new step began
 *   with this frame
 */
export function stepJumpRun(run, s, now, { cmPerPx, recStartedAt, standFirst = false }) {
  run.log.push({ t: now, ...s });
  const r = stepGuide(run.guide, s, now, { scaleSet: true, cmPerPx, standFirst });
  const changed = r.phase !== run.lastPhase;
  const m = run.marks;
  run.guide = r.state;
  if (changed || (r.why && r.why !== run.lastWhy)) {
    run.lastWhy = r.why || "";
    run.phases.push([r.phase + (r.why ? ":" + r.why : ""), Math.round(now - recStartedAt)]);
  }
  if (m.start === null) m.start = now;
  if (changed && r.phase === "arm" && run.lastPhase === "side") m.stand = now;
  if (changed && r.phase === "arm" && m.arm === null) m.arm = now;
  if (changed && r.phase === "hold") m.hold = now;
  if (changed && r.phase === "jump") m.jump = now;
  if (changed && r.phase === "landed") m.landed = now;
  liveLines(run, s, r.phase, changed);
  run.lastPhase = r.phase;
  return { ...r, changed };
}
