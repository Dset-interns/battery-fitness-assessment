// The guided steps of the broad jump, from the stand to the landing (src/tests/broad-jump/guide.js).
import { describe, it, expect } from "vitest";
import {
  broadSample,
  newBroadGuide,
  stepBroad,
  broadOverlayText,
  BROAD_PHASES,
  BG_STABLE_MS,
  BG_READY_MS,
  BG_JUMP_MS,
  BG_LATE_JUMP_MS,
  BG_AIR_MOST_MS,
} from "@src/tests/broad-jump/guide.js";

const W = 1280,
  H = 720,
  CM = 0.3;
/** a body side-on at x px: shoulders close together (side-on), hips, ankles, toes */
const lm = (/** @type {number} */ xpx, sideOn = true, vis = 0.9) => {
  const p = Array.from({ length: 33 }, () => ({ x: 0.5, y: 0.5, visibility: 0 }));
  const x = xpx / W,
    sw = sideOn ? 0.004 : 0.05;
  const set = (/** @type {number} */ i, /** @type {number} */ px, /** @type {number} */ py) => {
    p[i] = { x: px, y: py, visibility: vis };
  };
  set(11, x - sw, 0.25);
  set(12, x + sw, 0.25);
  set(23, x - 0.002, 0.5);
  set(24, x + 0.002, 0.5);
  set(25, x, 0.7);
  set(26, x, 0.7);
  set(27, x, 0.9);
  set(28, x, 0.9);
  set(31, x + 0.02, 0.92);
  set(32, x + 0.02, 0.92);
  return p;
};
/** @param {any} g @param {Array<[number, any]>} seq [now, landmarks|null] */
const run = (g, seq, cfg = { cmPerPx: CM, lineX: /** @type {number|null} */ (null) }) => {
  let r = {
    state: g,
    phase: g.phase,
    why: /** @type {any} */ (null),
    hint: /** @type {any} */ (null),
    readyLeftMs: /** @type {any} */ (null),
  };
  for (const [t, l] of seq) r = stepBroad(r.state, broadSample(l, W, H), t, cfg);
  return r;
};
const ticks = (
  /** @type {number} */ from,
  /** @type {number} */ to,
  /** @type {(t: number) => any} */ f,
  step = 33,
) => {
  const a = [];
  for (let t = from; t <= to; t += step) a.push(/** @type {[number, any]} */ ([t, f(t)]));
  return a;
};

describe("broadSample", () => {
  it("a side-on body is present and side-on; a body facing the camera is not side-on; nobody is not present", () => {
    expect(broadSample(lm(400), W, H)).toMatchObject({ present: true, sideOn: true });
    expect(Math.abs(/** @type {number} */ (broadSample(lm(400), W, H).hipX) - 400)).toBeLessThan(4);
    expect(broadSample(lm(400, false), W, H).sideOn).toBe(false);
    expect(broadSample(lm(400, true, 0.1), W, H).present).toBe(false);
    expect(broadSample(/** @type {any} */ (null), W, H).present).toBe(false);
  });
});

describe("the broad jump guide", () => {
  it("side -> ready after the body has been side-on for a moment, not on the first frame", () => {
    expect(run(newBroadGuide(), [[0, lm(400)]]).phase).toBe("side");
    expect(
      run(
        newBroadGuide(),
        ticks(0, BG_STABLE_MS + 100, () => lm(400)),
      ).phase,
    ).toBe("ready");
  });
  it("facing the camera keeps it at side with the reason; nobody gives the 'body' reason", () => {
    expect(
      run(
        newBroadGuide(),
        ticks(0, 800, () => lm(400, false)),
      ),
    ).toMatchObject({ phase: "side", why: "side" });
    expect(
      run(
        newBroadGuide(),
        ticks(0, 800, () => null),
      ),
    ).toMatchObject({ phase: "side", why: "body" });
  });
  /** stand ready: side-on then still for the hold */
  const ready = () =>
    run(
      newBroadGuide(),
      ticks(0, BG_STABLE_MS + BG_READY_MS + 400, () => lm(400)),
    );
  it("standing still for the time moves it to the jump step", () => {
    expect(ready().phase).toBe("jump");
  });
  it("the jump step counts down 10 s; not jumping in time goes back to standing still with the reason 'late'", () => {
    const base = ready(),
      t0 = base.state.since;
    const mid = run(
      base.state,
      ticks(t0 + 33, t0 + 2000, () => lm(400)),
    );
    expect(mid.phase).toBe("jump");
    expect(Number(broadOverlayText("jump", null, mid.readyLeftMs, "en").timer)).toBeGreaterThanOrEqual(8);
    expect(BG_JUMP_MS).toBe(10000);
    const late = run(
      mid.state,
      ticks(t0 + 2033, t0 + BG_JUMP_MS + 100, () => lm(400)),
    );
    expect(late.phase).toBe("ready");
    expect(late.why).toBe("late");
    expect(broadOverlayText("ready", "late", null, "hi").sub).toMatch(/[ऀ-ॿ]/);
  });
  it("moving in the ready step starts the timer again with the reason 'still'", () => {
    const r = run(newBroadGuide(), [
      ...ticks(0, 600, () => lm(400)),
      ...ticks(633, 1100, t => lm(400 + (t - 600) * 0.3)),
    ]);
    expect(r.why).toBe("still");
    expect(r.phase).toBe("ready");
  });
  it("a jump forward of 30 cm or more is take-off, then slowing after 60 cm is landing, then done", () => {
    const base = ready(),
      t0 = base.state.since;
    const air = run(
      base.state,
      ticks(t0 + 33, t0 + 400, t => lm(400 + (t - t0) * 2)),
    ); // 2 px/ms = 600 cm/s
    expect(air.phase).toBe("air");
    const landX = 400 + 400 * 2,
      landed = run(
        air.state,
        ticks(t0 + 433, t0 + 1100, () => lm(landX)),
      );
    expect(landed.phase).toBe("landed");
    const done = run(
      landed.state,
      ticks(t0 + 1133, t0 + 2800, () => lm(landX)),
    );
    expect(done.phase).toBe("done");
  });
  it("a jump that starts just after the time ran out still counts; later the new stand is done, and the jump follows that", () => {
    const base = ready(),
      t0 = base.state.since,
      late = run(
        base.state,
        ticks(t0 + 33, t0 + BG_JUMP_MS + 60, () => lm(400)),
      );
    expect(late.why).toBe("late");
    const t1 = late.state.since;
    expect(
      run(
        late.state,
        ticks(t1 + 33, t1 + 400, t => lm(400 + (t - t1) * 2)),
      ).phase,
    ).toBe("air");
    const calm = run(
      late.state,
      ticks(t1 + 33, t1 + Math.max(BG_READY_MS, BG_LATE_JUMP_MS) + 60, () => lm(400)),
    );
    expect(calm.phase).toBe("jump");
  });
  it("the flight cannot last for ever: a short jump that settled is a landing, a return to the start is a new stand", () => {
    const base = ready(),
      t0 = base.state.since,
      air = run(
        base.state,
        ticks(t0 + 33, t0 + 100, t => lm(400 + (t - t0) * 1.5)),
      );
    expect(air.phase).toBe("air");
    const t1 = air.state.since;
    expect(
      run(
        air.state,
        ticks(t1 + 33, t1 + BG_AIR_MOST_MS + 700, () => lm(400 + 150)),
      ).phase,
    ).toBe("landed");
    expect(
      run(
        air.state,
        ticks(t1 + 33, t1 + BG_AIR_MOST_MS + 100, () => lm(400)),
      ).phase,
    ).toBe("ready");
  });
  it("a small shuffle of 10 cm in the jump step is not take-off", () => {
    const base = ready(),
      t0 = base.state.since;
    expect(
      run(
        base.state,
        ticks(t0 + 33, t0 + 600, () => lm(400 + 30)),
      ).phase,
    ).toBe("jump");
  });
  it("the body lost for long in the ready step sends it back to side; a short loss does not", () => {
    const r0 = run(
      newBroadGuide(),
      ticks(0, BG_STABLE_MS + 200, () => lm(400)),
    );
    expect(r0.phase).toBe("ready");
    expect(
      run(
        r0.state,
        ticks(700, 900, () => null),
      ).phase,
    ).toBe("ready");
    expect(
      run(
        r0.state,
        ticks(700, 1400, () => null),
      ).phase,
    ).toBe("side");
  });
  it("a take-off line far from the toes gives the 'line' hint; at the line it does not", () => {
    const far = run(
      newBroadGuide(),
      ticks(0, BG_STABLE_MS + 300, () => lm(400)),
      { cmPerPx: CM, lineX: 900 },
    );
    expect(far.hint).toBe("line");
    const at = run(
      newBroadGuide(),
      ticks(0, BG_STABLE_MS + 300, () => lm(400)),
      { cmPerPx: CM, lineX: 430 },
    );
    expect(at.hint).toBeNull();
  });
});

describe("the words", () => {
  it("every phase has a title, a step number and Hindi that is Hindi; the ready step carries the timer", () => {
    for (const p of /** @type {any[]} */ ([...BROAD_PHASES, "done"])) {
      const e = broadOverlayText(p, null, 800, "en"),
        h = broadOverlayText(p, null, 800, "hi");
      expect(e.title.length).toBeGreaterThan(3);
      expect(e.step).toMatch(/Step \d of 5/);
      expect(h.title).toMatch(/[ऀ-ॿ]/);
      expect(h.step).toMatch(/चरण \d \/ 5/);
    }
    expect(broadOverlayText("ready", null, 800, "en").timer).toBe("0.8");
    expect(broadOverlayText("jump", null, null, "en").tone).toBe("go");
    expect(broadOverlayText("side", "side", null, "en").tone).toBe("fix");
    expect(broadOverlayText("side", "body", null, "hi").sub).toMatch(/[ऀ-ॿ]/);
  });
});
