// "Go" only for an athlete who lies ready, and who the athlete is (src/tests/sit-ups/guide.js).
import { describe, it, expect } from "vitest";
import {
  newSitupGuide,
  stepSitupGuide,
  athleteOf,
  lockOn,
  levelled,
  LIE_MS,
  READY_MS,
  HANDS_HIDDEN_MS,
} from "@src/tests/sit-ups/guide.js";
import { LYING_FLAT, CURLED_UP, pose } from "../../helpers/gen.js";

const good = { postureOk: true, torsoDeg: 5, kneeDeg: 80, wristEar: 0.3 };
/** @param {(t: number) => any} f @param {number} to */
const run = (f, to) => {
  let g = newSitupGuide();
  const ev = /** @type {Array<[string, number]>} */ ([]);
  for (let t = 0; t <= to; t += 50) {
    const r = stepSitupGuide(g, f(t), t);
    g = r.guide;
    if (r.event) ev.push([r.event, t]);
  }
  return { g, ev };
};

describe("ready and go", () => {
  it("come only after lying ready for a while, in that order", () => {
    expect(run(() => good, 10000).ev).toEqual([
      ["ready", LIE_MS],
      ["go", LIE_MS + READY_MS],
    ]);
  });
  it.each([
    ["seen", null],
    ["flat", { ...good, torsoDeg: 40 }],
    ["knees", { ...good, kneeDeg: 130 }],
    ["hands", { ...good, wristEar: 0.9 }],
  ])("never come while something is wrong: %s", (why, f) => {
    const r = run(() => f, 20000);
    expect(r.ev).toEqual([]);
    expect(r.g.why).toBe(why);
  });
  it("sitting up after 'ready' takes it back; a slip of 0.2 s does not", () => {
    expect(run(t => (t > 2000 ? { ...good, torsoDeg: 50 } : good), 5000).ev.map(e => e[0])).toEqual(["ready", "lost"]);
    expect(run(t => (t > 2000 && t < 2200 ? null : good), 5000).ev.map(e => e[0])).toEqual(["ready", "go"]);
  });
  it("hands that are hidden, not wrong, hold it back only for a time", () => {
    expect(run(() => ({ ...good, wristEar: null }), 20000).ev[0]).toEqual(["ready", HANDS_HIDDEN_MS + LIE_MS]);
  });
});

/** Both sides of the body in the same place, moved sideways. @param {any} points @param {number} dx */
const both = (points, dx = 0) => {
  const p = pose(points);
  for (const [a, b] of [
    [11, 12],
    [23, 24],
    [25, 26],
    [27, 28],
  ])
    p[b] = { ...p[a] };
  return p.map(q => ({ ...q, x: q.x + dx }));
};
describe("who the athlete is", () => {
  const lying = both(LYING_FLAT),
    partner = both([
      [11, 0.74, 0.35],
      [23, 0.76, 0.6],
      [25, 0.7, 0.66],
      [27, 0.8, 0.68],
    ]);
  it("the one who lies, wherever they are in the list", () => {
    expect(athleteOf([partner, lying], 1000, 1000, null)).toBe(1);
    expect(athleteOf([partner], 1000, 1000, null)).toBe(-1);
  });
  it("after go the one with the hips in the same place, also sitting up; the partner alone is nobody", () => {
    const lock = lockOn(lying, 1000, 1000);
    expect(athleteOf([partner, both(CURLED_UP)], 1000, 1000, lock)).toBe(1);
    expect(athleteOf([partner], 1000, 1000, lock)).toBe(-1);
  });
});
it("a phone leaning sideways: the lean is taken out of the points", () => {
  const a = (8 * Math.PI) / 180,
    W = 1000,
    H = 1000,
    p = [
      { x: 0.3, y: 0.5 },
      { x: 0.7, y: 0.5 },
    ],
    turned = p.map(q => {
      const x = (q.x - 0.5) * W,
        y = (q.y - 0.5) * H;
      return { x: 0.5 + (x * Math.cos(a) + y * Math.sin(a)) / W, y: 0.5 + (-x * Math.sin(a) + y * Math.cos(a)) / H };
    });
  const back = levelled(turned, W, H, { fPx: 900, pitchUp: 0, roll: 8 });
  back.forEach((q, i) => {
    expect(q.x).toBeCloseTo(p[i].x, 6);
    expect(q.y).toBeCloseTo(p[i].y, 6);
  });
  expect(levelled(p, W, H, null)).toBe(p);
});
