// @ts-nocheck: a simulator script, run by hand (node tools/validation/virtual/run.mjs)
import { test, page, ATH, camera, landmarks, mask, ease } from "./world.mjs";
const K = "sit_and_reach",
  T = { key: K, number: 3, attempts: 3, unit: "cm", mode: "AI" };
// Seated side-on, legs along +x, heels on the heel line (x = legs). The index point of the pose model is a knuckle:
// the middle fingertip is `tipPast` cm further on.
function run(r, o = {}) {
  const S = r.range(140, 185),
    D = o.D ?? r.range(210, 250),
    fps = o.fps ?? 15,
    score = o.score ?? r.range(12, 40),
    leg = 0.53 * S,
    tipPast = o.tipPast ?? 9;
  const cam = camera({
      W: 1280,
      H: 720,
      h: o.h ?? r.range(25, 45),
      x: leg * 0.55,
      pitch: o.pitch ?? 0,
      yaw: o.yaw ?? 0,
    }),
    cz = D,
    sheetZ = D + (o.tapeZ ?? 0);
  const p0 = cam.project({ x: 20, y: 0, z: sheetZ }),
    p1 = cam.project({ x: 70, y: 0, z: sheetZ }),
    px = Math.hypot(p1.x - p0.x, p1.y - p0.y) * (1 + (o.scaleErr ?? r.gauss(0.004)));
  const calib = o.noScale ? null : { cmPerPx: 50 / px, method: "tape", refCm: 50 },
    L = page(o.noHeight ? null : S),
    frames = [];
  const hold = o.hold ?? 3,
    ramp = 3.5,
    tipAt = s => {
      // the fingertip against the heel line (cm)
      const far = score - 23;
      if (o.bounce) {
        if (s < ramp) return -45 + (far + 45) * ease(s / ramp);
        const u = s - ramp;
        return u < 3 ? far - 6 * Math.abs(Math.sin((u * Math.PI) / 0.7)) : far;
      }
      if (o.lunge) return s < 2.5 ? -45 + 20 * ease(s / 2) : s < 2.7 ? -25 + ((far + 25) * (s - 2.5)) / 0.2 : far;
      if (s < 1 + ramp) return -45 + (far + 45) * ease((s - 1) / ramp);
      if (s < 1 + ramp + hold) return far + (o.creep ? o.creep * (s - 1 - ramp) : 0.2 * Math.sin(5 * s));
      return far - 45 * ease((s - 1 - ramp - hold) / 1.5);
    };
  let best = -99;
  for (let i = 0; i < 9.5 * fps; i++) {
    const s = i / fps,
      tip = tipAt(s),
      hx = leg + tip,
      bend = typeof o.knee === "function" ? o.knee(s, tip) : (o.knee ?? 0),
      J = {},
      rise = bend ? Math.min(40, 0.25 * S * Math.sin((bend * Math.PI) / 360)) : 0;
    const lean = Math.min(1, Math.max(0, (hx - 0.18 * S) / (0.5 * S))),
      shx = 0.04 * S + 0.21 * S * lean * 1.1,
      shy = 10 + 0.288 * S * Math.sqrt(Math.max(0.12, 1 - (shx / (0.288 * S)) ** 2));
    for (const q of [-1, 1]) {
      const n = q < 0,
        half = n ? -1 : 1,
        z = cz + half * 15,
        put = (l, rr, x, y, zz = cz + half * 8) => {
          J[n ? l : rr] = { x, y, z: zz };
        },
        bk = o.farKneeOnly && n ? 0 : rise;
      put(23, 24, 0, 10);
      put(25, 26, 0.246 * S, 9 + bk, cz + half * 11);
      put(27, 28, leg - 5, 8, z);
      put(29, 30, leg, 3, z);
      put(31, 32, leg - 2 + (o.toesDown ? 16 : 1), o.toesDown ? 8 : 20, z);
      const off = n ? 0 : (o.oneHand ?? 0),
        tx = hx - off,
        hy = o.handHigh ?? 5;
      put(11, 12, shx, shy, cz + half * 17);
      put(19, 20, tx - tipPast, hy, cz + half * 3);
      put(15, 16, tx - tipPast - 8, hy + 1.5, cz + half * 4);
      put(17, 18, tx - tipPast - 1, hy - 0.5, cz + half * 6);
      put(21, 22, tx - tipPast - 4, hy - 0.5, cz + half * 1);
      put(13, 14, (shx + tx - 17) / 2, (shy + hy) / 2 - 2, cz + half * 14);
      for (const [a, b] of [
        [7, 8],
        [1, 4],
        [2, 5],
        [3, 6],
        [9, 10],
      ])
        put(a, b, shx + 10, shy + 14, cz + half * 6);
    }
    J[0] = { x: shx + 16, y: shy + 12, z: cz };
    const far = o.farHidden ? 0.2 : 0.85,
      vis = {};
    for (let k = 1; k < 33; k++) vis[k] = k % 2 === 0 && k > 10 ? far : 0.95;
    if (o.handsHidden) for (const k of [15, 16, 19, 20]) vis[k] = 0.1;
    const lm = landmarks(cam, J, { jitter: o.jitter ?? 1.2, r, vis });
    const m = o.noMask
      ? null
      : mask(
          cam,
          [
            { a: { x: 0, y: 10, z: cz }, b: { x: leg - 5, y: 8, z: cz }, r: 7 },
            { a: { x: leg - 1, y: 5, z: cz }, b: { x: leg, y: 20, z: cz }, r: 4 },
            { a: { x: shx, y: shy, z: cz }, b: { ...J[15], z: cz }, r: 4 },
            { a: { ...J[15], z: cz }, b: { x: hx - 2, y: J[19].y, z: cz }, r: 2 },
          ],
          427,
          240,
        );
    frames.push({ ...L.evalSitReach(lm, m, cam.W, cam.H, calib, ATH), t: (i * 1000) / fps });
    best = Math.max(best, tip);
  }
  return {
    truth: score,
    res: L.computeAttemptResult(T, ATH, frames, fps, calib, { sitReachSetupConfirmed: o.unconfirmed ? false : true }),
  };
}
const c = (g, n, e, o, m) => test(K, g, n, e, r => run(r, o), m ?? 14);
c("Normal", "Reach 12-40 cm, held 3 s", "value", {});
c("Normal", "Hands above the legs (15 cm up), reach 12-40 cm", "value", { handHigh: 15 });
for (const q of [5, 15, 25, 35, 45]) c("Normal", `True reach ${q} cm`, "value", { score: q });
for (const q of [5, 15, 25, 35])
  c("Hand point", `True reach ${q} cm, the model's hand point 3 cm from the fingertip`, "value", {
    score: q,
    tipPast: 3,
  });
c("Normal", "Stiff athlete, 2-8 cm", "value", { score: 5 });
c("Normal", "Very flexible, 48 cm", "value", { score: 48 });
c("Picture", "Outline missing: only the pose model's hand point", "value", { noMask: true });
c("Picture", "Noisy body points (4 px)", "value", { jitter: 4 });
c("Picture", "Far leg and hand hidden", "notgreen", { farHidden: true });
c("Picture", "Both hands hidden", "reject", { handsHidden: true });
for (const y of [5, 10, 20]) c("Phone", `Phone turned ${y} degrees from square`, "value", { yaw: y });
for (const q of [20, 60, 80]) c("Phone", `Phone ${q} cm high, knees straight`, "value", { h: q });
c("Phone", "Phone high (120 cm), looking down 20 degrees", "value", { h: 120, pitch: -20 });
c("Phone", "10 pictures a second", "value", { fps: 10 });
c("Set-up", "Scale tape 15 cm nearer the phone than the hands", "value", { tapeZ: -15 });
c("Set-up", "Scale tape 40 cm behind the legs", "value", { tapeZ: 40 });
c("Set-up", "Scale read 3 % wrong", "value", { scaleErr: 0.03 });
c("Set-up", "No scale, height measured", "notgreen", { noScale: true });
c("Set-up", "No scale, no height (age table)", "notgreen", { noScale: true, noHeight: true });
c("Set-up", "Set-up box not ticked", "notgreen", { unconfirmed: true });
for (const k of [8, 14, 20, 35])
  c("Rules", `Knees bent ${k} degrees during the reach`, k > 15 ? "reject" : "value", { knee: k });
c("Rules", "One knee bent 35 degrees, far side", "reject", { knee: 35, farKneeOnly: true });
c("Rules", "Knees bend 30 degrees only at the farthest point", "reject", {
  knee: (s, tip) => (s > 4 && s < 7.5 ? 30 : 0),
});
c("Rules", "Held only 1 s", "reject", { hold: 1, score: 40 });
c("Rules", "Held only 0.5 s", "reject", { hold: 0.5, score: 40 });
c("Rules", "Held 2.2 s", "value", { hold: 2.2 });
c("Rules", "Bouncing", "reject", { bounce: true, score: 40 });
c("Rules", "Bouncing, 30 pictures a second", "reject", { bounce: true, score: 40, fps: 30 });
c("Rules", "Lunge in 0.2 s", "reject", { lunge: true, score: 40 });
c("Rules", "One hand 12 cm ahead", "reject", { oneHand: 12 });
c("Rules", "Toes pointing away, not up", "reject", { toesDown: true });
c("Rules", "Hand creeps forward 1 cm a second in the hold", "value", { creep: 1 });
