// DEBUG BUILDS ONLY. The per-frame angle trace of a sit-up attempt (STEP2 brief J-E): a CSV of numbers, one row per analysed frame, that
// tools/validation/situp_replay.mjs can score again with other thresholds. This folder is not part of a release build: build.gradle.kts copies it
// only into the debug assets, and tools/release/hygiene.mjs fails the build when the folder, or the marker below, is found in shipped web code or in the APK.
//
// Numbers only: time, angles, ratios, pixel readings, flags for which landmarks were seen, the counter's phase and the rep events (fixed words).
// No name, no id, no image, no landmark coordinates of the person. Pure: no DOM, no clock; the page gives it the frames.
import { SITUP_THRESHOLDS, LEG_SEGMENT_SHARE } from "../src/tests/sit-ups/counter.js";

// The button that deletes the old trials comes in through this module, so the page keeps its one guarded import of the debug folder.
export { addClearTrials } from "./clearTrials.js";

/** The marker that starts every trace file. It appears nowhere in shipped code: the hygiene check looks for it. */
export const TRACE_MAGIC = "SITUP_TRACE_V1";

/** The columns, in order. */
export const TRACE_COLUMNS = Object.freeze([
  "t_ms", "post_ok", "torso_deg", "hip_deg", "knee_deg", "elbow_knee", "wrist_ear", "elbow_y", "floor_y", "torso_px", "elbow_fwd", "heel_buttock_px", "leg_px",
  "wrist_seen", "elbow_seen", "heel_seen", "buttock_seen", "phase", "event",
]);

/** @typedef {import("../src/tests/sit-ups/counter.js").SitUpFrame} SitUpFrame */
/** @typedef {{windowSec: number, goMs: number|null, cmPerPx: number|null}} TraceMeta */

/** @param {unknown} v @returns {string} a number written for the file, or "" when it is not a finite number */
const num = v => (typeof v === "number" && Number.isFinite(v) ? String(Number(v.toPrecision(9))) : "");
/** @param {unknown} v @returns {"1"|"0"} */
const flag = v => (typeof v === "number" && Number.isFinite(v) ? "1" : "0");

/**
 * The words for a rep event in the trace: "" (none), "go", "time_up", "rep_ok", "rep_incomplete" or "rep_foul:<rule>[+<rule>]".
 * @param {null | {type: "rep", rep: {valid: boolean, fouls: string[], incomplete?: boolean}} | {type: "time_up"} | {type: "go"}} event
 * @returns {string}
 */
export function eventLabel(event) {
  if (!event) return "";
  if (event.type === "rep") return event.rep.valid ? "rep_ok" : event.rep.fouls.length ? "rep_foul:" + event.rep.fouls.join("+") : "rep_incomplete";
  return event.type;
}

/**
 * One row of the trace for one frame.
 * @param {SitUpFrame} f  the frame as the page recorded it (a frame with no usable pose has postureOk false and no angles)
 * @param {"PRE"|"WAIT"|"DOWN"|"UP"} phase  the counter's phase after this frame ("PRE" before "go")
 * @param {string} event  from eventLabel
 * @returns {string[]}
 */
export function traceRow(f, phase, event) {
  const ok = f.postureOk !== false && Number.isFinite(f.torsoDeg) && Number.isFinite(f.hipDeg);
  const n = (/** @type {unknown} */ v) => (ok ? num(v) : "");
  return [
    num(f.t), ok ? "1" : "0", n(f.torsoDeg), n(f.hipDeg), n(f.kneeDeg), n(f.elbowKnee), n(f.wristEar), n(f.elbowY), n(f.floorY), n(f.torsoPx), n(f.elbowFwd), n(f.heelButtockPx), n(f.legPx),
    ok ? flag(f.wristEar) : "0", ok ? flag(f.elbowY) : "0", ok && f.heelSeen === true ? "1" : "0", ok ? flag(f.heelButtockPx) : "0", phase, event,
  ];
}

/**
 * The CSV text of one attempt.
 * @param {TraceMeta} meta  the counting window, the time of "go" and the scale in cm per pixel the page had (so a replay scores the same way). The athlete's height is NOT written.
 * @param {string[][]} rows  from traceRow
 * @returns {string}
 */
export function traceCsv(meta, rows) {
  return [
    "# " + TRACE_MAGIC,
    `# window_sec=${num(meta.windowSec)} go_ms=${num(meta.goMs)} cm_per_px=${num(meta.cmPerPx)}`,
    TRACE_COLUMNS.join(","),
    ...rows.map(r => r.join(",")),
  ].join("\n") + "\n";
}

/**
 * The scale of the trace in cm per pixel, from the athlete's measured height and the median leg length (thigh plus shin, in pixels) of the rows: the same scale the heel
 * check used. Written instead of the height, so the file does not carry the height as a stated attribute (the pixel columns still describe the body; keep the files private).
 * @param {string[][]} rows  from traceRow
 * @param {number|null} refHeightCm
 * @returns {number|null} rounded to 4 significant digits; null when there is no height or no leg length
 */
export function scaleFromLegPx(rows, refHeightCm) {
  if (typeof refHeightCm !== "number" || !Number.isFinite(refHeightCm) || refHeightCm <= 0) return null;
  const i = TRACE_COLUMNS.indexOf("leg_px");
  const legs = rows.map(r => r[i]).filter(c => c !== "").map(Number).filter(v => Number.isFinite(v) && v > 0).sort((a, b) => a - b);
  if (!legs.length) return null;
  const m = legs.length >> 1, med = legs.length % 2 ? legs[m] : (legs[m - 1] + legs[m]) / 2;
  return Number((LEG_SEGMENT_SHARE * refHeightCm / med).toPrecision(4));
}
/**
 * Read a trace back. A file that is not a trace, or has other columns, is an error (a replay must never score the wrong data).
 * @param {string} text
 * @returns {{meta: TraceMeta, frames: SitUpFrame[], phases: string[], events: string[]}}
 */
export function parseTraceCsv(text) {
  const lines = text.replace(/^﻿/, "").split(/\r?\n/).filter(l => l.length);
  if (lines[0] !== "# " + TRACE_MAGIC) throw new Error("not a sit-up trace: the first line is not the trace marker");
  const m = /^# window_sec=(\S+) go_ms=(\S*) cm_per_px=(\S*)$/.exec(lines[1] || "");
  if (!m) throw new Error("trace: the second line must give window_sec, go_ms and cm_per_px");
  const opt = (/** @type {string} */ s) => (s === "" ? null : Number(s));
  const meta = { windowSec: Number(m[1]), goMs: opt(m[2]), cmPerPx: opt(m[3]) };
  if (!Number.isFinite(meta.windowSec) || meta.windowSec <= 0) throw new Error("trace: window_sec is not a positive number");
  if (lines[2] !== TRACE_COLUMNS.join(",")) throw new Error("trace: the column names are not the ones this version writes");
  /** @type {SitUpFrame[]} */
  const frames = [];
  /** @type {string[]} */
  const phases = [];
  /** @type {string[]} */
  const events = [];
  const at = (/** @type {string[]} */ c, /** @type {string} */ name) => c[TRACE_COLUMNS.indexOf(name)];
  lines.slice(3).forEach((l, i) => {
    const c = l.split(",");
    if (c.length !== TRACE_COLUMNS.length) throw new Error(`trace: row ${i + 1} has ${c.length} cells, expected ${TRACE_COLUMNS.length}`);
    const v = (/** @type {string} */ name) => { const s = at(c, name); return s === "" ? null : Number(s); };
    const ok = at(c, "post_ok") === "1";
    const t = Number(at(c, "t_ms"));
    if (!Number.isFinite(t)) throw new Error(`trace: row ${i + 1} has no time`);
    frames.push(ok
      ? { postureOk: true, t, torsoDeg: Number(v("torso_deg")), hipDeg: Number(v("hip_deg")), kneeDeg: /** @type {number} */ (v("knee_deg")), elbowKnee: v("elbow_knee"), wristEar: v("wrist_ear"),
        elbowY: v("elbow_y"), floorY: v("floor_y"), torsoPx: /** @type {number} */ (v("torso_px")), elbowFwd: v("elbow_fwd"), heelSeen: at(c, "heel_seen") === "1", heelButtockPx: v("heel_buttock_px"), legPx: v("leg_px") }
      : { postureOk: false, t, torsoDeg: NaN, hipDeg: NaN });
    phases.push(at(c, "phase")); events.push(at(c, "event"));
  });
  return { meta, frames, phases, events };
}

/** The names of the thresholds a replay can change (the counter's own list). */
export const REPLAYABLE = Object.freeze(Object.keys(SITUP_THRESHOLDS));
