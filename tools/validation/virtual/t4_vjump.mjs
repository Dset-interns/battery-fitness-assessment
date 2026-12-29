// @ts-nocheck: a simulator script, run by hand (node tools/validation/virtual/run.mjs)
import { test, page, ATH, camera, landmarks, standing, ease } from "./world.mjs";
import { jumpFromClip } from "../../../web/src/tests/vertical-jump/read.js";
import { applyPhoneLimits } from "../../../web/src/scoring/confidence.js";
import { reason, withReasons } from "../../../web/src/scoring/reasons.js";
import { jumpFrame } from "../../../web/src/tests/vertical-jump/frame.js";
const K = "vertical_jump",
  T = { key: K, number: 4, attempts: 3, unit: "cm", mode: "AI" };
// path "clip": the reading of the saved recording (the app's normal way); "live": the stand-in used when the clip
// cannot be read.
export function run(r, o = {}) {
  const S = r.range(145, 190),
    D = o.D ?? r.range(330, 380),
    gap = o.gap ?? 5,
    rise = o.rise ?? r.range(20, 60),
    fps = o.fps ?? 30,
    dir = r.u() < 0.5 ? 1 : -1;
  const cam = camera({ h: o.h ?? 100, pitch: o.pitch ?? 0, roll: o.roll ?? 0 }),
    y0 = 150,
    a = cam.project({ x: 60, y: y0 + 14.85, z: D }),
    b = cam.project({ x: 60, y: y0 - 14.85, z: D });
  const calib = o.noScale
    ? null
    : { cmPerPx: 29.7 / (Math.hypot(a.x - b.x, a.y - b.y) + r.gauss(0.2)), method: "tape", refCm: 29.7 };
  const armAt = 1.2,
    dipAt = o.dipAt ?? 4.5,
    take = dipAt + 0.55,
    v0 = Math.sqrt(2 * 981 * rise),
    T2 = o.boxCm ? 1.2 : (2 * v0) / 981,
    land = take + T2,
    clip = [],
    live = [];
  for (let i = 0; i < Math.round((land + 2) * fps); i++) {
    const s = i / fps;
    let drop = 0,
      lift = 0,
      arm = -90 + 180 * ease((s - armAt) / 0.7),
      x = 0,
      heel = o.heel && s > armAt && s < dipAt ? o.heel * ease((s - armAt) / 0.4) : 0,
      tip = 0,
      z = D - gap;
    if (s >= dipAt && s < take) drop = 25 * Math.sin(Math.PI * Math.min(1, (s - dipAt) / 0.55));
    if (o.swing && s >= dipAt && s < take) arm = 90 - 170 * Math.sin(Math.PI * Math.min(1, (s - dipAt) / 0.55));
    if (s >= take && s < land) {
      const u = s - take;
      lift = o.boxCm ? o.boxCm * ease(u / 0.25) * (1 - ease((u - 0.95) / 0.25)) : v0 * u - 490.5 * u * u;
    }
    if (s >= land && s < land + 0.5) drop = 20 * Math.sin((Math.PI * (s - land)) / 0.5);
    if (s > land + 0.8) arm = 90 - 180 * ease((s - land - 0.8) / 0.6);
    if (o.shortReach && s < dipAt) tip = -o.shortReach;
    if (o.fade && s < dipAt) tip = -o.fade * ease((s - armAt - 1) / 2);
    if (o.stepCm) x = o.stepCm * ease((s - dipAt + 0.4) / 0.8);
    if (o.closer) z -= o.closer * ease((s - dipAt + 0.6) / 1);
    if (o.driftAir) x += o.driftAir * ease((s - take) / T2);
    if (o.noJump) {
      lift = 0;
    }
    if (o.noJump === "squat" && s >= dipAt) drop = 40 * Math.abs(Math.sin((s - dipAt) * 3));
    if (o.noArm && s < take) arm = -90;
    if (o.tuck && lift > 0) heel += 0;
    const dirZ = 1,
      J = standing(S, {
        x: dir * x,
        z: o.front ? z : z + dirZ * 0.11 * S,
        facing: o.front ? "camera" : dir,
        lift,
        drop,
        arm,
        heel,
      });
    if (o.tuck && s >= take && s < land)
      for (const k of [27, 28, 29, 30, 31, 32]) J[k].y += o.tuck * Math.sin((Math.PI * (s - take)) / T2);
    for (const k of [16, 18, 20, 22]) {
      J[k].y += tip;
      if (o.bend && s < dipAt) J[k].y -= o.bend;
    }
    if (o.bend && s < dipAt) {
      J[14].x += dir * o.bend;
      J[14].y -= o.bend / 3;
    }
    if (o.blur && s >= take && s < land) for (const k of [16, 18, 20, 22]) J[k].y -= o.blur;
    let sh = 0;
    if (o.shake) sh = o.shake * Math.sin(s * 9);
    if (o.knock && s > take - 0.1 && s < land) sh += o.knock;
    const lm = landmarks(cam, J, { jitter: o.jitter ?? 1.2, r, vis: o.vis ?? {} });
    if (sh) for (const p of lm) p.y += sh / cam.H;
    if (o.lostTip && s >= take - 0.1 && s < land + 0.1) for (const k of [16, 18, 20, 22]) lm[k].visibility = 0.05;
    if (o.drop && r.u() < o.drop) continue;
    const t = (i * 1000) / fps;
    clip.push({ t, lm, camY: o.camOk === false ? 0 : sh, camOk: o.camOk ?? true });
    live.push({ ...jumpFrame(lm, cam.W, cam.H, e => e), t });
  }
  const L = page(o.noHeight ? null : S),
    t2 = o.boxCm ? 0 : rise + (o.driftTruth ?? 0);
  if (o.path === "live") {
    const q = L.computeAttemptResult(T, ATH, live, fps, calib);
    return { truth: t2, res: q.valid ? { ...withReasons(q, reason("VJ_CLIP_NOT_READ")), confidence: "AMBER" } : q };
  } // the page says so too
  const J = jumpFromClip(
    { frames: clip, W: cam.W, H: cam.H, rate: 1, skipped: 0, readMs: 0 },
    {
      openMs: 0,
      marks: { start: null, hold: null, jump: null, landed: null },
      tilt: [],
      gyroCal: { load: () => null, save() {} },
      scale: calib,
      refHeightCm: S,
      heightMeasured: true,
      tiltDeg: o.pitch ?? 0,
      pictureShifted: false,
    },
  );
  return {
    truth: t2,
    res: J.reject
      ? L.rejected(T, J.reject.code, J.reject.params)
      : applyPhoneLimits(J.result, { testKey: K, fps: J.note.winFps, tier: "high" }),
    extra: J.note,
  };
}
const c = (g, n, e, o, m) => test(K, g, n, e, r => run(r, o), m ?? 40);
c("Normal", "Jump 20-60 cm, hand 5 cm from the wall", "value", {});
for (const g of [0, 15, 30, 50])
  c("Set-up", `Hand ${g} cm in front of the wall the A4 sheet is on`, "value", { gap: g });
c("Normal", "Arm swings down and up in the jump", "value", { swing: true });
c("Normal", "Small jump 8-15 cm", "value", { rise: 11 });
c("Normal", "Big jump 75 cm", "value", { rise: 75, D: 420 });
c("Normal", "Knees tucked in the air (feet 25 cm higher)", "value", { tuck: 25 });
for (const f of [15, 20, 60]) c("Phone", `Camera at ${f} pictures a second`, "value", { fps: f });
c("Phone", "Half of the pictures lost", "value", { drop: 0.5 });
c("Phone", "Phone tilted 5 degrees up", "value", { pitch: 5 });
c("Phone", "Phone tilted 10 degrees up", "value", { pitch: 10 });
c("Phone", "Phone leaning 8 degrees", "value", { roll: 8 });
c("Phone", "Hand-held shake 5 px, background seen", "value", { shake: 5 });
c("Phone", "Hand-held shake 25 px, background seen", "notgreen", { shake: 25 });
c("Phone", "Hand-held shake 25 px, plain wall (shake not seen)", "notgreen", { shake: 25, camOk: false });
c("Phone", "Phone knocked 40 px in the jump, plain wall", "notgreen", { knock: -40, camOk: false });
c("Set-up", "No A4 sheet, height measured before", "notgreen", { noScale: true });
c("Student", "Standing reach with a bent arm (15 cm too low)", "notgreen", { bend: 15 });
c("Student", "Standing reach not stretched (8 cm too low)", "notgreen", { shortReach: 8 });
c("Student", "On tip-toe 7 cm at the standing reach", "reject", { heel: 7 });
c("Student", "On tip-toe 3 cm at the standing reach", "notgreen", { heel: 3 });
c("Student", "One step of 50 cm before the jump", "reject", { stepCm: 50 });
c("Student", "Run-up of 120 cm before the jump", "reject", { stepCm: 120 });
for (const q of [10, 20])
  c("Student", `Drifts ${q} cm toward the phone between the reach and the jump`, "value", { closer: q });
c("Student", "Steps 60 cm toward the phone, then jumps", "reject", { closer: 60 });
c("Student", "Stands on a 45 cm box, no jump", "reject", { boxCm: 45 });
c("Student", "Only squats", "reject", { noJump: "squat" });
c("Student", "Stands still, arm up", "reject", { noJump: true });
c("Student", "No standing reach shown", "reject", { noArm: true });
c("Student", "Facing the camera", "notgreen", { front: true });
c("Picture", "Fingertip lost during the jump", "reject", { lostTip: true });
c("Picture", "Fingertip blurred 5 cm low in the air", "value", { blur: 5 });
c("Picture", "Noisy body points (4 px)", "value", { jitter: 4 });
c("Stand-in", "LIVE reading, normal jump", "value", { path: "live" });
c("Stand-in", "LIVE reading, one step of 50 cm", "reject", { path: "live", stepCm: 50 });
c("Stand-in", "LIVE reading, bent arm", "notgreen", { path: "live", bend: 15 });
c("Stand-in", "LIVE reading, 60 cm toward the phone", "reject", { path: "live", closer: 60 });
