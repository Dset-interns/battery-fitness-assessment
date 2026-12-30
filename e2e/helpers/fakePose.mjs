// Test-side pose injection. The app has no test hook: it loads the MediaPipe runtime with
// `import(vendor/mediapipe/vision_bundle.mjs)` and asks
// `PoseLandmarker.detectForVideo(video, ts)` for the pose of each video frame. Here the browser request for that file
// is answered by a tiny FAKE
// module (FAKE_VISION_BUNDLE) whose detector returns `window.__e2ePose(video, ts)`, and the test installs that
// function with an init script
// (installFakePose). Everything lives under e2e/. Nothing is a picture of a person: the "athlete" is a handful of
// numbers (33 landmarks).
//
// The body models below are small synthetic figures (side-view lying/curling figure for sit-ups; standing,
// arm-raising, jumping figure for the
// vertical jump) whose pose is a function of SCRIPT TIME `s` (seconds since an anchor the test sets; see anchors).
// `s` is derived from the `ts`
// the page passes to detectForVideo, which is the page's own frame clock (the same clock the sit-up counter and the
// jump scorer run on), so
// the scripted moment does not depend on how fast the frames are processed and the test never sleeps.
//
// The model functions are plain function declarations with no outside references: installFakePose sends their source
// text to the page, and
// Node imports them for the sanity script. Keep them self-contained.

import { steadyFrameRate } from "./camera.mjs";
import { typicalFocalPx } from "../../web/src/vision/groundPlane.js";

/**
 * The fake vision bundle: the two names the page uses, and nothing else.
 * `forVisionTasks` is called with the wasm folder (never fetched here), `createFromOptions` with the model bytes and
 * the options.
 */
export const FAKE_VISION_BUNDLE = `
export const FilesetResolver = { forVisionTasks: async () => ({ fake: true }) };
export class PoseLandmarker {
  constructor(options) { this.options = options; this.closed = false; }
  static async createFromOptions(fileset, options) { return new PoseLandmarker(options); }
  detectForVideo(video, ts) { return window.__e2ePose(video, ts, !!this.options.outputSegmentationMasks); }
  detect(picture) { return window.__e2ePose(picture, null, !!this.options.outputSegmentationMasks); }
  setOptions(o) { Object.assign(this.options, o); return Promise.resolve(); }
  close() { this.closed = true; }
}
`;

/** One landmark as the model returns it. @typedef {{x: number, y: number, z: number, visibility: number}} Lm */
/** @typedef {{x: number, y: number}} Pt */

// ------------------------------------------------------------------------------------------------------------------------------------
// Shared helpers (page side)
// ------------------------------------------------------------------------------------------------------------------------------------

/**
 * A repeatable value in -1..1 from three integers (frame number, landmark, axis): a hash, no random generator, so a
 * run is reproducible.
 * @param {number} a @param {number} b @param {number} c
 */
function e2eNoise(a, b, c) {
  let h = (a * 374761393 + b * 668265263 + c * 2147483647) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h = h ^ (h >>> 16);
  return ((h >>> 0) % 20001) / 10000 - 1;
}

/**
 * Pixel points (by landmark index) to the 33 normalised landmarks the model returns. Missing indices are copied from
 * `fallback`.
 * @param {Record<number, Pt>} px  landmark index -> pixel position (y grows downward)
 * @param {Record<number, number>} vis  landmark index -> visibility (default `visDefault`)
 * @param {number} visDefault
 * @param {number} W @param {number} H frame size in pixels
 * @param {number} jitterPx  size of the repeatable jitter in pixels (0 = none)
 * @param {number} frameNo  frame counter, for the jitter
 * @returns {Lm[]}
 */
function e2eFinish(px, vis, visDefault, W, H, jitterPx, frameNo) {
  /** @type {Lm[]} */
  const out = [];
  for (let i = 0; i < 33; i++) {
    const p = px[i] || px[0];
    const jx = jitterPx ? jitterPx * e2eNoise(frameNo, i, 1) : 0,
      jy = jitterPx ? jitterPx * e2eNoise(frameNo, i, 2) : 0;
    out.push({ x: (p.x + jx) / W, y: (p.y + jy) / H, z: 0, visibility: vis[i] === undefined ? visDefault : vis[i] });
  }
  return out;
}

// ------------------------------------------------------------------------------------------------------------------------------------
// Sit-ups: a side-view figure lying on the floor, head to the left, knees bent, feet to the right. The torso angle
// `theta` (degrees above the
// floor) is the driven variable; the hip, knee and ankle are fixed on the floor, the shoulder swings on a rod of the
// torso length, the elbow
// points from the shoulder toward the knee more and more as the torso rises, the clasped wrist stays at the ear
// unless the hands come off.
// ------------------------------------------------------------------------------------------------------------------------------------

/**
 * @typedef {object} SitUpRep
 * @property {number} start   script seconds when this rep starts to rise
 * @property {number} dur     seconds from the start of the rise to flat again
 * @property {number} curl    peak torso angle of this rep, degrees above the floor (85: the elbow is at the knee)
 * @property {boolean} handsOff  the hands leave the neck for this rep (a foul under rule 2a)
 */
/**
 * @typedef {object} SitUpScenario
 * @property {"situps"} kind
 * @property {"go"} anchor      script time 0 is the moment the page speaks "go"
 * @property {number} flatDeg   torso angle when lying flat
 * @property {number} kneeDeg   knee angle (hip-knee-ankle) of the setup
 * @property {SitUpRep[]} reps
 * @property {number} jitterPx
 */

/**
 * Torso angle and hands-off amount at script time s.
 * @param {SitUpScenario} p @param {number} s
 * @returns {{theta: number, hands: number}}
 */
function e2eSitUpState(p, s) {
  let theta = p.flatDeg,
    hands = 0;
  for (const r of p.reps) {
    const u = (s - r.start) / r.dur;
    if (u >= 0 && u <= 1) theta = p.flatDeg + ((r.curl - p.flatDeg) * (1 - Math.cos(2 * Math.PI * u))) / 2;
    if (r.handsOff) {
      // the hands leave the neck from just before the rise to just after the return, with short ramps
      const a = Math.min(1, Math.max(0, (s - (r.start - 0.45)) / 0.15)),
        b = Math.min(1, Math.max(0, (r.start + r.dur + 0.15 - s) / 0.15));
      hands = Math.max(hands, Math.min(a, b));
    }
  }
  return { theta, hands };
}

/**
 * The 33 landmarks of the lying figure.
 * @param {SitUpScenario} p @param {number} s script time in seconds @param {number} W @param {number} H frame size
 * @param {number} frameNo
 * @returns {Lm[]}
 */
function e2eSitUpLandmarks(p, s, W, H, frameNo) {
  const { theta, hands } = e2eSitUpState(p, s);
  const th = (theta * Math.PI) / 180;
  const floorY = 0.8 * H,
    hipX = 0.5 * W;
  const torso = 190,
    femur = 190,
    tibia = 180,
    upperArm = 110;
  const hip = { x: hipX, y: floorY - 28 };
  // the ankle is placed on the floor so that the knee angle comes out as asked (law of cosines), the knee is the
  // upper intersection
  const dHipAnkle = Math.sqrt(
    femur * femur + tibia * tibia - 2 * femur * tibia * Math.cos((p.kneeDeg * Math.PI) / 180),
  );
  const ankle = { x: hipX + Math.sqrt(dHipAnkle * dHipAnkle - 18 * 18), y: floorY - 10 };
  const dx = ankle.x - hip.x,
    dy = ankle.y - hip.y,
    d = Math.hypot(dx, dy);
  const a = (femur * femur - tibia * tibia + d * d) / (2 * d),
    h = Math.sqrt(Math.max(0, femur * femur - a * a));
  const knee = { x: hip.x + (a * dx) / d + (h * dy) / d, y: hip.y + (a * dy) / d - (h * dx) / d }; // the intersection that lies above the hip-ankle line
  const sh = { x: hip.x - torso * Math.cos(th), y: hip.y - torso * Math.sin(th) };
  // the head sits on the torso line beyond the shoulder; the clasped hands stay at the ear
  const up = { x: -Math.cos(th), y: -Math.sin(th) };
  const ear = { x: sh.x + 70 * up.x, y: sh.y + 70 * up.y - 6 };
  const toKnee = {
    x: (knee.x - sh.x) / Math.hypot(knee.x - sh.x, knee.y - sh.y),
    y: (knee.y - sh.y) / Math.hypot(knee.x - sh.x, knee.y - sh.y),
  };
  // elbow direction: along the floor toward the feet when flat, toward the knee at the top of the curl
  const k = Math.min(1, Math.max(0, (theta - p.flatDeg) / (66 - p.flatDeg)));
  const ex = 1 + (toKnee.x - 1) * k,
    ey = toKnee.y * k,
    en = Math.hypot(ex, ey);
  // The elbows lie on the floor when the figure is flat (rule 2c reads the elbow against the heel line) and leave it
  // as soon as the curl starts (rule 2b: no push-off);
  // at the top of the curl the elbow is where the rod puts it.
  const ke = Math.min(1, 2 * k);
  const rod = { x: sh.x + (upperArm * ex) / en, y: sh.y + (upperArm * ey) / en };
  const elbow = { x: rod.x, y: (1 - ke) * (floorY - 12) + ke * rod.y };
  const wrist = {
    x: ear.x + (1 - hands) * 14 + hands * (sh.x + 330 * toKnee.x - ear.x),
    y: ear.y + (1 - hands) * 12 + hands * (sh.y + 330 * toKnee.y - ear.y),
  };
  /** @type {Record<number, Pt>} */
  const px = {
    0: { x: ear.x - 14, y: ear.y + 8 },
    1: { x: ear.x - 12, y: ear.y + 2 },
    2: { x: ear.x - 14, y: ear.y + 2 },
    3: { x: ear.x - 16, y: ear.y + 2 },
    4: { x: ear.x - 8, y: ear.y + 2 },
    5: { x: ear.x - 6, y: ear.y + 2 },
    6: { x: ear.x - 4, y: ear.y + 2 },
    7: ear,
    8: { x: ear.x + 6, y: ear.y },
    9: { x: ear.x - 12, y: ear.y + 14 },
    10: { x: ear.x - 8, y: ear.y + 14 },
    11: sh,
    12: { x: sh.x + 6, y: sh.y + 3 },
    13: elbow,
    14: { x: elbow.x + 6, y: elbow.y + 3 },
    15: wrist,
    16: { x: wrist.x + 6, y: wrist.y + 3 },
    17: { x: wrist.x + 4, y: wrist.y - 3 },
    18: { x: wrist.x + 8, y: wrist.y },
    19: { x: wrist.x + 8, y: wrist.y + 3 },
    20: { x: wrist.x + 12, y: wrist.y + 3 },
    21: { x: wrist.x + 2, y: wrist.y + 4 },
    22: { x: wrist.x + 6, y: wrist.y + 5 },
    23: hip,
    24: { x: hip.x + 5, y: hip.y + 1 },
    25: knee,
    26: { x: knee.x + 6, y: knee.y },
    27: ankle,
    28: { x: ankle.x + 5, y: ankle.y },
    29: { x: ankle.x - 12, y: ankle.y + 10 },
    30: { x: ankle.x - 7, y: ankle.y + 10 },
    31: { x: ankle.x + 30, y: ankle.y + 8 },
    32: { x: ankle.x + 35, y: ankle.y + 8 },
  };
  // the camera sees the figure's left side: that side is clearly visible, the far side much less (sideChain picks the
  // better seen side)
  /** @type {Record<number, number>} */
  const vis = {};
  for (let i = 0; i < 33; i++)
    vis[i] = i === 0 || i === 7 || (i >= 9 && i % 2 === 1) || [1, 2, 3].includes(i) ? 0.97 : 0.3;
  vis[8] = 0.3;
  vis[4] = 0.3;
  vis[5] = 0.3;
  vis[6] = 0.3;
  vis[10] = 0.3;
  return e2eFinish(px, vis, 0.97, W, H, p.jitterPx, frameNo);
}

// ------------------------------------------------------------------------------------------------------------------------------------
// Vertical jump: a standing figure, seen from the side (or from the front), of stature S cm with the textbook
// proportions the page assumes
// (shoulder-to-ankle = 0.78 of the stature), drawn at `pxPerCm` pixels per centimetre. The right arm swings up to the
// vertical and stays up;
// the body then dips (hips down, ankles fixed, knees by two-link IK), leaves the floor on a true parabola (g = 981
// cm/s^2) of the asked rise,
// lands, absorbs and stands. The rise is the whole body's: ankles, hips, shoulders and the raised fingertip all rise
// by the same amount.
// ------------------------------------------------------------------------------------------------------------------------------------

/**
 * @typedef {object} JumpScenario
 * @property {"jump"} kind
 * @property {"start"} anchor     script time 0 is the press of Start
 * @property {number} statureCm   the athlete's height (also what the app has as the Height result)
 * @property {number} pxPerCm     picture scale at the middle of the body: with the lens it gives the distance
 * @property {number} fPx         the lens (px): a level camera, the horizon in the middle row
 * @property {boolean} sideOn     true: shoulders one behind the other; false: seen squarely from the front
 * @property {number} armAt       script seconds when the arm starts up
 * @property {number} armDur      seconds the arm takes to reach the vertical
 * @property {number} dipAt       countermovement starts
 * @property {number} dipDur      seconds down to the bottom
 * @property {number} dipDepthCm  hip drop at the bottom
 * @property {number} upDur       seconds from the bottom to take-off
 * @property {number} riseCm      the true rise of the body in the air (take-off height to apex)
 * @property {number} absorbDepthCm  hip drop when landing
 * @property {number} absorbDur   seconds of the landing dip
 * @property {number} jitterPx
 * @property {number} gCmS2       gravity used for the flight, 981
 * @property {number} takeAt      derived: take-off time
 * @property {number} landAt      derived: landing time
 * @property {number} v0          derived: take-off speed, cm/s
 */

/**
 * Fills in the derived times of a jump scenario.
 * @param {Omit<JumpScenario, "takeAt"|"landAt"|"v0"|"gCmS2"|"kind"|"anchor"|"fPx"> & {fPx?: number}} o
 * @returns {JumpScenario}
 */
export function jumpScenario(o) {
  const gCmS2 = 981,
    v0 = Math.sqrt(2 * gCmS2 * o.riseCm),
    takeAt = o.dipAt + o.dipDur + o.upDur;
  return {
    kind: "jump",
    anchor: "start",
    fPx: typicalFocalPx(1280, 720),
    ...o,
    gCmS2,
    v0,
    takeAt,
    landAt: takeAt + (2 * v0) / gCmS2,
  };
}

/**
 * Whole-body state at script time s: arm angle, how far the hips are down, how far the whole body is up.
 * @param {JumpScenario} p @param {number} s
 * @returns {{arm: number, drop: number, lift: number}}
 */
function e2eJumpState(p, s) {
  const ease = (/** @type {number} */ u) => (1 - Math.cos(Math.PI * Math.min(1, Math.max(0, u)))) / 2;
  const arm = ease((s - p.armAt) / p.armDur);
  let drop = 0,
    lift = 0;
  if (s >= p.dipAt && s < p.dipAt + p.dipDur) drop = p.dipDepthCm * ease((s - p.dipAt) / p.dipDur);
  else if (s >= p.dipAt + p.dipDur && s < p.takeAt)
    drop = p.dipDepthCm * (1 - ease((s - p.dipAt - p.dipDur) / p.upDur));
  else if (s >= p.landAt && s < p.landAt + p.absorbDur)
    drop = p.absorbDepthCm * Math.sin((Math.PI * (s - p.landAt)) / p.absorbDur);
  if (s >= p.takeAt && s < p.landAt) {
    const x = s - p.takeAt;
    lift = p.v0 * x - 0.5 * p.gCmS2 * x * x;
  }
  return { arm, drop, lift };
}

/**
 * The 33 landmarks of the standing, jumping figure.
 * @param {JumpScenario} p @param {number} s script time in seconds @param {number} W @param {number} H frame size
 * @param {number} frameNo
 * @returns {Lm[]}
 */
function e2eJumpLandmarks(p, s, W, H, frameNo) {
  const { arm, drop, lift } = e2eJumpState(p, s);
  const S = p.statureCm,
    k = p.pxPerCm,
    x0 = 0.5 * W,
    floorY = 0.94 * H,
    far = p.fPx / k,
    camY = (floorY - H / 2) / k;
  const ankleY = 6.6,
    hipY = 0.53 * S,
    shY = ankleY + 0.78 * S,
    headY = 0.935 * S;
  const shHalf = p.sideOn ? 3.5 : 19.5,
    hipHalf = p.sideOn ? 2.5 : 9,
    ankHalf = p.sideOn ? 2 : 11;
  const femur = 41.9;
  /**
   * A place in the room (cm: x right, y up, near: how much nearer to the phone than the middle of the body) in pixels.
   * @param {number} x @param {number} y @param {number} [near] @returns {Pt}
   */
  const P = (x, y, near = 0) => ({
    x: x0 + (x * p.fPx) / (far - near),
    y: H / 2 + ((camY - y) * p.fPx) / (far - near),
  });
  // Side-on the left side is the near one; the raised right hand is on the far side. Shares of the height as people stand
  // (src/tests/shared/standingSize.js).
  const foot = p.sideOn ? 0.049 * S : 0,
    hand = p.sideOn ? -0.08 * S : 0;
  /**
   * two-link leg: the knee lies forward of the line from the hip to the ankle.
   * @param {number} hx
   * @param {number} hy
   * @param {number} ax
   * @param {number} ay
   * @returns {{x: number, y: number}}
   */
  const knee = (hx, hy, ax, ay) => {
    const dx = ax - hx,
      dy = ay - hy,
      d = Math.hypot(dx, dy),
      a = d / 2,
      h = Math.sqrt(Math.max(0, femur * femur - a * a));
    const nx = dy / d,
      ny = -dx / d; // a normal of the hip-ankle line
    const sgn = nx >= 0 ? 1 : -1;
    return { x: hx + dx / 2 + sgn * h * nx, y: hy + dy / 2 + sgn * h * ny };
  };
  const hy = hipY - drop + lift,
    sy = shY - 0.85 * drop + lift,
    ay = ankleY + lift;
  const kL = knee(-hipHalf, hy, -ankHalf, ay),
    kR = knee(hipHalf, hy, ankHalf, ay);
  const psi = ((-90 + 180 * arm) * Math.PI) / 180,
    cx = Math.cos(psi),
    cy = Math.sin(psi);
  const shR = { x: shHalf, y: sy },
    elR = { x: shR.x + 31.6 * cx, y: shR.y + 31.6 * cy },
    wrR = { x: elR.x + 24.8 * cx, y: elR.y + 24.8 * cy },
    ixR = { x: wrR.x + 17 * cx, y: wrR.y + 17 * cy };
  const shL = { x: -shHalf, y: sy },
    elL = { x: shL.x, y: shL.y - 31.6 },
    wrL = { x: shL.x, y: elL.y - 24.8 },
    ixL = { x: shL.x, y: wrL.y - 17 };
  const hd = headY - 0.85 * drop + lift;
  /** @type {Record<number, Pt>} */
  const px = {
    0: P(2, hd - 2),
    1: P(1.5, hd),
    2: P(2, hd),
    3: P(2.5, hd),
    4: P(-1, hd),
    5: P(-1.5, hd),
    6: P(-2, hd),
    7: P(-3, hd - 1),
    8: P(3, hd - 1),
    9: P(1, hd - 6),
    10: P(-1, hd - 6),
    11: P(shL.x, shL.y),
    12: P(shR.x, shR.y),
    13: P(elL.x, elL.y),
    14: P(elR.x, elR.y, hand),
    15: P(wrL.x, wrL.y),
    16: P(wrR.x, wrR.y, hand),
    17: P(wrL.x - 1, wrL.y - 5),
    18: P(wrR.x - 1, wrR.y + 5 * cy, hand),
    19: P(ixL.x, ixL.y),
    20: P(ixR.x, ixR.y, hand),
    21: P(wrL.x + 1, wrL.y - 4),
    22: P(wrR.x + 1, wrR.y + 4 * cy, hand),
    23: P(-hipHalf, hy),
    24: P(hipHalf, hy),
    25: P(kL.x, kL.y),
    26: P(kR.x, kR.y),
    27: P(-ankHalf, ay, foot),
    28: P(ankHalf, ay, -foot),
    29: P(-ankHalf - 5, ay - 3.6, foot),
    30: P(ankHalf - 5, ay - 3.6, -foot),
    31: P(-ankHalf + 10, ay - 5.1, foot),
    32: P(ankHalf + 10, ay - 5.1, -foot),
  };
  const lm = e2eFinish(px, {}, 0.95, W, H, p.jitterPx, frameNo);
  // the outline: from the top of the head to where the edge of the near foot stands on the floor
  const top = P(0, S + hd - headY).y,
    sole = P(0, lift, p.sideOn ? 0.076 * S : 0).y;
  return Object.assign(lm, { outline: { x0: P(-24, 0).x / W, x1: P(24, 0).x / W, y0: top / H, y1: sole / H } });
}

// ------------------------------------------------------------------------------------------------------------------------------------
// The page-side entry point and the live-count reader
// ------------------------------------------------------------------------------------------------------------------------------------

/**
 * Notes on every canvas which moment of the recording it shows and which part of the picture. The app reads a recording
 * again from decoded frames (VideoFrame), turned upright and cut out around the athlete, and gives the model only that
 * canvas; so the scripted figure has to know both.
 */
function e2eWatchCanvases() {
  const w = /** @type {any} */ (window),
    proto = CanvasRenderingContext2D.prototype,
    draw = proto.drawImage;
  /** canvas -> its moment (ms of the clip, null: live) and part @type {WeakMap<object, any>} */
  const shows = new WeakMap();
  w.e2eShows = (/** @type {any} */ src) => {
    if (typeof VideoFrame !== "undefined" && src instanceof VideoFrame)
      return { clipMs: src.timestamp / 1000, W: src.displayWidth, H: src.displayHeight, x: 0, y: 0, k: 1 };
    if (src instanceof HTMLVideoElement) {
      const clip = String(src.src || "").startsWith("blob:");
      return { clipMs: clip ? src.currentTime * 1000 : null, W: src.videoWidth, H: src.videoHeight, x: 0, y: 0, k: 1 };
    }
    return shows.get(src) || null;
  };
  proto.drawImage = function (/** @type {any[]} */ ...a) {
    const from = w.e2eShows(a[0]);
    if (from) {
      const m = this.getTransform(),
        whole = a.length <= 5; // a part given by nine numbers is a picture for the assessor, not for the model
      // drawn at one size (nothing to undo but a shift), else stretched over the whole canvas
      const natural = a.length === 3,
        k = natural ? m.a : 1;
      const at = natural ? { x: -(m.a * a[1] + m.e) / k, y: -(m.d * a[2] + m.f) / k } : { x: 0, y: 0 };
      if (whole)
        shows.set(this.canvas, { ...from, x: from.x + at.x / from.k, y: from.y + at.y / from.k, k: from.k * k });
    }
    return /** @type {any} */ (draw).apply(this, a);
  };
}

/**
 * Installed as window.__e2ePose. The scenario and the anchors are on window.__e2e (the test sets them).
 * @param {HTMLVideoElement|HTMLCanvasElement} picture @param {number|null} ts the timestamp the page passed to
 *   detectForVideo (page clock, ms), null for a single picture @param {boolean} outline wanted too
 */
function e2ePoseEntry(picture, ts, outline) {
  const w = /** @type {any} */ (window),
    e2e = w.__e2e,
    sc = e2e.scenario,
    v = w.e2eShows(picture);
  e2e.calls++;
  if (!v || !v.W) return { landmarks: [], segmentationMasks: [] };
  const anchor = e2e.marks[sc.anchor];
  // read again after the recording: the time in the clip, counted from the start of the recorder
  const at = v.clipMs === null ? ts : e2e.marks.rec + v.clipMs;
  const s = anchor === undefined ? -1 : (at - anchor) / 1000;
  const W = v.W,
    H = v.H;
  const lm = (sc.kind === "situps" ? w.e2eSitUpLandmarks : w.e2eJumpLandmarks)(sc, s, W, H, e2e.calls);
  e2e.lastS = s;
  // from the whole picture to the part this canvas shows
  const isVideo = picture instanceof HTMLVideoElement,
    partW = isVideo || v.k === 1 ? W : picture.width / v.k,
    partH = isVideo || v.k === 1 ? H : picture.height / v.k;
  const X = (/** @type {number} */ x) => (x * W - v.x) / partW,
    Y = (/** @type {number} */ y) => (y * H - v.y) / partH;
  const landmarks = [lm.map((/** @type {any} */ p) => ({ ...p, x: X(p.x), y: Y(p.y) }))];
  if (!outline) return { landmarks, segmentationMasks: [] };
  const mw = 256,
    mh = Math.round((256 * partH) / partW);
  const getAsFloat32Array = () => {
    const x = /** @type {any} */ (new OffscreenCanvas(mw, mh).getContext("2d", { willReadFrequently: true }));
    x.setTransform(mw / partW, 0, 0, mh / partH, (-v.x * mw) / partW, (-v.y * mh) / partH);
    w.e2ePaintBody(x, lm, W, H, "#fff");
    const { data } = x.getImageData(0, 0, mw, mh);
    return Float32Array.from({ length: mw * mh }, (_, i) => data[4 * i + 3] / 255);
  };
  return { landmarks, segmentationMasks: [{ width: mw, height: mh, getAsFloat32Array, close() {} }] };
}

/**
 * Paints the figure: for the camera picture, and in one colour for its outline.
 * @param {CanvasRenderingContext2D} x @param {any} lm the 33 points; with `outline`, a plain box from head to sole
 * @param {number} W @param {number} H @param {string} [flat] one colour for everything
 */
function e2ePaintBody(x, lm, W, H, flat) {
  if (lm.outline) {
    const o = lm.outline;
    x.fillStyle = flat || "#20b040";
    x.fillRect(o.x0 * W, o.y0 * H, (o.x1 - o.x0) * W, (o.y1 - o.y0) * H);
    return;
  }
  const line = (
    /** @type {number} */ a,
    /** @type {number} */ b,
    /** @type {number} */ wide,
    /** @type {string} */ c,
  ) => {
    Object.assign(x, { strokeStyle: flat || c, lineWidth: wide, lineCap: "round" });
    x.beginPath();
    x.moveTo(lm[a].x * W, lm[a].y * H);
    x.lineTo(lm[b].x * W, lm[b].y * H);
    x.stroke();
  };
  line(23, 25, 44, "#1420be");
  line(25, 27, 32, "#1420be");
  line(29, 31, 14, "#eb3c32");
  line(11, 23, 54, "#20b040");
  line(11, 13, 22, "#d0a080");
  line(13, 15, 18, "#d0a080");
  x.fillStyle = flat || "#d0a080";
  x.beginPath();
  x.arc(lm[7].x * W, lm[7].y * H, 30, 0, 7);
  x.fill();
}

/**
 * In place of the camera: a room of patches, for sit-ups with the scripted figure moving in it, on a phone that stands upright (a
 * test PC has no tilt sensor). The app compares the pictures of a set with each other, so a still picture will not do.
 */
function e2eDrawnCamera() {
  const w = /** @type {any} */ (window),
    W = 1280,
    H = 720;
  setInterval(
    () => window.dispatchEvent(new DeviceOrientationEvent("deviceorientation", { alpha: 0, beta: 90, gamma: 0 })),
    100,
  );
  navigator.mediaDevices.getUserMedia = async () => {
    const cv = document.createElement("canvas");
    cv.width = W;
    cv.height = H;
    const x = /** @type {CanvasRenderingContext2D} */ (cv.getContext("2d"));
    const draw = () => {
      const { scenario: sc, marks } = w.__e2e;
      x.fillStyle = "#8a8f96";
      x.fillRect(0, 0, W, H);
      for (let i = 0; i < 420; i++) {
        x.fillStyle = ["#4a4f57", "#6b7078", "#9aa0a8"][i % 3];
        x.fillRect(((i * 197) % 1270) - 10, ((i * 331) % 710) - 10, 10 + ((i * 7) % 26), 8 + ((i * 11) % 22));
      }
      if (sc.kind !== "situps") return; // the jump follows the room behind the athlete: a painted box would hide it
      const s = marks.go === undefined ? -1 : (performance.now() - marks.go) / 1000;
      w.e2ePaintBody(x, w.e2eSitUpLandmarks(sc, s, W, H, 0), W, H);
    };
    draw();
    setInterval(draw, 33);
    return cv.captureStream(30);
  };
}

/**
 * Reads the live REPS number from the text beside the canvas: the page keeps it in a polite live region (id
 * liveRepCount, role status),
 * "REPS 5 · FOULS 1" in the page's language (KI-008 is fixed: it used to be read back by matching the glyphs painted
 * on the canvas).
 * Returns null while the region is not on the page or has no count yet.
 * @param {string} _label  unused: the first number in the text is the count in either language
 * @param {number} _hint  unused
 * @returns {number|null}
 */
function e2eReadLiveReps(_label, _hint) {
  const el = document.getElementById("liveRepCount");
  const m = el && el.textContent ? el.textContent.match(/\d+/) : null;
  return m ? Number(m[0]) : null;
}

// ------------------------------------------------------------------------------------------------------------------------------------
// Test-side API
// ------------------------------------------------------------------------------------------------------------------------------------

/** @typedef {import("@playwright/test").Page} Page */

/** The names of the page-side functions, in the order they are sent. */
const PAGE_FUNCTIONS = [
  e2eNoise,
  e2eFinish,
  e2eSitUpState,
  e2eSitUpLandmarks,
  e2eJumpState,
  e2eJumpLandmarks,
  e2eWatchCanvases,
  e2ePoseEntry,
  e2ePaintBody,
  e2eDrawnCamera,
  e2eReadLiveReps,
];

/**
 * Makes the page run on the scripted skeleton: answers the request for the pose runtime with the fake module, and
 * sends the body models and
 * the scenario to the page before any page script runs. Also stubs the sound (AudioContext, speechSynthesis) so a
 * test machine makes no noise
 * and the "go" cue is the anchor of the sit-up script, and starts a sampler that records every distinct live REPS
 * reading.
 * Call BEFORE page.goto. The test must run with serviceWorkers blocked (a service worker would answer the request
 * before page.route sees it).
 * @param {Page} page
 * @param {SitUpScenario|JumpScenario} scenario
 * @param {{repsLabel?: string, drawnCamera?: boolean}} [o]  repsLabel: the page's word for REPS in the language under
 *   test; drawnCamera: the camera shows the figure too (else Chrome's own test picture)
 */
export async function installFakePose(page, scenario, o = {}) {
  if (o.drawnCamera) await steadyFrameRate(page);
  await page.route("**/vendor/mediapipe/vision_bundle.mjs", route =>
    route.fulfill({ status: 200, contentType: "text/javascript", body: FAKE_VISION_BUNDLE }),
  );
  const source = PAGE_FUNCTIONS.map(f => `window.${f.name} = ${f.toString()};`).join("\n");
  await page.addInitScript(
    ({ src, sc, label, drawn }) => {
      new Function(src)();
      const w = /** @type {any} */ (window);
      w.__e2e = { scenario: sc, marks: {}, calls: 0, lastS: null, cues: [], reps: [] };
      w.e2eWatchCanvases();
      w.__e2ePose = w.e2ePoseEntry;
      if (drawn) w.e2eDrawnCamera();
      const recStart = MediaRecorder.prototype.start;
      MediaRecorder.prototype.start = function (/** @type {number|undefined} */ slice) {
        w.__e2e.marks.rec = performance.now();
        return recStart.call(this, slice);
      };
      // sound stand-ins: record the cue; the word "Go" (or its Hindi form) is the anchor of the sit-up script
      w.AudioContext = class {
        constructor() {
          this.currentTime = 0;
          this.state = "running";
          this.destination = {};
        }
        resume() {}
        createGain() {
          return { gain: { value: 0 }, connect: (/** @type {any} */ to) => to }; // as the real one: it gives back what it is connected to
        }
        createOscillator() {
          return { frequency: { value: 0 }, connect: (/** @type {any} */ to) => to, start() {}, stop() {} };
        }
      };
      w.SpeechSynthesisUtterance = class {
        constructor(/** @type {string} */ text) {
          this.text = text;
        }
      };
      Object.defineProperty(window, "speechSynthesis", {
        value: {
          speak: /** @param {{text: string}} u */ u => {
            w.__e2e.cues.push({ at: performance.now(), text: u.text });
            if (u.text === "Go" || u.text === "शुरू") w.__e2e.marks.go = performance.now();
          },
        },
      });
      // the live-count sampler: every distinct REPS reading, in order, with the script time it was first seen
      setInterval(() => {
        const reg = document.getElementById("liveRepCount");
        if (reg && !w.__e2e.region) w.__e2e.region = `${reg.getAttribute("role")}|${reg.getAttribute("aria-live")}`;
        const r = w.__e2e.reps;
        const n = w.e2eReadLiveReps(label, r.length ? r[r.length - 1].n : 0);
        if (n !== null && (r.length === 0 || r[r.length - 1].n !== n)) r.push({ n, s: w.__e2e.lastS });
      }, 100);
    },
    { src: source, sc: scenario, label: o.repsLabel ?? "REPS", drawn: !!o.drawnCamera },
  );
}

/**
 * Sets the "start" anchor (script time 0 of the jump) and presses the round record button of the full-screen camera
 * in the same task, so they cannot drift apart.
 * @param {Page} page
 */
export async function pressStartAnchored(page) {
  await page.evaluate(() => {
    const w = /** @type {any} */ (window);
    w.__e2e.marks.start = performance.now();
    /** @type {HTMLElement} */ (document.getElementById("jrGo")).click();
  });
}

/**
 * What the sampler saw and when the cues were spoken.
 * @param {Page} page
 * @returns {Promise<{calls: number, cues: {at: number, text: string}[], reps: {n: number, s: number|null}[], marks:
 * Record<string, number>, region: string|null}>}
 */
export async function readInjectionLog(page) {
  return page.evaluate(() => {
    const e = /** @type {any} */ (window).__e2e;
    return { calls: e.calls, cues: e.cues, reps: e.reps, marks: e.marks, region: e.region ?? null };
  });
}

// ------------------------------------------------------------------------------------------------------------------------------------
// Scenario builders (Node side)
// ------------------------------------------------------------------------------------------------------------------------------------

/**
 * A run of sit-ups. Rep i rises at `lead + i*period` (script seconds after "go").
 * @param {{reps: number, fouls?: number[], lead?: number, period?: number, dur?: number, kneeDeg?: number, jitterPx?:
 * number}} o
 *   fouls: 1-based numbers of the reps done with the hands off the neck
 * @returns {SitUpScenario}
 */
export function sitUpScenario(o) {
  const lead = o.lead ?? 1.5,
    period = o.period ?? 2.4,
    dur = o.dur ?? 2.0;
  /** @type {SitUpRep[]} */
  const reps = [];
  for (let i = 0; i < o.reps; i++)
    reps.push({ start: lead + i * period, dur, curl: 85, handsOff: (o.fouls ?? []).includes(i + 1) });
  return { kind: "situps", anchor: "go", flatDeg: 8, kneeDeg: o.kneeDeg ?? 75, reps, jitterPx: o.jitterPx ?? 0 };
}

export { e2eSitUpLandmarks, e2eJumpLandmarks, e2eSitUpState, e2eJumpState };
