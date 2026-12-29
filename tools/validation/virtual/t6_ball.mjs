// @ts-nocheck: a simulator script, run by hand (node tools/validation/virtual/run.mjs)
import { test, page, ATH, ease } from "./world.mjs";
import { scene, runner } from "./scene.mjs";
import { ballBlobs, ballGeom } from "./ballSpots.mjs";
import { sprShift } from "../../../web/src/vision/frameMotion.js";
const K = "medicine_ball_throw",
  T = { key: K, number: 6, attempts: 3, unit: "cm", mode: "AI" };
// Line at x = 0, throw toward +x. Truth: from the line to the point where the ball first touches the ground.
function run(r, o = {}) {
  const D = o.D ?? r.range(1200, 1500),
    dist = (o.dist ?? r.range(4, 10)) * 100,
    dir = r.u() < 0.5 ? 1 : -1,
    sc = scene(r, { w: 512, D, h: o.h ?? 130, x: dir * (o.camX ?? 550), noise: o.noise ?? 2, yaw: o.yaw ?? 0 }),
    fps = o.fps ?? 30,
    L = page(165),
    rad = o.rad ?? 9.5,
    refM = o.refM ?? 8,
    P = p => sc.cam.project(p),
    w = sc.w;
  const a = P({ x: 0, y: 0, z: D }),
    b = P({ x: dir * refM * 100, y: 0, z: D }),
    lines = o.noLines
      ? null
      : { lineX: a.x / w, lineY: a.y / w, refX: b.x / w + (o.refErr ?? 0) / 100, refY: b.y / w, refM };
  const t0 = o.t0 ?? 2,
    ang = ((o.ang ?? r.range(35, 50)) * Math.PI) / 180,
    x0 = o.release ?? -20,
    y0 = 200;
  let v = 300;
  const fall = V => {
    const vy = V * Math.sin(ang),
      t = (vy + Math.sqrt(vy * vy + 2 * 981 * (y0 - rad))) / 981;
    return [t, x0 + V * Math.cos(ang) * t];
  };
  while (fall(v)[1] < dist) v += 0.5;
  const tf = fall(v)[0],
    vx = v * Math.cos(ang),
    side = o.side ?? 0;
  const ball = u => {
    if (u < 0) return { x: x0 - 30, y: 100 + 60 * Math.sin(u * 4), z: D };
    if (u < tf) return { x: x0 + vx * u, y: y0 + v * Math.sin(ang) * u - 490.5 * u * u, z: D + (side * u) / tf };
    const q = u - tf,
      vb = 140;
    return {
      x: dist + 0.45 * vx * (1 - Math.exp(-q)),
      y: rad + Math.max(0, q < (2 * vb) / 981 ? vb * q - 490.5 * q * q : 0),
      z: D + side,
    };
  };
  const who = s => {
      const u = s - t0,
        f = o.fallOver ? o.fallOver * ease(u / 0.8) : 0;
      return runner(dir * (-25 + f), D, { v: 40, crouch: u < -0.3 && u > -1 ? 40 : 0 });
    },
    geo = lines && ballGeom(lines, w),
    shake = !!o.shake,
    first = sc.draw(who(0)),
    bg = Float32Array.from(first.g),
    frames = [];
  for (let k = 0; k < 40; k++) {
    const p = sc.draw(who(0));
    for (let i = 0; i < bg.length; i++) bg[i] += (p.g[i] - bg[i]) * 0.05;
  }
  for (let i = 0; i < (t0 + tf + 1.2) * fps; i++) {
    const s = i / fps;
    if (o.drop && r.u() < o.drop) continue;
    const figs = who(s);
    const sub = 3;
    for (let q = 0; q < sub; q++) {
      const p = ball(s - t0 + (q / sub) * (o.expo ?? 0.012));
      figs.push({
        a: { x: dir * p.x, y: p.y, z: p.z },
        b: { x: dir * p.x, y: p.y, z: p.z },
        r: rad,
        v: o.ballV ?? 30,
        alpha: q === 0 ? 0.6 : 0.6,
      });
    }
    if (o.walker) figs.push(...runner(dir * (700 - 60 * s), D + 150, { v: 45, stride: s * 6 }));
    if (o.bird && s > 0.6)
      figs.push({
        a: { x: dir * (100 + 500 * (s - 0.6)), y: 400 - 80 * (s - 0.6), z: D },
        b: { x: dir * (115 + 500 * (s - 0.6)), y: 400 - 80 * (s - 0.6), z: D },
        r: 8,
        v: 30,
      });
    const sh = shake ? o.shake * Math.sin(s * 6) : 0,
      pic = sc.draw(figs, { sx: sh, light: o.cloud ? 35 * ease((s - 1) / 1.5) : 0 });
    pic.G = shake ? sprShift(first, pic) : { x: 0, y: 0 };
    const q = geo ? ballBlobs(pic, bg, geo) : { blobs: [], fg: 0 };
    frames.push({ postureOk: true, t: 1000 * s, blobs: q.blobs, fg: q.fg, gx: pic.G.x / w });
  }
  return { truth: dist, res: L.computeAttemptResult(T, ATH, frames, fps, { trackLines: lines }) };
}
const c = (g, n, e, o, m) => test(K, g, n, e, r => run(r, o), m ?? 12);
c("Normal", "Throws of 4-10 m along the tape", "value", {});
c("Normal", "Short throw, 2.5 m", "value", { dist: 2.5, refM: 5 });
c("Normal", "High throw (60 degrees)", "value", { ang: 60 });
c("Normal", "Flat throw (15 degrees)", "value", { ang: 15 });
c("Normal", "Small 1 kg ball (16 cm)", "value", { rad: 8 });
for (const z of [-150, -75, 75, 150])
  c(
    "Student",
    `Ball lands ${Math.abs(z) / 100} m ${z < 0 ? "nearer to" : "further from"} the phone than the tape`,
    "value",
    { side: z },
  );
c("Student", "Athlete falls 1.5 m over the line after the throw", "value", { fallOver: 150 });
c("Student", "Athlete runs 3 m after the ball", "value", { fallOver: 300 });
for (const f of [10, 15, 20, 60]) c("Phone", `${f} pictures a second`, "value", { fps: f });
c("Phone", "30 % of the pictures lost", "value", { drop: 0.3 });
c("Phone", "Hand-held", "notgreen", { shake: 1.5 });
c("Phone", "Phone turned 5 degrees", "value", { yaw: 5 });
c("Phone", "Phone turned 10 degrees", "value", { yaw: 10 });
c("Phone", "Phone low (60 cm)", "value", { h: 60 });
c("Set-up", "Lines not set", "reject", { noLines: true });
c("Set-up", "Marker tapped 1 % of the picture off", "value", { refErr: 1 });
c("Set-up", "Marker at 5 m, throw 9 m", "notgreen", { refM: 5, dist: 9 });
c("Picture", "Ball close to the background colour", "value", { ballV: 85 });
c("Picture", "Slow shutter (dark day), ball smeared", "value", { expo: 0.033 });
c("Picture", "Cloud passes during the throw", "notgreen", { cloud: true });
c("Others", "Someone walks behind the lane", "notgreen", { walker: true });
c("Others", "A bird crosses first", "notgreen", { bird: true });
