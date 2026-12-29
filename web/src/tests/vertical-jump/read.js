// Standing vertical jump: the result from the saved clip, read again frame by frame after the recording
// (src/camera/clipReader.js reads it, src/tests/vertical-jump/analysis.js measures it). Moved from
// analyseVerticalJump in
// web/index.html with nothing changed. Pure except for the phone's saved tilt fit, which the page's
// storage gives.
import { fitGyro, gyroShifts } from "../../camera/gyroShift.js";
import { effectiveFps } from "../../scoring/confidence.js";
import { reason } from "../../scoring/reasons.js";
import { angleDeg } from "../../shared/geometry.js";
import { median } from "../../shared/numeric.js";
import { horizonRow, typicalFocalPx } from "../../vision/groundPlane.js";
import { STANDS_LOOK, STAND_KNEE_DEG, STAND_SPOT_CM, sizeFromStands } from "../shared/standingSize.js";
import { AIR_AGREE_CM, jumpByAirTime } from "./airTime.js";
import { analyzeJump } from "./analysis.js";
import { readWindow } from "./readWindow.js";
import { jumpSample } from "./sample.js";

/**
 * The times of the pictures that show the athlete standing straight on the jump spot, arms down, before the
 * reach: the size is read from them. Walking in from the phone the body is far too big (28 Dec 2026: up to 40 %
 * on the first recordings), so the ankles must be where they are at the standing reach.
 * @param {Array<{t: number, lm: any}>} frames @param {number} W @param {number} H @param {{heightCm: number,
 *   untilMs: number}} o untilMs: when the jump step began
 * @returns {number[]}
 */
export function standTimes(frames, W, H, { heightCm, untilMs }) {
  const all = frames
    .filter(f => f.lm)
    .map(f => ({ t: f.t, lm: f.lm, s: jumpSample(f.lm, W, H) }))
    .filter(x => x.s.present && x.s.footY !== null);
  const up = all.filter(x => x.s.armUp && x.t <= untilMs);
  if (!up.length) return [];
  const foot = median(up.map(x => /** @type {number} */ (x.s.footY)));
  const hip = median(up.map(x => /** @type {number} */ (x.s.hipX)));
  const px = STAND_SPOT_CM * (median(up.map(x => /** @type {number} */ (x.s.bodyPx))) / (heightCm * 0.78));
  const knee = (/** @type {any} */ lm) =>
    Math.max(
      ...[
        [23, 25, 27],
        [24, 26, 28],
      ].map(q => {
        const [a, b, c] = q.map(i => ({ x: lm[i].x * W, y: lm[i].y * H }));
        return angleDeg(a, b, c);
      }),
    );
  const ok = all.filter(
    x =>
      !x.s.armUp &&
      x.s.whole &&
      x.t < up[up.length - 1].t &&
      Math.abs(/** @type {number} */ (x.s.footY) - foot) <= px &&
      Math.abs(/** @type {number} */ (x.s.hipX) - hip) <= 5 * px &&
      knee(x.lm) >= STAND_KNEE_DEG,
  );
  const step = Math.max(1, ok.length / STANDS_LOOK);
  return [...new Set(Array.from({ length: Math.min(STANDS_LOOK, ok.length) }, (_, i) => ok[Math.floor(i * step)].t))];
}

const GYRO_CAL_KEY = "bfa.gyroCal.v1";
const GYRO_CAL_MAX_AGE_MS = 30 * 864e5;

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
      try {
        const c = JSON.parse(storage.getItem(GYRO_CAL_KEY) || "null");
        return c && Date.now() - c.at <= GYRO_CAL_MAX_AGE_MS ? c : null;
      } catch (e) {
        onError("GYRO_CAL_READ_FAILED", text(e));
        return null;
      }
    },
    save(/** @type {object} */ fit) {
      try {
        storage.setItem(GYRO_CAL_KEY, JSON.stringify({ ...fit, at: Date.now() }));
      } catch (e) {
        onError("GYRO_CAL_SAVE_FAILED", text(e));
      }
    },
  };
}

/**
 * How far the phone leaned up or down while the jump was filmed: the middle reading of the part that is
 * measured. Read after the recording it is the phone in the assessor's hand (a real jump of 27 Dec 2026 was
 * told "76.8 degrees").
 * @param {Array<{t: number, pitch?: number|null}>} tilt @param {{fromMs: number, toMs: number}|null|undefined}
 *   window @param {number|null} [atStart] the reading when the recording began: a phone that stands still sends
 *   no new one
 * @returns {number|null}
 */
export function recordedPitch(tilt, window, atStart = null) {
  const ok = tilt.filter(x => typeof x.pitch === "number" && Number.isFinite(x.pitch));
  const inside = ok
    .filter(x => !window || (x.t >= window.fromMs && x.t <= window.toMs))
    .map(x => /** @type {number} */ (x.pitch))
    .sort((a, b) => a - b);
  if (inside.length) return inside[inside.length >> 1];
  const before = ok.filter(x => window && x.t < window.fromMs);
  return before.length ? /** @type {number} */ (before[before.length - 1].pitch) : atStart;
}

/**
 * @param {any} clip what readClip gave: frames ({t, lm, camY, camOk}), W, H and its timings
 * @param {{openMs: number, marks: Parameters<typeof readWindow>[0], tilt: Array<{t: number, beta: number}>,
 *   gyroCal: ReturnType<typeof gyroCalStore>, scale: {cmPerPx?: number}|null|undefined, refHeightCm: number,
 *   heightMeasured?: boolean, tiltDeg?: number|null, pictureShifted: boolean, stands?: Array<{headY: number,
 *   soleY: number|null, jointY: number}>|null, fPx?: number}} o marks: the guide's times; tilt: the phone's
 *   up-down tilt while recording, on the clip's clock; scale: the scale in force, null when none is set
 * @returns {{result: Record<string, any>|null, reject: {code: string, params?: any}|null, log: any[], cmPerPx:
 *   number, note: Record<string, any>}} result or reject; log: one row per frame for the checklist; note: numbers
 *   kept with the attempt
 */
export function jumpFromClip(
  clip,
  {
    openMs,
    marks,
    tilt,
    gyroCal,
    scale,
    refHeightCm,
    heightMeasured = false,
    tiltDeg = null,
    pictureShifted,
    stands = null,
    fPx = typicalFocalPx(clip.W, clip.H),
  },
) {
  const frames = /** @type {any[]} */ (clip.frames);
  // The shake of the picture: the background where it could be followed; else the phone's tilt, with the lag and
  // pixels per degree learned on a wall that had something to follow
  const bgOkShare = frames.length ? frames.filter(f => f.camOk).length / frames.length : 0;
  const fit = fitGyro(
    frames.map(f => ({ t: f.t, bg: f.camOk ? f.camY : null })),
    tilt,
  );
  if (fit) gyroCal.save(fit);
  const cal0 = fit || gyroCal.load();
  let shakeSrc = bgOkShare >= 0.6 ? "background" : "none";
  let gyroY = null;
  if (shakeSrc === "none" && cal0 && tilt.length > 10) {
    gyroY = gyroShifts(
      frames.map(f => f.t),
      tilt,
      cal0,
    );
    if (gyroY.filter(v => v !== null).length > frames.length * 0.8) shakeSrc = "tilt";
    else gyroY = null;
  }
  const samples = frames.map((f, i) => ({
    t: f.t,
    camY: shakeSrc === "tilt" ? (gyroY ? (gyroY[i] ?? 0) : 0) : f.camY,
    camOk: shakeSrc === "tilt" ? true : f.camOk,
    s: jumpSample(f.lm || [], clip.W, clip.H),
  }));
  const tapped = !!scale;
  const ref = refHeightCm;
  const bodies = /** @type {number[]} */ (samples.map(x => x.s.bodyPx).filter(b => b)).sort((a, b) => a - b);
  const bodyPx = bodies.length ? bodies[bodies.length >> 1] : 0;
  // the athlete's own height is the ruler
  const size = stands ? sizeFromStands(stands, { heightCm: ref, pitchUpDeg: tiltDeg, fPx, H: clip.H }) : null;
  const cmPerPx = scale && scale.cmPerPx ? scale.cmPerPx : size ? size.cmPerPx : bodyPx ? (ref * 0.78) / bodyPx : 0.25;
  const an = analyzeJump(samples, {
    cmPerPx,
    scaleTapped: tapped,
    refHeightCm: ref,
    heightMeasured,
    tiltDeg,
    byHeight: !!stands,
    size,
    lens: tiltDeg === null ? null : { focalPx: fPx, horizonY: horizonRow(tiltDeg, fPx, clip.H) },
  });
  // The second check: the same jump by the time in the air (src/tests/vertical-jump/airTime.js). The feet are not
  // compared
  // with the hand any more: bent knees in the air are normal (user, 28 Dec 2026).
  const N = an.numbers;
  const gravity = an.ok
    ? jumpByAirTime(
        samples.map((x, i) => ({ t: x.t, lm: frames[i].lm, camY: x.camY })),
        { peakMs: N.topMs ?? 0, standFromMs: N.holdFromMs ?? 0, standToMs: N.holdToMs ?? 0, H: clip.H, cmPerPx },
      )
    : null;
  if (an.ok) {
    if (gravity && gravity.ok && gravity.jumpCm !== null) {
      const off = an.value - gravity.jumpCm;
      const params = { handCm: an.value, airCm: gravity.jumpCm };
      if (Math.abs(off) > AIR_AGREE_CM) an.reasons.push({ code: "VJ_AIR_DISAGREE", params });
      an.proof.push({
        row: "second",
        used: off / AIR_AGREE_CM,
        why: { code: off < 0 ? "VJ_AIR_MORE" : "VJ_AIR_LESS", params },
      });
      // not checked is never passed: no points for this row
    } else an.proof.push({ row: "second", used: NaN, why: { code: "VJ_AIR_NOT_READ" } });
  }
  const log = samples.map(x => ({ t: x.t, ...x.s }));
  const result = an.ok
    ? {
        valid: true,
        value: an.value,
        confidence: an.reasons.length ? "AMBER" : "GREEN",
        reasons: an.reasons.map(r => reason(r.code, r.params)),
        method: reason(an.method.code, an.method.params),
        audit: [],
        proof: an.proof,
      }
    : null;
  // The frame rate the result was really read at: the frames of the saved clip around the jump (every frame is
  // read there), not the slower live pass, which only fills the screen
  const winFps = (() => {
    const w = readWindow(marks, 0);
    const fr = frames.filter(f => !w || f.t >= w.strideUntilMs);
    const v = effectiveFps(fr);
    return v === null ? null : Math.round(v * 10) / 10;
  })();
  // A rejected clip keeps its numbers (picture rows of foot height, picture shift and whether the shift was
  // followed, per frame; no picture, nothing about the person) so "why no jump" can be answered afterwards
  const trace = an.ok
    ? null
    : {
        t: samples.map(x => Math.round(x.t)),
        foot: samples.map(x =>
          x.s.footY === null || x.s.footY === undefined ? null : Math.round(x.s.footY - (x.camY || 0)),
        ),
        cam: samples.map(x => Math.round(x.camY || 0)),
        camOk: samples.map(x => (x.camOk ? 1 : 0)),
        arm: samples.map(x => (x.s.armUp ? 1 : 0)),
      };
  return {
    result,
    reject: an.ok ? null : { code: an.code, params: an.params },
    log,
    cmPerPx,
    note: {
      ...an.numbers,
      winFps,
      trace,
      ok: an.ok,
      code: an.ok ? null : an.code,
      readMs: clip.readMs,
      readFrames: frames.length,
      rate: clip.rate,
      skipped: clip.skipped,
      procMs: clip.procMs,
      readAlign: clip.alignShare,
      tailMs: clip.tailMs,
      clipMs: clip.durationMs,
      fromMs: clip.window ? Math.round(clip.window.fromMs) : null,
      toMs: clip.window ? Math.round(clip.window.toMs) : null,
      seekMs: clip.seekMs,
      openMs,
      pictureShifted: pictureShifted,
      shakeSrc,
      tiltN: tilt.length,
      gyro: fit || (cal0 && shakeSrc === "tilt" ? { ...cal0, saved: true } : null),
      cmPerPx: Math.round(cmPerPx * 10000) / 10000,
      by: clip.by || null,
      gravity: gravity && an.ok ? { ...gravity, handCm: an.value } : null,
      tiltDeg: tiltDeg === null ? null : Math.round(tiltDeg * 10) / 10,
      size: size
        ? {
            distCm: Math.round(size.distCm),
            camHeightCm: Math.round(size.camHeightCm),
            offPct: size.offPct,
            n: size.n,
            sure: size.sure,
            fPx: Math.round(fPx),
          }
        : null,
    },
  };
}
