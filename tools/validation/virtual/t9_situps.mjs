// @ts-nocheck: a simulator script, run by hand (node tools/validation/virtual/run.mjs)
import { test, page, ATH, camera, landmarks, mask, ease } from "./world.mjs";
const K = "sit_ups",
  T = { key: K, number: 9, attempts: 1, unit: "reps", mode: "AI" };
// Lying side-on, head at -x, feet at +x. Each rep: {start, dur, curl, ...what is wrong with it}. Truth: the reps that
// are right under the handbook and finished by 45 s.
function run(r, o = {}) {
  const S = r.range(140, 185),
    D = r.range(210, 250),
    fps = o.fps ?? 20,
    cam = camera({ W: 1280, H: 720, h: o.h ?? 40, x: 10, yaw: o.yaw ?? 0, pitch: o.pitch ?? 0, roll: o.roll ?? 0 }),
    dir = r.u() < 0.5 ? 1 : -1;
  const per = o.period ?? r.range(1.6, 2.6),
    reps = [],
    go = 3,
    L = page(o.noHeight ? null : S),
    frames = [];
  let s0 = go + 0.5,
    k = 0;
  while (s0 < go + 46) {
    const p = per * r.range(0.94, 1.06);
    reps.push({
      start: s0,
      dur: p * (o.active ?? 0.88),
      k,
      bad: o.badEvery ? k % o.badEvery === o.badEvery - 1 : !!o.bad,
    });
    s0 += p;
    k++;
    if (o.max && k >= o.max) break;
  }
  const good = q => !q.bad && q.start + 0.85 * q.dur <= go + 45,
    torso = 0.288 * S,
    fem = 0.245 * S,
    tib = 0.246 * S,
    ua = 0.186 * S,
    fa = 0.146 * S,
    kneeDeg = o.knee ?? 80;
  const dHA = Math.sqrt(fem * fem + tib * tib - 2 * fem * tib * Math.cos((kneeDeg * Math.PI) / 180)),
    aa = (fem * fem - tib * tib + dHA * dHA) / (2 * dHA),
    hh = Math.sqrt(Math.max(0, fem * fem - aa * aa));
  for (let i = 0; i < (go + 47) * fps; i++) {
    const s = i / fps,
      q = reps.find(z => s >= z.start && s <= z.start + z.dur),
      u = q ? (s - q.start) / q.dur : 0,
      w = q ? (1 - Math.cos(2 * Math.PI * u)) / 2 : 0,
      x = q && q.bad ? o.bad || o.badKind : null;
    const last = [...reps].reverse().find(z => z.start <= s),
      prevBad = q && u < 0.5 ? reps[q.k - 1] : last,
      src = q && u >= 0.5 ? q : prevBad,
      flat = o.badKind && o.badKind.flat && src && src.bad ? o.badKind.flat : 4,
      top = x && x.top ? x.top : (o.top ?? 78),
      th = ((flat + (top - flat) * w) * Math.PI) / 180,
      hip = { x: 0, y: 11 },
      sh = { x: -torso * Math.cos(th), y: 11 + torso * Math.sin(th) };
    const an = { x: Math.sqrt(Math.max(0, dHA * dHA - 9)), y: 8 },
      kn = { x: aa, y: 10 + hh },
      ear = { x: sh.x - 17 * Math.cos(th) + 5, y: sh.y + 17 * Math.sin(th) },
      dk = Math.hypot(kn.x - sh.x, kn.y - sh.y),
      tk = { x: (kn.x - sh.x) / dk, y: (kn.y - sh.y) / dk },
      kk = ease(w * (o.follow === "forward" ? 2.2 : 1.1));
    // the elbow lies on the floor beside the head when flat; at the top it reaches to the knee (gap: how many cm short)
    const reach = Math.min(ua, Math.max(0, dk - 6 - (x && x.gap ? x.gap : 0))),
      lying = !o.follow ? 4 : 4 + (sh.y - 11 - torso * Math.sin((4 * Math.PI) / 180)),
      el = {
        x: (1 - kk) * (sh.x + 0.15 * ua) + kk * (sh.x + tk.x * reach),
        y: (1 - kk) * lying + kk * (sh.y + tk.y * reach),
      };
    if (x && x.push && u < 0.5) {
      const e = ease((u - 0.3) / 0.2);
      el.y = (1 - e) * 3 + e * el.y;
      el.x = (1 - e) * (sh.x - 5) + e * el.x;
    }
    const up = o.badKind && o.badKind.elbowUp;
    if (
      up &&
      ((q && q.bad && u > 0.75) ||
        (last && (!q || u < 0.3) && (q ? reps[q.k - 1] : last) && (q ? reps[q.k - 1] : last).bad))
    )
      el.y = Math.max(el.y, 22); // up until the next rise has begun
    let wr = { x: ear.x - 4, y: ear.y - 3 };
    if (x && x.hands) wr = { x: sh.x + tk.x * (ua + fa) * 0.9, y: sh.y + tk.y * (ua + fa) * 0.9 };
    const J = {},
      put = (a, b, p) => {
        J[a] = { x: dir * p.x, y: p.y, z: D - 9 };
        J[b] = { x: dir * p.x, y: p.y, z: D + 9 };
      };
    put(23, 24, hip);
    put(11, 12, sh);
    put(25, 26, kn);
    put(27, 28, an);
    put(29, 30, { x: an.x - 4, y: 2 });
    put(31, 32, { x: an.x + 16, y: 3 });
    put(13, 14, el);
    put(15, 16, wr);
    put(7, 8, ear);
    put(17, 18, wr);
    put(19, 20, wr);
    put(21, 22, wr);
    for (const [a, b] of [
      [1, 4],
      [2, 5],
      [3, 6],
      [9, 10],
    ])
      put(a, b, { x: ear.x + 2, y: ear.y + 7 });
    J[0] = { x: dir * (ear.x + 3), y: ear.y + 9, z: D };
    const near = 1,
      vis = {};
    for (let z = 1; z < 33; z++) vis[z] = (z % 2 === 1) === (near === 1) ? 0.95 : 0.3;
    vis[0] = 0.95;
    vis[2] = 0.9;
    vis[7] = 0.95;
    if (o.hide) for (const z of o.hide) vis[z] = 0.1;
    const lm = landmarks(cam, J, { jitter: o.jitter ?? 1.2, r, vis }),
      t = (i * 1000) / fps,
      P = p => ({ x: dir * p.x, y: p.y, z: D });
    const m =
      o.noMask || !(w > 0.6) || s > go + 12
        ? null
        : mask(
            cam,
            [
              { a: P(hip), b: P(sh), r: 11 },
              { a: P(hip), b: P(kn), r: 7 },
              { a: P(kn), b: P(an), r: 5 },
            ],
            640,
            360,
          );
    if (o.gap && s > go + o.gap[0] && s < go + o.gap[1]) {
      frames.push({ postureOk: false, t });
      continue;
    }
    if (o.drop && r.u() < o.drop) continue;
    frames.push({ ...L.evaluateLiveFrame(K, lm, m, cam.W, cam.H, null, ATH), t });
  }
  const lost = o.gap ? q => q.start + q.dur > go + o.gap[0] && q.start < go + o.gap[1] : () => false;
  return {
    truth: o.none ? 0 : reps.filter(good).length,
    extra: { lost: reps.filter(lost).length },
    res: L.computeAttemptResult(T, ATH, frames, fps, null, { goMs: go * 1000 }),
  };
}
const c = (g, n, e, o, m) => test(K, g, n, e, r => run(r, o), m ?? 10);
c("Elbow", "Elbows come down together with the back, 1.1 s, 30 pictures a second", "value", {
  period: 1.1,
  fps: 30,
  follow: "forward",
});
c("Normal", "Steady set, 17-28 reps", "value", {});
c("Normal", "Fast set, one every 1.1 s (about 40)", "value", { period: 1.1 });
c("Normal", "Very fast, one every 0.8 s", "value", { period: 0.8 });
c("Normal", "Slow, one every 4 s", "value", { period: 4 });
c("Normal", "Slow, one every 4 s, 30 pictures a second", "value", { period: 4, fps: 30 });
c("Normal", "Handbook position: heels about 25 cm from the buttocks (knee 52)", "value", { knee: 52 });
for (const q of [30, 35, 40, 45, 60]) c("Heels", `Knees at ${q} degrees, all reps right`, "value", { knee: q });
for (const q of [1.1, 1.4, 1.8, 2.5])
  c("Elbow", `Elbows come down together with the back, one rep every ${q} s`, "value", {
    period: q,
    follow: "forward",
  });
c("Elbow", "Elbow rises exactly with the shoulder at first", "value", { follow: "shoulder" });
c("Elbow", "Elbow rises with the shoulder, phone leaning 3 degrees", "value", { follow: "shoulder", roll: 3 });
c("Normal", "No pause on the floor", "value", { active: 1 });
for (const f of [8, 12, 15, 30])
  c("Phone", `${f} pictures a second, one rep every 1.1 s`, "value", { fps: f, period: 1.1 });
c("Phone", "30 % of the pictures lost", "value", { drop: 0.3 });
for (const y of [10, 20, 30]) c("Phone", `Phone turned ${y} degrees from side-on`, "value", { yaw: y });
c("Phone", "Phone high (130 cm), looking down 24 degrees", "value", { h: 130, pitch: -24 });
for (const q of [-3, 3]) c("Phone", `Phone leaning ${q} degrees`, "value", { roll: q });
c("Phone", "Phone leaning 6 degrees", "value", { roll: 6 });
c("Picture", "Noisy body points (4 px)", "value", { jitter: 4 });
c("Picture", "Noisy body points (8 px)", "value", { jitter: 8 });
c("Picture", "Out of view for 10 s", "notgreen", { gap: [15, 25] });
c("Picture", "Out of view for 10 s, heels close", "notgreen", { gap: [15, 25], knee: 30 });
c("Picture", "Out of view for 20 s", "notgreen", { gap: [15, 35] });
c("Picture", "Elbow hidden", "notgreen", { hide: [13, 14] });
c("Picture", "Ear or wrist hidden", "notgreen", { hide: [15, 16] });
c("Picture", "No outline", "notgreen", { noMask: true });
c("Rules", "Every 3rd rep: hands off the neck", "value", { badEvery: 3, badKind: { hands: true } });
c("Rules", "Every 3rd rep: comes up only to 40 degrees", "value", { badEvery: 3, badKind: { top: 40 } });
c("Rules", "Every 3rd rep: does not go back flat (30 degrees)", "value", { badEvery: 3, badKind: { flat: 30 } });
c("Rules", "Every 3rd rep: elbow pushes off the floor", "value", { badEvery: 3, badKind: { push: true } });
c("Rules", "Every 3rd rep: elbow not back on the floor", "value", { badEvery: 3, badKind: { elbowUp: true } });
for (const gp of [8, 15, 25])
  c("Rules", `Every 3rd rep: elbows stop ${gp} cm short of the knees`, "value", { badEvery: 3, badKind: { gap: gp } });
c("Rules", "Whole set with hands off the neck", "reject", { bad: { hands: true }, none: true });
c("Rules", "Knees at 100 degrees", "notgreen", { knee: 100 });
c("Rules", "Legs almost straight (150 degrees)", "notgreen", { knee: 150 });
c("Rules", "No height measured (heel check has no scale)", "notgreen", { noHeight: true });
c("Rules", "Rises to 60 degrees only (elbows can touch)", "value", { top: 60 });
