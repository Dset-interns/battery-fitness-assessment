// @ts-nocheck: a simulator script, run by hand (node tools/validation/virtual/run.mjs)
import { test, page, ATH, camera, landmarks, standing, mask, ease } from "./world.mjs";
const K = "broad_jump",
  T = { key: K, number: 5, attempts: 3, unit: "cm", mode: "AI" };
// Line at x = 0, jump toward +x (or mirrored). Truth: from the line to the back of the rear heel (the pose model's
// heel point).
function run(r, o = {}) {
  const S = o.S ?? r.range(140, 185),
    D = o.D ?? r.range(320, 400),
    fps = o.fps ?? 20,
    dist = o.dist ?? r.range(100, 190),
    dir = o.dir ?? (r.u() < 0.5 ? 1 : -1),
    over = o.over ?? -r.range(1, 5);
  const cam = camera({
      W: 1280,
      H: 720,
      h: o.h ?? 50,
      x: dir * (o.lineAt ?? 60),
      pitch: o.pitch ?? 0,
      yaw: o.yaw ?? 0,
      roll: o.roll ?? 0,
    }),
    toe = 0.115 * S,
    heelBack = 0.03 * S,
    xa = over - toe,
    xb = dist + heelBack,
    t0 = o.t0 ?? 4,
    Ta = 0.5,
    big = Math.min(1, dist / 140),
    land = t0 + Ta;
  const g = cam.project({ x: 0, y: 0, z: D }),
    A = cam.project({ x: -dir * 30, y: 29.7, z: D + (o.sheetZ ?? 0) }),
    B = cam.project({ x: -dir * 30, y: 0, z: D + (o.sheetZ ?? 0) }),
    calib = o.noSheet
      ? null
      : { cmPerPx: 29.7 / (Math.hypot(A.x - B.x, A.y - B.y) + r.gauss(0.2)), method: "tape", refCm: 29.7 };
  const L = page(o.noHeight ? null : S + (o.heightErr ?? 0)),
    frames = [];
  for (let i = 0; i < (land + 2.5 + (o.after ?? 0)) * fps; i++) {
    const s = i / fps;
    let hx = xa,
      fx = xa,
      drop = 0,
      lift = 0,
      split = 0,
      arm = -90;
    if (o.walkIn && s < 2.0) {
      hx = fx = xa - 150 * (1 - s / 2);
      split = 45 * Math.sin(s * 9);
    }
    if (o.runup && s > t0 - 1.2 && s < t0) {
      hx = fx = xa - o.runup * (1 - (s - t0 + 1.2) / 1.2);
      split = 50 * Math.sin(s * 12);
    } else if (o.runup && s <= t0 - 1.2) hx = fx = xa - o.runup;
    if (s > t0 - 0.7 && s <= t0) {
      const u = (s - t0 + 0.7) / 0.7;
      drop = 28 * Math.sin(Math.PI * Math.min(1, u));
      hx = fx + 0.17 * S * big * ease((u - 0.5) * 2);
      arm = -90 - 60 * Math.sin(Math.PI * u) + 150 * ease((u - 0.5) * 2);
    }
    if (s > t0 && s < land) {
      const u = (s - t0) / Ta;
      fx = xa + (xb - xa) * u;
      hx = xa + 0.17 * S * big + (xb - 0.2 * S * big - xa - 0.17 * S * big) * u;
      lift = (o.lift ?? 30) * 4 * u * (1 - u);
      drop = 18 * u;
      arm = 60 - 60 * u;
      if (o.oneFoot) split = o.oneFoot * Math.sin(Math.PI * Math.min(1, u * 1.2));
    }
    if (s >= land) {
      const u = s - land;
      fx = xb;
      hx = xb - 0.2 * S * big * (1 - ease(u / 0.5));
      drop = 18 + 22 * Math.sin(Math.PI * Math.min(1, u / 0.7)) - 18 * ease((u - 0.3) / 0.6);
      if (o.back) {
        const w = ease((u - (o.backAt ?? 0.5)) / 0.4);
        fx = xb - o.back * w;
        hx -= o.back * w;
      }
      if (o.stagger) split = o.stagger;
      if (o.walkOut && u > 2) {
        fx += 120 * (u - 2);
        hx = fx;
        split = 40 * Math.sin(u * 9);
      }
    }
    if (o.walk) {
      hx = fx = xa + (xb - xa) * Math.min(1, Math.max(0, (s - 2) / 2));
      lift = 0;
      drop = 0;
      split = s > 2 && s < 4 ? 50 * Math.sin(s * 9) : 0;
    }
    if (o.still) {
      hx = fx = xa;
      lift = 0;
    }
    const J = standing(S, { x: dir * hx, footX: dir * fx, z: D, facing: dir, lift, drop, arm, split, bothArms: true });
    if (o.split0 && s < land - 0.4) {
      J[27].x -= o.split0 / 2;
      J[28].x += o.split0 / 2;
    }
    const lm = landmarks(cam, J, { jitter: o.jitter ?? 1.2, r, vis: o.vis ?? {} }),
      t = (i * 1000) / fps,
      m =
        i % 1 === 0 && !o.noMask && s < t0 - 0.7 && s > t0 - 2.8
          ? mask(
              cam,
              [{ a: { ...J.top, y: J.top.y - 9 }, b: { ...J.top, y: J.top.y - 14 }, r: 9 }],
              cam.W / 2,
              cam.H / 2,
            )
          : null;
    if (o.drop && r.u() < o.drop) continue;
    frames.push({ ...L.evaluateLiveFrame(K, lm, m, cam.W, cam.H, calib, ATH), t });
  }
  const line = o.noLine
    ? { status: "not_set", xPx: null }
    : o.lineLost
      ? { status: "unverified", xPx: null }
      : { status: "ok", xPx: g.x + (dir * (o.lineErr ?? 0)) / (D / cam.f) + r.gauss(0.8) };
  const res = L.computeAttemptResult(T, ATH, frames, fps, calib, {
    standEnds: o.noGuide ? [] : [(t0 - 0.7) * 1000],
    frameW: cam.W,
    takeOffLine: line,
    scaleMode: o.mode ?? "height",
    ground: { agree: true, off: 0 },
    camera: {
      fPx: cam.f * (o.lens ?? 1),
      pitchUp: cam.pitch + (o.tiltErr ?? 0),
      H: cam.H,
      roll: cam.roll,
      yaw: o.yawUnseen ? null : cam.yaw,
    },
  });
  return { truth: dist - (o.back ?? 0), res };
}
const c = (g, n, e, o, m) => test(K, g, n, e, r => run(r, o), m ?? 30);
c("Normal", "Jump 100-190 cm, scale from the height", "value", {});
c("Normal", "Jump 100-190 cm, scale from the A4 sheet", "value", { mode: "a4" });
c("Normal", "Short jump, 60 cm", "value", { dist: 60 });
c("Normal", "Long jump, 240 cm, line near the middle, 3.2-4 m", "value", { dist: 240, lineAt: 0 });
c("Normal", "Long jump, 240 cm, line at the side", "value", { dist: 240, lineAt: 120, D: 400 });
c("Normal", "Walks into place first, guide on", "value", { walkIn: true });
c("Normal", "Walks out after 2 s", "value", { walkOut: true, after: 1 });
c("Normal", "Jumps soon, 2.2 s after the start", "value", { t0: 2.3 });
for (const f of [10, 15, 30]) c("Phone", `${f} pictures a second`, "value", { fps: f });
c("Phone", "30 % of the pictures lost", "value", { drop: 0.3 });
for (const y of [3, 6, 12])
  c("Phone", `Phone turned ${y} degrees from square`, y <= 3 ? "value" : "notgreen", { yaw: y });
c("Phone", "Phone turned 6 degrees, the app could not see it", "notgreen", { yaw: 6, yawUnseen: true });
c("Phone", "Phone looks down 8 degrees", "value", { h: 90, pitch: -8 });
c("Phone", "Phone looks down 8 degrees, A4 scale", "value", { h: 90, pitch: -8, mode: "a4" });
c("Phone", "Phone leans 2 degrees", "value", { roll: 2 });
c("Phone", "Lens 10 % different from what the app has", "value", { lens: 1.1 });
c("Phone", "Tilt sensor 1.5 degrees wrong", "value", { tiltErr: 1.5 });
c("Set-up", "Line dragged 5 cm off the tape", "value", { lineErr: 5 });
c("Set-up", "Line not set", "notgreen", { noLine: true });
c("Set-up", "Line lost (phone moved)", "notgreen", { lineLost: true });
c("Set-up", "A4 sheet 40 cm behind the lane, A4 scale", "notgreen", { mode: "a4", sheetZ: 40 });
c("Set-up", "A4 sheet 15 cm behind the lane, A4 scale", "notgreen", { mode: "a4", sheetZ: 15 });
c("Set-up", "Height result 2 cm wrong", "value", { heightErr: 2 });
c("Set-up", "No height, no sheet", "notgreen", { noHeight: true, noSheet: true });
c("Rules", "Toes 2 cm over the line", "notgreen", { over: 2 });
c("Rules", "Toes 5 cm over the line", "reject", { over: 5 });
c("Rules", "Toes 15 cm over the line", "reject", { over: 15 });
c("Rules", "Toes 40 cm over the line", "reject", { over: 40 });
c("Rules", "Stands 20 cm behind the line", "value", { over: -20 });
for (const b of [6, 12, 25, 50])
  c("Rules", `Steps back ${b} cm after landing`, b > 15 ? "reject" : "notgreen", { back: b });
c("Rules", "Falls back 40 cm, 1.8 s after landing", "notgreen", { back: 40, backAt: 1.8 });
c("Rules", "Run-up of 100 cm", "reject", { runup: 100 });
c("Rules", "Run-up of 100 cm, guide off", "reject", { runup: 100, noGuide: true });
c("Rules", "One-foot take-off, feet 60 cm apart in the air", "reject", { oneFoot: 60 });
c("Rules", "Lands with the feet 35 cm apart", "notgreen", { stagger: 35 });
c("Rules", "Walks across, no jump", "reject", { walk: true, noGuide: true });
c("Rules", "Stands still", "reject", { still: true });
c("Rules", "Feet 35 cm apart front to back at the start", "reject", { split0: 35 });
c("Picture", "Noisy body points (4 px)", "value", { jitter: 4 });
c("Picture", "Feet points not seen", "notgreen", { vis: { 29: 0.1, 30: 0.1, 31: 0.1, 32: 0.1 } });
