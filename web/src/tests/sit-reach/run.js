// Sit and reach, live: one recording from standing to the last picture.
import { median } from "../../shared/numeric.js";
import {
  HEELS_KEEP_MS,
  HEELS_LOOKS,
  KEEP_MS,
  LOOK_MS,
  believed,
  changedShare,
  guideWords,
  heelsApart,
  heelsOk,
  liveFloor,
  newGuide,
  postureOf,
  stepGuide,
} from "./guide.js";
import { shiftOf } from "./handAndHeels.js";
import { SHIFT_MOST, phoneMoved } from "./read.js";

/** @typedef {import("./guide.js").Joints} Joints */
/** @typedef {import("./guide.js").Heels} Heels */

let kept =
  /**
   * @type {{who: string, at: number, shot: HTMLCanvasElement, tilt: {pitchUp: number|null, roll: number},
   *   floor: import("./handAndHeels.js").Floor|null, up: {nose: number, ankles: number}|null}|null}
   */ (null);

/** The phone was moved, or the athlete has to stand again. */
export const forgetStanding = () => {
  kept = null;
};

/** Is there a standing picture of this athlete that can still be used? @param {string} who */
export const hasStanding = who => !!kept && kept.who === who && Date.now() - kept.at < KEEP_MS;

/**
 * One recording: looks at the camera, runs the guide and keeps the pictures.
 * @param {{who: string, video: HTMLVideoElement, source: (v: HTMLVideoElement) => CanvasImageSource, size: (v:
 *   HTMLVideoElement) => {w: number, h: number}, tilt: () => {pitchUp: number|null, roll: number}, audio:
 *   AudioContext|null, lang: string, heightCm: number, fPx: number}} o
 */
export function newReachRun(o) {
  const { w, h } = o.size(o.video);
  let old = kept && hasStanding(o.who) && kept.shot.width === w && kept.shot.height === h ? kept : null;
  if (old) {
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    const x = /** @type {CanvasRenderingContext2D} */ (c.getContext("2d"));
    x.drawImage(o.source(o.video), 0, 0, w, h);
    const pic = (/** @type {HTMLCanvasElement} */ q) => ({
      data: /** @type {CanvasRenderingContext2D} */ (q.getContext("2d")).getImageData(0, 0, w, h).data,
      w,
      h,
    });
    if (phoneMoved(shiftOf(pic(old.shot), pic(c), { x0: 0, y0: 0, x1: 0, y1: 0 }, SHIFT_MOST))) old = null;
  } // the phone was moved since: stand again now, not refused afterwards
  if (!old) kept = null;
  let g = newGuide(!!old);
  let last = /** @type {Uint8Array|null} */ (null);
  let lookedAt = -Infinity;
  let words = guideWords(o.lang, g.phase, null, null);
  const shots = {
    stand: old ? old.shot : /** @type {HTMLCanvasElement|null} */ (null),
    sit: /** @type {HTMLCanvasElement|null} */ (null),
    reach: /** @type {HTMLCanvasElement[]} */ ([]),
  };
  const log = /** @type {Array<[string, number]>} */ ([]);
  const hold = { from: NaN, to: NaN };
  let floor = old ? old.floor : null;
  let up = old ? old.up : null;
  let gaps = /** @type {number[]} */ ([]);
  let heels = /** @type {Heels|null} */ (null);
  let heelsAt = -Infinity;
  let tilt = old ? old.tilt : { pitchUp: /** @type {number|null} */ (null), roll: 0 };
  const draw = (/** @type {number} */ W, /** @type {number} */ H) => {
    const c = document.createElement("canvas");
    c.width = W;
    c.height = H;
    const x = /** @type {CanvasRenderingContext2D} */ (c.getContext("2d", { willReadFrequently: W < 400 }));
    x.drawImage(o.source(o.video), 0, 0, W, H);
    return { c, x };
  };
  const beep = (/** @type {number} */ hz) => {
    if (!o.audio) return;
    const s = o.audio.createOscillator();
    const v = o.audio.createGain();
    s.frequency.value = hz;
    v.gain.value = 0.5;
    s.connect(v).connect(o.audio.destination);
    s.start();
    s.stop(o.audio.currentTime + 0.25);
  };
  return {
    shots,
    log,
    hold,
    tilt: () => tilt,
    phase: () => g.phase,
    words: () => words,
    /** the heels, while sitting with the hands on the thighs */ heels: () => heels,
    /**
     * @param {Array<{x: number, y: number, visibility?: number}>|null} lm
     * @param {number} now the frame's time (ms)
     * @returns {boolean} done
     */
    look(lm, now) {
      if (g.phase === "done") return true;
      if (now - lookedAt < LOOK_MS) return false;
      lookedAt = now;
      const s = o.size(o.video);
      const W = 180;
      const H = Math.round((W * s.h) / s.w);
      const p = draw(W, H).x.getImageData(0, 0, W, H).data;
      const grey = new Uint8Array(W * H);
      for (let i = 0; i < grey.length; i++) grey[i] = (p[4 * i] + 2 * p[4 * i + 1] + p[4 * i + 2]) >> 2;
      const share = last ? changedShare(last, grey) : 1;
      const phase = g.phase;
      const posture = believed(postureOf(lm, s.w, s.h), phase, lm && lm.length ? lm[0].y * s.h : null, up);
      const gap = phase === "sit" && posture === "sit" && lm && floor ? heelsApart(lm, floor) : null;
      if (gap === null) {
        if (phase !== "sit" || posture === "up" || posture === "reach" || now - heelsAt > HEELS_KEEP_MS) {
          gaps = [];
          heels = null;
        }
      } else {
        heelsAt = now;
        gaps = [...gaps, gap].slice(-HEELS_LOOKS);
        const cm = median(gaps);
        const q = /** @type {Joints} */ (lm);
        heels = {
          a: { x: q[29].x, y: q[29].y },
          b: { x: q[30].x, y: q[30].y },
          cm,
          ok: heelsOk(cm, !!heels && heels.ok),
        };
      }
      const r = stepGuide(g, { now, share, posture, heels: heels || (floor ? "wait" : null) });
      last = grey;
      g = r.g;
      if (r.first && phase === "reach") {
        shots.reach = [];
        hold.from = now;
      }
      if (r.shot) {
        const c = draw(s.w, s.h).c;
        if (phase === "stand") {
          shots.stand = c;
          tilt = o.tilt();
          if (lm && postureOf(lm, s.w, s.h) === "up")
            up = { nose: lm[0].y * s.h, ankles: ((lm[27].y + lm[28].y) / 2) * s.h };
          if (lm) floor = liveFloor(lm, { heightCm: o.heightCm, fPx: o.fPx, tilt, w: s.w, h: s.h }) || floor;
          kept = { who: o.who, at: Date.now(), shot: c, tilt, floor, up };
        } else if (phase === "sit") shots.sit = c;
        else {
          if (!r.first) shots.reach.push(c);
          hold.to = now;
        }
      }
      if (r.changed) {
        log.push([phase, Math.round(now)]);
        beep(g.phase === "done" ? 1300 : 1000);
      }
      if (g.phase !== "sit") heels = null;
      words = guideWords(o.lang, g.phase, r.changed ? null : r.leftMs, r.hint);
      return g.phase === "done";
    },
  };
}
