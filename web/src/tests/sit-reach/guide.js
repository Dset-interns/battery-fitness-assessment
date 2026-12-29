// Sit and reach, live: what the athlete is asked to do, and which pictures are kept for the reading after the
// recording (reachRead.js). Stand, sit with the hands on the thighs, reach and hold. A step is done when the
// person has been still for 3 s in the right position. The score is not measured here; the distance between the
// heels is only an estimate for the assessor.
import { sitReachRules } from "../../protocol/sitReach.js";
import { median } from "../../shared/numeric.js";
import { floorFrom, onFloor } from "../../vision/ray.js";
import { shiftOf } from "./handAndHeels.js";
import { SHIFT_MOST, phoneMoved } from "./read.js";

/**
 * A point of the small grey picture changed by more than STEP of 255; more than STILL_SHARE of all points:
 * somebody moves. Own design; first phone recording, one person: 0 to 0.1 % while still.
 */
export const STEP = 18;
export const STILL_SHARE = 0.003;

/**
 * How often stillness is looked at; the time at least in a step before it can end; from when a step also ends
 * without the model seeing the position (it missed a still person in the field trial) (ms). Own design.
 */
export const LOOK_MS = 200;
export const STEP_MIN_MS = 1500;
export const UNSEEN_MS = 8000;

/** How long to keep still in every step (ms): counted 3, 2, 1. The handbook asks for 2 s of the reach. */
export const COUNT_MS = 3000;

/** A picture of the hold is kept this often (ms). */
export const SHOT_MS = 400;

/**
 * The standing picture is used again for the next attempts of the same athlete for this long (ms), so that they
 * can stay seated. Own design.
 */
export const KEEP_MS = 10 * 60 * 1000;

/**
 * The heels count as "about 30 cm apart" within this much (cm); once they do, a little more is let through, so
 * that the count does not stop and start. Until then the count does not start (user, 28 Dec 2026). A place not
 * seen for a moment (ms) stays. Own design.
 */
export const HEELS_ABOUT_CM = 5;
export const HEELS_STAY_CM = 7;
export const HEELS_KEEP_MS = 1500;

/**
 * The nose is at this share of the height. Only for the live estimate: with it the phone height is within 2.5
 * cm of the one read with the outline (6 recordings, one person, 28 Dec 2026).
 */
const NOSE_SHARE = 0.9;

/** So many looks are put together (LOOK_MS apart), so that the number does not jump. Own design. */
const HEELS_LOOKS = 5;

export const REACH_PHASES = Object.freeze(/** @type {const} */ (["stand", "sit", "reach"]));

/** @typedef {"stand"|"sit"|"reach"|"done"} Phase */
/** @typedef {"up"|"sit"|"reach"|null} Posture */
/** @typedef {Array<{x: number, y: number, visibility?: number}>} Joints */
/**
 * @typedef {{a: {x: number, y: number}, b: {x: number, y: number}, cm: number, ok: boolean}} Heels a, b: as
 *   shares of the picture
 */
/** @typedef {{phase: Phase, since: number|null, still: number|null, moved: boolean, shots: number}} Guide */

/** @param {ArrayLike<number>} a @param {ArrayLike<number>} b */
export function changedShare(a, b) {
  if (a.length !== b.length) return 1;
  let n = 0;
  for (let i = 0; i < a.length; i++) if (Math.abs(a[i] - b[i]) > STEP) n++;
  return n / Math.max(1, a.length);
}

/**
 * Facing the phone, as shares of the width of the shoulders (first front recording, 15 pictures of one person):
 * hip to ankles 2.8 standing, 1.3 at most sitting; reaching, the wrists come together (0.3 to 0.45; 0.9 or more
 * on the thighs) or the head comes down (nose to ankles 1.4 to 1.7; 2.6 or more upright). Own design.
 */
const UP_OVER = 2;
const WRISTS_UNDER = 0.7;
const HEAD_UNDER = 2.1;

/**
 * Standing, sitting, or sitting with the hands together in front; null: not seen.
 * @param {Array<{x: number, y: number, visibility?: number}>|null} lm
 * @param {number} W
 * @param {number} H
 * @returns {Posture}
 */
export function postureOf(lm, W, H) {
  // the ankles of somebody who sits are often marked as not seen
  if (!lm || !lm.length || [0, 11, 12].some(i => (lm[i].visibility ?? 0) < 0.4)) return null;
  const wide = Math.hypot((lm[11].x - lm[12].x) * W, (lm[11].y - lm[12].y) * H);
  const ankles = (lm[27].y + lm[28].y) / 2;
  if (!(wide > 0)) return null;
  if ((ankles - (lm[23].y + lm[24].y) / 2) * H > UP_OVER * wide) return "up";
  return Math.abs(lm[15].x - lm[16].x) * W < WRISTS_UNDER * wide || (ankles - lm[0].y) * H < HEAD_UNDER * wide
    ? "reach"
    : "sit";
}

/**
 * Whoever has the head lower than when standing, by over this share of nose to ankles, does not stand. First
 * phone attempt: 0.6 sitting, 0.9 reaching. Own design.
 */
const HEAD_DOWN = 0.25;

/**
 * Folded over the legs, the model can take a person for standing. The head tells.
 * @param {Posture} posture
 * @param {Phase} phase
 * @param {number|null} noseY px
 * @param {{nose: number, ankles: number}|null} up the standing picture (px)
 * @returns {Posture}
 */
export function believed(posture, phase, noseY, up) {
  return posture !== "up" ||
    phase === "stand" ||
    !up ||
    noseY === null ||
    noseY - up.nose <= HEAD_DOWN * (up.ankles - up.nose)
    ? posture
    : phase === "reach"
      ? "reach"
      : null;
}

/**
 * Before the recording: is the whole person in the picture, standing and facing the phone?
 * @param {Array<{x: number, y: number, visibility?: number}>|null} lm
 * @param {number} W
 * @param {number} H
 * @returns {"none"|"feet"|"stand"|"ok"}
 */
export function placeOf(lm, W, H) {
  if (!lm || !lm.length) return "none";
  if ([31, 32].some(i => lm[i].y > 0.99 || (lm[i].visibility ?? 0) < 0.4) || lm[0].y < 0.03) return "feet";
  return postureOf(lm, W, H) === "up" ? "ok" : "stand";
}

/**
 * The floor from the joints of the standing person.
 * @param {Joints} lm
 * @param {{heightCm: number, fPx: number, tilt: {pitchUp: number|null, roll: number}, w: number, h: number}} o
 */
export function liveFloor(lm, { heightCm, fPx, tilt, w, h }) {
  const toes = { x: ((lm[31].x + lm[32].x) / 2) * w, y: ((lm[31].y + lm[32].y) / 2) * h };
  return floorFrom({
    heightCm: heightCm * NOSE_SHARE,
    head: { x: lm[0].x * w, y: lm[0].y * h },
    toes,
    pitchUpDeg: tilt.pitchUp ?? 0,
    rollDeg: tilt.roll,
    fPx,
    w,
    h,
  });
}

/**
 * About how far the heels of the sitting person are apart, across the picture (cm); how far one is ahead of the
 * other the model does not see well. Hands on the thighs only: leaning forward it loses the feet. First stills:
 * 40.5 to 43.6 for about 40 to 43 read from the skin (4 sitting pictures, one person).
 * @param {Joints} lm
 * @param {import("./handAndHeels.js").Floor} f
 */
export function heelsApart(lm, f) {
  const a = onFloor({ x: lm[29].x * f.w, y: lm[29].y * f.h }, f);
  const b = onFloor({ x: lm[30].x * f.w, y: lm[30].y * f.h }, f);
  return a && b ? Math.abs(a.x - b.x) : null;
}

/** @param {number} cm @param {boolean} [were]  they were right a moment ago */
export const heelsOk = (cm, were = false) =>
  Math.abs(cm - sitReachRules().heelGapCm) <= (were ? HEELS_STAY_CM : HEELS_ABOUT_CM);

/**
 * The line between the heels, with its length.
 * @param {CanvasRenderingContext2D} ctx
 * @param {Heels} q
 * @param {number} W
 * @param {number} H
 */
export function drawHeels(ctx, q, W, H) {
  const a = { x: q.a.x * W, y: q.a.y * H };
  const b = { x: q.b.x * W, y: q.b.y * H };
  const size = Math.round(H * 0.026);
  const text = `${Math.round(q.cm)} cm`;
  const col = q.ok ? "#3BE08A" : "#fff";
  ctx.save();
  ctx.lineCap = "round";
  for (const [c, w] of /** @type {const} */ ([
    ["rgba(0,0,0,.55)", 9],
    [col, 5],
  ])) {
    ctx.strokeStyle = c;
    ctx.lineWidth = (w * H) / 1280;
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
  }
  for (const p of [a, b]) {
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.arc(p.x, p.y, (8 * H) / 1280, 0, 7);
    ctx.fill();
  }
  ctx.font = `700 ${size}px -apple-system, sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const w = ctx.measureText(text).width + size;
  const x = (a.x + b.x) / 2;
  const y = Math.max(a.y, b.y) + size * 1.6;
  ctx.fillStyle = "rgba(0,0,0,.7)";
  ctx.beginPath();
  ctx.roundRect(x - w / 2, y - size * 0.8, w, size * 1.6, size * 0.8);
  ctx.fill();
  ctx.fillStyle = col;
  ctx.fillText(text, x, y);
  ctx.restore();
}

/** @param {boolean} seated  the standing picture is there already @returns {Guide} */
export const newGuide = seated => ({
  phase: seated ? "sit" : "stand",
  since: null,
  still: null,
  moved: false,
  shots: 0,
});

/**
 * One look. `shot`: keep this picture; `first`: it is the first of a new hold, forget the earlier ones of this
 * step.
 * @param {Guide} g @param {{now: number, share: number, posture: Posture, heels?: {cm: number, ok:
 *   boolean}|"wait"|null}} s heels: "wait": not seen yet; null: cannot be known (no size) @returns {{g: Guide,
 *   shot: boolean, first: boolean, changed: boolean, leftMs: number|null, hint:
 *   "move"|"position"|"apart"|"together"|null}}
 */
export function stepGuide(g, { now, share, posture, heels = null }) {
  if (g.phase === "done") return { g, shot: false, first: false, changed: false, leftMs: null, hint: null };
  const hold = Math.max(COUNT_MS, sitReachRules().holdMs);
  const since = g.since ?? now;
  const at = now - since;
  const moving = share > STILL_SHARE;
  const moved = g.moved || moving;
  const want = g.phase === "stand" ? "up" : g.phase;
  const unseen =
    at >= UNSEEN_MS &&
    (g.phase === "stand" ? posture === null : g.phase === "reach" ? posture === null : posture !== "up");
  const fits = at >= STEP_MIN_MS && (posture === want || unseen) && (g.phase === "stand" || moved || at >= UNSEEN_MS);
  if (g.phase === "sit" && heels && (heels === "wait" ? at < UNSEEN_MS : !heels.ok))
    return {
      g: { ...g, since, still: null, moved, shots: 0 },
      shot: false,
      first: false,
      changed: false,
      leftMs: null,
      hint:
        heels === "wait"
          ? at < STEP_MIN_MS
            ? null
            : "position"
          : heels.cm < sitReachRules().heelGapCm
            ? "apart"
            : "together",
    };
  if (moving || !fits)
    return {
      g: { ...g, since, still: null, moved, shots: 0 },
      shot: false,
      first: false,
      changed: false,
      leftMs: null,
      hint: at < STEP_MIN_MS ? null : fits ? "move" : "position",
    };
  const still = g.still ?? now;
  const held = now - still;
  const shot = held >= g.shots * SHOT_MS;
  if (held >= hold) {
    const phase = /** @type {Phase} */ (g.phase === "stand" ? "sit" : g.phase === "sit" ? "reach" : "done");
    return {
      g: { phase, since: now, still: null, moved: false, shots: 0 },
      shot,
      first: false,
      changed: true,
      leftMs: 0,
      hint: null,
    };
  }
  return {
    g: { ...g, since, still, moved, shots: g.shots + (shot ? 1 : 0) },
    shot,
    first: g.shots === 0,
    changed: false,
    leftMs: hold - held,
    hint: null,
  };
}

/**
 * @param {string} lang
 * @param {Phase} phase
 * @param {number|null} leftMs
 * @param {"move"|"position"|"apart"|"together"|null} hint
 */
export function guideWords(lang, phase, leftMs, hint) {
  const L = (/** @type {string} */ en, /** @type {string} */ hi) => (lang === "hi" ? hi : en);
  const n = REACH_PHASES.indexOf(/** @type {any} */ (phase)) + 1;
  const [title, sub] =
    phase === "stand"
      ? [
          L("Stand facing the phone", "फ़ोन की ओर मुँह करके खड़े हों"),
          L("Where you will sit, head to feet in the picture", "जहाँ बैठेंगे वहीं, सिर से पैर तक तस्वीर में"),
        ]
      : phase === "sit"
        ? [
            L("Sit, hands on thighs", "बैठें, हाथ जाँघों पर"),
            L(
              "Feet towards the phone, legs straight, heels about 30 cm apart",
              "पैर फ़ोन की ओर, सीधे, एड़ियाँ लगभग 30 cm दूर",
            ),
          ]
        : phase === "reach"
          ? [
              L("Reach forward slowly", "धीरे आगे पहुँचें"),
              L("Both hands on the floor between the feet, then hold", "दोनों हाथ पैरों के बीच फ़र्श पर, फिर रुकें"),
            ]
          : [L("Done", "हो गया"), ""];
  return {
    step: n ? `${n}/${REACH_PHASES.length}` : "",
    title: leftMs !== null && phase !== "done" ? L("Hold still", "स्थिर रहें") : title,
    sub:
      hint === "move"
        ? L("Keep still", "हिलें नहीं")
        : hint === "apart"
          ? L("Heels farther apart, to about 30 cm", "एड़ियाँ और दूर करें, लगभग 30 cm")
          : hint === "together"
            ? L("Heels closer together, to about 30 cm", "एड़ियाँ पास लाएँ, लगभग 30 cm")
            : sub,
    timer: leftMs !== null && phase !== "done" ? String(Math.max(1, Math.ceil(leftMs / 1000))) : "",
    tone: hint === "move" ? "fix" : leftMs !== null || phase === "done" ? "go" : "wait",
  };
}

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
