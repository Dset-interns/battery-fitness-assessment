// Standing vertical jump: the result from the saved clip, read again frame by frame after the recording (src/ui/clipReader.js reads it, src/core/jumpAnalysis.js
// measures it). Moved from analyseVerticalJump in ios/iphone-pwa/index.html with nothing changed. Pure except for the phone's saved tilt fit, which the page's storage gives.
import { jumpSample, readWindow } from "../../core/jumpGuide.js";
import { analyzeJump } from "../../core/jumpAnalysis.js";
import { fitGyro, gyroShifts } from "../../core/gyroShift.js";
import { reason } from "../../core/reasons.js";
import { effectiveFps } from "../../measure/confidence.js";

const GYRO_CAL_KEY = "bfa.gyroCal.v1", GYRO_CAL_MAX_AGE_MS = 30 * 864e5;

/**
 * The tilt fit learned on a wall that had something to follow, kept on the phone for 30 days.
 * @param {{getItem: (k: string) => string|null, setItem: (k: string, v: string) => void}} storage
 * @param {(code: string, message: string) => void} onError
 */
export function gyroCalStore(storage, onError) {
  const text = (/** @type {unknown} */ e) => String(e instanceof Error ? e.message : e);
  return {
    /** @returns {any} */
    load() {
      try { const c = JSON.parse(storage.getItem(GYRO_CAL_KEY) || "null"); return c && Date.now() - c.at <= GYRO_CAL_MAX_AGE_MS ? c : null; }
      catch (e) { onError("GYRO_CAL_READ_FAILED", text(e)); return null; }
    },
    save(/** @type {object} */ fit) { try { storage.setItem(GYRO_CAL_KEY, JSON.stringify({ ...fit, at: Date.now() })); } catch (e) { onError("GYRO_CAL_SAVE_FAILED", text(e)); } },
  };
}

/**
 * @param {any} clip  what readClip gave: frames ({t, lm, camY, camOk}), W, H and its timings
 * @param {{openMs: number, marks: Parameters<typeof readWindow>[0], tilt: Array<{t: number, beta: number}>, gyroCal: ReturnType<typeof gyroCalStore>, scale: {cmPerPx?: number}|null|undefined, refHeightCm: number, heightMeasured?: boolean, tiltDeg?: number|null, pictureShifted: boolean}} o
 *   marks: the guide's times; tilt: the phone's up-down tilt while recording, on the clip's clock; scale: the scale in force, null when none is set
 * @returns {{result: Record<string, any>|null, reject: {code: string, params?: any}|null, log: any[], cmPerPx: number, note: Record<string, any>}}  result or reject; log: one row per frame for the checklist; note: numbers kept with the attempt
 */
export function jumpFromClip(clip, { openMs, marks, tilt, gyroCal, scale, refHeightCm, heightMeasured = false, tiltDeg = null, pictureShifted }) {
  const frames = /** @type {any[]} */ (clip.frames);
  // The shake of the picture: the background where it could be followed; else the phone's tilt, with the lag and pixels per degree learned on a wall that had something to follow
  const bgOkShare = frames.length ? frames.filter(f => f.camOk).length / frames.length : 0;
  const fit = fitGyro(frames.map(f => ({ t: f.t, bg: f.camOk ? f.camY : null })), tilt);
  if (fit) gyroCal.save(fit);
  const cal0 = fit || gyroCal.load();
  let shakeSrc = bgOkShare >= 0.6 ? "background" : "none", gyroY = null;
  if (shakeSrc === "none" && cal0 && tilt.length > 10) { gyroY = gyroShifts(frames.map(f => f.t), tilt, cal0); if (gyroY.filter(v => v !== null).length > frames.length * 0.8) shakeSrc = "tilt"; else gyroY = null; }
  const samples = frames.map((f, i) => ({ t: f.t, camY: shakeSrc === "tilt" ? (gyroY ? (gyroY[i] ?? 0) : 0) : f.camY, camOk: shakeSrc === "tilt" ? true : f.camOk, s: jumpSample(f.lm || [], clip.W, clip.H) }));
  const tapped = !!scale, ref = refHeightCm;
  const bodies = /** @type {number[]} */ (samples.map(x => x.s.bodyPx).filter(b => b)).sort((a, b) => a - b), bodyPx = bodies.length ? bodies[bodies.length >> 1] : 0;
  const cmPerPx = scale && scale.cmPerPx ? scale.cmPerPx : (bodyPx ? (ref * 0.78) / bodyPx : 0.25);
  const an = analyzeJump(samples, { cmPerPx, scaleTapped: tapped, refHeightCm: ref, heightMeasured, tiltDeg });
  const log = samples.map(x => ({ t: x.t, ...x.s }));
  const result = an.ok
    ? { valid: true, value: an.value, confidence: an.reasons.length ? "AMBER" : "GREEN", reasons: an.reasons.map(r => reason(r.code, r.params)), method: reason(an.method.code, an.method.params), audit: [], proof: an.proof }
    : null;
  // The frame rate the result was really read at: the frames of the saved clip around the jump (every frame is read there), not the slower live pass, which only fills the screen
  const winFps = (() => { const w = readWindow(marks, 0), fr = frames.filter(f => !w || f.t >= w.strideUntilMs); const v = effectiveFps(fr); return v === null ? null : Math.round(v * 10) / 10; })();
  // A rejected clip keeps its numbers (picture rows of foot height, picture shift and whether the shift was followed, per frame; no picture, nothing about the person) so "why no jump" can be answered afterwards
  const trace = an.ok ? null : { t: samples.map(x => Math.round(x.t)), foot: samples.map(x => x.s.footY === null || x.s.footY === undefined ? null : Math.round(x.s.footY - (x.camY || 0))), cam: samples.map(x => Math.round(x.camY || 0)), camOk: samples.map(x => (x.camOk ? 1 : 0)), arm: samples.map(x => (x.s.armUp ? 1 : 0)) };
  return { result, reject: an.ok ? null : { code: an.code, params: an.params }, log, cmPerPx, note: { ...an.numbers, winFps, trace, ok: an.ok, code: an.ok ? null : an.code, readMs: clip.readMs, readFrames: frames.length, rate: clip.rate, skipped: clip.skipped, procMs: clip.procMs, readAlign: clip.alignShare, tailMs: clip.tailMs, clipMs: clip.durationMs, fromMs: clip.window ? Math.round(clip.window.fromMs) : null, toMs: clip.window ? Math.round(clip.window.toMs) : null, seekMs: clip.seekMs, openMs, pictureShifted: pictureShifted, shakeSrc, tiltN: tilt.length, gyro: fit || (cal0 && shakeSrc === 'tilt' ? { ...cal0, saved: true } : null), cmPerPx: Math.round(cmPerPx * 1000) / 1000 } };
}
