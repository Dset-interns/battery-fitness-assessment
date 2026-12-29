// @ts-nocheck: a simulator script, run by hand (node tools/validation/virtual/run.mjs)
import { test, page, ATH, camera, landmarks, standing, mask } from "./world.mjs";
import { evalHeightFrame } from "../../../web/src/tests/height/measure.js";
import { linesHeight } from "../../../web/src/tests/height/pictureLines.js";
import { horizonRow, typicalFocalPx } from "../../../web/src/vision/groundPlane.js";
const K = "height",
  T = { key: K, number: 1, attempts: 1, unit: "cm", mode: "AI" };
// The wall is D from the phone, the A4 sheet is on it. headGap / heelGap: how far in front of the wall the top of the
// head and the heels are.
function run(r, o = {}) {
  const S = o.S ?? r.range(135, 195),
    D = o.D ?? r.range(260, 350),
    pitch = o.pitch ?? r.range(-1, 1),
    headGap = o.headGap ?? 22,
    heelGap = o.heelGap ?? 3,
    fps = 10;
  const cam = camera({ h: o.h ?? r.range(90, 110), pitch, roll: o.roll ?? 0, fScale: o.fScale ?? 1 }),
    A4 = o.sheetCm ?? 29.7,
    sx = 55,
    sy = o.sheetY ?? 150;
  const e = [cam.project({ x: sx, y: sy + A4 / 2, z: D }), cam.project({ x: sx, y: sy - A4 / 2, z: D })].map(p => ({
    x: p.x + r.gauss(o.sheetPx ?? 0.2),
    y: p.y + r.gauss(o.sheetPx ?? 0.2),
  }));
  const refPx = Math.hypot(e[0].x - e[1].x, e[0].y - e[1].y),
    known = !o.noTilt,
    tiltErr = o.tiltErr ?? r.gauss(0.2),
    pitchNow = known ? pitch + tiltErr : null;
  const scale = o.noSheet ? null : { method: "tape", refCm: 29.7, refPx, cmPerPx: 29.7 / refPx, ends: e };
  const frames = [];
  let prev = null;
  const n = Math.round((o.sec ?? 5) * fps),
    hair = o.hair ?? 0;
  for (let i = 0; i < n; i++) {
    const s = i / fps,
      sway = 0.3 * Math.sin(s * 1.3),
      J = standing(S, { x: sway + (o.leanX ? 0 : 0), z: 0, heel: o.heel ?? 0, drop: o.drop ?? 0 });
    for (const k in J) {
      const up = Math.min(1, Math.max(0, J[k].y / S)),
        g = heelGap + (headGap - heelGap) * up;
      J[k].z += D - g;
      J[k].x += (o.leanX ?? 0) * up;
      if (k >= 27 && k <= 32) J[k].x *= o.feetApart ?? 1;
    }
    J.top.z = D - headGap;
    if (o.move) o.move(J, s, S);
    const lm = landmarks(cam, J, { jitter: o.jitter ?? 1, r, vis: o.vis ?? {} }),
      head = { x: J.top.x, y: J.top.y - 9 + hair, z: J.top.z };
    const m = o.noMask
      ? null
      : mask(
          cam,
          [
            { a: head, b: { ...head, y: head.y - 6 }, r: 9 },
            ...(o.behind
              ? [
                  {
                    a: { x: J.top.x + 3, y: S + o.behind - 9, z: D + 60 },
                    b: { x: J.top.x + 3, y: 100, z: D + 60 },
                    r: 9,
                  },
                ]
              : []),
          ],
          cam.W,
          cam.H,
        );
    const a = evalHeightFrame({
      lm,
      mask: m,
      W: cam.W,
      H: cam.H,
      scale,
      prev,
      floorY: null,
      lang: "en",
      horizonY: horizonRow(pitchNow || 0, typicalFocalPx(cam.W, cam.H), cam.H),
    });
    prev = a.prev;
    if (a.ev.postureOk) {
      const h = linesHeight({
        topY: a.ev.vertexY,
        groundY: a.ev.soleY,
        refPx,
        refCm: 29.7,
        ends: e,
        pitch0: pitchNow,
        pitchNow,
        W: cam.W,
        H: cam.H,
      });
      if (h) Object.assign(a.ev, h);
    }
    frames.push({ ...a.ev, t: (i * 1000) / fps });
  }
  return {
    truth: S - (o.truthMinus ?? 0),
    res: page().computeAttemptResult(T, ATH, frames, fps, scale, {
      tilt: { pitchUp: pitchNow, roll: known ? (o.roll ?? 0) : null },
    }),
  };
}
const c = (g, n, e, o, m) => test(K, g, n, e, r => run(r, typeof o === "function" ? o(r) : o), m ?? 40);
c("Normal", "Any height 135-195 cm, phone at the waist, 2.6-3.5 m", "value", {});
c("Normal", "Short child 110-130 cm", "value", r => ({ S: r.range(110, 130) }));
c("Normal", "Tall 195-205 cm", "value", r => ({ S: r.range(195, 205) }));
for (const p of [-10, -5, 5, 10])
  c("Phone", `Phone tilted ${p} degrees, tilt sensor works`, "value", { pitch: p, D: 330 });
c("Phone", "Phone tilted 5 degrees, tilt sensor gives nothing", "notgreen", { pitch: 5, noTilt: true });
c("Phone", "Tilt sensor 1 degree wrong", "value", { tiltErr: 1 });
c("Phone", "Phone leaning 3 degrees sideways", "value", { roll: 3 });
c("Phone", "Phone leaning 8 degrees sideways", "notgreen", { roll: 8 });
c("Phone", "Phone on the floor side (30 cm high)", "value", { h: 30, D: 330 });
c("Phone", "Phone at head height (160 cm)", "value", { h: 160, D: 330 });
c("Phone", "Phone lens 10 % wider than the typical one", "value", { fScale: 0.9 });
c("Phone", "Phone lens 10 % longer than the typical one", "value", { fScale: 1.1, D: 330 });
c("Phone", "Far away, 5 m", "value", { D: 500 });
for (const g of [10, 15, 30])
  c("Student", `Top of the head ${g} cm in front of the wall (app assumes 22)`, "value", { headGap: g });
c("Student", "Heels 15 cm away from the wall", "value", { heelGap: 15, headGap: 34 });
c("Student", "Heels lifted 3 cm (tip-toe), heel points seen", "value", { heel: 3 });
c("Student", "Heels lifted 6 cm (tip-toe), heel points seen", "value", { heel: 6 });
c("Student", "Shoes on, 3 cm sole", "notgreen", {
  heel: 3,
  move: J => {
    for (const i of [29, 30]) J[i].y -= 3;
  },
});
c("Student", "Knees bent a little (4 cm lower)", "notgreen", { drop: 4 });
c("Student", "Leaning 8 cm to the side", "notgreen", { leanX: 8 });
c("Student", "Hair standing 4 cm above the head", "notgreen", { hair: 4 });
c("Student", "Hair or turban 8 cm above the head", "notgreen", { hair: 8 });
c("Student", "Chin up 4 cm", "notgreen", {
  move: J => {
    J[0].y += 4;
  },
});
c("Student", "Walks away after 3 s", "value", {
  move: (J, s) => {
    if (s > 3) for (const k in J) J[k].x += (s - 3) * 40;
  },
});
c("Picture", "Person outline (mask) missing", "notgreen", { noMask: true });
c("Picture", "Someone taller standing right behind", "notgreen", { behind: 12 });
c("Picture", "Noisy body points (3 px)", "value", { jitter: 3 });
c("Picture", "Sheet edge read 1 px wrong", "value", { sheetPx: 1 });
c("Set-up", "No A4 sheet", "reject", { noSheet: true });
c("Set-up", "Letter paper (27.9 cm) used in place of A4", "notgreen", { sheetCm: 27.9 });
c("Set-up", "Ankles hidden", "reject", { vis: { 27: 0.1, 28: 0.1 } });
