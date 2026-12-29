// Height on the camera picture (src/tests/height/groundAndSheet.js): the ground line, the sheet's outline, the log
// line. Made-up landmarks only.
import { describe, it, expect } from "vitest";
import { groundSlope } from "@src/tests/height/measure.js";
import {
  nextGround,
  groundShown,
  groundRowAt,
  manualGroundY,
  drawGround,
  drawSheet,
  soleLogLine,
  setupProblem,
  GROUND_FRESH_MS,
  GROUND_MANUAL_MS,
} from "@src/tests/height/groundAndSheet.js";

const W = 720,
  H = 1280;
const lmk = (/** @type {number} */ v) => {
  const lm = Array.from({ length: 33 }, () => ({ x: 0.5, y: 0.5, visibility: 0 }));
  lm[29] = { x: 340 / W, y: 1000 / H, visibility: v };
  lm[30] = { x: 380 / W, y: 1004 / H, visibility: v };
  return lm;
};
const f = (/** @type {Record<string, any>} */ o = {}) => ({
  lm: lmk(0.9),
  W,
  H,
  cmPerPx: 0.2,
  heelCm: 3,
  rollDeg: 0,
  manualY: null,
  nowMs: 5000,
  ...o,
});

describe("the ground line", () => {
  it("lies on the floor, heelCm under the heels; with no sheet yet, on the heels", () => {
    expect(nextGround(null, f())).toMatchObject({ x: 360, y: 1017, manual: false });
    expect(nextGround(null, f({ cmPerPx: 0 }))?.y).toBe(1002);
  });
  it("leans with the phone and still passes through the floor under the heels", () => {
    const l = nextGround(null, f({ rollDeg: 3 }));
    if (!l) throw new Error("no line");
    expect(groundRowAt(l, 360)).toBeCloseTo(1017, 5);
    expect(Math.abs(groundRowAt(l, W) - groundRowAt(l, 0))).toBeCloseTo(W * Math.tan((3 * Math.PI) / 180), 5);
  });
  it("one set by hand wins; the heels' line goes soon after they are lost, a hand-set one stays shown", () => {
    const hand = nextGround(null, f({ manualY: 900 }));
    expect(hand).toMatchObject({ y: 900, manual: true });
    const heel = nextGround(null, f()),
      lost = { lm: lmk(0) };
    expect(nextGround(heel, f({ ...lost, nowMs: 5000 + GROUND_FRESH_MS - 1 }))).toEqual(heel);
    expect(nextGround(heel, f({ ...lost, nowMs: 5000 + GROUND_FRESH_MS }))).toBeNull();
    expect(nextGround(hand, f({ ...lost, nowMs: 5001 }))).toBeNull(); // taken back: not kept from the last frame
    expect(groundShown(hand, 1e9)).toEqual(hand);
  });
  it("the saved row holds only for this session, picture size and phone position, for two hours, and never an old-format one", () => {
    const g = { v: 2, y: 980, frameH: H, at: 1000, session: "s" },
      now = { H, session: "s", nowMs: 2000, moved: false };
    expect(manualGroundY(g, now)).toBe(980);
    for (const bad of [{ moved: true }, { session: "t" }, { H: 720 }, { nowMs: 1000 + GROUND_MANUAL_MS }])
      expect(manualGroundY(g, { ...now, ...bad })).toBeNull();
    expect(manualGroundY({ ...g, v: undefined }, now)).toBeNull();
    expect(manualGroundY(null, now)).toBeNull();
  });
});

describe("drawing", () => {
  const canvas = () => {
    const calls = /** @type {any[]} */ ([]);
    return {
      calls,
      ctx: /** @type {any} */ (
        new Proxy(
          {},
          {
            get:
              (_t, k) =>
              (/** @type {any[]} */ ...a) =>
                calls.push([k, ...a]),
            set: () => true,
          },
        )
      ),
    };
  };
  it("ground: one line from edge to edge, dashed unless set by hand", () => {
    const a = canvas(),
      l = { x: 360, y: 1000, slope: 0.01, at: 0, manual: false };
    drawGround(a.ctx, l, W);
    expect(a.calls).toContainEqual(["moveTo", 0, 996.4]);
    expect(a.calls).toContainEqual(["lineTo", W, 1003.6]);
    expect(a.calls).toContainEqual(["setLineDash", [12, 8]]);
  });
  it("sheet: four corners give an outline with four dots, scaled to the picture; two ends give a line; no words", () => {
    const a = canvas();
    drawSheet(
      a.ctx,
      {
        corners: [
          { x: 10, y: 10 },
          { x: 20, y: 10 },
          { x: 20, y: 30 },
          { x: 10, y: 30 },
        ],
        frameW: 360,
        frameH: 640,
      },
      W,
      H,
      false,
    );
    expect(a.calls.filter(c => c[0] === "arc")).toHaveLength(4);
    expect(a.calls).toContainEqual(["moveTo", 20, 20]);
    expect(a.calls.some(c => c[0] === "fillText")).toBe(false);
    const b = canvas();
    drawSheet(
      b.ctx,
      {
        ends: [
          { x: 1, y: 2 },
          { x: 1, y: 9 },
        ],
      },
      W,
      H,
      true,
    );
    expect(b.calls).toContainEqual(["lineTo", 1, 9]);
    expect(b.calls).toContainEqual(["setLineDash", [8, 6]]);
    const c = canvas();
    drawSheet(c.ctx, {}, W, H, false);
    expect(c.calls).toHaveLength(0);
  });
});

it("the log line holds numbers and a state word only, and the gap from the ground plane when the camera is known", () => {
  const lm = lmk(0.9);
  for (const i of [27, 28, 31, 32]) lm[i] = { x: 0.5, y: 0.8, visibility: 0.9 };
  const base = {
    ev: { vertexY: 200, soleY: 1017, soleLmY: 1017, soleFloorY: null, cmPerPx: 0.2, cm: 163.42, noseY: 280 },
    lm,
    W,
    H,
    toeY: () => 1080,
    pitchUp: 1.234,
    scaleState: "ok",
    refPx: 148.04,
    atMs: 7,
  };
  const l = soleLogLine({ ...base, cam: { horizonY: 640, fPx: 940 } });
  expect(l.gap).toBeCloseTo((640 + (440 * (188 - 23)) / 188 - 1002) * 0.2, 1);
  expect(l.cm).toBe(163.4);
  expect(l.cst).toBe("ok");
  for (const [k, v] of Object.entries(l)) if (k !== "cst") expect(v === null || typeof v === "number").toBe(true);
  expect(soleLogLine({ ...base, cam: null }).gap).toBeNull();
});

describe("setupProblem", () => {
  const D = Math.PI / 180;
  /** corners of an A4 sheet 150 px long, turned clockwise by `deg`, its long side seen `squash` times as long */
  const sheet = (/** @type {number} */ deg, squash = 1) =>
    [
      [-53, -75],
      [53, -75],
      [53, 75],
      [-53, 75],
    ].map(([x, y]) => ({
      x: 300 + x * Math.cos(deg * D) - y * squash * Math.sin(deg * D),
      y: 700 + x * Math.sin(deg * D) + y * squash * Math.cos(deg * D),
    }));
  it("a straight phone and a flat upright sheet are fine; so is a phone with no tilt sensor", () => {
    expect(setupProblem({ pitchUp: 2, rollDeg: -1, corners: sheet(0) })).toBeNull();
    expect(setupProblem({ pitchUp: null, rollDeg: null, corners: null })).toBeNull();
  });
  it("the phone tilted up or down, or leaning sideways", () => {
    for (const t of [
      { pitchUp: -6, rollDeg: 0 },
      { pitchUp: 6, rollDeg: 0 },
      { pitchUp: 0, rollDeg: 4 },
      { pitchUp: 0, rollDeg: -6 },
    ])
      expect(setupProblem({ ...t, corners: sheet(0) })).toBe("phone");
  });
  it("a sheet that is crooked or leaning back; whichever corner comes first", () => {
    for (const turn of [0, 1, 2, 3]) {
      const r = (/** @type {any[]} */ c) => [...c.slice(turn), ...c.slice(0, turn)];
      expect(setupProblem({ pitchUp: 0, rollDeg: 0, corners: r(sheet(6)) })).toBe("sheet");
      expect(setupProblem({ pitchUp: 0, rollDeg: 0, corners: r(sheet(0)), shape: 1.45 })).toBe("sheet");
      expect(setupProblem({ pitchUp: 0, rollDeg: 0, corners: r(sheet(2)) })).toBeNull();
    }
  });
  it("the phone's own lean is taken out before the sheet is judged", () => {
    const turned = Math.atan(groundSlope(2.5)) / D;
    expect(setupProblem({ pitchUp: 0, rollDeg: 2.5, corners: sheet(turned) })).toBeNull();
    expect(setupProblem({ pitchUp: 0, rollDeg: 2.5, corners: sheet(-turned) })).toBe("sheet");
  });
});

describe("the ground line where the wall meets the floor", () => {
  const lm = Array.from({ length: 33 }, () => ({ x: 0.5, y: 0.8, visibility: 0.9 })),
    base = { lm, W: 720, H: 1280, cmPerPx: 0.27, heelCm: 0, rollDeg: 0, manualY: null, nowMs: 5 };
  it("comes before the heels, and a line set by hand before both", () => {
    expect(nextGround(null, { ...base, foot: { y: 1030, slope: 0.01 } })).toEqual({
      x: 360,
      y: 1030,
      slope: 0.01,
      at: 5,
      manual: false,
      foot: true,
    });
    expect(/** @type {any} */ (nextGround(null, { ...base, foot: null })).y).toBeCloseTo(1024, 6);
    expect(/** @type {any} */ (nextGround(null, { ...base, foot: { y: 1030, slope: 0 }, manualY: 900 })).y).toBe(900);
  });
});
