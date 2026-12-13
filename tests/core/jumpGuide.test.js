import { describe, it, expect } from "vitest";
import { jumpSample, newGuide, stepGuide, GUIDE_STABLE_MS, GUIDE_HOLD_MS, GUIDE_AFTER_LANDING_MS } from "@src/core/jumpGuide.js";

const W = 720, H = 1280;
/** A full set of 33 points, all seen, side-on (shoulders almost on top of each other), the arm up or down. @param {{arm?: boolean, side?: boolean, footY?: number}} [o] */
function body(o = {}) {
  const lm = Array.from({ length: 33 }, () => ({ x: 0.5, y: 0.5, visibility: 0.9 }));
  const set = (/** @type {number} */ i, /** @type {number} */ x, /** @type {number} */ y) => { lm[i] = { x, y, visibility: 0.9 }; };
  const sx = o.side === false ? 0.2 : 0.02;
  set(11, 0.5 - sx, 0.3); set(12, 0.5 + sx, 0.3); set(23, 0.5 - sx / 2, 0.55); set(24, 0.5 + sx / 2, 0.55);
  const foot = o.footY ?? 0.9;
  set(27, 0.5, foot); set(28, 0.5, foot); set(25, 0.5, 0.72); set(26, 0.5, 0.72);
  set(29, 0.49, foot - 0.01); set(30, 0.49, foot - 0.01); set(31, 0.52, foot); set(32, 0.52, foot);
  set(15, 0.5, o.arm ? 0.12 : 0.5); set(16, 0.5, o.arm ? 0.12 : 0.5); set(19, 0.5, o.arm ? 0.1 : 0.52); set(20, 0.5, o.arm ? 0.1 : 0.52); set(13, 0.5, o.arm ? 0.2 : 0.4); set(14, 0.5, o.arm ? 0.2 : 0.4);
  return lm;
}
const cfg = { scaleSet: true, cmPerPx: 0.2 };
/** run the guide over samples at 60 ms. @param {Array<ReturnType<typeof jumpSample>>} samples @param {ReturnType<typeof newGuide>} [g0] @param {number} [t0] */
function run(samples, g0 = newGuide(), t0 = 0) {
  let g = g0, t = t0, last = stepGuide(g, samples[0], t, cfg);
  for (const s of samples) { t += 60; last = stepGuide(g, s, t, cfg); g = last.state; }
  return { ...last, t };
}
const rep = (/** @type {any} */ s, /** @type {number} */ ms) => Array.from({ length: Math.ceil(ms / 60) }, () => s);

describe("jumpSample", () => {
  it("reads a side-on athlete with the arm up", () => {
    const s = jumpSample(body({ arm: true }), W, H);
    expect(s).toMatchObject({ present: true, sideOn: true, armUp: true });
    expect(s.tipY).toBeCloseTo(0.1 * H, 0);
  });
  it("reads a front-facing athlete as not side-on, and arms down as not up", () => {
    expect(jumpSample(body({ side: false }), W, H).sideOn).toBe(false);
    expect(jumpSample(body(), W, H).armUp).toBe(false);
  });
  it("needs only the near side: the far side hidden does not make the athlete absent", () => {
    const lm = body({ arm: true });
    for (const i of [12, 24, 26, 28, 30, 32, 14, 16, 20]) lm[i] = { ...lm[i], visibility: 0.1 };
    expect(jumpSample(lm, W, H).present).toBe(true);
  });
  it("is absent with no points", () => {
    expect(jumpSample([], W, H).present).toBe(false);
  });
});

describe("stepGuide", () => {
  const side = jumpSample(body(), W, H), arm = jumpSample(body({ arm: true }), W, H), front = jumpSample(body({ side: false }), W, H);
  it("waits at the scale step until the scale is set", () => {
    const r = stepGuide(newGuide(), side, 0, { scaleSet: false, cmPerPx: 0.2 });
    expect(r.phase).toBe("scale"); expect(r.why).toBe("scale");
  });
  it("goes side -> arm only after the athlete has been side-on for the stable time, not on one frame", () => {
    expect(run(rep(side, 100)).phase).toBe("side");
    expect(run(rep(side, GUIDE_STABLE_MS + 300)).phase).toBe("arm");
  });
  it("tells a front-facing athlete to turn, and does not move on", () => {
    const r = run(rep(front, 1500)); expect(r.phase).toBe("side"); expect(r.why).toBe("side");
  });
  it("runs the hold timer once the arm is up and counts it down to the jump", () => {
    const toArm = run(rep(side, 900));
    const hold = run(rep(arm, GUIDE_STABLE_MS + 300), toArm.state, toArm.t);
    expect(hold.phase).toBe("hold");
    const mid = run(rep(arm, 600), hold.state, hold.t);
    expect(mid.holdLeftMs).toBeGreaterThan(0); expect(mid.holdLeftMs).toBeLessThan(GUIDE_HOLD_MS);
    const jump = run(rep(arm, GUIDE_HOLD_MS), mid.state, mid.t);
    expect(jump.phase).toBe("jump");
  });
  it("puts the athlete back one step when the arm comes down during the hold", () => {
    const toHold = run([...rep(side, 900), ...rep(arm, 800)]);
    expect(toHold.phase).toBe("hold");
    expect(run(rep(side, 200), toHold.state, toHold.t).phase).toBe("arm");
  });
  it("sees take-off and landing, then finishes after the settle time", () => {
    let r = run([...rep(side, 900), ...rep(arm, 800), ...rep(arm, GUIDE_HOLD_MS + 300)]);
    expect(r.phase).toBe("jump");
    const up = jumpSample(body({ arm: true, footY: 0.8 }), W, H), down = jumpSample(body({ arm: true }), W, H);
    r = run(rep(up, 300), r.state, r.t); expect(r.phase).toBe("jump");
    r = run(rep(down, 120), r.state, r.t); expect(r.phase).toBe("landed");
    r = run(rep(down, GUIDE_AFTER_LANDING_MS + 200), r.state, r.t); expect(r.phase).toBe("done");
  });
});
