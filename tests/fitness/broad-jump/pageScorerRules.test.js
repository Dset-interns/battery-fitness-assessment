// The Standing Broad Jump rejection rules through the page's scorer (rule 2a, owner 11 Dec 2026: sustained evidence,
// never a single frame;
// amber with a reason when unsure). Synthetic frames only.
import { describe, it, expect, beforeAll } from "vitest";
import { loadLegacy, tEn, moduleGlobals } from "../../helpers/legacy.js";
import { renderReason, isFoulCode } from "@src/scoring/reasons.js";
import { rejectionClass } from "@src/protocol/rejections.js";

const NOW = 1_800_000_000_000;
const ATH = { id: 1, age: 16, gender: "M" };
const TEST = { key: "broad_jump", number: 5, attempts: 3, unit: "cm", mode: "AI" };
const TAPE = { cmPerPx: 0.25, method: "tape", frameW: 720, frameH: 1280, at: NOW - 1000 };
const LINE = { status: "ok", xPx: 252 };
/** @type {ReturnType<typeof loadLegacy>} */
let L;
beforeAll(async () => {
  L = loadLegacy({
    ...(await moduleGlobals()),
    t: tEn,
    BUILD_ID: "test-build",
    Date: { now: () => NOW },
    state: { lang: "en", athletes: [], results: {}, calib: {} },
  });
});

/**
 * The athlete stands at x = 200, jumps 600 px right between 4.0 s and 4.4 s (the clip is 8 s at 30 fps), and stays at
 * 800 px.
 * @param {{n?: number, ankX?: (i: number, t: number, x: number) => number, spread?: (i: number, t: number) => number,
 * jumpAt?: number}} o
 *   ankX: the ankle x as a function of the frame, the time in s and the body x (hip); spread: the ankle spread in px
 */
const frames = ({ n = 240, ankX = (_i, _t, x) => x, spread = () => 10, jumpAt = 4.0 } = {}) =>
  Array.from({ length: n }, (_, i) => {
    const t = i / 30,
      u = Math.min(1, Math.max(0, (t - jumpAt) / 0.4)),
      x = 200 + 600 * u;
    return {
      postureOk: true,
      t: i * (1000 / 30),
      ankX: ankX(i, t, x),
      toeX: x + 20,
      toeLX: x + 20,
      toeRX: x + 20,
      toeLSeen: true,
      toeRSeen: true,
      footZL: -0.1,
      footZR: 0.1,
      footVisL: 0.9,
      footVisR: 0.9,
      heelX: x - 15,
      hipX: x,
      footY: 1000 - (u > 0 && u < 1 ? 30 : 0),
      ankleSpreadX: spread(i, t),
      kneeDeg: u > 0 && u < 1 ? 120 : 170,
      legLengthPx: 300,
      hasToes: true,
      hasHeels: true,
    };
  });
const run = (/** @type {unknown[]} */ fr) => L.computeAttemptResult(TEST, ATH, fr, 30, TAPE, { takeOffLine: LINE });
const codes = (/** @type {any} */ r) => r.reasons.map((/** @type {{code: string}} */ x) => x.code);
const bothLanguages = (/** @type {string} */ code, /** @type {Record<string, number>} */ params) => {
  expect(renderReason({ code, params }, "en")).toMatch(/\d/);
  expect(renderReason({ code, params }, "hi")).toMatch(/[ऀ-ॿ]/);
};

describe("B4 BJ_STEPPED_BACK: the walk back after landing is not a foul", () => {
  it("a jump, then a slow walk back to the line 2 s later: valid and green", () => {
    const r = run(frames({ ankX: (_i, t, x) => (t > 6.4 ? x - (t - 6.4) * 160 : x) })); // 40 cm/s back from 2 s after landing (landing at 4.4 s)
    expect([r.valid, r.confidence, codes(r)]).toEqual([true, "GREEN", []]);
  });
  it("a one-frame backward spike inside the window is not a foul", () => {
    const r = run(frames({ ankX: (i, _t, x) => (i === 150 ? x - 400 : x) }));
    expect([r.valid, r.confidence]).toEqual([true, "GREEN"]);
  });
  it("a real step back of 20 cm held through the window is a rejected foul", () => {
    const r = run(frames({ ankX: (_i, t, x) => (t > 4.7 ? x - 80 : x) }));
    expect([r.valid, r.rejectKind, codes(r)]).toEqual([false, "foul", ["BJ_STEPPED_BACK"]]);
  });
  it("10 cm back held through the window: valid, amber, with BJ_STEPBACK_UNSURE and the distance", () => {
    const r = run(frames({ ankX: (_i, t, x) => (t > 4.7 ? x - 40 : x) }));
    expect([r.valid, r.confidence, codes(r)]).toEqual([true, "AMBER", ["BJ_STEPBACK_UNSURE"]]);
    expect(r.reasons[0].params.cm).toBeCloseTo(10, 0);
  });
  it("the new reason is an amber reason (not a rejection) in both languages; the foul stays a foul", () => {
    expect(isFoulCode("BJ_STEPBACK_UNSURE")).toBe(false);
    expect(rejectionClass("BJ_STEPBACK_UNSURE").known).toBe(false); // an amber reason, not a rejection: not in the rejection table
    expect(rejectionClass("BJ_STEPPED_BACK").class).toBe("athlete_foul");
    bothLanguages("BJ_STEPBACK_UNSURE", { cm: 10 });
  });
});

describe("B5 BJ_TOE_OVER_LINE through the page: a share of the take-off frames, not the median", () => {
  // The toe stands at 220 px; the line is at 210 px, so the toe is 2.5 cm over; a toe glitch puts it further over in
  // some frames.
  const toeFrames = (/** @type {(i: number) => number} */ glitch) =>
    frames().map((f, i) =>
      i >= 108 && i < 120 ? { ...f, toeLX: f.toeLX + glitch(i - 108), toeX: f.toeX + glitch(i - 108) } : f,
    );
  it("the toe 10 cm over in all the take-off frames: the foul", () => {
    const r = L.computeAttemptResult(
      TEST,
      ATH,
      toeFrames(() => 0),
      30,
      TAPE,
      { takeOffLine: { status: "ok", xPx: 180 } },
    );
    expect([r.valid, r.rejectKind, codes(r)]).toEqual([false, "foul", ["BJ_TOE_OVER_LINE"]]);
  });
  it("the toe over the limit in only 7 of the 12 take-off frames (the median is over): valid and amber BJ_TOE_OVER_UNSURE", () => {
    const r = L.computeAttemptResult(
      TEST,
      ATH,
      toeFrames(j => (j < 5 ? -40 : 0)),
      30,
      TAPE,
      { takeOffLine: { status: "ok", xPx: 180 } },
    );
    expect([r.valid, r.confidence, codes(r)]).toEqual([true, "AMBER", ["BJ_TOE_OVER_UNSURE"]]);
  });
  it("the new reason is an amber reason in both languages", () => {
    expect(isFoulCode("BJ_TOE_OVER_UNSURE")).toBe(false);
    bothLanguages("BJ_TOE_OVER_UNSURE", { cm: 10, tolCm: 3 });
  });
});

describe("BJ_WALKUP after the guide's stand: walking into place before the stand is not judged (16 Dec)", () => {
  /** the ankle 40 cm (160 px) behind its take-off place until `until` s, then at it; the jump at 4.0 s */
  const walk = (/** @type {number} */ until) => frames({ ankX: (_i, t, x) => (t < until ? x - 160 : x) });
  const runS = (/** @type {unknown[]} */ fr, /** @type {number[]|null} */ standEnds) =>
    L.computeAttemptResult(TEST, ATH, fr, 30, TAPE, { takeOffLine: LINE, standEnds });
  it("without the guide's stand, 40 cm walked in the 1.5 s before take-off is the foul (as before)", () => {
    expect(codes(runS(walk(3.5), null))).toEqual(["BJ_WALKUP"]);
  });
  it("the same walk, ended before the stand the guide saw: valid and green", () => {
    const r = runS(walk(3.5), [3550]);
    expect([r.valid, r.confidence, codes(r)]).toEqual([true, "GREEN", []]);
  });
  it("moving forward after the stand is still the foul, however early in the 5 s", () => {
    expect(codes(runS(walk(3.5), [2000]))).toEqual(["BJ_WALKUP"]);
  });
});

describe("B2 BJ_WALKUP through the page: the window just before take-off, not the start of the clip", () => {
  it("standing still, then jumping: valid and green", () => {
    expect(codes(run(frames()))).toEqual([]);
  });
  it("the athlete settles the feet in the first 2 s of the clip and stands for 2 s before the jump: not a walk-up", () => {
    const r = run(frames({ ankX: (_i, t, x) => (t < 2 ? x - (1 - t / 2) * 160 : x) }));
    expect([r.valid, r.confidence]).toEqual([true, "GREEN"]);
  });
  it("a one-frame jump of the ankle x before take-off is not a walk-up", () => {
    const r = run(frames({ ankX: (i, _t, x) => (i === 100 ? x - 400 : x) }));
    expect([r.valid, r.confidence]).toEqual([true, "GREEN"]);
  });
  it("a real walk-up (100 cm per second) through the 1.5 s before take-off is a rejected foul", () => {
    const r = run(frames({ ankX: (_i, t, x) => (t > 2.5 && t < 4.0 ? x - (4.0 - t) * 400 : x) }));
    expect([r.valid, r.rejectKind, codes(r)]).toEqual([false, "foul", ["BJ_WALKUP"]]);
  });
  it("a 15 cm shift forward held for a second before take-off: valid, amber BJ_WALKUP_UNSURE with the distance", () => {
    const r = run(frames({ ankX: (_i, t, x) => (t > 2.5 && t < 3.5 ? x - 60 : x) }));
    expect([r.valid, r.confidence, codes(r)]).toEqual([true, "AMBER", ["BJ_WALKUP_UNSURE"]]);
    expect(r.reasons[0].params.cm).toBeCloseTo(15, 0);
  });
  it("the new reason is an amber reason in both languages", () => {
    expect(isFoulCode("BJ_WALKUP_UNSURE")).toBe(false);
    bothLanguages("BJ_WALKUP_UNSURE", { cm: 15 });
  });
});

describe("B3 BJ_TWO_FOOT (b) through the page: the landing spread is read after the settle and only amber on its own", () => {
  const landS = 4.4;
  it("the legs far apart in the first 300 ms after landing, then together: valid and green", () => {
    const r = run(frames({ spread: (_i, t) => (t >= landS - 0.1 && t < landS + 0.3 ? 200 : 10) }));
    expect([r.valid, r.confidence, codes(r)]).toEqual([true, "GREEN", []]);
  });
  it("a landing spread of 35 cm held after the settle, the take-off spread normal: valid, amber BJ_LANDING_SPREAD_UNSURE with the distance, not a foul", () => {
    const r = run(frames({ spread: (_i, t) => (t >= landS + 0.2 && t < landS + 1.5 ? 140 : 10) }));
    expect([r.valid, r.confidence, codes(r)]).toEqual([true, "AMBER", ["BJ_LANDING_SPREAD_UNSURE"]]);
    expect(r.reasons[0].params.cm).toBeCloseTo(35, 0);
  });
  it("a take-off spread of 30 cm (over 26) is still the foul BJ_TWO_FOOT", () => {
    const r = run(frames({ spread: (_i, t) => (t < 4.0 ? 120 : 10) }));
    expect([r.valid, r.rejectKind, codes(r)]).toEqual([false, "foul", ["BJ_TWO_FOOT"]]);
  });
  it("the new reason is an amber reason in both languages", () => {
    expect(isFoulCode("BJ_LANDING_SPREAD_UNSURE")).toBe(false);
    bothLanguages("BJ_LANDING_SPREAD_UNSURE", { cm: 35 });
  });
});

describe("BJ_SCALE_BODY_DISAGREE: the sheet scale is checked against the athlete's height, measured by the camera, while standing still", () => {
  /** frames where the athlete is `px` px tall while standing (the knees straight before and after the jump) */
  const withStature = (/** @type {number|((t: number) => number)} */ px) =>
    frames().map(f => ({ ...f, staturePx: typeof px === "number" ? px : px(f.t) }));
  /** a page whose athlete 1 has a Height result: measured by the camera in this session (150 cm), or typed */
  const page = (/** @type {number|null} */ cm, typed = false, /** @type {string|undefined} */ conf = undefined) => {
    const stateX = {
      lang: "en",
      athletes: [],
      results: /** @type {Record<string, unknown>} */ ({}),
      calib: {},
      session: { startedAt: NOW - 3_600_000 },
    };
    const L2 = loadLegacy({ ...{}, t: tEn, BUILD_ID: "test-build", Date: { now: () => NOW }, state: stateX, ...MG });
    if (cm !== null)
      stateX.results[L2.cellKey(1, "height")] = {
        valid: true,
        value: cm,
        method: { code: typed ? "METHOD_MANUAL_ENTRY" : "METHOD_HEIGHT_WALL" },
        video: { decl: { at: NOW - 60_000 } },
        ...(conf ? { confidence: conf } : {}),
      };
    return L2;
  };
  const audit = (/** @type {any} */ r) => r.audit[0].params;
  /** @type {Record<string, unknown>} */ let MG = {};
  beforeAll(async () => {
    MG = await moduleGlobals();
  });
  it("150 cm standing 600 px tall fits the sheet's 0.25 cm per px: no disagreement, both scales in the audit", () => {
    const r = page(150).computeAttemptResult(TEST, ATH, withStature(600), 30, TAPE, { takeOffLine: LINE });
    expect(codes(r)).not.toContain("BJ_SCALE_BODY_DISAGREE");
    expect(audit(r).sheetMmPerPx).toBeCloseTo(2.5, 3);
    expect(audit(r).bodyMmPerPx).toBeCloseTo(2.5, 3);
    expect(audit(r).scaleOffPct).toBeCloseTo(0, 1);
  });
  it("a sheet that gives 40 % too many cm per pixel (a sheet that is not A4): amber with the reason and the percentage", () => {
    const r = page(150).computeAttemptResult(
      TEST,
      ATH,
      withStature(600),
      30,
      { ...TAPE, cmPerPx: 0.35 },
      { takeOffLine: LINE },
    );
    expect([r.valid, r.confidence]).toEqual([true, "AMBER"]);
    expect(codes(r)).toContain("BJ_SCALE_BODY_DISAGREE");
    expect(r.reasons.find((/** @type {any} */ x) => x.code === "BJ_SCALE_BODY_DISAGREE").params.pct).toBe(40);
  });
  it("a typed height, or no height, is no second scale: the check is not made", () => {
    for (const L2 of [page(150, true), page(null)]) {
      const r = L2.computeAttemptResult(
        TEST,
        ATH,
        withStature(600),
        30,
        { ...TAPE, cmPerPx: 0.35 },
        { takeOffLine: LINE },
      );
      expect(codes(r)).not.toContain("BJ_SCALE_BODY_DISAGREE");
      expect(audit(r).bodyMmPerPx).toBeNull();
    }
  });
  it("an athlete who never stands still (the height in pixels wavering 6 percent): no body scale", () => {
    const r = page(150).computeAttemptResult(
      TEST,
      ATH,
      withStature(t => 600 + 18 * Math.sin(t / 90)),
      30,
      { ...TAPE, cmPerPx: 0.35 },
      { takeOffLine: LINE },
    );
    expect(codes(r)).not.toContain("BJ_SCALE_BODY_DISAGREE");
    expect(audit(r).bodyMmPerPx).toBeNull();
  });
  it("no sheet: the body scale is the scale (the same jump as with the sheet), and the result is amber", () => {
    const withSheet = page(150).computeAttemptResult(TEST, ATH, withStature(600), 30, TAPE, { takeOffLine: LINE });
    const noSheet = page(150).computeAttemptResult(TEST, ATH, withStature(600), 30, null, { takeOffLine: LINE });
    expect(noSheet.valid).toBe(true);
    expect(noSheet.value).toBeCloseTo(withSheet.value, 1);
    expect(noSheet.confidence).toBe("AMBER");
  });
  it("the reason is an amber reason, in both languages", () => {
    expect(isFoulCode("BJ_SCALE_BODY_DISAGREE")).toBe(false);
    bothLanguages("BJ_SCALE_BODY_DISAGREE", { pct: 40 });
  });
  // 23 Dec (owner request): the athlete's height is the broad jump's default scale; the A4 sheet is the other choice
  // (opts.scaleMode).
  const pageG = (/** @type {string} */ conf) => page(150, false, conf);
  it("scale set to height: the body scale is used with no sheet at all, and the result can be green when the Height result was green", () => {
    const r = pageG("GREEN").computeAttemptResult(TEST, ATH, withStature(600), 30, null, {
      takeOffLine: LINE,
      scaleMode: "height",
    });
    expect([r.valid, r.confidence, codes(r)]).toEqual([true, "GREEN", []]);
    expect(audit(r).scaleFrom).toBe("body");
  });
  it("scale set to height, the Height result amber: amber with BJ_SCALE_HEIGHT_AMBER", () => {
    const r = pageG("AMBER").computeAttemptResult(TEST, ATH, withStature(600), 30, null, {
      takeOffLine: LINE,
      scaleMode: "height",
    });
    expect([r.confidence, codes(r)]).toEqual(["AMBER", ["BJ_SCALE_HEIGHT_AMBER"]]);
  });
  it("scale set to height with no measured height: the sheet is used, amber with BJ_SCALE_HEIGHT_MISSING", () => {
    const r = page(null).computeAttemptResult(TEST, ATH, withStature(600), 30, TAPE, {
      takeOffLine: LINE,
      scaleMode: "height",
    });
    expect([r.confidence, codes(r)]).toEqual(["AMBER", ["BJ_SCALE_HEIGHT_MISSING"]]);
    expect(audit(r).scaleFrom).toBe("sheet");
  });
  it("scale set to height and a sheet 40 % off: the body scale is used and the disagreement still makes it amber", () => {
    const r = pageG("GREEN").computeAttemptResult(
      TEST,
      ATH,
      withStature(600),
      30,
      { ...TAPE, cmPerPx: 0.35 },
      { takeOffLine: LINE, scaleMode: "height" },
    );
    expect(r.confidence).toBe("AMBER");
    expect(codes(r)).toContain("BJ_SCALE_BODY_DISAGREE");
    expect(audit(r).scaleFrom).toBe("body");
  });
  it("the ground line from the feet and the sheet's bottom disagreeing: amber with BJ_GROUND_DISAGREE and the share", () => {
    const r = run(frames());
    const g = L.computeAttemptResult(TEST, ATH, frames(), 30, TAPE, {
      takeOffLine: LINE,
      ground: { agree: false, off: 0.034 },
    });
    expect(r.confidence).toBe("GREEN");
    expect([g.confidence, codes(g)]).toEqual(["AMBER", ["BJ_GROUND_DISAGREE"]]);
    expect(g.reasons[0].params.pct).toBe(3.4);
  });
  it("the ground plane: with the camera's focal length and tilt, the body scale is worked out at the feet with the tilt taken out", () => {
    // a level camera: the ground-plane scale is the plain one; the head and sole rows are given around the middle of
    // a 1280 px picture
    const rows = withStature(600).map(f => ({ ...f, headY: 340, soleY: 940 }));
    const level = pageG("GREEN").computeAttemptResult(TEST, ATH, rows, 30, null, {
      takeOffLine: LINE,
      scaleMode: "height",
      camera: { fPx: 940, pitchUp: 0, roll: 0, yaw: 0, H: 1280 },
    });
    expect(level.confidence).toBe("GREEN");
    expect(audit(level).bodyMmPerPx).toBeCloseTo(2.5, 2);
    expect(audit(level).groundPlane).toBe(true);
    // pitched down 10 degrees: a different scale from the same rows (the plain scale would be wrong)
    const tilted = pageG("GREEN").computeAttemptResult(TEST, ATH, rows, 30, null, {
      takeOffLine: LINE,
      scaleMode: "height",
      camera: { fPx: 940, pitchUp: -10, roll: 0, yaw: 0, H: 1280 },
    });
    expect(Math.abs(audit(tilted).bodyMmPerPx / 2.5 - 1)).toBeGreaterThan(0.005);
  });
  it("the camera tilted, leaning or turned beyond the limits: amber with a reason each", () => {
    const rows = withStature(600).map(f => ({ ...f, headY: 340, soleY: 940 }));
    const r = pageG("GREEN").computeAttemptResult(TEST, ATH, rows, 30, null, {
      takeOffLine: LINE,
      scaleMode: "height",
      camera: { fPx: 940, pitchUp: -20, roll: 5, yaw: -4, H: 1280 },
    });
    expect(r.confidence).toBe("AMBER");
    expect(codes(r)).toEqual(expect.arrayContaining(["BJ_CAMERA_TILTED", "BJ_CAMERA_ROLLED", "BJ_CAMERA_NOT_SQUARE"]));
    for (const c of ["BJ_CAMERA_TILTED", "BJ_CAMERA_ROLLED", "BJ_CAMERA_NOT_SQUARE"]) {
      expect(isFoulCode(c)).toBe(false);
      bothLanguages(c, { deg: 5, maxDeg: 3 });
    }
  });
  it("the new reasons are amber reasons, in both languages", () => {
    for (const c of ["BJ_SCALE_HEIGHT_MISSING", "BJ_SCALE_HEIGHT_AMBER"]) {
      expect(isFoulCode(c)).toBe(false);
      expect(renderReason({ code: c }, "hi")).toMatch(/[ऀ-ॿ]/);
    }
    expect(isFoulCode("BJ_GROUND_DISAGREE")).toBe(false);
    bothLanguages("BJ_GROUND_DISAGREE", { pct: 3.4 });
  });
});
