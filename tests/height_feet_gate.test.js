// Height, the "feet blocked by a table" check. The check compares the soles estimated from adult proportions with the heels the pose model sees. For a child (bigger head, shorter legs)
// the estimate is far too low, so a clear view was blocked. Numbers below are the landmark rows read from the phone on 14 Dec (a 149 cm athlete, picture 720 x 1280), numbers only.
import { describe, it, expect, beforeAll } from "vitest";
import { loadLegacy, tEn, moduleGlobals } from "./helpers/legacy.js";

const W = 720, H = 1280;
/** @type {ReturnType<typeof loadLegacy>} */
let L;
beforeAll(async () => { L = loadLegacy({ ...(await moduleGlobals()), t: tEn, BUILD_ID: "test-build", _prevHeightVertexY: null, _prevHeightShX: null, _floorLine: null, state: { lang: "en", athletes: [], results: {}, calib: {} } }); });
/** @param {number} y @param {number} v @param {number} [x] */
const pt = (y, v, x = 360) => ({ x: x / W, y: y / H, z: 0, visibility: v });
/** a standing child as the phone read it; the ankles and heels visibility is a parameter */
const body = (/** @type {number} */ ankV, /** @type {number} */ heelV) => {
  const lm = Array.from({ length: 33 }, () => pt(0, 0));
  lm[0] = pt(460, 1); lm[1] = pt(450, 1); lm[2] = pt(450, 1); lm[3] = pt(452, 1, 350); lm[4] = pt(452, 1, 370); lm[5] = pt(452, 1); lm[6] = pt(452, 1); lm[7] = pt(460, 1); lm[8] = pt(460, 1);
  lm[11] = pt(527, 1, 320); lm[12] = pt(531, 1, 400);
  lm[23] = pt(697, 1, 335); lm[24] = pt(700, 1, 385); lm[25] = pt(831, 0.94, 335); lm[26] = pt(826, 0.9, 385);
  lm[27] = pt(945, ankV, 335); lm[28] = pt(944, ankV, 385); lm[29] = pt(954, heelV, 335); lm[30] = pt(953, heelV, 385);
  return lm;
};
const calib = { cmPerPx: 0.2538, refCm: 29.7, refPx: 117, method: "tape", frameW: W, frameH: H };
const gate = (/** @type {any[]} */ lm) => L.evalHeight(lm, null, W, H, calib, null).gate;

describe("Height: the feet-blocked check", () => {
  it("a child standing clear in the picture, ankles and heels plainly seen, is not blocked", () => {
    expect(gate(body(0.94, 0.7))).not.toBe("GATE_FEET_BLOCKED");
  });
  it("ankles only half seen (a table or object may hide the feet): the estimate still applies and blocks", () => {
    expect(gate(body(0.5, 0.4))).toBe("GATE_FEET_BLOCKED");
  });
  it("the sole line is where the person mask ends at the feet, not the heel landmark above it", () => {
    const data = new Float32Array(W * H); for (let r = 400; r < 990; r++) for (let c = 300; c < 420; c++) data[r * W + c] = 1;
    const withMask = L.evalHeight(body(0.94, 0.7), { data, w: W, h: H, thr: 0.5 }, W, H, calib, null), without = L.evalHeight(body(0.94, 0.7), null, W, H, calib, null);
    expect(without.postureOk).toBe(true); expect(withMask.postureOk).toBe(true);
    expect(without.soleY).toBeLessThan(960); expect(withMask.soleY).toBeGreaterThan(985); expect(withMask.soleY).toBeLessThanOrEqual(992);
    expect(withMask.cm).toBeGreaterThan(without.cm + 5);
  });
  it("a mask that runs far below the landmarks (a shadow or a floor) is not followed past 8 % of the picture", () => {
    const data = new Float32Array(W * H); for (let r = 400; r < 1200; r++) for (let c = 300; c < 420; c++) data[r * W + c] = 1;
    expect(L.evalHeight(body(0.94, 0.7), { data, w: W, h: H, thr: 0.5 }, W, H, calib, null).soleY).toBeLessThan(955 + 0.08 * H + 2);
  });
  it("the wall-floor line, when it lies near the heels, is the ground line; one far from them is ignored", async () => {
    const withLine = async (/** @type {number} */ y) => loadLegacy({ ...(await moduleGlobals()), t: tEn, BUILD_ID: "test-build", _prevHeightVertexY: null, _prevHeightShX: null, _floorLine: { y, at: performance.now() }, performance, state: { lang: "en", athletes: [], results: {}, calib: {} } }).evalHeight(body(0.94, 0.7), null, W, H, calib, null);
    const near = await withLine(990), far = await withLine(1200);
    expect(near.soleY).toBeCloseTo(990, 0); expect(near.soleFloorY).toBeCloseTo(990, 0);
    expect(far.soleFloorY).toBeNull(); expect(far.soleY).toBeLessThan(960);
  });

});
