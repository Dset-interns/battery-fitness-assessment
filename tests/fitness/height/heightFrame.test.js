// Height, one frame (src/tests/height/measure.js). The landmark rows are those read from the phone on 14 Dec (a 149
// cm athlete, picture 720 x 1280),
// numbers only; the cases of the old tests/height_feet_gate.test.js are kept so the move changed nothing they cover.
import { describe, it, expect } from "vitest";
import { tiltIn } from "@src/camera/camTurn.js";
import { evalHeightFrame, heelPoint, groundSlope, floorGapCm, HEEL_ABOVE_FLOOR_CM } from "@src/tests/height/measure.js";
import { heightCue, HEIGHT_CUES } from "@src/tests/height/guide.js";

const W = 720,
  H = 1280;
/** @param {number} y @param {number} v @param {number} [x] */
const pt = (y, v, x = 360) => ({ x: x / W, y: y / H, z: 0, visibility: v });
/**
 * a standing child as the phone read it; the ankles and heels visibility is a parameter; dy moves the whole body
 * down
 */
const body = (/** @type {number} */ ankV, /** @type {number} */ heelV, dy = 0) => {
  const lm = Array.from({ length: 33 }, () => pt(0, 0));
  const q = (/** @type {number} */ y, /** @type {number} */ v, /** @type {number} */ x = 360) => pt(y + dy, v, x);
  lm[0] = q(460, 1);
  lm[1] = q(450, 1);
  lm[2] = q(450, 1);
  lm[3] = q(452, 1, 350);
  lm[4] = q(452, 1, 370);
  lm[5] = q(452, 1);
  lm[6] = q(452, 1);
  lm[7] = q(460, 1);
  lm[8] = q(460, 1);
  lm[11] = q(527, 1, 320);
  lm[12] = q(531, 1, 400);
  lm[23] = q(697, 1, 335);
  lm[24] = q(700, 1, 385);
  lm[25] = q(831, 0.94, 335);
  lm[26] = q(826, 0.9, 385);
  lm[27] = q(945, ankV, 335);
  lm[28] = q(944, ankV, 385);
  lm[29] = q(954, heelV, 335);
  lm[30] = q(953, heelV, 385);
  return lm;
};
const scale = { cmPerPx: 0.2538 };
/** @param {Partial<Parameters<typeof evalHeightFrame>[0]>} o */
const run = o =>
  evalHeightFrame({ lm: body(0.94, 0.7), mask: null, W, H, scale, prev: null, floorY: null, lang: "en", ...o });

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
  it("the sole is the floor under the heel points (HEEL_ABOVE_FLOOR_CM); an outline that ends 75 px lower at the toes does not move it (phone log, 23 Dec 2026: 14 cm too tall)", () => {
    const data = new Float32Array(W * H);
    for (let r = 400; r < 1029; r++) for (let c = 300; c < 420; c++) data[r * W + c] = 1;
    const withMask = run({ mask: { data, w: W, h: H, thr: 0.5 } }).ev;
    const floor = 953.5 + HEEL_ABOVE_FLOOR_CM / scale.cmPerPx;
    expect(withMask.soleY).toBeCloseTo(floor, 1);
    expect(run({}).ev.soleY).toBeCloseTo(floor, 1);
    expect(HEEL_ABOVE_FLOOR_CM).toBe(0);
    expect(run({ heelCm: 2 }).ev.cm - run({}).ev.cm).toBeCloseTo(2, 5); // nothing is added to the heel points; the debug settings can
  });
  it("a floor row near the heels is the ground; one far from them is ignored", () => {
    const near = run({ floorY: 990 }).ev,
      far = run({ floorY: 1200 }).ev;
    expect(near.soleY).toBeCloseTo(990, 0);
    expect(near.soleFloorY).toBeCloseTo(990, 0);
    expect(far.soleFloorY).toBeNull();
    expect(far.soleY).toBeCloseTo(run({}).ev.soleY, 5);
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
    for (const [en, hi] of Object.values(HEIGHT_CUES))
      for (const s of [en, hi]) {
        expect(s).not.toMatch(/[\u{1F300}-\u{1FAFF}\u2600-\u27BF]/u);
        expect(s).not.toMatch(/[()]/);
        expect(s).not.toMatch(/\b[A-Z]{3,}\b/);
      }
  });
  it("Hindi is given when asked", () => {
    expect(heightCue("GATE_HOLD_STILL", "hi")).toBe("स्थिर खड़े रहें");
  });
});

describe("the ground line", () => {
  it("heelPoint: the middle of both heels, the one seen, or nothing", () => {
    const lm = body(0.94, 0.7);
    expect(heelPoint(lm, W, H)?.y).toBeCloseTo(953.5, 1);
    expect(heelPoint(lm, W, H)?.x).toBeCloseTo(360, 1);
    lm[30].visibility = 0;
    expect(heelPoint(lm, W, H)?.y).toBeCloseTo(954, 1);
    lm[29].visibility = 0;
    expect(heelPoint(lm, W, H)).toBeNull();
  });
  it("groundSlope agrees with where 'up' is in the picture, worked out from the sensor angles alone, and with the lean both ways", () => {
    const rad = Math.PI / 180;
    for (const [beta, gamma] of [
      [80, 20],
      [80, -20],
      [85, 30],
      [95, 25],
      [90, 0],
    ]) {
      const ux = -Math.cos(beta * rad) * Math.sin(gamma * rad),
        uy = Math.sin(beta * rad); // the room's up, in the phone's own right and up (W3C device orientation)
      expect(groundSlope(tiltIn(beta, gamma, 0).roll)).toBeCloseTo(ux / uy, 3); // the level direction, rows down per column right
    }
  });
  it("floorGapCm: a made-up camera 100 cm up and 200 cm away gives back the heel height put in", () => {
    const f = 940,
      D = 200,
      h = 100,
      hz = 640,
      k = D / f,
      floorHeel = hz + (f * h) / D,
      toeY = hz + (f * h) / (D - 23);
    expect(floorGapCm({ heelY: floorHeel - 3 / k, toeY, horizonY: hz, distCm: D, cmPerPx: k })).toBeCloseTo(3, 5);
    expect(floorGapCm({ heelY: 900, toeY: 600, horizonY: 640, distCm: D, cmPerPx: k })).toBeNull();
  });
  it("no reading, or a phone lying on its side: flat", () => {
    expect(groundSlope(null)).toBe(0);
    expect(groundSlope(40)).toBe(0);
  });
});

describe("Height frame: the chin", () => {
  const nod = (/** @type {number} */ noseY) => {
    const lm = body(0.94, 0.7);
    lm[0] = pt(noseY, 1);
    return lm;
  };
  it("level: a reading, with the angle; chin clearly down or up: no reading, and the screen says what to do", () => {
    const { ev } = run({});
    expect(ev.postureOk).toBe(true);
    expect(Math.abs(ev.headNod)).toBeLessThan(5);
    for (const y of [478, 442]) {
      const r = run({ lm: nod(y) }).ev;
      expect(r.gate).toBe("GATE_LOOK_AHEAD");
      expect(r.liveMetric).toBe("Look straight ahead, chin level");
    }
  });
  it("switched off in the debug settings, or an ear not seen: not checked", () => {
    expect(run({ lm: nod(478), nodMax: 90 }).ev.gate).toBeUndefined();
    const lm = nod(478);
    lm[7] = { ...lm[7], visibility: 0.1 };
    const r = run({ lm }).ev;
    expect(r.gate).not.toBe("GATE_LOOK_AHEAD");
    expect(r.headNod).toBeNull();
  });
});
