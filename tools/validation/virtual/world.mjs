// @ts-nocheck: a simulator script, run by hand (node tools/validation/virtual/run.mjs)
// Virtual athletes for the ten tests: a pinhole camera, a stick body in centimetres, a repeatable random source and
// the case runner.
// Everything is synthetic (numbers only, no picture of a person). The app's own scoring code is called, never copied,
// never changed.
import { applyMeter } from "../../../web/src/scoring/confidenceMeter.js";
import { loadLegacy, tEn, moduleGlobals } from "../../../tests/helpers/legacy.js";
import { ACCURACY_TARGETS } from "../targets.js";

export const NOW = 1_800_000_000_000;
const globals = {
  ...(await moduleGlobals()),
  ...(await import("../../../web/src/vision/frameMotion.js")),
  ...(await import("../../../web/src/scoring/bands.js")),
};
/** The page's functions, with a session in which `heightCm` was measured by the camera (null: no Height result). */
const state = {
  lang: "en",
  athletes: [],
  results: {},
  calib: {},
  session: { startedAt: NOW - 3_600_000 },
  boxZeroCm: 23,
};
// Compiled once: the page is large. Only `state` changes between athletes (the runs are one after the other).
const compiled = loadLegacy({
  ...globals,
  t: tEn,
  BUILD_ID: "virtual",
  Date: { now: () => NOW },
  state,
  logOnce() {},
  logEvent() {},
  mid: (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }),
});
export function page(heightCm = null) {
  state.results =
    heightCm === null
      ? {}
      : {
          "1:height": {
            valid: true,
            value: heightCm,
            unit: "cm",
            confidence: "GREEN",
            reasons: [],
            method: { code: "METHOD_HEIGHT_A4" },
            video: { decl: { at: NOW - 60_000 } },
          },
        };
  return compiled;
}
export const ATH = { id: 1, age: 16, gender: "M", raw: { age: 16, gender: "M" } };

/** Repeatable random numbers. */
export function rng(seed) {
  let a = (seed * 2654435761) >>> 0;
  const u = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    u,
    range: (lo, hi) => lo + (hi - lo) * u(),
    gauss: s => s * Math.sqrt(-2 * Math.log(1 - u() + 1e-12)) * Math.cos(2 * Math.PI * u()),
  };
}

const D2R = Math.PI / 180;
/**
 * A pinhole camera at (x, h, 0) looking along +Z. Points are {x right, y up, z away}, cm. `fScale`: how far this
 * phone's lens is from the typical one the app assumes.
 */
export function camera({ W = 720, H = 1280, x = 0, h = 100, pitch = 0, roll = 0, yaw = 0, fScale = 1 }) {
  const f = (fScale * Math.max(W, H)) / (34.61 / 25.4),
    cp = Math.cos(pitch * D2R),
    sp = Math.sin(pitch * D2R),
    cy = Math.cos(yaw * D2R),
    sy = Math.sin(yaw * D2R),
    cr = Math.cos(roll * D2R),
    sr = Math.sin(roll * D2R);
  const project = p => {
    const X = p.x - x,
      Y = p.y - h,
      Z = p.z,
      x1 = X * cy - Z * sy,
      z1 = X * sy + Z * cy,
      y2 = Y * cp - z1 * sp,
      z2 = Y * sp + z1 * cp;
    const u = (f * x1) / z2,
      v = (-f * y2) / z2;
    return { x: W / 2 + u * cr - v * sr, y: H / 2 + u * sr + v * cr };
  };
  return { W, H, f, h, pitch, roll, yaw, project };
}
/**
 * 3D joints (by landmark index) to the 33 landmarks the pose model returns, with jitter (px at this picture size)
 * and visibility.
 */
export function landmarks(cam, joints, { jitter = 0, r = null, vis = {}, visDefault = 0.95 } = {}) {
  const out = [];
  for (let i = 0; i < 33; i++) {
    const j = joints[i] || joints[0],
      p = cam.project(j);
    out.push({
      x: (p.x + (jitter ? r.gauss(jitter) : 0)) / cam.W,
      y: (p.y + (jitter ? r.gauss(jitter) : 0)) / cam.H,
      z: (j.z - joints[0].z) / 100,
      visibility: vis[i] ?? visDefault,
    });
  }
  return out;
}

/**
 * A standing body. `facing`: "camera" (front view) or +1 / -1 (side-on, facing right / left). `lift`: whole body up;
 * `drop`: hips down (knees bend).
 * `arm`: degrees of the right arm, -90 hanging, +90 straight up. Joint heights as shares of the stature follow the
 * same table the app's comments quote (Winter 2009).
 */
export function standing(
  S,
  {
    x = 0,
    z = 0,
    facing = "camera",
    lift = 0,
    drop = 0,
    arm = -90,
    heel = 0,
    footGapX = 0,
    footX = null,
    headUp = 0,
    bothArms = false,
    split = 0,
  } = {},
) {
  const side = facing !== "camera",
    d = side ? facing : 0,
    w = (half, s) => (side ? { x: 0, z: -s * half } : { x: s * half, z: 0 });
  const J = {},
    put = (i, dx, y, dz) => {
      J[i] = { x: x + dx, y: y + lift, z: z + dz };
    };
  const hipY = 0.53 * S + heel - drop,
    shY = 0.818 * S + heel - 0.9 * drop,
    ankY = 0.039 * S + heel,
    eyeY = 0.936 * S + heel - 0.9 * drop + headUp,
    fx = footX === null ? 0 : footX - x;
  const leg = 0.246 * S;
  for (const s of [-1, 1]) {
    const L = s < 0,
      h = w(0.055 * S, s),
      sh = w(0.11 * S, s),
      a = w(0.05 * S, s),
      sp = (split * s) / 2 + (s < 0 ? -footGapX / 2 : footGapX / 2);
    const ax = a.x + fx + sp,
      hx = h.x;
    put(L ? 23 : 24, hx, hipY, h.z);
    put(L ? 11 : 12, sh.x, shY, sh.z);
    put(L ? 27 : 28, ax, ankY, a.z);
    const dx = ax - hx,
      dy = ankY - hipY,
      dd = Math.hypot(dx, dy),
      q = Math.sqrt(Math.max(0, leg * leg - (dd * dd) / 4)),
      fwd = side ? d : 0.0001;
    put(L ? 25 : 26, hx + dx / 2 + fwd * q, hipY + dy / 2, h.z - (side ? 0 : q));
    put(L ? 29 : 30, ax - d * 0.03 * S, 0.018 * S * 0 + heel, a.z + (side ? 0 : 0.03 * S)); // heel point on the floor when flat
    put(L ? 31 : 32, ax + d * 0.115 * S, 0, a.z - (side ? 0 : 0.115 * S));
    const th = (L && !bothArms ? -90 : arm) * D2R,
      ex = side ? d : s,
      cx = Math.cos(th),
      cyy = Math.sin(th);
    put(L ? 13 : 14, sh.x + ex * cx * 0.186 * S, shY + cyy * 0.186 * S, sh.z);
    put(L ? 15 : 16, sh.x + ex * cx * 0.332 * S, shY + cyy * 0.332 * S, sh.z);
    put(L ? 19 : 20, sh.x + ex * cx * 0.42 * S, shY + cyy * 0.42 * S, sh.z);
    put(L ? 17 : 18, sh.x + ex * cx * 0.4 * S, shY + cyy * 0.4 * S - 1, sh.z);
    put(L ? 21 : 22, sh.x + ex * cx * 0.37 * S, shY + cyy * 0.37 * S + 1, sh.z);
    const e = side ? { x: d * 0.05 * S, z: -s * 0.018 * S } : { x: s * 0.018 * S, z: -0.05 * S };
    for (const i of L ? [1, 2, 3] : [4, 5, 6]) put(i, e.x, eyeY, e.z);
    put(L ? 7 : 8, side ? 0 : s * 0.045 * S, eyeY - 0.004 * S, side ? -s * 0.045 * S : 0);
    put(L ? 9 : 10, e.x, eyeY - 0.03 * S, e.z);
  }
  put(0, side ? d * 0.06 * S : 0, eyeY - 0.018 * S, side ? 0 : -0.06 * S);
  J.top = { x, y: S + heel - 0.9 * drop + headUp + lift, z };
  return J;
}

// ---- cases ----
export const rows = [];
/**
 * One situation, run `n` times on different virtual athletes. `run(r, k)` returns {truth, res} (res: the app's result).
 * expect: "value" (must be scored, right to the project's own target), "reject" (a foul or no attempt: must not be
 * scored), "notgreen" (scored or refused, never green when it is wrong).
 */
const [part, parts] = (process.env.PART || "0/1").split("/").map(Number);
let caseNo = 0; // PART=1/4: only every fourth case, so a file can be run in parts at the same time
export function test(key, group, name, expect, run, n = 40, note = "") {
  const no = caseNo++;
  if (no % parts !== part) return;
  const tol = ACCURACY_TARGETS[key].tolerance ?? 0,
    runs = []; // sit-ups: a count is right or wrong
  for (let k = 0; k < n; k++) {
    const { truth = null, res: raw, extra } = run(rng(1000 * (k + 1) + name.length * 7 + key.length), k);
    const res = applyMeter(raw, key); // as the page does when a recording ends
    const code = res && res.reasons ? res.reasons.map(q => q.code) : [];
    if (key === "sit_ups" && res && res.audit)
      for (const q of new Set(
        res.audit.flatMap(a => (a.params && a.params.fouls) || (a.code === "REP_INCOMPLETE" ? [a.code] : [])),
      ))
        code.push(q);
    runs.push({
      truth,
      value: res && res.valid ? res.value : null,
      score: res && res.meter ? res.meter.score : null,
      conf: res ? (res.valid ? res.confidence : "REJECT") : "NONE",
      kind: res && res.rejectKind,
      code,
      extra,
    });
  }
  const scored = runs.filter(q => q.value !== null),
    err = scored.filter(q => q.truth !== null).map(q => q.value - q.truth),
    abs = err.map(Math.abs).sort((a, b) => a - b);
  const count = f => runs.filter(f).length,
    codes = {};
  for (const q of runs) for (const c of q.code) codes[c] = (codes[c] || 0) + 1;
  const mean = err.length ? err.reduce((a, b) => a + b, 0) / err.length : null;
  const pts = runs.map(q => q.score).filter(v => v !== null && v !== undefined);
  rows.push({
    no,
    points: pts.length ? Math.round(pts.reduce((a, b) => a + b, 0) / pts.length) : null,
    key,
    group,
    name,
    expect,
    n,
    note,
    tol,
    green: count(q => q.conf === "GREEN"),
    amber: count(q => q.conf === "AMBER"),
    reject: count(q => q.conf === "REJECT" || q.conf === "NONE"),
    greenWrong: count(
      q => q.conf === "GREEN" && (expect === "reject" || (q.truth !== null && Math.abs(q.value - q.truth) > tol)),
    ),
    wrong: count(q => q.value !== null && q.truth !== null && Math.abs(q.value - q.truth) > tol),
    mean,
    worst: abs.length ? abs[abs.length - 1] : null,
    p95: abs.length ? abs[Math.min(abs.length - 1, Math.floor(0.95 * abs.length))] : null,
    codes: Object.entries(codes)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5),
  });
}
export function print(key) {
  for (const r of rows.filter(q => q.key === key)) {
    const f = v => (v === null ? "-" : v.toFixed(1));
    console.log(
      `${r.expect.padEnd(8)} ${r.name.slice(0, 74).padEnd(74)} n${r.n} G${r.green} A${r.amber} R${r.reject} | mean ${f(r.mean)} worst ${f(r.worst)} off ${r.wrong} GREENWRONG ${r.greenWrong} | ${r.codes.map(c => c.join(":")).join(" ")}`,
    );
  }
}

/** A person mask made of thick lines (capsules): [{a, b, r}] in cm, drawn at `w` x `h`. */
export function mask(cam, capsules, w = Math.round(cam.W / 4), h = Math.round(cam.H / 4)) {
  const data = new Float32Array(w * h),
    k = w / cam.W;
  for (const c of capsules) {
    const A = cam.project(c.a),
      B = cam.project(c.b),
      one = cam.project({ x: c.a.x, y: c.a.y + 1, z: c.a.z }),
      r = Math.max(0.6, c.r * Math.hypot(one.x - A.x, one.y - A.y) * k),
      ax = A.x * k,
      ay = A.y * k,
      dx = B.x * k - ax,
      dy = B.y * k - ay,
      L = dx * dx + dy * dy || 1e-9;
    for (
      let y = Math.max(0, Math.floor(Math.min(ay, ay + dy) - r));
      y <= Math.min(h - 1, Math.ceil(Math.max(ay, ay + dy) + r));
      y++
    )
      for (
        let x = Math.max(0, Math.floor(Math.min(ax, ax + dx) - r));
        x <= Math.min(w - 1, Math.ceil(Math.max(ax, ax + dx) + r));
        x++
      ) {
        const u = Math.max(0, Math.min(1, ((x + 0.5 - ax) * dx + (y + 0.5 - ay) * dy) / L)),
          ex = x + 0.5 - ax - u * dx,
          ey = y + 0.5 - ay - u * dy;
        if (ex * ex + ey * ey <= r * r) data[y * w + x] = 1;
      }
  }
  return { data, w, h, thr: 0.5 };
}
export const ease = u => (1 - Math.cos(Math.PI * Math.min(1, Math.max(0, u)))) / 2;
