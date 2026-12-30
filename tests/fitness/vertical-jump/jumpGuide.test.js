// The guided steps of the vertical jump, and which part of the clip is read (src/tests/vertical-jump/guide.js).
import { describe, it, expect } from "vitest";
import { SIDE_ON_MAX_SHOULDER_RATIO } from "@src/tests/shared/sideOn.js";
import {
  newGuide,
  stepGuide,
  GUIDE_STABLE_MS,
  GUIDE_HOLD_MS,
  GUIDE_AFTER_LANDING_MS,
  GUIDE_LOSS_GRACE_MS,
  GUIDE_HEEL_RESET_MS,
} from "@src/tests/vertical-jump/guide.js";
import {
  readWindow,
  READ_ARM_BEFORE_MAX_MS,
  READ_BEFORE_HOLD_MS,
  READ_AFTER_LANDING_MS,
} from "@src/tests/vertical-jump/readWindow.js";
import { jumpSample } from "@src/tests/vertical-jump/sample.js";

const W = 720,
  H = 1280;
/**
 * A full set of 33 points, all seen, side-on (shoulders almost on top of each other), the arm up or down.
 * @param {{arm?: boolean, side?: boolean, footY?: number}} [o]
 */
function body(o = {}) {
  const lm = Array.from({ length: 33 }, () => ({ x: 0.5, y: 0.5, visibility: 0.9 }));
  const set = (/** @type {number} */ i, /** @type {number} */ x, /** @type {number} */ y) => {
    lm[i] = { x, y, visibility: 0.9 };
  };
  const sx = o.side === false ? 0.2 : 0.02;
  set(11, 0.5 - sx, 0.3);
  set(12, 0.5 + sx, 0.3);
  set(23, 0.5 - sx / 2, 0.55);
  set(24, 0.5 + sx / 2, 0.55);
  const foot = o.footY ?? 0.9;
  set(27, 0.5, foot);
  set(28, 0.5, foot);
  set(25, 0.5, 0.72);
  set(26, 0.5, 0.72);
  set(29, 0.49, foot - 0.01);
  set(30, 0.49, foot - 0.01);
  set(31, 0.52, foot);
  set(32, 0.52, foot);
  set(15, 0.5, o.arm ? 0.12 : 0.5);
  set(16, 0.5, o.arm ? 0.12 : 0.5);
  set(19, 0.5, o.arm ? 0.1 : 0.52);
  set(20, 0.5, o.arm ? 0.1 : 0.52);
  set(13, 0.5, o.arm ? 0.2 : 0.4);
  set(14, 0.5, o.arm ? 0.2 : 0.4);
  return lm;
}
const cfg = { scaleSet: true, cmPerPx: 0.2 };
/**
 * run the guide over samples at 60 ms.
 * @param {Array<ReturnType<typeof jumpSample>>} samples
 * @param {ReturnType<typeof newGuide>} [g0]
 * @param {number} [t0]
 */
function run(samples, g0 = newGuide(), t0 = 0) {
  let g = g0,
    t = t0,
    last = stepGuide(g, samples[0], t, cfg);
  for (const s of samples) {
    t += 60;
    last = stepGuide(g, s, t, cfg);
    g = last.state;
  }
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
  it("sees the arm raised on the far side of the body, whose points are less clear, as the arm up", () => {
    const lm = body(); // arms down on both sides, then only the right (far) arm up with low visibility
    lm[16] = { x: 0.5, y: 0.12, visibility: 0.35 };
    lm[20] = { x: 0.5, y: 0.1, visibility: 0.35 };
    const s = jumpSample(lm, W, H);
    expect(s.armUp).toBe(true);
    expect(s.tipY).toBeCloseTo(0.1 * H, 0);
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
  const side = jumpSample(body(), W, H),
    arm = jumpSample(body({ arm: true }), W, H),
    front = jumpSample(body({ side: false }), W, H);
  it("waits at the scale step until the scale is set", () => {
    const r = stepGuide(newGuide(), side, 0, { scaleSet: false, cmPerPx: 0.2 });
    expect(r.phase).toBe("scale");
    expect(r.why).toBe("scale");
  });
  it("goes side -> arm only after the athlete has been side-on for the stable time, not on one frame", () => {
    expect(run(rep(side, 100)).phase).toBe("side");
    expect(run(rep(side, GUIDE_STABLE_MS + 300)).phase).toBe("arm");
  });
  it("holds a front-facing athlete at the first step, asking them to turn, and moves on once side-on", () => {
    const r = run(rep(front, 1500));
    expect(r.phase).toBe("side");
    expect(r.why).toBe("side");
    expect(run(rep(side, 700)).phase).toBe("arm");
  });
  it("does not send the athlete back for a small turn of the shoulders when the arm goes up, but does for a full turn to the camera", () => {
    const toHold = run([...rep(side, 900), ...rep(arm, 800)]);
    expect(toHold.phase).toBe("hold");
    const slight = { ...arm, sideOn: false, sideRatio: SIDE_ON_MAX_SHOULDER_RATIO * 1.3 };
    expect(["hold", "jump"]).toContain(run(rep(slight, 900), toHold.state, toHold.t).phase);
    const full = jumpSample(body({ arm: true, side: false }), W, H);
    expect(run(rep(full, GUIDE_LOSS_GRACE_MS + 300), toHold.state, toHold.t).phase).toBe("side");
  });
  it("does not take one jittery frame of the ankle for a jump, and gives five seconds to jump", () => {
    let r = run([...rep(side, 900), ...rep(arm, 800), ...rep(arm, GUIDE_HOLD_MS + 300)]);
    expect(r.phase).toBe("jump");
    const blip = jumpSample(body({ arm: true, footY: 0.8 }), W, H),
      down = jumpSample(body({ arm: true }), W, H);
    r = run([blip, down, down, down], r.state, r.t);
    expect(r.phase).toBe("jump");
    expect(r.jumpLeftMs).toBeLessThanOrEqual(5000);
    expect(r.jumpLeftMs).toBeGreaterThan(4000);
    const late = run(rep(down, 5400), r.state, r.t);
    expect(late.phase).not.toBe("jump"); // the five seconds ran out: back to the arm step, which a raised arm passes at once
  });
  it("counts down the time left to jump after the hold", () => {
    const r = run([...rep(side, 900), ...rep(arm, 800), ...rep(arm, GUIDE_HOLD_MS + 300)]);
    expect(r.phase).toBe("jump");
    const s1 = stepGuide(r.state, arm, r.t + 60, cfg);
    expect(s1.jumpLeftMs).toBeGreaterThan(4000);
    expect(s1.jumpLeftMs).toBeLessThanOrEqual(6000);
  });
  it("runs the hold timer once the arm is up and counts it down to the jump", () => {
    const toArm = run(rep(side, 900));
    const hold = run(rep(arm, GUIDE_STABLE_MS + 300), toArm.state, toArm.t);
    expect(hold.phase).toBe("hold");
    const mid = run(rep(arm, 600), hold.state, hold.t);
    expect(mid.holdLeftMs).toBeGreaterThan(0);
    expect(mid.holdLeftMs).toBeLessThan(GUIDE_HOLD_MS);
    const jump = run(rep(arm, GUIDE_HOLD_MS), mid.state, mid.t);
    expect(jump.phase).toBe("jump");
  });
  it("puts the athlete back one step when the arm comes down during the hold", () => {
    const toHold = run([...rep(side, 900), ...rep(arm, 800)]);
    expect(toHold.phase).toBe("hold");
    expect(run(rep(side, GUIDE_LOSS_GRACE_MS + 300), toHold.state, toHold.t).phase).toBe("arm");
  });
  it("does not send the athlete back for a dropout shorter than the grace time (a noisy frame or two)", () => {
    const toHold = run([...rep(side, 900), ...rep(arm, 800)]);
    expect(toHold.phase).toBe("hold");
    const blip = run(rep(side, 180), toHold.state, toHold.t);
    expect(blip.phase).toBe("hold");
    expect(run(rep(arm, 300), blip.state, blip.t).phase).toBe("hold");
  });
  it("does not restart the hold timer for a heel point that flickers, only for heels up for a while", () => {
    const up = jumpSample(body({ arm: true }), W, H);
    up.heelRaisePx = 40; // 8 cm at 0.2 cm/px: over the limit
    const toHold = run([...rep(side, 900), ...rep(arm, 800)]);
    const a = run(rep(up, 180), toHold.state, toHold.t);
    expect(a.holdLeftMs).toBeLessThan(toHold.holdLeftMs ?? Infinity); // a short flicker: the timer went on counting down
    const c = run(rep(up, GUIDE_HEEL_RESET_MS + 200), a.state, a.t);
    expect(c.why).toBe("heels");
    expect(c.holdLeftMs ?? 0).toBeGreaterThan(1000); // heels up for a while: the timer started again
  });
  it("sees take-off and landing, then finishes after the settle time", () => {
    let r = run([...rep(side, 900), ...rep(arm, 800), ...rep(arm, GUIDE_HOLD_MS + 300)]);
    expect(r.phase).toBe("jump");
    const up = jumpSample(body({ arm: true, footY: 0.8 }), W, H),
      down = jumpSample(body({ arm: true }), W, H);
    r = run(rep(up, 300), r.state, r.t);
    expect(r.phase).toBe("jump");
    r = run(rep(down, 240), r.state, r.t);
    expect(r.phase).toBe("landed");
    r = run(rep(down, GUIDE_AFTER_LANDING_MS + 200), r.state, r.t);
    expect(r.phase).toBe("done");
  });
});

describe("readWindow", () => {
  it("is from just before the hold to just after the landing, with every frame read from the start of the jump step", () => {
    const w = readWindow({ start: 100000, hold: 108000, jump: 109500, landed: 112000 }, 30000);
    expect(w).toEqual({ fromMs: 8000 - READ_BEFORE_HOLD_MS, strideUntilMs: 9500, toMs: 12000 + READ_AFTER_LANDING_MS });
  });
  it("starts at the moment the athlete stood ready with the arm down, but no more than four seconds before the hold", () => {
    expect(readWindow({ start: 100000, arm: 105000, hold: 108000, jump: 109500, landed: 112000 }, 30000)?.fromMs).toBe(
      5000 - READ_BEFORE_HOLD_MS,
    );
    expect(readWindow({ start: 100000, arm: 101000, hold: 108000, jump: 109500, landed: 112000 }, 30000)?.fromMs).toBe(
      8000 - READ_ARM_BEFORE_MAX_MS - READ_BEFORE_HOLD_MS,
    );
  });
  it("starts at zero when the hold began early, and ends at the end of the clip when the landing was late", () => {
    expect(readWindow({ start: 0, hold: 100, jump: 1600, landed: 9800 }, 10000)).toEqual({
      fromMs: 0,
      strideUntilMs: 1600,
      toMs: 10000,
    });
  });
  it("reads the tail of the clip (null) when the guide did not see a hold followed by a landing", () => {
    expect(readWindow({ start: 0, hold: null, jump: null, landed: 5000 }, 9000)).toBe(null);
    expect(readWindow({ start: 0, hold: 5000, jump: null, landed: null }, 9000)).toBe(null);
    expect(readWindow({ start: 0, hold: 6000, jump: 7000, landed: 5000 }, 9000)).toBe(null);
    expect(readWindow({ start: 0, hold: 20000, jump: 21000, landed: 22000 }, 9000)).toBe(null);
  });

  describe("the hold step timer", () => {
    const side = jumpSample(body({ arm: false }), W, H),
      arm = jumpSample(body({ arm: true }), W, H);
    const toHold = () => run([...rep(side, 900), ...rep(arm, 800)]);
    it("freezes where it was while the hand is briefly lost, shows a number all the time, and carries on when the hand returns", () => {
      const h = toHold();
      expect(h.phase).toBe("hold");
      const a = run(rep(arm, 400), h.state, h.t),
        left0 = a.holdLeftMs;
      const none = jumpSample(body({ arm: false }), W, H);
      let st = a.state,
        now = a.t + 33,
        lastLeft = left0;
      for (let i = 0; i < 6; i++) {
        now += 33;
        const r = stepGuide(st, none, now, cfg);
        st = r.state;
        expect(r.holdLeftMs).not.toBe(null);
        expect(r.holdLeftMs).toBeCloseTo(left0 ?? 0, -1);
        lastLeft = r.holdLeftMs;
      }
      now += 33;
      const back = stepGuide(st, arm, now, cfg);
      expect(back.phase).toBe("hold");
      expect(back.holdLeftMs).toBeLessThanOrEqual(lastLeft ?? 0);
    });
    it("starts the timer again when the hand moves too much, and keeps saying why for a moment", () => {
      const h = toHold();
      const high = jumpSample(body({ arm: true }), W, H),
        moved = { ...high, tipY: (high.tipY ?? 0) - 120, wristY: (high.wristY ?? 0) - 120 };
      const a = run(rep(arm, 600), h.state, h.t);
      expect(a.holdLeftMs).toBeLessThan(GUIDE_HOLD_MS - 300); // the timer had been running
      let st = a.state,
        now = a.t,
        firstStill = null,
        seen = 0;
      for (let i = 0; i < 40; i++) {
        now += 33;
        const x = stepGuide(st, moved, now, cfg);
        st = x.state;
        if (x.why === "still") {
          seen++;
          if (firstStill === null) firstStill = x.holdLeftMs;
        }
      }
      expect(firstStill).toBeGreaterThan(GUIDE_HOLD_MS - 100); // it started again from the full time
      expect(seen).toBeGreaterThan(30); // and the reason stayed on the screen for a while, not for one frame
    });
    it("does not restart for one jittery frame", () => {
      const h = toHold();
      const high = jumpSample(body({ arm: true }), W, H),
        spike = { ...high, tipY: (high.tipY ?? 0) - 200, wristY: (high.wristY ?? 0) - 200 };
      const a = run(rep(arm, 300), h.state, h.t);
      const b = run([spike], a.state, a.t),
        c = run(rep(arm, 100), b.state, b.t);
      expect(c.state.msg).toBe(null);
    });
  });
  it("judges the heels against the athlete's own stance: a foot that always looks heel-high does not restart the hold", () => {
    const flat = { ...jumpSample(body({}), W, H), heelRaisePx: 40 }; // 40 px (about 10 cm) heel above toe, all the time: a foot turned to the camera
    const armHigh = { ...jumpSample(body({ arm: true }), W, H), heelRaisePx: 40 };
    /** @type {import("@src/tests/vertical-jump/guide.js").GuideState} */ let st = {
      ...newGuide(),
      phase: "side",
      since: 0,
    };
    let now = 0,
      restarted = false,
      reached = false;
    for (let i = 0; i < 30; i++) {
      now += 33;
      st = stepGuide(st, flat, now, cfg).state;
    }
    for (let i = 0; i < 120; i++) {
      now += 33;
      const r = stepGuide(st, armHigh, now, cfg);
      st = r.state;
      if (r.why === "heels") restarted = true;
      if (r.phase === "jump") {
        reached = true;
        break;
      }
    }
    expect(restarted).toBe(false);
    expect(reached).toBe(true);
  });
  it("still restarts the hold when the heels really come up from the stance", () => {
    const flat = { ...jumpSample(body({}), W, H), heelRaisePx: 4 };
    const up = { ...jumpSample(body({ arm: true }), W, H), heelRaisePx: 60 };
    /** @type {import("@src/tests/vertical-jump/guide.js").GuideState} */ let st = {
      ...newGuide(),
      phase: "side",
      since: 0,
    };
    let now = 0,
      heels = false;
    for (let i = 0; i < 30; i++) {
      now += 33;
      st = stepGuide(st, flat, now, cfg).state;
    }
    for (let i = 0; i < 80; i++) {
      now += 33;
      const r = stepGuide(st, up, now, cfg);
      st = r.state;
      if (r.why === "heels") heels = true;
    }
    expect(heels).toBe(true);
  });
  it("raising the arm turns the shoulders a little: at the arm step a ratio just over the side-on limit still counts, a front-on body does not", () => {
    const up = jumpSample(body({ arm: true }), W, H);
    const slightly = { ...up, sideOn: false, sideRatio: SIDE_ON_MAX_SHOULDER_RATIO * 1.3 },
      front = { ...up, sideOn: false, sideRatio: 1.4 };
    /** @type {import("@src/tests/vertical-jump/guide.js").GuideState} */ let st = {
      ...newGuide(),
      phase: "arm",
      since: 0,
    };
    let now = 0,
      phase = "arm";
    for (let i = 0; i < 30; i++) {
      now += 33;
      const r = stepGuide(st, slightly, now, cfg);
      st = r.state;
      phase = r.phase;
    }
    expect(phase).toBe("hold");
    /** @type {import("@src/tests/vertical-jump/guide.js").GuideState} */ let st2 = {
      ...newGuide(),
      phase: "arm",
      since: 0,
    };
    now = 0;
    for (let i = 0; i < 60; i++) {
      now += 33;
      const r = stepGuide(st2, front, now, cfg);
      st2 = r.state;
      phase = r.phase;
    }
    expect(phase).toBe("arm");
  });
  it("one or two frames of a flickering joint do not start the step's count again", () => {
    const up = jumpSample(body({ arm: true }), W, H),
      gone = { ...up, armUp: false, tipY: null, wristY: null };
    /** @type {import("@src/tests/vertical-jump/guide.js").GuideState} */ let st = {
      ...newGuide(),
      phase: "arm",
      since: 0,
    };
    let now = 0,
      phase = "arm";
    const seq = [up, up, up, up, gone, up, up, up, up, up, up, up, up, up, up]; // 33 ms a frame: 400 ms of good frames, with one lost frame in it
    for (const f of seq) {
      now += 33;
      const r = stepGuide(st, f, now, cfg);
      st = r.state;
      phase = r.phase;
    }
    expect(phase).toBe("hold");
  });
});
