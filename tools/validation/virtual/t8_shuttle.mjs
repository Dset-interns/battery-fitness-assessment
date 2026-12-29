// @ts-nocheck: a simulator script, run by hand (node tools/validation/virtual/run.mjs)
import { test, page, ATH } from "./world.mjs";
import { scene, runner, recorder } from "./scene.mjs";
const K = "shuttle_run",
  T = { key: K, number: 8, attempts: 1, unit: "s", mode: "AI" };
// 10 m course. `far` and `near`: how far (cm) before the far line and the start line the torso turns; 50 is an arm's
// reach to touch the line.
function run(r, o = {}) {
  const D = o.D ?? r.range(850, 1000),
    sc = scene(r, { D }),
    fps = o.fps ?? 30,
    dir = r.u() < 0.5 ? 1 : -1,
    t0 = o.t0 ?? 3,
    leg = o.leg ?? r.range(2.3, 3.2),
    far = o.far ?? 50,
    near = o.near ?? 50,
    lx = x => sc.cam.project({ x: dir * x, y: 0, z: D }).x / sc.w;
  const lines = { startX: lx(-500), finishX: lx(500) },
    x0 = -535,
    P = [x0, 500 - far, -500 + near, 500 - far, -500 - 150],
    legs = o.legs ?? 4,
    s1 = u => (1 - Math.cos(Math.PI * u)) / 2,
    shake = !!o.shake,
    rec = recorder(sc, shake),
    frames = [];
  let sh = 0,
    fin = null;
  const at = u => {
    if (u < 0) return x0;
    const k = Math.floor(u / leg);
    if (k >= legs) return P[legs];
    const w = u / leg - k;
    return P[k] + (P[k + 1] - P[k]) * (k === 3 ? 1 - Math.cos((Math.PI * w) / 2) : s1(w));
  };
  for (let u = 3 * leg; u < 4 * leg; u += 0.002)
    if (at(u) <= -500) {
      fin = u;
      break;
    }
  for (let i = 0; i < (t0 + legs * leg + 1.5) * fps; i++) {
    const s = i / fps,
      u = s - t0,
      x = at(u),
      v = at(u + 0.03) - at(u);
    if (o.freeze && u > o.freeze[0] && u < o.freeze[1]) continue;
    if (shake) sh = o.shake * Math.sin(s * 7) + r.gauss(o.shake * 0.3);
    const figs = runner(dir * x, D, { v: sc.dark, stride: x / 40, dir: dir * (v >= 0 ? 1 : -1) });
    if (o.second) figs.push(...runner(dir * at(u * o.second), D + 200, { v: 45, stride: at(u * o.second) / 40, dir }));
    if (o.crosser && s > 4) figs.push(...runner(dir * (-800 + 130 * (s - 4)), D + 300, { v: 45, stride: s * 6 }));
    const f = rec(sc.draw(figs, { sx: sh }), 1000 * s);
    if (!f) continue;
    if (!o.noPose && fin && Math.abs(u - fin) < 0.6 && r.u() < 0.85)
      f.tx = (sc.cam.project({ x: dir * x, y: 110, z: D }).x + r.gauss(0.5)) / sc.w;
    frames.push(f);
  }
  return {
    truth: legs === 4 ? fin : null,
    res: page(165).computeAttemptResult(T, ATH, frames, fps, { trackLines: lines }),
  };
}
const c = (g, n, e, o, m) => test(K, g, n, e, r => run(r, o), m ?? 12);
c("Normal", "Four runs, turns at arm's reach of the lines", "value", {});
c("Normal", "Turns with the foot over the line", "value", { far: 0, near: 0 });
c("Normal", "Long reach: turns 90 cm before the line, hand on it", "value", { far: 90, near: 90 });
for (const f of [150, 200, 300]) c("Rules", `Turns ${f / 100} m before the far line (no touch)`, "reject", { far: f });
for (const f of [120, 180, 300])
  c("Rules", `Turns ${f / 100} m before the start line (no touch)`, "reject", { near: f });
c("Rules", "Only three runs", "reject", { legs: 3 });
c("Rules", "Only two runs", "reject", { legs: 2 });
c("Others", "Two athletes together (as the handbook says)", "value", { second: 0.93 });
c("Others", "Someone walks behind the course", "value", { crosser: true });
for (const f of [10, 15]) c("Phone", `${f} pictures a second`, "value", { fps: f });
c("Phone", "Hand-held", "value", { shake: 1.5 });
c("Phone", "Picture freezes 1 s at a turn", "value", { freeze: [2.2, 3.2] });
c("Phone", "Torso not read at the line", "value", { noPose: true });
c("Start", "Runs 0.4 s after recording starts", "notgreen", { t0: 0.4 });
