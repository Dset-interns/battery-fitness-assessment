// @ts-nocheck: a simulator script, run by hand (node tools/validation/virtual/run.mjs)
import { test, page, ATH } from "./world.mjs";
import { scene, runner, recorder } from "./scene.mjs";
const K = "sprint_30m",
  T = { key: K, number: 7, attempts: 2, unit: "s", mode: "AI" };
// Track 30 m, phone at the middle. Truth: first movement of the body to the torso over the finish line.
function run(r, o = {}) {
  const D = o.D ?? r.range(2450, 2800),
    sc = scene(r, { D, contrast: o.contrast ?? 90, noise: o.noise ?? 2, yaw: o.yaw ?? 0 }),
    fps = o.fps ?? 30,
    dir = r.u() < 0.5 ? 1 : -1,
    t0 = o.t0 ?? 3,
    vm = o.vmax ?? r.range(5.5, 8.5) * 100,
    tau = 1.1,
    x0 = -1500 - 35,
    S = o.S ?? 165;
  const lx = x => sc.cam.project({ x: dir * x, y: 0, z: D + (o.lineZ ?? 0) }).x / sc.w,
    lines = o.noLines ? null : { startX: lx(-1500) + (o.lineErr ?? 0) / 100, finishX: lx(1500) },
    dist = s => (s <= 0 ? 0 : vm * (s - tau * (1 - Math.exp(-s / tau))));
  let fin = 0;
  while (x0 + dist(fin) < (o.stopAt ?? 1500)) fin += 0.002;
  const shake = !!o.shake,
    rec = recorder(sc, shake),
    frames = [],
    end = t0 + fin + (o.tail ?? 1.5);
  let sh = 0,
    sv = 0;
  for (let i = 0; i < end * fps; i++) {
    let s = i / fps + (o.jitterT ? r.range(-0.3, 0.3) / fps : 0);
    if (o.freeze && s > t0 + o.freeze[0] && s < t0 + o.freeze[1]) continue;
    if (o.drop && r.u() < o.drop) continue;
    const u = s - t0,
      x = o.stand ? x0 : o.stopAt ? Math.min(o.stopAt, x0 + dist(u)) : x0 + dist(u),
      figs = [],
      falseGo = o.falseStart && s > 1.5 && s < 2.3 ? 60 * Math.sin((Math.PI * (s - 1.5)) / 0.8) : 0,
      sway = o.fidget ? o.fidget * Math.sin(s * 4) : 0.5 * Math.sin(s);
    figs.push(
      ...runner(dir * (x + falseGo + (u < 0 ? sway : 0)), D, {
        v: sc.dark,
        stride: u > 0 ? dist(u) / 65 : falseGo / 20,
        dir,
        crouch: u < 0 ? 25 : Math.max(0, 25 - 40 * u),
        S,
      }),
    );
    if (o.crosser && s > o.crosser[0])
      figs.push(
        ...runner(dir * (o.crosser[1] + o.crosser[2] * (s - o.crosser[0])), D + (o.crosser[3] ?? 300), {
          v: 40,
          stride: s * 6,
          dir: Math.sign(o.crosser[2]) * dir || 1,
        }),
      );
    if (o.second) figs.push(...runner(dir * (x0 + dist(u) * o.second), D + 120, { v: 45, stride: dist(u) / 60, dir }));
    if (o.starter && s > t0 - 0.6)
      figs.push(...runner(dir * (x0 - 150), D, { v: 40 }), {
        a: { x: dir * (x0 - 150), y: 135, z: D },
        b: { x: dir * (x0 - 150 + 40), y: 135 + 60 * Math.sin((s - t0) * 9), z: D },
        r: 5,
        v: 40,
      });
    if (o.trees)
      for (let k = 0; k < 4; k++)
        figs.push({
          a: { x: -1400 + 900 * k, y: 250, z: D + 900 },
          b: { x: -1400 + 900 * k + 40 * Math.sin(s * 3 + k), y: 500, z: D + 900 },
          r: 90,
          v: 85,
        });
    if (shake) {
      sv += r.gauss(o.shake * 0.4) - sh * 0.25;
      sv *= 0.7;
      sh += sv;
    }
    const f = rec(
      sc.draw(figs, {
        sx: sh,
        sy: shake ? sh * 0.6 : 0,
        light: o.cloud ? 25 * Math.sin(s) : o.flash && s > 1.5 && s < 1.9 ? 45 : 0,
      }),
      1000 * s,
    );
    if (!f) continue;
    if (!o.noPose && Math.abs(u - fin) < 0.6 && r.u() < (o.poseShare ?? 0.8))
      f.tx = (sc.cam.project({ x: dir * (x + 3), y: 110, z: D }).x + r.gauss(0.4)) / sc.w;
    frames.push(f);
  }
  return {
    truth: o.stand || o.stopAt ? null : fin,
    res: page(165).computeAttemptResult(T, ATH, frames, fps, { trackLines: lines }),
  };
}
const c = (g, n, e, o, m) => test(K, g, n, e, r => run(r, o), m ?? 12);
c("Normal", "Runs of about 4.5-7 s", "value", {});
c("Normal", "Slow child, 9-10 s", "value", { vmax: 370, S: 130 });
c("Set-up", "Phone 22 m back, as the guide allows", "value", { D: 2200 });
c("Set-up", "Phone 25 m back", "value", { D: 2500 });
c("Normal", "Torso not read at the line", "notgreen", { noPose: true });
c("Picture", "Clothes close to the background colour", "value", { contrast: 35 });
c("Picture", "Clothes almost the background colour", "value", { contrast: 22 });
c("Picture", "Grainy picture (dusk)", "value", { noise: 7 });
c("Picture", "Clouds: light goes up and down", "value", { cloud: true });
c("Picture", "Sudden light change before the start", "value", { flash: true });
c("Picture", "Trees moving behind", "value", { trees: true });
for (const f of [10, 15, 20, 60]) c("Phone", `${f} pictures a second`, "value", { fps: f });
c("Phone", "Picture freezes 0.8 s at the start", "notgreen", { freeze: [-0.2, 0.6] });
c("Phone", "Picture freezes 1 s in the middle", "value", { freeze: [2, 3] });
c("Phone", "30 % of the pictures lost", "value", { drop: 0.3 });
c("Phone", "Hand-held, small movement", "notgreen", { shake: 0.5 });
c("Phone", "Hand-held, large movement", "notgreen", { shake: 2 });
c("Phone", "Phone turned 5 degrees, 30 m back", "value", { yaw: 5, D: 3000 });
c("Set-up", "Lines not set", "reject", { noLines: true });
c("Set-up", "Lines tapped 5 m behind the lane", "value", { lineZ: 500 });
c("Set-up", "Start line tapped 2 % of the picture off", "value", { lineErr: 2 });
c("Start", "Runs 0.4 s after recording starts", "notgreen", { t0: 0.4 });
c("Start", "Starts, steps back, then the real start", "notgreen", { falseStart: true });
c("Start", "Fidgets on the line (10 cm)", "notgreen", { fidget: 10 });
c("Start", "Starter waves an arm beside the athlete", "notgreen", { starter: true });
c("Others", "Someone walks past the start line 1.5 s before the start", "notgreen", { crosser: [1, -1900, 150] });
c("Others", "Someone walks near the finish during the run", "notgreen", { crosser: [2, 900, 60] });
c("Others", "Someone walks across the middle during the run", "notgreen", { crosser: [3, 200, -120] });
c("Others", "A second runner, slower, in the next lane", "notgreen", { second: 0.85 });
c("Others", "A second runner, faster, in the next lane", "notgreen", { second: 1.15 });
c("Rules", "Stands still, nobody runs", "reject", { stand: true, tail: 6, stopAt: 0 });
c("Rules", "Stops at 25 m", "reject", { stopAt: 1000, tail: 4 });
