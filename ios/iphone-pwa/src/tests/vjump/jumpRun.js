// Standing vertical jump: the guide of one recording (src/core/jumpGuide.js) and what is remembered of it: when each step began, one row per frame for the
// checklist, and the phone's tilt. Moved from jgStart and jgTick in ios/iphone-pwa/index.html with nothing changed. No page in here; the page shows the step.
import { newGuide, stepGuide } from "../../core/jumpGuide.js";

/**
 * marks: the guide's times (camera clock): when the recording began, the arm step, the last hold and the jump step began, the landing was seen.
 * phases: [step, ms since the recording started] at each change, for the attempt record. tilt: [{at (ms, page clock), beta (degrees)}], for taking hand shake out of a plain wall.
 * @typedef {{guide: ReturnType<typeof newGuide>, log: any[], phases: Array<[string, number]>, marks: {start: number|null, arm: number|null, hold: number|null, jump: number|null, landed: number|null}, lastPhase: string, lastWhy: string, tilt: Array<{at: number, beta: number}>}} JumpRun
 */

/** A new recording: the student is already in the picture (the first step is "side-on"). @param {number} now @returns {JumpRun} */
export function newJumpRun(now) {
  return { guide: { ...newGuide(), phase: "side", since: now }, log: [], phases: [], marks: { start: null, arm: null, hold: null, jump: null, landed: null }, lastPhase: "", lastWhy: "", tilt: [] };
}

/**
 * One camera frame.
 * @param {JumpRun} run  changed in place
 * @param {ReturnType<typeof import("../../core/jumpGuide.js").jumpSample>} s @param {number} now  the frame's time (ms)
 * @param {{cmPerPx: number, recStartedAt: number}} o
 * @returns {ReturnType<typeof stepGuide> & {changed: boolean}}  the guide's answer; changed: a new step began with this frame
 */
export function stepJumpRun(run, s, now, { cmPerPx, recStartedAt }) {
  run.log.push({ t: now, ...s });
  const r = stepGuide(run.guide, s, now, { scaleSet: true, cmPerPx }), changed = r.phase !== run.lastPhase, m = run.marks;
  run.guide = r.state;
  if (changed || (r.why && r.why !== run.lastWhy)) { run.lastWhy = r.why || ""; run.phases.push([r.phase + (r.why ? ":" + r.why : ""), Math.round(now - recStartedAt)]); }
  if (m.start === null) m.start = now;
  if (changed && r.phase === "arm" && m.arm === null) m.arm = now;
  if (changed && r.phase === "hold") m.hold = now;
  if (changed && r.phase === "jump") m.jump = now;
  if (changed && r.phase === "landed") m.landed = now;
  run.lastPhase = r.phase;
  return { ...r, changed };
}
