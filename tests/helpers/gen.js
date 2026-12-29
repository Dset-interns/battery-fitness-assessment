// Synthetic data with a known true answer. No camera, no footage, no person: only numbers shaped like what the
// capture loop records.

/** @typedef {import("@src/shared/types.js").MotionFrame} MotionFrame */
/**
 * @typedef {ReadonlyArray<readonly [number, number, number]>} PosePoints  [landmark index, x, y] for the visible
 *   points
 */
/**
 * @typedef {{ cx: number|null, active: boolean }} AthleteAt  where the athlete is at one moment, and whether they
 *   are moving
 */
/** @typedef {(tSec: number) => AthleteAt} AthleteTrack */

// Small deterministic pseudo-random generator, so every run sees the same noise.
export function rng(seed = 7) {
  let s = seed;
  return () => (s = (s * 16807) % 2147483647) / 2147483647 - 0.5;
}

/**
 * Frames as the motion analysers read them: { t (ms), e (motion energy), n (changed cells), cx (0..1 or null), gm
 * (global motion) }.
 * `at(tSec)` returns { cx, active } for the athlete: active frames carry energy well above the noise floor.
 * @param {{ fps?: number, seconds: number, at: AthleteTrack, seed?: number }} o
 * @returns {MotionFrame[]}
 */
export function motionFrames({ fps = 30, seconds, at, seed = 3 }) {
  const r = rng(seed),
    out = /** @type {MotionFrame[]} */ ([]),
    dt = 1000 / fps,
    N = Math.round(seconds * fps);
  for (let i = 0; i < N; i++) {
    const tSec = (i * dt) / 1000,
      s = at(tSec);
    out.push({
      t: i * dt,
      e: s.active ? 0.012 + 0.002 * r() : 0.0001 + 0.00003 * r(),
      n: s.active ? 60 : s.cx == null ? 0 : 2,
      cx: s.cx,
      gm: 1 + 0.2 * r(),
    });
  }
  return out;
}

/**
 * A runner who stands still on the start line, then moves from startX to finishX in `T` seconds starting at t0.
 * @param {{ startX?: number, finishX?: number, t0?: number, T?: number }} o
 * @returns {AthleteTrack}
 */
export function sprintAt({ startX = 0.1, finishX = 0.9, t0 = 2, T = 5 }) {
  return tSec => {
    if (tSec < t0) return { cx: startX, active: false };
    const u = Math.min(1, (tSec - t0) / T);
    return { cx: startX + (finishX - startX) * u, active: tSec < t0 + T + 0.3 };
  };
}

/**
 * Four runs of the shuttle: out to the far line, back, out, back. p=0 start line, p=1 far line. `leg` is the time of
 * each run in seconds;
 * `legs` gives each run its own time. The athlete reverses at the line (a triangle wave), so the turns are at the
 * exact leg boundaries.
 * @param {{ startX?: number, finishX?: number, t0?: number, leg?: number, legs?: number[]|null }} o
 * @returns {AthleteTrack}
 */
export function shuttleAt({ startX = 0.1, finishX = 0.9, t0 = 2, leg = 2.7, legs = null }) {
  const L = legs || [leg, leg, leg, leg],
    ends = L.reduce((/** @type {number[]} */ a, v) => (a.push((a.at(-1) || 0) + v), a), []);
  return tSec => {
    if (tSec < t0) return { cx: startX, active: false };
    const u = tSec - t0;
    const run = ends.findIndex(e => u < e);
    if (run < 0) return { cx: startX, active: false };
    const f = (u - (run ? ends[run - 1] : 0)) / L[run],
      p = run % 2 === 0 ? f : 1 - f;
    return { cx: startX + (finishX - startX) * p, active: true };
  };
}

/**
 * One fixed phone watching a line at X=0.5. The athlete is only in view for ~4 s around each pass of the line.
 * @param {{ X?: number, t0?: number, lapSeconds?: number }} o
 * @returns {AthleteTrack}
 */
export function lapsAt({ X = 0.5, t0 = 2, lapSeconds = 90 }) {
  return tSec => {
    const dep = tSec - t0;
    if (dep < 0) return { cx: 0.42, active: false };
    if (dep < 1.5) return { cx: 0.42 + 0.16 * (dep / 1.5), active: true }; // departure: crosses the line within 8 s, dropped
    const k = Math.round(dep / lapSeconds),
      d = dep - k * lapSeconds; // k-th pass of the line
    if (k >= 1 && Math.abs(d) <= 2) return { cx: X + 0.15 * (d / 2), active: true };
    return { cx: null, active: false };
  };
}

/**
 * Sit-up frames as the live loop records them (the result of evalSitUps plus a time). One rep every `period` s:
 * flat on the back, curl up, back down. A correct rep: the elbow leaves the floor with the torso (`elbowY` from
 * `floorY` up to 250 px above it),
 * comes forward of the shoulder (`elbowFwd` -0.2 to 0.6 of the torso length), the wrist stays at `wrist` (share of
 * the torso length from the ear),
 * the heel is `heelButtockPx` from the rear of the body (the buttocks, read from the body outline) on a leg of
 * `legPx`. `wrist: null`, `floorY: null`, `heelButtockPx: null` (outline not found) and `heelSeen: false` give frames
 * where that landmark is not seen.
 * @param {{ fps?: number, seconds?: number, period?: number, torsoLo?: number, torsoHi?: number, hipTop?: number,
 * knee?: number, wrist?: number|null,
 *   elbowKneeTop?: number, noise?: number, seed?: number, startAt?: number, wOf?: ((tSec: number) => number)|null,
 * floorY?: number|null,
 *   heelButtockPx?: number|null, heelSeen?: boolean, legPx?: number }} o
 */
export function situpFrames({
  fps = 30,
  seconds = 50,
  period = 2.0,
  torsoLo = 8,
  torsoHi = 62,
  hipTop = 70,
  knee = 80,
  wrist = 0.4,
  elbowKneeTop = 0.4,
  noise = 0,
  seed = 11,
  startAt = 0,
  wOf = null,
  floorY = 600,
  heelButtockPx = 120,
  heelSeen = true,
  legPx = 400,
}) {
  const r = rng(seed),
    out = [],
    dt = 1000 / fps,
    N = Math.round(seconds * fps);
  for (let i = 0; i < N; i++) {
    const tMs = i * dt,
      tSec = tMs / 1000;
    const ph = tSec < startAt ? 0 : ((tSec - startAt) % period) / period,
      w = wOf ? wOf(tSec) : 0.5 - 0.5 * Math.cos(2 * Math.PI * ph); // 0 flat .. 1 curled
    out.push({
      postureOk: true,
      t: tMs,
      torsoDeg: torsoLo + (torsoHi - torsoLo) * w + noise * r(),
      hipDeg: 130 - (130 - hipTop) * w + noise * r(),
      kneeDeg: knee,
      kneeBentOk: knee <= 100,
      kneeApexRiseRatio: 0.3,
      isSupineFlat: w < 0.05,
      isCurledUp: w > 0.95,
      elbowKnee: 0.9 - (0.9 - elbowKneeTop) * w,
      elbowY: 600 - 250 * w,
      torsoPx: 300,
      wristEar: wrist,
      floorY,
      elbowFwd: -0.2 + 0.8 * w,
      heelSeen,
      heelButtockPx: heelSeen ? heelButtockPx : null,
      legPx,
      shX: 100,
      shY: 500,
      hipX: 260,
      hipY: 520,
      knX: 320,
      knY: 420,
      anX: 380,
      anY: 540,
    });
  }
  return out;
}

/**
 * 33 pose landmarks (normalised); only the listed [index, x, y] points are visible. y grows downward.
 * @param {PosePoints} points
 * @returns {import("@src/shared/types.js").Landmark[]}
 */
export function pose(points) {
  const lm = Array.from({ length: 33 }, () => ({ x: 0.5, y: 0.5, visibility: 0.05 }));
  for (const [i, x, y] of points) lm[i] = { x, y, visibility: 0.95 };
  return lm;
}
// Left-side chain: 11 shoulder, 13 elbow, 15 wrist, 7 ear, 23 hip, 25 knee, 27 ankle.
/** @type {PosePoints} */
export const LYING_FLAT = [
  [11, 0.22, 0.66],
  [23, 0.4, 0.66],
  [25, 0.52, 0.54],
  [27, 0.6, 0.66],
  [13, 0.3, 0.68],
  [15, 0.26, 0.62],
  [7, 0.15, 0.64],
];
/** @type {PosePoints} */
export const CURLED_UP = [
  [11, 0.34, 0.5],
  [23, 0.4, 0.62],
  [25, 0.52, 0.52],
  [27, 0.6, 0.66],
  [13, 0.44, 0.52],
  [15, 0.38, 0.44],
  [7, 0.3, 0.46],
];
/** @type {PosePoints} */
export const STANDING = [
  [11, 0.5, 0.28],
  [23, 0.5, 0.52],
  [25, 0.5, 0.7],
  [27, 0.5, 0.88],
  [13, 0.5, 0.38],
  [15, 0.5, 0.46],
  [7, 0.5, 0.22],
];
/** @type {PosePoints} */
export const SITTING_LEGS_OUT = [
  [11, 0.3, 0.4],
  [23, 0.32, 0.62],
  [25, 0.55, 0.62],
  [27, 0.78, 0.62],
  [13, 0.36, 0.5],
  [15, 0.4, 0.44],
  [7, 0.28, 0.34],
];
/** @type {PosePoints} */
export const LYING_LEGS_STRAIGHT = [
  [11, 0.22, 0.66],
  [23, 0.42, 0.66],
  [25, 0.62, 0.66],
  [27, 0.82, 0.66],
  [13, 0.3, 0.68],
  [15, 0.26, 0.62],
  [7, 0.15, 0.64],
];
/** @type {PosePoints} */
export const LYING_PICTURE_ROTATED = [
  [11, 0.66, 0.2],
  [23, 0.66, 0.4],
  [25, 0.5, 0.52],
  [27, 0.66, 0.6],
  [13, 0.66, 0.3],
  [15, 0.66, 0.26],
  [7, 0.66, 0.14],
];

/**
 * Vertical jump frames as the live loop records them (the result of evalJump plus a time). The athlete stands, raises
 * the arm, dips, jumps
 * straight up (flight `flightSec`, body rise from g t^2 / 8) and lands, then stands again. Scale: `cmPerPx`.
 * `armUpSec` is how long the arm
 * is raised before take-off (the dip, 0.35 s, comes on top of it). `driftCm` moves the hips sideways at landing.
 * `reachExtraCm` is extra
 * reach of the arm over the body's own rise. Image y grows downward.
 * `heelRaiseCm` is how far the heels are above the toes while the athlete stands (before take-off); in flight they
 * are 12 cm up, as in a real jump.
 * `ankleLiftsWithHeels: true` lifts the ankle (footY) with the heels while the athlete holds the reach and lowers it
 * to the floor during the dip, as a real tip-toe does (the ankle rises about as much as the heel); a number sets the
 * ankle lift in cm instead.
 * `heelsSeen: false` leaves the heel reading out (null), `elbowSeen: false` marks the raised arm's elbow as not
 * visible.
 * @param {{ fps?: number, cmPerPx?: number, standSec?: number, armUpSec?: number, dipSec?: number, flightSec?:
 * number, dipCm?: number,
 *   driftCm?: number, shoulderRatio?: number, reachExtraCm?: number, afterSec?: number, heelRaiseCm?: number,
 * ankleLiftsWithHeels?: boolean|number, heelsSeen?: boolean, elbowSeen?: boolean }} o
 */
export function jumpFrames({
  fps = 30,
  cmPerPx = 0.25,
  standSec = 3.5,
  armUpSec = 3.0,
  dipSec = 0.35,
  flightSec = 0.5,
  dipCm = 8,
  driftCm = 0,
  shoulderRatio = 0.3,
  reachExtraCm = 0,
  afterSec = 2.5,
  heelRaiseCm = 1,
  ankleLiftsWithHeels = false,
  heelsSeen = true,
  elbowSeen = true,
}) {
  const out = [],
    dt = 1000 / fps,
    FLOOR = 1000,
    HIP = 700,
    SH = 450,
    TIP = 150,
    SIZE = 550;
  const riseCm = ((9.81 * flightSec * flightSec) / 8) * 100,
    risePx = riseCm / cmPerPx;
  const tTake = standSec + dipSec,
    tLand = tTake + flightSec,
    total = tLand + afterSec,
    N = Math.round(total * fps);
  for (let i = 0; i < N; i++) {
    const t = (i * dt) / 1000;
    let lift = 0,
      dip = 0,
      armUp = t >= standSec - armUpSec && t < tLand + 0.3,
      drift = t >= tLand ? driftCm / cmPerPx : 0;
    if (t >= standSec && t < tTake) dip = (dipCm / cmPerPx) * Math.sin((Math.PI * (t - standSec)) / dipSec);
    if (t >= tTake && t < tLand) {
      const u = (t - tTake) / flightSec;
      lift = risePx * 4 * u * (1 - u);
    }
    const reach =
      t >= tTake && t < tLand ? (reachExtraCm / cmPerPx) * Math.sin((Math.PI * (t - tTake)) / flightSec) : 0;
    out.push({
      postureOk: true,
      t: i * dt,
      footY:
        FLOOR -
        lift -
        (ankleLiftsWithHeels && t < tTake
          ? ((ankleLiftsWithHeels === true ? heelRaiseCm : ankleLiftsWithHeels) / cmPerPx) *
            (1 - Math.min(1, Math.max(0, (t - standSec) / dipSec)))
          : 0),
      hipY: HIP - lift + dip,
      hipX: 300 + drift,
      shY: SH - lift + 0.8 * dip,
      shToFootPx: SIZE,
      tipY: armUp ? TIP - lift - reach + 0.8 * dip * 0 : null,
      armUp,
      shoulderRatio,
      kneeDeg: 170,
      ankX: 300 + drift,
      heelRaisePx: heelsSeen ? (t >= tTake && t < tLand ? 12 : heelRaiseCm) / cmPerPx : null,
      elbowSeen,
    });
  }
  return out;
}

/**
 * Puts a torso position (`tx`, 0..1 across the frame) on the frames the live loop would have run the pose on: those
 * between `from` and
 * `to` (ms), every `every`-th frame (the pose is slower than the camera). `torsoAt(tSec)` is the true torso x.
 * `jitter` adds a small
 * deterministic error. The input frames are not changed.
 * @param {MotionFrame[]} frames
 * @param {{ torsoAt: (tSec: number) => number, from: number, to: number, every?: number, jitter?: number, seed?:
 * number }} o
 * @returns {MotionFrame[]}
 */
export function withPose(frames, { torsoAt, from, to, every = 1, jitter = 0, seed = 5 }) {
  const r = rng(seed);
  let k = 0;
  return frames.map(f => {
    if (f.t < from || f.t > to) return f;
    const use = k++ % every === 0;
    return use ? { ...f, tx: torsoAt(f.t / 1000) + jitter * r() } : f;
  });
}

/**
 * The true torso x of a straight run: it keeps going past finishX, as a runner does (it is not clamped at the line).
 * @param {{ startX?: number, finishX?: number, t0?: number, T?: number }} o
 * @returns {(tSec: number) => number}
 */
export const linearTorso =
  ({ startX = 0.1, finishX = 0.9, t0 = 2, T = 5 }) =>
  tSec =>
    startX + (finishX - startX) * Math.max(0, (tSec - t0) / T);

/**
 * Like sprintAt, but the runner carries on past the finish line for `overrun` of the frame width before stopping;
 * `lead` shifts the motion centre ahead of the torso.
 * @param {{ startX?: number, finishX?: number, t0?: number, T?: number, overrun?: number, lead?: number }} o
 * @returns {AthleteTrack}
 */
export function overrunAt({ startX = 0.1, finishX = 0.9, t0 = 2, T = 5, overrun = 0.06, lead = 0 }) {
  const torso = linearTorso({ startX, finishX, t0, T }),
    dir = Math.sign(finishX - startX),
    stop = finishX + dir * overrun;
  return tSec => {
    if (tSec < t0) return { cx: startX, active: false };
    const x = torso(tSec),
      over = (x - stop) * dir >= 0;
    return { cx: (over ? stop : x) + lead, active: !over };
  };
}
