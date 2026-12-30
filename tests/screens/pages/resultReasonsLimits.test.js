// On the limit a result is green with no reason, just past it amber with exactly that one reason, for every test.
import { describe, it, expect, beforeAll } from "vitest";
import { loadLegacy, tEn, moduleGlobals } from "../../helpers/legacy.js";
import { SESSION_START } from "../../helpers/situpSession.js";
import { jumpFrames, motionFrames, shuttleAt, lapsAt, withPose, linearTorso, overrunAt } from "../../helpers/gen.js";
import { CATALOGUE, placeholders, renderReason } from "@src/scoring/reasons.js";
import {
  HEIGHT_GREEN_SPREAD_CM,
  HEIGHT_VALID_SPREAD_CM,
  HEIGHT_GREEN_ROLL_DEG,
  GREEN_FRAME_MS,
  GREEN_MAX_GAPS,
  GREEN_MIN_START_RATIO,
  BALL_GREEN_FRAME_MS,
  SITREACH_MIN_EXCURSION_CM,
  VJ_CROSS_MAX_CM,
  VJ_CROSS_MIN_CM,
  BJ_TRAVEL_MIN_RATIO,
  BJ_TRAVEL_MAX_RATIO,
  crossCheckAgrees,
  travelAgrees,
} from "@src/scoring/bands.js";
import { CHECKS_READ } from "../../helpers/sitReachFrames.js";
import { MIN_SIDE_ON_SHARE } from "@src/tests/vertical-jump/measure.js";
import { HANDHELD_PCT } from "@src/tests/shared/motionTiming.js";

const NOW = 1_800_000_000_000;
const ATH = { id: 1, age: 16, gender: "M" };
const TEST = (/** @type {string} */ key, unit = "cm") => ({ key, number: 1, attempts: 1, unit, mode: "AI" });
const TAPE = { cmPerPx: 0.25, method: "tape", frameW: 720, frameH: 1280, at: NOW - 1000 };
/** @type {ReturnType<typeof loadLegacy>} */
let L;
/** @type {Record<string, any>} */
let results = {};
beforeAll(async () => {
  const state = {
    lang: "en",
    athletes: [],
    results: new Proxy({}, { get: (_t, k) => results[/** @type {string} */ (k)] }),
    calib: {},
    session: { startedAt: SESSION_START },
  };
  L = loadLegacy({ ...(await moduleGlobals()), t: tEn, BUILD_ID: "test-build", Date: { now: () => NOW }, state });
});
/**
 * @param {string} key
 * @param {unknown[]} frames
 * @param {any} [calib]
 * @param {any} [athlete]
 * @param {Record<string, unknown>} [opts]
 */
const run = (key, frames, calib = null, athlete = ATH, opts = {}) =>
  L.computeAttemptResult(
    TEST(
      key,
      key.includes("sprint") || key.includes("shuttle") || key.includes("endurance")
        ? "s"
        : key === "sit_ups"
          ? "reps"
          : "cm",
    ),
    athlete,
    frames,
    30,
    calib,
    opts,
  );

/**
 * Every reason, method and audit item is in the catalogue and carries every number its templates name.
 * @param {{code: string, params?: Record<string, unknown>}} item
 * @param {string} where
 */
function expectComplete(item, where) {
  const e = CATALOGUE[item.code];
  expect(e, `${where}: ${item.code} is in the catalogue`).toBeDefined();
  for (const name of new Set([...placeholders(e.en), ...placeholders(e.hi)])) {
    expect(item.params && item.params[name] !== undefined, `${where}: ${item.code} supplies ${name}`).toBe(true);
  }
  expect(renderReason(item, "en")).not.toMatch(/\{|undefined|NaN/);
  expect(renderReason(item, "hi")).not.toMatch(/\{|undefined|NaN/);
}

/**
 * The contract of a stored result: green has no reasons, anything else has at least one, all known and complete, a
 * rejection is RED with a
 * kind and no method, and there is no display text field anywhere.
 * @param {any} r @param {string} where @returns {string[]} the reason codes
 */
function explained(r, where) {
  expect(r, where).toBeTruthy();
  expect(Array.isArray(r.reasons), `${where}: reasons`).toBe(true);
  if (r.confidence === "GREEN") expect(r.reasons, `${where}: green carries no reasons`).toEqual([]);
  else expect(r.reasons.length, `${where}: ${r.confidence} carries a reason`).toBeGreaterThan(0);
  r.reasons.forEach((/** @type {any} */ x) => expectComplete(x, where));
  if (r.method !== null) expectComplete(r.method, where + " method");
  r.audit.forEach((/** @type {any} */ a) => {
    expectComplete(a, where + " audit");
    expect(
      Object.keys(a).filter(k => ["label", "detail"].includes(k)),
      `${where}: no display text in the audit`,
    ).toEqual([]);
  });
  expect(typeof r.method, `${where}: method is not text`).not.toBe("string");
  if (!r.valid) {
    expect(r.confidence).toBe("RED");
    expect(["foul", "nothing"]).toContain(r.rejectKind);
    expect(r.value).toBeNull();
    expect(r.method).toBeNull();
  } else expect(r.confidence === "RED").toBe(false);
  return r.reasons.map((/** @type {any} */ x) => x.code);
}

// ---- m4: the limits on their edge ----
// Each band is the exact opposite of its reason, so a value exactly ON a limit must be green with no reason, and a
// value just PAST it amber with
// exactly one reason (the one that names it). The analysis numbers of the timed tests (frame time, gaps, start
// signal, camera shake) are set
// through a thin wrapper around the real analysers, so that they can sit exactly on the limit; the others come from
// synthetic frames.
describe("on the limit is green with no reason; just past it is amber with exactly that one reason", () => {
  /** @type {Record<string, unknown>} */ let over = {};
  /** @type {number|null} */ let cam = null;
  /** @type {ReturnType<typeof loadLegacy>} */ let E;
  beforeAll(async () => {
    const real = await moduleGlobals();
    const wrap = (/** @type {(fr: any, l: any) => any} */ f) => (/** @type {any} */ fr, /** @type {any} */ l) => {
      const a = f(fr, l);
      return a && !a.err ? { ...a, ...over } : a;
    };
    const state = { lang: "en", athletes: [], results: {}, calib: {} };
    E = loadLegacy({
      ...real,
      rsn: real.reason,
      t: tEn,
      BUILD_ID: "test-build",
      Date: { now: () => NOW },
      state,
      sprintAnalyze: wrap(real.sprintAnalyze),
      enduranceAnalyze: wrap(real.enduranceAnalyze),
      shuttleAnalyze: wrap(real.shuttleAnalyze),
      camMove: (/** @type {any} */ fr) => (cam === null ? real.camMove(fr) : cam),
    });
  });
  /** @param {Record<string, unknown>} o @param {number|null} c @param {() => any} fn */
  const withAnalysis = (o, c, fn) => {
    over = o;
    cam = c;
    try {
      return fn();
    } finally {
      over = {};
      cam = null;
    }
  };
  const LINES = { startX: 0.1, finishX: 0.9 },
    RUN_LINES = { lineX: 0.5, lapM: 400 };
  const ok = (/** @type {any[]} */ f) => f.map(x => ({ postureOk: true, ...x }));
  const sprintFrames = () =>
    ok(
      withPose(motionFrames({ fps: 30, seconds: 10, at: overrunAt({ T: 5, lead: 0.02 }) }), {
        torsoAt: linearTorso({ T: 5 }),
        from: 6200,
        to: 7700,
      }),
    );
  const runFrames = () => ok(motionFrames({ seconds: 2 + 182, at: lapsAt({ lapSeconds: 90 }) }));
  const shuttleFrames = () =>
    ok(withPose(motionFrames({ seconds: 17, at: shuttleAt({ leg: 2.7 }) }), { torsoAt: x => x, from: 0, to: 0 }));
  const runTest = (/** @type {string} */ key, /** @type {any[]} */ frames, /** @type {any} */ calib) =>
    E.computeAttemptResult(TEST(key, "s"), ATH, frames, 30, calib, {});
  /** The edge table: [name, limit, a value past it, the reason code]. `on` is the limit itself. */
  const sprintEdges = /** @type {Array<[string, Record<string, number>, Record<string, number>, string]>} */ ([
    ["frame time", { frameMs: GREEN_FRAME_MS }, { frameMs: GREEN_FRAME_MS + 0.01 }, "FRAME_TIME_HIGH"],
    ["tracking gaps", { gaps: GREEN_MAX_GAPS }, { gaps: GREEN_MAX_GAPS + 1 }, "TRACKING_GAPS"],
    ["start signal", { ratio: GREEN_MIN_START_RATIO }, { ratio: GREEN_MIN_START_RATIO - 0.01 }, "START_SIGNAL_WEAK"],
  ]);
  for (const [name, on, past, code] of sprintEdges) {
    it(`30 m, ${name}: on the limit is green, just past it is amber with ${code} alone`, () => {
      expect(
        explained(
          withAnalysis(on, 0, () => runTest("sprint_30m", sprintFrames(), { trackLines: LINES })),
          `sprint ${name} on`,
        ),
      ).toEqual([]);
      const r = withAnalysis(past, 0, () => runTest("sprint_30m", sprintFrames(), { trackLines: LINES }));
      expect([explained(r, `sprint ${name} past`), r.confidence]).toEqual([[code], "AMBER"]);
    });
  }
  it("30 m, camera shake: on HANDHELD_PCT is green, just past it is amber with HAND_HELD alone", () => {
    expect(
      explained(
        withAnalysis({}, HANDHELD_PCT, () => runTest("sprint_30m", sprintFrames(), { trackLines: LINES })),
        "sprint cam on",
      ),
    ).toEqual([]);
    expect(
      explained(
        withAnalysis({}, HANDHELD_PCT + 0.001, () => runTest("sprint_30m", sprintFrames(), { trackLines: LINES })),
        "sprint cam past",
      ),
    ).toEqual(["HAND_HELD"]);
  });
  it("800 m: frame time, start signal and camera shake on and past their limits", () => {
    const go = (/** @type {Record<string, unknown>} */ o, /** @type {number} */ c) =>
      withAnalysis(o, c, () => runTest("endurance_run", runFrames(), { trackLines: RUN_LINES }));
    expect(explained(go({ frameMs: GREEN_FRAME_MS, ratio: GREEN_MIN_START_RATIO }, HANDHELD_PCT), "run on")).toEqual([
      "RUN_IDENTITY_UNVERIFIED",
    ]);
    expect(explained(go({ frameMs: GREEN_FRAME_MS + 0.01 }, 0), "run frame").sort()).toEqual([
      "FRAME_TIME_HIGH",
      "RUN_IDENTITY_UNVERIFIED",
    ]);
    expect(explained(go({ ratio: GREEN_MIN_START_RATIO - 0.01 }, 0), "run ratio").sort()).toEqual([
      "RUN_IDENTITY_UNVERIFIED",
      "START_SIGNAL_WEAK",
    ]);
    expect(explained(go({}, HANDHELD_PCT + 0.001), "run cam").sort()).toEqual(["HAND_HELD", "RUN_IDENTITY_UNVERIFIED"]);
  });
  it("shuttle: always amber; the camera shake reason appears only past HANDHELD_PCT", () => {
    const go = (/** @type {number} */ c) =>
      withAnalysis({}, c, () => runTest("shuttle_run", shuttleFrames(), { trackLines: LINES }));
    expect(explained(go(HANDHELD_PCT), "shuttle on")).not.toContain("HAND_HELD");
    expect(explained(go(HANDHELD_PCT), "shuttle on")).toContain("SHUTTLE_LINES_UNVERIFIED");
    expect(explained(go(HANDHELD_PCT + 0.001), "shuttle past")).toContain("HAND_HELD");
  });
  it("ball: a frame time of exactly BALL_GREEN_FRAME_MS is green, a hair over is amber with FRAME_TIME_HIGH alone; camera shake on and past", () => {
    const ballAt = (/** @type {number} */ dtMs) => {
      const out = [];
      for (let i = 0; i < 45; i++) {
        const u = Math.min(1, i / 36),
          x = 0.16 + 0.29 * u,
          y = 0.55 + 0.25 * u * u,
          seen = i >= 8 && i <= 36;
        out.push({ postureOk: true, t: i * dtMs, fg: 0, blobs: seen ? [{ x, y, y0: y - 0.011, y1: y + 0.011 }] : [] });
      }
      return out;
    };
    const calib = { trackLines: { lineX: 0.1, lineY: 0.8, refX: 0.5, refY: 0.8, refM: 4 } };
    const go = (/** @type {number} */ dt, /** @type {number|null} */ c) =>
      withAnalysis({}, c, () => E.computeAttemptResult(TEST("medicine_ball_throw"), ATH, ballAt(dt), 30, calib, {}));
    expect(explained(go(BALL_GREEN_FRAME_MS, 0), "ball on")).toEqual([]);
    expect(explained(go(BALL_GREEN_FRAME_MS + 0.5, 0), "ball past")).toEqual(["FRAME_TIME_HIGH"]);
    expect(explained(go(33, HANDHELD_PCT), "ball cam on")).toEqual([]);
    expect(explained(go(33, HANDHELD_PCT + 0.001), "ball cam past")).toEqual(["HAND_HELD"]);
  });
  it("height: a spread of exactly 2.0 cm and a head roll of exactly 10 degrees are green; a hair over each is amber with that reason alone", () => {
    const h = (/** @type {number} */ half, /** @type {number} */ roll) =>
      ok(
        Array.from({ length: 30 }, (_, i) => ({
          t: i * 100,
          cm: 170 + (i % 2 ? half : -half),
          headRoll: roll,
          estDistM: 2.5,
          cmPerPx: 0.27,
          bodyPx: 630,
          calibMethod: "a4",
          vertexSource: "segmentation_mask",
          vertexY: 300,
          vertexEstimateY: 300,
          eyesSeen: true,
          scaleSource: "marker",
          offWallCm: 4,
          postureVerified: true,
        })),
      );
    const go = (/** @type {any[]} */ f) => E.computeAttemptResult(TEST("height"), ATH, f, 30, null, {});
    expect(explained(go(h(HEIGHT_GREEN_SPREAD_CM / 2, HEIGHT_GREEN_ROLL_DEG)), "height on")).toEqual([]);
    expect(explained(go(h(HEIGHT_GREEN_SPREAD_CM / 2 + 0.005, 2)), "height spread past")).toEqual(["HEIGHT_SPREAD"]);
    expect(explained(go(h(1, HEIGHT_GREEN_ROLL_DEG + 0.01)), "height roll past")).toEqual(["HEIGHT_HEAD_ROLL"]);
    // the stored numbers read as past the limit once written with the decimals the text shows
    // 2.001 cm: the BAND (not only the reason) must see the unrounded spread: a band decided on the spread rounded to
    // 2.00 would be green
    const past = go(h(HEIGHT_GREEN_SPREAD_CM / 2 + 0.0005, 2));
    expect([past.confidence, explained(past, "height 2.001")]).toEqual(["AMBER", ["HEIGHT_SPREAD"]]);
    const spread = past.reasons[0];
    expect(renderReason(spread, "en")).toBe(
      "The height readings varied by 2.01 cm, over the 2.0 cm allowed for a green result",
    );
    // the edge of "valid": exactly 5 cm is a result (amber), a hair over is not
    const edge = go(h(HEIGHT_VALID_SPREAD_CM / 2, 2));
    expect([edge.valid, explained(edge, "height 5")]).toEqual([true, ["HEIGHT_SPREAD"]]);
    expect([
      go(h(HEIGHT_VALID_SPREAD_CM / 2 + 0.005, 2)).valid,
      explained(go(h(HEIGHT_VALID_SPREAD_CM / 2 + 0.005, 2)), "height 5+"),
    ]).toEqual([false, ["HEIGHT_UNSTEADY"]]);
  });
  it("sit and reach: a forward reach of exactly SITREACH_MIN_EXCURSION_CM is a result, just under it is rejected as SITREACH_SITTING_STILL (a free retake)", () => {
    const reach = (/** @type {number} */ peak) =>
      Array.from({ length: 80 }, (_, i) => ({
        postureOk: true,
        t: i * 100,
        reachCm: i < 40 ? -20 : peak,
        kneeDeg: 175,
        trunkDeg: 50,
        handLegRatio: 0.9,
        kneeUp: false,
        handAsymmetryCm: 0,
        heelOffsetCm: 0,
        scaleMode: "Rung 1/2 Ruler",
        ...CHECKS_READ,
      }));
    const on = E.computeAttemptResult(TEST("sit_and_reach"), ATH, reach(-20 + SITREACH_MIN_EXCURSION_CM), 30, TAPE, {
      sitReachSetupConfirmed: true,
    });
    expect([on.valid, on.value !== null, explained(on, "reach on")]).toEqual([true, true, []]);
    expect(on.audit[0].params.excursion).toBe(SITREACH_MIN_EXCURSION_CM);
    const under = E.computeAttemptResult(
      TEST("sit_and_reach"),
      ATH,
      reach(-20 + SITREACH_MIN_EXCURSION_CM - 0.01),
      30,
      TAPE,
      {},
    );
    expect([under.valid, explained(under, "reach under"), under.rejectKind, under.reasons[0].params]).toEqual([
      false,
      ["SITREACH_SITTING_STILL"],
      "nothing",
      { minCm: SITREACH_MIN_EXCURSION_CM },
    ]);
  });
  it("vertical jump: the share of side-on frames at exactly MIN_SIDE_ON_SHARE is green, one frame fewer is amber with NOT_SIDE_ON alone", () => {
    const base = jumpFrames({ afterSec: 2.65 });
    expect(base.length).toBe(210);
    const withShare = (/** @type {number} */ notSideOn) =>
      base.map((f, i) => (i < notSideOn ? { ...f, shoulderRatio: 0.9 } : f));
    expect((210 - 63) / 210).toBe(MIN_SIDE_ON_SHARE);
    expect(explained(run("vertical_jump", withShare(63), TAPE), "share on")).toEqual([]);
    const past = run("vertical_jump", withShare(64), TAPE);
    expect([explained(past, "share past"), past.reasons[0].params.share < MIN_SIDE_ON_SHARE]).toEqual([
      ["NOT_SIDE_ON"],
      true,
    ]);
  });
  it("vertical jump: the fingertip and ankle difference, through the page", () => {
    expect(
      explained(run("vertical_jump", jumpFrames({ reachExtraCm: VJ_CROSS_MAX_CM - 0.5 }), TAPE), "cross in"),
    ).toEqual([]);
    expect(
      explained(run("vertical_jump", jumpFrames({ reachExtraCm: VJ_CROSS_MAX_CM + 0.5 }), TAPE), "cross out"),
    ).toEqual(["CROSS_CHECK_DISAGREE"]);
  });
  it("the fingertip and ankle rule and the toe-heel against body travel rule are one predicate for the band and the reason, exact on each limit", () => {
    expect([VJ_CROSS_MAX_CM, VJ_CROSS_MIN_CM, 0].map(crossCheckAgrees)).toEqual([true, true, true]);
    expect([VJ_CROSS_MAX_CM + 1e-9, VJ_CROSS_MIN_CM - 1e-9, NaN].map(crossCheckAgrees)).toEqual([false, false, false]);
    expect([BJ_TRAVEL_MIN_RATIO * 200, BJ_TRAVEL_MAX_RATIO * 200, 200].map(x => travelAgrees(x, 200))).toEqual([
      true,
      true,
      true,
    ]);
    expect(
      [BJ_TRAVEL_MIN_RATIO * 200 - 1e-9, BJ_TRAVEL_MAX_RATIO * 200 + 1e-9, NaN].map(x => travelAgrees(x, 200)),
    ).toEqual([false, false, false]);
  });
  it("broad jump: a toe-heel distance at the share of the body's travel the rule allows is green, past it amber with TRAVEL_DISAGREE alone (through the page)", () => {
    // frames({heelBack}) as in the broad-jump block above: the toe-heel distance grows with heelBack while the body
    // travel stays the same
    const frames = (/** @type {number} */ heelBack) =>
      Array.from({ length: 150 }, (_, i) => {
        const t = i / 30,
          u = Math.min(1, Math.max(0, (t - 2.5) / 0.4)),
          x = 200 + 600 * u;
        return {
          postureOk: true,
          t: i * (1000 / 30),
          ankX: x,
          toeX: x + 20,
          toeLX: x + 20,
          toeRX: x + 20,
          toeLSeen: true,
          toeRSeen: true,
          footZL: -0.1,
          footZR: 0.1,
          footVisL: 0.9,
          footVisR: 0.9,
          heelX: x - heelBack,
          hipX: x,
          footY: 1000 - (u > 0 && u < 1 ? 30 : 0),
          ankleSpreadX: 10,
          kneeDeg: u > 0 && u < 1 ? 120 : 170,
          legLengthPx: 300,
          hasToes: true,
          hasHeels: true,
        };
      });
    const takeOffLine = { status: "ok", xPx: 252 }; // 8 cm ahead of the toe (220 px) at 0.25 cm per px: the travel rule reads the toe-to-heel distance whatever the line
    expect(explained(run("broad_jump", frames(15), TAPE, ATH, { takeOffLine }), "bj in")).toEqual([]);
    expect(explained(run("broad_jump", frames(300), TAPE, ATH, { takeOffLine }), "bj out")).toEqual([
      "TRAVEL_DISAGREE",
    ]);
  });
});
