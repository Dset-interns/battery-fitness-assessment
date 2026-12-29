// @ts-nocheck
// The older reading of a throw, from the live frames (the fallback).
import { BALL_GREEN_FRAME_MS } from "../../scoring/bands.js";
import { median } from "../../shared/numeric.js";
import { FLIGHT_MIN_FALL_M, FLIGHT_SCALE_MAX_OFF, FLIGHT_SCALE_RANGE, ontoTape, readFlight } from "./measure.js";

// The older reading of a throw: where the ball first lands, read against a marker of known distance. A fixed phone
// sees the throw line and the lane; the distance between line and marker gives the scale along the lane. All
// coordinates are fractions of the frame width.
// fr: [{t (ms), blobs, fg}], L: {lineX, lineY, refX, refY, refM}
export function ballAnalyze(fr, L) {
  if (!L || L.lineX == null || L.refX == null || !(L.refM > 0)) return { err: "lines" };
  const span = L.refX - L.lineX;
  const dir = Math.sign(span);
  if (!dir || Math.abs(span) < 0.15) return { err: "lines" };
  if (fr.length < 10) return { err: "short" };
  const dts = [];
  for (let i = 1; i < fr.length; i++) if (fr[i].t > fr[i - 1].t) dts.push(fr[i].t - fr[i - 1].t);
  const frameMs = median(dts) || 33.3;
  if (median(fr.slice(0, 8).map(f => f.fg || 0)) > 0.15) return { err: "shake", frameMs };
  const pxm = Math.abs(span) / L.refM;
  const diam = 0.22 * pxm; // frame widths per metre, ball diameter
  const gate = 20 * (frameMs / 1000) * pxm + 2 * diam;
  const tracks = [];
  fr.forEach((f, i) => {
    for (const b of f.blobs || []) {
      let best = null;
      let bd = 1e9;
      for (const tr of tracks) {
        const last = tr[tr.length - 1];
        if (i - last.i > 4 || last.i === i) continue;
        const gap = i - last.i;
        const p2 = tr.length > 1 ? tr[tr.length - 2] : null;
        const vx = p2 ? (last.x - p2.x) / (last.i - p2.i) : 0;
        const vy = p2 ? (last.y - p2.y) / (last.i - p2.i) : 0;
        const d = Math.hypot(b.x - (last.x + vx * gap), b.y - (last.y + vy * gap));
        if (d < gate && d < bd && (b.x - last.x) * dir > -0.5 * diam) {
          best = tr;
          bd = d;
        }
      }
      const pt = { i, t: f.t, x: b.x, y: b.y, y0: b.y0, y1: b.y1 };
      if (best) best.push(pt);
      else tracks.push([pt]);
    }
  });
  let tr = null;
  let bs = 0;
  for (const k of tracks) {
    if (k.length < 4) continue;
    const prog = ((k[k.length - 1].x - k[0].x) * dir) / pxm;
    if (prog < 0.8) continue;
    if (k.length * prog > bs) {
      bs = k.length * prog;
      tr = k;
    }
  }
  if (!tr) return { err: "noball", frameMs };
  const G = x => L.lineY + ((L.refY - L.lineY) * (x - L.lineX)) / span;
  const tol = 0.3 * diam;
  let k = -1;
  for (let j = 1; j < tr.length; j++)
    if (tr[j].y1 >= G(tr[j].x) - tol && tr[j].y >= tr[j - 1].y - 0.2 * diam) {
      k = j;
      break;
    }
  // The touch and the scale from the ball's own fall (src/tests/ball-throw/measure.js): it does not lean on the ground
  // line, which only holds on the tape
  const fl0 = readFlight(tr, FLIGHT_MIN_FALL_M * pxm);
  const r0 = fl0 ? fl0.perM / pxm : 0;
  const fl = r0 >= FLIGHT_SCALE_RANGE[0] && r0 <= FLIGHT_SCALE_RANGE[1] ? fl0 : null;
  const ratio = fl ? r0 : null;
  const beside = ratio !== null && Math.abs(ratio - 1) > FLIGHT_SCALE_MAX_OFF;
  if (fl && (k < 0 || beside)) {
    const xLand = beside ? ontoTape(fl.x, ratio) : fl.x;
    const m = ((xLand - L.lineX) * dir) / pxm;
    if (m < 1.2 || m > 25) return { err: "range", m, frameMs };
    const beyond = m > 1.6 * L.refM;
    const sparse = fl.points < 4;
    return { m, landT: fl.t, xLand, frameMs, airPoints: fl.points, beyond, sparse, beside: true, ratio, amber: true };
  }
  if (k < 0) return { err: "noland", frameMs, points: tr.length };
  const a = tr[k - 1];
  const b = tr[k];
  const ba = a.y1 - G(a.x);
  const bb = b.y1 - G(b.x);
  const f = Math.min(1, Math.max(0, (0 - ba) / (bb - ba || 1e-9)));
  const xLand = a.x + f * (b.x - a.x);
  const landT = a.t + f * (b.t - a.t);
  const m = ((xLand - L.lineX) * dir) / pxm;
  if (m < 1.2 || m > 25) return { err: "range", m, frameMs };
  const beyond = m > 1.6 * L.refM;
  const sparse = k < 4 || b.i - a.i > 2;
  return {
    m,
    landT,
    xLand,
    frameMs,
    airPoints: k,
    beyond,
    sparse,
    beside: false,
    ratio,
    amber: beyond || sparse || frameMs > BALL_GREEN_FRAME_MS,
  };
}
