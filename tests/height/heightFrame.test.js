// Height, one frame (src/tests/height/heightFrame.js). The landmark rows are those read from the phone on 14 Dec (a 149 cm athlete, picture 720 x 1280),
// numbers only; the cases of the old tests/height_feet_gate.test.js are kept so the move changed nothing they cover.
import { describe, it, expect } from "vitest";
import { evalHeightFrame, maskFeetBottomY } from "@src/tests/height/heightFrame.js";
import { heightCue, HEIGHT_CUES } from "@src/tests/height/heightText.js";

const W = 720, H = 1280;
/** @param {number} y @param {number} v @param {number} [x] */
const pt = (y, v, x = 360) => ({ x: x / W, y: y / H, z: 0, visibility: v });
/** a standing child as the phone read it; the ankles and heels visibility is a parameter; dy moves the whole body down */
const body = (/** @type {number} */ ankV, /** @type {number} */ heelV, dy = 0) => {
  const lm = Array.from({ length: 33 }, () => pt(0, 0));
  const q = (/** @type {number} */ y, /** @type {number} */ v, /** @type {number} */ x = 360) => pt(y + dy, v, x);
  lm[0] = q(460, 1); lm[1] = q(450, 1); lm[2] = q(450, 1); lm[3] = q(452, 1, 350); lm[4] = q(452, 1, 370); lm[5] = q(452, 1); lm[6] = q(452, 1); lm[7] = q(460, 1); lm[8] = q(460, 1);
  lm[11] = q(527, 1, 320); lm[12] = q(531, 1, 400);
  lm[23] = q(697, 1, 335); lm[24] = q(700, 1, 385); lm[25] = q(831, 0.94, 335); lm[26] = q(826, 0.9, 385);
  lm[27] = q(945, ankV, 335); lm[28] = q(944, ankV, 385); lm[29] = q(954, heelV, 335); lm[30] = q(953, heelV, 385);
  return lm;
};
const scale = { cmPerPx: 0.2538 };
/** @param {Partial<Parameters<typeof evalHeightFrame>[0]>} o */
const run = o => evalHeightFrame({ lm: body(0.94, 0.7), mask: null, W, H, scale, prev: null, floorY: null, lang: "en", ...o });

describe("Height frame: the A4 sheet is the only scale", () => {
  it("with no sheet set there is no reading, and the frame says to set the sheet first (a technical gate)", () => {
    const { ev } = run({ scale: null });
    expect(ev.postureOk).toBe(false);
    expect(ev.gate).toBe("GATE_A4_MARKER");
    expect(ev.liveMetric).toBe("Set the A4 sheet first");
  });
  it("a reading uses the sheet's scale and is marked a4", () => {
    const { ev } = run({});
    expect(ev.postureOk).toBe(true);
    expect(ev.calibMethod).toBe("a4");
    expect(ev.cm).toBeCloseTo(ev.bodyPx * scale.cmPerPx, 0);
  });
});

describe("Height frame: feet blocked (carried over)", () => {
  it("a child standing clear, ankles and heels plainly seen, is not blocked", () => {
    expect(run({}).ev.gate).not.toBe("GATE_FEET_BLOCKED");
  });
  it("ankles only half seen: the estimate still applies and blocks", () => {
    expect(run({ lm: body(0.5, 0.4) }).ev.gate).toBe("GATE_FEET_BLOCKED");
  });
  it("the sole is where the person mask ends at the feet, not the heel landmark above it", () => {
    const data = new Float32Array(W * H); for (let r = 400; r < 990; r++) for (let c = 300; c < 420; c++) data[r * W + c] = 1;
    const withMask = run({ mask: { data, w: W, h: H, thr: 0.5 } }).ev, without = run({}).ev;
    expect(without.soleY).toBeLessThan(960); expect(withMask.soleY).toBeGreaterThan(985); expect(withMask.soleY).toBeLessThanOrEqual(992);
    expect(withMask.cm).toBeGreaterThan(without.cm + 5);
  });
  it("a mask far below the landmarks (a shadow) is not followed past 8 % of the picture", () => {
    const data = new Float32Array(W * H); for (let r = 400; r < 1200; r++) for (let c = 300; c < 420; c++) data[r * W + c] = 1;
    expect(run({ mask: { data, w: W, h: H, thr: 0.5 } }).ev.soleY).toBeLessThan(955 + 0.08 * H + 2);
  });
  it("a floor row near the heels is the ground; one far from them is ignored", () => {
    const near = run({ floorY: 990 }).ev, far = run({ floorY: 1200 }).ev;
    expect(near.soleY).toBeCloseTo(990, 0); expect(near.soleFloorY).toBeCloseTo(990, 0);
    expect(far.soleFloorY).toBeNull(); expect(far.soleY).toBeLessThan(960);
  });
});

describe("Height frame: stand still", () => {
  it("the first frame has nothing to compare with and gives a reading; the next frame is compared with it", () => {
    const a = run({});
    expect(a.ev.postureOk).toBe(true);
    expect(a.prev).not.toBeNull();
    const b = run({ prev: a.prev });
    expect(b.ev.postureOk).toBe(true);
  });
  it("the head moving down 30 px between frames pauses the reading", () => {
    const a = run({});
    const b = run({ lm: body(0.94, 0.7, 30), prev: a.prev });
    expect(b.ev.gate).toBe("GATE_HOLD_STILL");
  });
});

describe("Height words", () => {
  it("live cues have no emoji, no shouting capitals and no brackets, in both languages", () => {
    for (const [en, hi] of Object.values(HEIGHT_CUES)) for (const s of [en, hi]) {
      expect(s).not.toMatch(/[\u{1F300}-\u{1FAFF}\u2600-\u27BF]/u);
      expect(s).not.toMatch(/[()]/);
      expect(s).not.toMatch(/\b[A-Z]{3,}\b/);
    }
  });
  it("Hindi is given when asked", () => { expect(heightCue("GATE_HOLD_STILL", "hi")).toBe("स्थिर खड़े रहें"); });
});

describe("maskFeetBottomY", () => {
  it("no mask gives null", () => { expect(maskFeetBottomY(null, W, H, 0, 10, 0, 10)).toBeNull(); });
});
