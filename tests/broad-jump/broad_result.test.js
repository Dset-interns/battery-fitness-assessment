// The broad jump's result from the two lines read in the pictures (src/tests/broad-jump/result.js, bjumpRead.js
// stillMoments, bjumpLines.js). Numbers only, no footage.
import { describe, it, expect } from "vitest";
import {
  broadResult,
  NOT_READ,
  LINE_OUT_CM,
  LINE_AGREE_CM,
  PICTURES_AGREE_CM,
  PHONE_LOW_CM,
} from "@src/tests/broad-jump/result.js";
import { stillMoments } from "@src/tests/broad-jump/moments.js";
import { newBroadLive, lineEnds, broadSumLines } from "@src/tests/broad-jump/pictures.js";
import { bjumpSetupWords, bjumpSetupHtml, broadLeans } from "@src/tests/broad-jump/setup.js";
import { applyMeter } from "@src/scoring/confidenceMeter.js";
import { reason, renderReason } from "@src/scoring/reasons.js";
import { floorToPicture } from "@src/tests/shared/sidePicture.js";

const READ = {
    cm: 151.26,
    spreadCm: 0.4,
    footFromCm: 25,
    footToCm: 25.5,
    toeGapCm: 1.3,
    heelGapCm: 7.5,
    tallLandCm: 150,
    camHeightCm: 100,
    movedShare: 0.002,
    turnedDeg: 0.1,
    fell: false,
  },
  O = { heightCm: 160, heightMeasured: true, tiltKnown: true, pitchUpDeg: -6, rollDeg: 0.5 };
const live = {
  valid: true,
  value: 170,
  confidence: "AMBER",
  reasons: [reason("TAKEOFF_LINE_NOT_SET"), reason("NO_TAPE_REFERENCE", { cm: 160 })],
};
const run = (/** @type {any} */ r = {}, o = {}, l = live) =>
    /** @type {any} */ (broadResult(l, { ok: true, read: { ...READ, ...r } }, { ...O, ...o })).result,
  codes = (/** @type {any} */ x) => x.reasons.map((/** @type {any} */ q) => q.code);

describe("the result", () => {
  it("the pictures give the number; what the live pass said about the sheet and the taped line is gone; green when all fits", () => {
    const r = run();
    expect([r.value, r.unit, r.confidence, codes(r)]).toEqual([151.3, "cm", "GREEN", []]);
    expect(applyMeter(r, "broad_jump")).toMatchObject({ valid: true, confidence: "GREEN" });
  });
  it("a foul of the live pass stands, and its doubts are kept", () => {
    expect(
      broadResult({ valid: false, reasons: [reason("BJ_WALKUP", { cm: 40 })] }, { ok: true, read: READ }, O),
    ).toEqual({ keep: true });
    expect(broadResult(null, { ok: true, read: READ }, O)).toEqual({ keep: true });
    expect(codes(run({}, {}, { ...live, reasons: [reason("BJ_STEPBACK_UNSURE", { cm: 5 })] }))).toEqual([
      "BJ_STEPBACK_UNSURE",
    ]);
  });
  it("pictures that cannot be read give no result, with the reason and what to do next time, in both languages", () => {
    for (const why of [...Object.keys(NOT_READ), "other"]) {
      const r = /** @type {any} */ (broadResult(live, { ok: false, why }, O));
      expect(r.reject).toBe(NOT_READ[why] || "BJ_CLIP_NOT_READ");
      expect(renderReason({ code: r.reject }, "en")).toMatch(/Next time|again/);
      expect(renderReason({ code: r.reject }, "hi")).toMatch(/[ऀ-ॿ]/);
    }
    expect(broadResult(live, { ok: true, read: { ...READ, cm: -3 } }, O)).toEqual({ reject: "BJ_FEET_NOT_READ" });
  });
  it("each doubt is amber with its own reason", () => {
    for (const [r, o, code] of /** @type {Array<[any, any, string]>} */ ([
      [{}, { heightMeasured: false }, "NO_TAPE_REFERENCE_AGE"],
      [{ tallLandCm: 190 }, { heightCm: 170 }, "BJ_LEAN_WRONG"],
      [{}, { tiltKnown: false }, "PHONE_TILT_UNKNOWN"],
      [{}, { pitchUpDeg: 25 }, "BJ_CAMERA_TILTED"],
      [{}, { rollDeg: -7 }, "BJ_CAMERA_ROLLED"],
      [{ camHeightCm: PHONE_LOW_CM - 1 }, {}, "BJ_PHONE_LOW"],
      [{ movedShare: 0.05 }, {}, "BJ_PHONE_MOVED"],
      [{ turnedDeg: -3 }, {}, "BJ_PHONE_MOVED"],
      [{ spreadCm: PICTURES_AGREE_CM + 1 }, {}, "BJ_PICTURES_DIFFER"],
      [{ fell: true }, {}, "BJ_FELL_BACK"],
      [{ toeGapCm: LINE_OUT_CM + LINE_AGREE_CM + 1 }, {}, "BJ_LINE1_FAR"],
      [{ heelGapCm: LINE_OUT_CM - LINE_AGREE_CM - 1 }, {}, "BJ_LINE2_FAR"],
      [{ heelGapCm: NaN }, {}, "BJ_LINE2_FAR"],
    ])) {
      const x = applyMeter(run(r, o), "broad_jump");
      expect([code, x.valid, x.confidence, codes(x).includes(code)]).toEqual([code, true, "AMBER", true]);
    }
  });
  it("a line close to its limit costs points and says which line; the first recording's numbers cost none", () => {
    const x = applyMeter(run({ heelGapCm: LINE_OUT_CM + LINE_AGREE_CM * 0.99 }), "broad_jump");
    expect(x.meter.rows.find((/** @type {any} */ r) => r.id === "second")).toMatchObject({
      got: 10,
      near: { code: "BJ_LINE2_NEAR" },
    });
    expect(applyMeter(run(), "broad_jump").meter.score).toBe(100);
  });
});

describe("the still moments", () => {
  const look = (/** @type {(t: number) => number} */ x, to = 3000) =>
    Array.from({ length: to / 60 }, (_, i) => ({ t: i * 60, tall: 400, x: x(i * 60), low: false }));
  it("the last before the feet leave and the first after they land", () => {
    const s = stillMoments(look(t => (t < 1200 ? 300 : t < 1700 ? 300 + (t - 1200) * 0.8 : 700)));
    expect(s?.before.at(-1)?.t).toBeLessThanOrEqual(1200);
    expect(s?.after[0].t).toBeGreaterThanOrEqual(1680);
  });
  it("no jump, or a walk with no still moment, gives none", () => {
    expect(stillMoments(look(() => 300))).toBeNull();
    expect(stillMoments(look(t => 300 + t / 5))).toBeNull();
  });
  it("landing and walking on before standing still gives none: the still place is not the landing", () => {
    expect(
      stillMoments(
        look(t => (t < 600 ? 300 : t < 1000 ? 300 + (t - 600) : t < 2400 ? 700 + (t - 1000) / 8 : 875), 3600),
      ),
    ).toBeNull();
  });
});

describe("the lines on the screen", () => {
  const F = { fPx: 900, w: 1280, h: 720, camH: 100, pitch: 0, roll: 0 };
  const body = (/** @type {number} */ xCm) => {
    const lm = Array.from({ length: 33 }, () => ({ x: 0, y: 0, visibility: 1 })),
      put = (/** @type {number} */ i, /** @type {{x: number, y: number}} */ p) => {
        lm[i] = { x: p.x / 1280, y: p.y / 720, visibility: 1 };
      };
    const z = 400 - 0.076 * 160;
    for (const [h, t, dz] of [
      [29, 31, 0],
      [30, 32, 20],
    ]) {
      put(h, floorToPicture({ x: xCm, y: z + dz }, F));
      put(t, floorToPicture({ x: xCm + 23, y: z + dz }, F));
    }
    put(0, { x: 640 + (900 * (xCm + 10)) / 400, y: 360 - (900 * (160 * 0.93 - 100)) / 400 });
    return lm;
  };
  it("line 1 after the stand, line 2 after the landing, about the right distance apart", () => {
    const l = newBroadLive({ heightCm: 160 }),
      cam = { pitchUp: 0, roll: 0, fPx: 900 };
    expect(l.lines()).toBeNull();
    l.start(body(-100), 1280, 720, cam);
    expect(l.lines()).toMatchObject({ line2: null, cm: null, about: true });
    l.land(body(75), 1280, 720);
    expect(Math.abs(/** @type {number} */ (l.lines()?.cm) - 150)).toBeLessThan(6);
  });
  it("a line lies on the floor: its near end is lower in the picture, both ways of jumping", () => {
    for (const x of [1, -1]) {
      const [a, b] = lineEnds(
        { x: -80, y: 390 },
        { floor: F, along: { x, y: 0 }, line1: null, line2: null, cm: null, about: false },
      );
      expect(a.y).toBeGreaterThan(b.y);
    }
  });
  it("the words under the picture, en and hi", () => {
    const s = {
      broad: /** @type {const} */ (true),
      cm: 151.3,
      heightCm: 160,
      distCm: 402,
      footFromCm: 25,
      footToCm: null,
    };
    expect(broadSumLines(s, "en")).toHaveLength(2);
    expect(broadSumLines({ ...s, footToCm: 26 }, "hi")[2]).toMatch(/[ऀ-ॿ]/);
  });
});

describe("the set-up", () => {
  const st = (/** @type {any} */ o) =>
    /** @type {any} */ ({ rows: {}, declNeeded: false, ready: true, problem: null, heightCm: 160, ...o });
  it("only the room and the height: no sheet, no line, nothing to drag", () => {
    const h = bjumpSetupHtml("en");
    for (const id of ["bjView", "bjHeight", "hsDone"]) expect(h).toContain(`id="${id}"`);
    expect(h).not.toMatch(/A4|bjLines|btnCalTap|bjScale/);
  });
  it("a missing height and a leaning phone are said", () => {
    expect(bjumpSetupWords(st({}), "en")).toMatchObject({ good: true, done: true, need: "" });
    expect(bjumpSetupWords(st({ heightCm: null }), "en").need).toMatch(/Height test first/);
    expect(bjumpSetupWords(st({ problem: "phone" }), "hi")).toMatchObject({ good: false, done: false });
    expect(broadLeans({ pitchUp: -11, roll: 1 })).toBe(false);
    expect(broadLeans({ pitchUp: -25, roll: 1 })).toBe(true);
    expect(broadLeans({ pitchUp: 0, roll: 6 })).toBe(true);
    expect(broadLeans(null)).toBe(false);
  });
});
