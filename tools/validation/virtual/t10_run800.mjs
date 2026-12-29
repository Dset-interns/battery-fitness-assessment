// @ts-nocheck: a simulator script, run by hand (node tools/validation/virtual/run.mjs)
import { test, page, ATH } from "./world.mjs";
import { scene, runner, recorder } from "./scene.mjs";
const K = "endurance_run",
  T = { key: K, number: 10, attempts: 1, unit: "s", mode: "AI" };
// One phone at the start and finish line. The runner is in the picture only near the line. Truth: first movement to
// the torso over the line at 800 m.
function run(r, o = {}) {
  const D = r.range(550, 1000),
    sc = scene(r, { D }),
    fps = o.fps ?? 26,
    dir = r.u() < 0.5 ? 1 : -1,
    lapM = o.lapM ?? (r.u() < 0.5 ? 200 : 400),
    laps = 800 / lapM,
    t0 = 3,
    tot = o.total ?? r.range(160, 300),
    v = 80000 / tot,
    X = sc.w / 2,
    done = o.lapsRun ?? laps,
    frames = [],
    rec = recorder(sc, !!o.shake),
    reach = 0.75 * D;
  const passes = [{ at: t0, x0: -50, v: v, me: true }];
  for (let k = 1; k <= done; k++) passes.push({ at: t0 + (50 + k * lapM * 100) / v, x0: 0, v, me: true });
  for (const q of o.others ? o.others(tot, laps, v) : []) passes.push({ at: t0 + q.at, x0: 0, v: q.v ?? v, z: 130 });
  const end = t0 + (o.stopEarly ?? tot + 6);
  let idle = null,
    last = null;
  for (let i = 0; i < end * fps; i++) {
    const s = i / fps;
    if (o.freeze && s > t0 + o.freeze[0] * tot && s < t0 + o.freeze[0] * tot + o.freeze[1]) continue;
    const figs = [];
    if (s < t0) figs.push(...runner(dir * -50, D, { v: sc.dark, dir }));
    else
      for (const p of passes) {
        const x = p.x0 + p.v * (s - p.at);
        if (
          Math.abs(x) < reach &&
          (p.at !== t0 || s >= t0) &&
          !(o.hidden && p.me && p.at > t0 + 20 && Math.abs(s - p.at) < 3 && passes.indexOf(p) === o.hidden)
        )
          figs.push(
            ...runner(dir * x, D + (p.z ?? 0), { v: p.me ? sc.dark : 45, stride: x / 60, dir: dir * Math.sign(p.v) }),
          );
      }
    let f;
    if (!figs.length && idle && last === 0 && !o.shake) f = { ...idle[i % idle.length], t: 1000 * s };
    else {
      f = rec(sc.draw(figs, { sx: o.shake ? o.shake * Math.sin(s * 5) : 0 }), 1000 * s);
      if (!figs.length && last === 0 && f && !o.shake) (idle ||= []).push(f);
      if (idle && idle.length < 8 && !figs.length) {
        /* keep drawing until eight empty pictures are kept */
      }
    }
    last = figs.length;
    if (f) frames.push(f);
  }
  return {
    truth: done >= laps ? (50 + laps * lapM * 100) / v : null,
    res: page(165).computeAttemptResult(T, ATH, frames, fps, { trackLines: { lineX: X / sc.w, lapM } }),
  };
}
const c = (g, n, e, o, m) => test(K, g, n, e, r => run(r, o), m ?? 6);
c("Normal", "800 m in 160-300 s, alone, 200 or 400 m laps", "value", {});
c("Normal", "Very slow, 420 s", "value", { total: 420 });
c("Rules", "Stops one lap early", "reject", { lapsRun: 1, lapM: 400 });
c("Rules", "Stops one lap early (200 m laps)", "reject", { lapsRun: 3, lapM: 200 });
c("Others", "Somebody else runs past once, in the middle of a lap", "notgreen", {
  others: (t, l) => [{ at: (t / l) * 0.5 }],
});
c("Others", "Another runner 10 s behind, every lap", "notgreen", {
  others: (t, l) => Array.from({ length: l }, (_, k) => ({ at: (t / l) * (k + 1) + 10 })),
});
c("Others", "Another runner 10 s ahead, every lap", "notgreen", {
  others: (t, l) => Array.from({ length: l }, (_, k) => ({ at: (t / l) * (k + 1) - 10 })),
});
c("Others", "Teacher walks across the line 30 s after the start", "notgreen", { others: () => [{ at: 30, v: 130 }] });
c("Others", "Teacher walks across against the run", "value", { others: () => [{ at: 30, v: -130 }] });
c("Others", "One lap run, one person walks past: 400 m stored as 800 m", "reject", {
  lapM: 400,
  lapsRun: 1,
  others: t => [{ at: t * 0.8, v: 130 }],
});
c("Phone", "Picture frozen 20 s while the runner passes", "notgreen", { freeze: [0.48, 20], lapM: 400 });
c("Phone", "Picture frozen 20 s away from the line", "value", { freeze: [0.2, 20], lapM: 400 });
c("Phone", "6 pictures a second", "value", { fps: 6 });
c("Phone", "Hand-held", "notgreen", { shake: 1.5, fps: 26, total: 130 }, 3);
c("Picture", "Runner hidden behind someone on lap 1", "notgreen", { hidden: 1 });
