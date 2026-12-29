// KI-006 and KI-007 through the page's scorer: every result that is not green says why, in codes of the catalogue
// with all their numbers,
// and a stored result holds no display text. The paths are driven with the synthetic generators
// (tests/helpers/gen.js) and hand-made frames.
// Nothing here uses footage of a person.
import { describe, it, expect, beforeAll, beforeEach, afterEach } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { loadLegacy, tEn, moduleGlobals } from "../helpers/legacy.js";
import { measuredHeightResult, SESSION_START } from "../helpers/situpSession.js";
import {
  situpFrames,
  jumpFrames,
  motionFrames,
  sprintAt,
  shuttleAt,
  lapsAt,
  withPose,
  linearTorso,
  overrunAt,
} from "../helpers/gen.js";
import { CATALOGUE, placeholders, renderReason, renderAudit, renderMethod } from "@src/scoring/reasons.js";
import { isStructured, migrateResult } from "@src/storage/migrate.js";
import { applyShortClip } from "@src/protocol/limits.js";
import { applyPhoneLimits } from "@src/scoring/confidence.js";
import { applyVideoQuality, checkVideo } from "@src/protocol/videoQuality.js";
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
import { CHECKS_READ } from "../helpers/sitreach_frames.js";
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

describe("height", () => {
  /** @param {{cm?: (i: number) => number, calibMethod?: string, roll?: number, verified?: boolean, n?: number}} o */
  const frames = ({ cm = () => 170, calibMethod = "a4", roll = 2, verified = true, n = 30 } = {}) =>
    Array.from({ length: n }, (_, i) => ({
      postureOk: true,
      t: i * 100,
      cm: cm(i),
      headRoll: roll,
      estDistM: 2.5,
      cmPerPx: 0.27,
      bodyPx: 630,
      calibMethod,
      vertexSource: "segmentation_mask",
      vertexY: 300,
      vertexEstimateY: 300,
      eyesSeen: true,
      scaleSource: "marker",
      offWallCm: 4,
      postureVerified: verified,
    }));
  it("green with a reference, steady", () => {
    expect(explained(run("height", frames()), "height green")).toEqual([]);
  });
  it("amber when a frame was not on the A4 sheet's scale (fail closed)", () => {
    expect(explained(run("height", frames({ calibMethod: "distance" })), "height distance")).toEqual([
      "HEIGHT_NO_REFERENCE",
    ]);
  });
  it("amber when the readings vary by more than 2.0 cm (owner decision of 8 Dec 2026; was 3.5)", () => {
    expect(HEIGHT_GREEN_SPREAD_CM).toBe(2.0);
    expect(HEIGHT_VALID_SPREAD_CM).toBe(5.0);
    expect(explained(run("height", frames({ cm: i => 170 + (i % 2 ? 1.2 : -1.2) })), "height spread 2.4")).toEqual([
      "HEIGHT_SPREAD",
    ]);
    expect(explained(run("height", frames({ cm: i => 170 + (i % 2 ? 2.2 : -2.2) })), "height spread")).toEqual([
      "HEIGHT_SPREAD",
    ]);
  });
  it("amber on a tilted head", () => {
    expect(explained(run("height", frames({ roll: 15 })), "height roll")).toEqual(["HEIGHT_HEAD_ROLL"]);
  });
  it("amber when the legs were not in view", () => {
    expect(explained(run("height", frames({ verified: false })), "height posture")).toEqual([
      "HEIGHT_POSTURE_UNVERIFIED",
    ]);
  });
  it("every cause is listed when several apply", () => {
    expect(
      explained(run("height", frames({ calibMethod: "distance", roll: 15, verified: false })), "height all"),
    ).toEqual(["HEIGHT_NO_REFERENCE", "HEIGHT_HEAD_ROLL", "HEIGHT_POSTURE_UNVERIFIED"]);
  });
  it("red and a free retake when the readings are not steady (more than 5 cm)", () => {
    const r = run("height", frames({ cm: i => 170 + (i % 2 ? 4 : -4) }));
    expect(explained(r, "height unsteady")).toEqual(["HEIGHT_UNSTEADY"]);
    expect(r.rejectKind).toBe("nothing");
  });
});

describe("posture gate rejections", () => {
  const bad = (/** @type {Record<string, unknown>} */ o) =>
    Array.from({ length: 5 }, (_, i) => ({ postureOk: false, t: i * 100, reason: "text that is never stored", ...o }));
  it("a wrong exercise names its gate", () => {
    const r = run("sit_ups", bad({ isWrongExercise: true, gate: "GATE_SITUP_STANDING" }));
    expect([explained(r, "gate"), r.rejectKind]).toEqual([["GATE_SITUP_STANDING"], "nothing"]);
  });
  it("a distance error is TOO_CLOSE or TOO_FAR", () => {
    expect(explained(run("height", bad({ distanceError: "TOO_CLOSE" })), "close")).toEqual(["TOO_CLOSE"]);
    expect(explained(run("height", bad({ distanceError: "TOO_FAR" })), "far")).toEqual(["TOO_FAR"]);
  });
  it("the last gate that failed, with its numbers", () => {
    expect(
      explained(run("height", bad({ gate: "GATE_HEIGHT_OUT_OF_RANGE", gateParams: { cm: 230, markCm: 150 } })), "gate"),
    ).toEqual(["GATE_HEIGHT_OUT_OF_RANGE"]);
  });
  it("no gate named at all is still explained", () => {
    expect(explained(run("height", bad({})), "plain")).toEqual(["POSTURE_NOT_DETECTED"]);
  });
  it("the text of a gate is never stored", () => {
    expect(JSON.stringify(run("height", bad({ gate: "GATE_FACE_CAMERA" })))).not.toContain("never stored");
  });
});

describe("sit and reach", () => {
  /** @param {{reach?: (i: number) => number, knee?: number, asym?: number, hold?: boolean}} o */
  const frames = ({ reach = i => (i < 30 ? -20 + i : 10), knee = 175, asym = 0 } = {}) =>
    Array.from({ length: 80 }, (_, i) => ({
      postureOk: true,
      t: i * 100,
      reachCm: reach(i),
      kneeDeg: knee,
      trunkDeg: 50,
      handLegRatio: 0.9,
      kneeUp: false,
      handAsymmetryCm: asym,
      heelOffsetCm: 0,
      scaleMode: "Rung 1/2 Ruler",
      ...CHECKS_READ,
    }));
  // The V position and the heel gap cannot be seen from the side: green needs the assessor's confirmation (KHOJ Test
  // 3 step 1; see sitreach_khoj_page.test.js).
  const SETUP_CONFIRMED = { sitReachSetupConfirmed: true };
  it("green with a reference, amber without one", () => {
    expect(
      explained(run("sit_and_reach", frames(), { ...TAPE, method: "tape" }, ATH, SETUP_CONFIRMED), "reach green"),
    ).toEqual([]);
    expect(explained(run("sit_and_reach", frames(), null, ATH, SETUP_CONFIRMED), "reach no ref")).toEqual([
      "SITREACH_NO_REFERENCE",
    ]);
  });
  it("the rejections", () => {
    expect(explained(run("sit_and_reach", frames({ reach: () => -30 })), "no reach")).toEqual(["SITREACH_NO_REACH"]);
    expect(explained(run("sit_and_reach", frames({ reach: i => -17 + (i % 2) * 0.05 })), "still")).toEqual([
      "SITREACH_SITTING_STILL",
    ]);
    const bounce = run("sit_and_reach", frames({ reach: i => (i < 20 ? -17 + i : 3 + (i % 2 ? 6 : -6)) }));
    expect([explained(bounce, "hold"), bounce.rejectKind]).toEqual([["SITREACH_HOLD_NOT_HELD"], "foul"]);
    const knees = run("sit_and_reach", frames({ knee: 150 }));
    expect([explained(knees, "knees"), knees.rejectKind]).toEqual([["SITREACH_KNEES"], "foul"]);
    const uneven = run("sit_and_reach", frames({ asym: 9 }));
    expect([explained(uneven, "uneven"), uneven.rejectKind]).toEqual([["SITREACH_UNEVEN_REACH"], "foul"]);
  });
});

describe("timed runs", () => {
  const LINES = { startX: 0.1, finishX: 0.9 };
  const ok = (/** @type {any[]} */ f) => f.map(x => ({ postureOk: true, ...x }));
  const sprint = (/** @type {boolean} */ pose, /** @type {number} */ fps = 30) => {
    const f = motionFrames({ fps, seconds: 10, at: overrunAt({ T: 5, lead: 0.02 }) });
    return ok(pose ? withPose(f, { torsoAt: linearTorso({ T: 5 }), from: 6200, to: 7700 }) : f);
  };
  it("30 m: green with the torso at the line; the motion centre standing in is amber with the reason", () => {
    expect(explained(run("sprint_30m", sprint(true), { trackLines: LINES }), "sprint green")).toEqual([]);
    expect(explained(run("sprint_30m", sprint(false), { trackLines: LINES }), "sprint motion")).toEqual([
      "FINISH_FROM_MOTION_CENTRE",
    ]);
  });
  it("30 m: a slow analysis is amber and says so; a hand-held phone is amber and says so", () => {
    const slow = explained(run("sprint_30m", sprint(true, 20), { trackLines: LINES }), "sprint slow");
    expect(slow).toContain("FRAME_TIME_HIGH");
    const shaky = sprint(true).map((f, i) => ({ ...f, gx: i % 2 ? 0.01 : -0.01 }));
    expect(explained(run("sprint_30m", shaky, { trackLines: LINES }), "sprint shaky")).toEqual(["HAND_HELD"]);
  });
  it("30 m: the rejections", () => {
    expect(explained(run("sprint_30m", sprint(true), { trackLines: {} }), "lines")).toEqual(["LINES_NOT_SET_SPRINT"]);
    expect(explained(run("sprint_30m", sprint(true).slice(0, 15), { trackLines: LINES }), "short")).toEqual([
      "RECORDING_TOO_SHORT_SPRINT",
    ]);
    const still = ok(motionFrames({ seconds: 10, at: () => ({ cx: 0.1, active: false }) }));
    expect(explained(run("sprint_30m", still, { trackLines: LINES }), "nostart")).toEqual(["NO_START"]);
    const fast = ok(motionFrames({ seconds: 8, at: sprintAt({ T: 1.5 }) }));
    expect(explained(run("sprint_30m", fast, { trackLines: LINES }), "time")).toEqual(["TIME_NOT_REALISTIC"]);
  });
  it("shuttle: always amber, because the lines cannot be verified; the motion centre adds its reason", () => {
    const f = ok(motionFrames({ seconds: 17, at: shuttleAt({ leg: 2.7 }) }));
    expect(explained(run("shuttle_run", f, { trackLines: LINES }), "shuttle")).toEqual([
      "SHUTTLE_LINES_UNVERIFIED",
      "FINISH_FROM_MOTION_CENTRE",
    ]);
    const shaky = f.map((x, i) => ({ ...x, gx: i % 2 ? 0.01 : -0.01 }));
    expect(explained(run("shuttle_run", shaky, { trackLines: LINES }), "shuttle shaky")).toContain("HAND_HELD");
  });
  it("shuttle: the rejections", () => {
    expect(
      explained(
        run("shuttle_run", ok(motionFrames({ seconds: 17, at: shuttleAt({ leg: 2.7 }) })), { trackLines: {} }),
        "lines",
      ),
    ).toEqual(["LINES_NOT_SET_SHUTTLE"]);
    const two = ok(motionFrames({ seconds: 9, at: shuttleAt({ leg: 2.7 }) }));
    expect(explained(run("shuttle_run", two, { trackLines: LINES }), "turns")).toEqual(["SHUTTLE_TURNS"]);
    const quick = ok(motionFrames({ seconds: 8, at: shuttleAt({ leg: 1.2 }) }));
    expect(explained(run("shuttle_run", quick, { trackLines: LINES }), "time")).toEqual(["TIME_NOT_REALISTIC"]);
  });
  it("800 m: always amber (the camera counts whoever crosses); a reason more when uneven, slow or hand-held", () => {
    const f = ok(motionFrames({ seconds: 2 + 182, at: lapsAt({ lapSeconds: 90 }) }));
    expect(explained(run("endurance_run", f, { trackLines: { lineX: 0.5, lapM: 400 } }), "run even")).toEqual([
      "RUN_IDENTITY_UNVERIFIED",
    ]);
    const slow = ok(motionFrames({ fps: 20, seconds: 2 + 182, at: lapsAt({ lapSeconds: 90 }) }));
    expect(explained(run("endurance_run", slow, { trackLines: { lineX: 0.5, lapM: 400 } }), "run slow")).toContain(
      "FRAME_TIME_HIGH",
    );
    const shaky = f.map((x, i) => ({ ...x, gx: i % 2 ? 0.01 : -0.01 }));
    expect(
      explained(run("endurance_run", shaky, { trackLines: { lineX: 0.5, lapM: 400 } }), "run shaky").sort(),
    ).toEqual(["HAND_HELD", "RUN_IDENTITY_UNVERIFIED"]);
  });
  it("800 m: the rejections", () => {
    const f = ok(motionFrames({ seconds: 2 + 182, at: lapsAt({ lapSeconds: 90 }) }));
    expect(explained(run("endurance_run", f, { trackLines: {} }), "lines")).toEqual(["LINES_NOT_SET_RUN"]);
    const half = ok(motionFrames({ seconds: 2 + 100, at: lapsAt({ lapSeconds: 90 }) }));
    expect(explained(run("endurance_run", half, { trackLines: { lineX: 0.5, lapM: 400 } }), "laps")).toEqual([
      "RUN_LAPS_SEEN",
    ]);
  });
});

describe("medicine ball", () => {
  /**
   * A ball thrown along the lane and landing on the ground line.
   * @param {{every?: number, fps?: number, endX?: number, refM?: number}} o
   */
  const ball = ({ every = 1, fps = 30, endX = 0.45, refM = 4 } = {}) => {
    const dt = 1000 / fps,
      out = [],
      n = 45;
    for (let i = 0; i < n; i++) {
      const u = Math.min(1, i / 36),
        x = 0.16 + (endX - 0.16) * u,
        y = 0.55 + 0.25 * u * u;
      const seen = i >= 8 && i <= 36 && (i % every === 0 || i === 36);
      out.push({ postureOk: true, t: i * dt, fg: 0, blobs: seen ? [{ x, y, y0: y - 0.011, y1: y + 0.011 }] : [] });
    }
    return { frames: out, calib: { trackLines: { lineX: 0.1, lineY: 0.8, refX: 0.5, refY: 0.8, refM } } };
  };
  it("green, then each cause of amber on its own", () => {
    const g = ball();
    expect(explained(run("medicine_ball_throw", g.frames, g.calib), "ball green")).toEqual([]);
    const far = ball({ endX: 0.85, refM: 1.5 });
    expect(explained(run("medicine_ball_throw", far.frames, far.calib), "ball beyond")).toContain("BALL_BEYOND_MARKER");
    const sparse = ball({ every: 3 });
    expect(explained(run("medicine_ball_throw", sparse.frames, sparse.calib), "ball sparse")).toContain(
      "BALL_SPARSE_TRACKING",
    );
    const slow = ball({ fps: 20 });
    expect(explained(run("medicine_ball_throw", slow.frames, slow.calib), "ball slow")).toContain("FRAME_TIME_HIGH");
    const shaky = ball();
    shaky.frames.forEach((f, i) => {
      /** @type {any} */ (f).gx = i % 2 ? 0.01 : -0.01;
    });
    expect(explained(run("medicine_ball_throw", shaky.frames, shaky.calib), "ball shaky")).toEqual(["HAND_HELD"]);
  });
  it("the rejections", () => {
    const g = ball();
    expect(explained(run("medicine_ball_throw", g.frames, { trackLines: {} }), "lines")).toEqual([
      "LINES_NOT_SET_BALL",
    ]);
    expect(explained(run("medicine_ball_throw", g.frames.slice(0, 9), g.calib), "short")).toEqual([
      "RECORDING_TOO_SHORT_BALL",
    ]);
    expect(
      explained(
        run(
          "medicine_ball_throw",
          g.frames.map(f => ({ ...f, blobs: [] })),
          g.calib,
        ),
        "noball",
      ),
    ).toEqual(["BALL_NOT_SEEN"]);
    expect(
      explained(
        run(
          "medicine_ball_throw",
          g.frames.map(f => ({ ...f, fg: 0.5 })),
          g.calib,
        ),
        "scene",
      ),
    ).toEqual(["SCENE_CHANGED"]);
  });
});

describe("vertical jump", () => {
  const jump = (/** @type {Record<string, number>} */ o = {}, /** @type {any} */ calib = TAPE, athlete = ATH) =>
    run("vertical_jump", jumpFrames(o), calib, athlete);
  it("green with a tape reference, side-on", () => {
    expect(explained(jump(), "vj green")).toEqual([]);
  });
  it("without a tape reference it is amber and says the scale came from the athlete's height (KI-006)", () => {
    const r = jump({}, null);
    expect(explained(r, "vj no tape")).toEqual(["NO_TAPE_REFERENCE_AGE"]);
    expect(renderReason(r.reasons[0], "en")).toMatch(/scale comes from the height for the athlete's age, \d+ cm/);
  });
  it("the height of Test 1 is named when the athlete has one", () => {
    results = { "1:height": { valid: true, value: 171.5 } };
    try {
      const r = jump({}, null, ATH);
      expect(explained(r, "vj height")).toEqual(["NO_TAPE_REFERENCE"]);
      expect(r.reasons[0].params).toEqual({ cm: 171.5 });
    } finally {
      results = {};
    }
  });
  it("amber when facing the camera, and when the fingertip and the ankles disagree", () => {
    expect(explained(jump({ shoulderRatio: 0.9 }), "vj side")).toEqual(["NOT_SIDE_ON"]);
    expect(explained(jump({ reachExtraCm: 40 }), "vj cross")).toEqual(["CROSS_CHECK_DISAGREE"]);
    expect(explained(jump({ shoulderRatio: 0.9, reachExtraCm: 40 }, null), "vj all")).toEqual([
      "NO_TAPE_REFERENCE_AGE",
      "CROSS_CHECK_DISAGREE",
      "NOT_SIDE_ON",
    ]);
  });
  it("the rejections", () => {
    expect(explained(jump({ dipCm: 0 }), "no dip")).toEqual(["VJ_NO_DIP_SEEN"]);
    const run40 = jump({ driftCm: 40 });
    expect([explained(run40, "runup"), run40.rejectKind]).toEqual([["VJ_RUNUP"], "foul"]);
    const noReach = jump({ armUpSec: 0 });
    expect([explained(noReach, "no reach"), noReach.rejectKind]).toEqual([["VJ_NO_STANDING_REACH"], "nothing"]);
    expect(
      explained(
        run(
          "vertical_jump",
          jumpFrames({}).map(f => ({ ...f, footY: 1000, hipY: 700, shY: 450, tipY: null, armUp: false })),
          TAPE,
        ),
        "no jump",
      ),
    ).toEqual(["VJ_NO_JUMP"]);
    const noTip = jumpFrames({}).map(f => (f.t > 3800 && f.t < 4400 ? { ...f, tipY: null } : f));
    expect(explained(run("vertical_jump", noTip, TAPE), "no tip")).toEqual(["VJ_TIP_NOT_VISIBLE"]);
    const lowReach = jumpFrames({}).map(f => (f.t > 3800 && f.t < 4400 ? { ...f, tipY: 400 } : f));
    expect(explained(run("vertical_jump", lowReach, TAPE), "low reach")).toEqual(["VJ_REACH_NOT_ABOVE"]);
    const moved = jumpFrames({}).map(f => ({ ...f, ori: { pitch: f.t > 3800 ? 9 : 0, roll: 0 } })); // the tilt after the jump differs from before it (a jolt that settles back is not a move: vertical_jump_noisy_frames)
    expect(explained(run("vertical_jump", moved, TAPE), "phone moved")).toEqual(["VJ_PHONE_MOVED"]);
    const walked = jumpFrames({}).map(f => ({ ...f, shToFootPx: f.t > 4400 ? 700 : 550 }));
    expect(explained(run("vertical_jump", walked, TAPE), "walked")).toEqual(["VJ_MOVED_TOWARD_CAMERA"]);
  });
});

describe("standing broad jump", () => {
  /** @param {{dist?: number, spread?: number, heelBack?: number, walk?: number, back?: number}} o */
  const frames = ({ dist = 600, spread = 10, heelBack = 15, walk = 0, back = 0 } = {}) =>
    Array.from({ length: 150 }, (_, i) => {
      const t = i / 30,
        u = Math.min(1, Math.max(0, (t - 2.5) / 0.4)),
        x = 200 + (t < 2.4 ? walk * (t / 2.4) : walk) + dist * u - (t > 4 ? back * Math.min(1, (t - 4) / 0.3) : 0);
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
        ankleSpreadX: spread,
        kneeDeg: u > 0 && u < 1 ? 120 : 170,
        legLengthPx: 300,
        hasToes: true,
        hasHeels: true,
      };
    });
  // The take-off line the page resolves from the tap (KHOJ Test 5): the toe stands at 220 px at take-off, the line is
  // 8 cm (32 px) ahead of it.
  const LINE = { status: "ok", xPx: 252 };
  it("green with a tape reference; amber without one and when the toe and heel points disagree with the body's travel", () => {
    const withLine = { takeOffLine: LINE };
    expect(explained(run("broad_jump", frames(), TAPE, ATH, withLine), "bj green")).toEqual([]);
    expect(explained(run("broad_jump", frames(), null, ATH, withLine), "bj no tape")).toEqual([
      "NO_TAPE_REFERENCE_AGE",
    ]);
    expect(explained(run("broad_jump", frames({ heelBack: 300 }), TAPE, ATH, withLine), "bj travel")).toEqual([
      "TRAVEL_DISAGREE",
    ]);
    expect(explained(run("broad_jump", frames({ heelBack: 300 }), null, ATH, withLine), "bj both")).toEqual([
      "NO_TAPE_REFERENCE_AGE",
      "TRAVEL_DISAGREE",
    ]);
  });
  it("the rejections, the fouls counting as attempts", () => {
    expect(explained(run("broad_jump", frames({ dist: 30 }), TAPE), "no jump")).toEqual(["BJ_NO_HORIZONTAL"]);
    const two = run("broad_jump", frames({ spread: 120 }), TAPE);
    expect([explained(two, "two foot"), two.rejectKind]).toEqual([["BJ_TWO_FOOT"], "foul"]);
    const walk = run("broad_jump", frames({ walk: 800 }), TAPE);
    expect([explained(walk, "walkup"), walk.rejectKind]).toEqual([["BJ_WALKUP"], "foul"]);
    const back = run("broad_jump", frames({ back: 150 }), TAPE);
    expect([explained(back, "back"), back.rejectKind]).toEqual([["BJ_STEPPED_BACK"], "foul"]);
  });
});

describe("sit-ups", () => {
  // The athlete's MEASURED height (Test 1, this session) is the scale for the heel check; with none, that check is
  // amber (the test below).
  beforeEach(() => {
    results = { "1:height": measuredHeightResult(170) };
  });
  afterEach(() => {
    results = {};
  });
  it("without a measured height the heel distance cannot be checked: amber with one reason, the reps still counted", () => {
    results = {};
    const r = run("sit_ups", situpFrames({ seconds: 50 }));
    expect([r.valid, r.value, r.confidence, explained(r, "no scale")]).toEqual([
      true,
      22,
      "AMBER",
      ["SITUP_HEEL_GAP_UNVERIFIED"],
    ]);
  });
  it("green; amber with the knee angle; the rejections", () => {
    expect(explained(run("sit_ups", situpFrames({ seconds: 50 })), "situps green")).toEqual([]);
    expect(explained(run("sit_ups", situpFrames({ seconds: 50, knee: 150 })), "situps knee")).toEqual(["KNEE_OVER"]);
    const fouls = run("sit_ups", situpFrames({ seconds: 50, wrist: 1.3 }));
    expect([explained(fouls, "all fouled"), fouls.rejectKind]).toEqual([["SITUP_ALL_FOULED"], "foul"]);
    expect(
      fouls.audit
        .filter((/** @type {any} */ a) => a.code === "REP_FOUL")
        .every((/** @type {any} */ a) => a.rule === "2a" && a.params.fouls[0] === "FOUL_2A"),
    ).toBe(true);
    expect(fouls.audit.length).toBeGreaterThan(10);
    expect(explained(run("sit_ups", situpFrames({ seconds: 20 }), null, ATH, { goMs: Infinity }), "no frames")).toEqual(
      ["SITUP_NO_FRAMES"],
    );
    expect(explained(run("sit_ups", situpFrames({ seconds: 50, torsoLo: 40, torsoHi: 80 })), "never flat")).toEqual([
      "SITUP_NEVER_FLAT",
    ]);
    expect(explained(run("sit_ups", situpFrames({ seconds: 20, torsoHi: 20 })), "no cycle")).toEqual([
      "SITUP_NO_CYCLE",
    ]);
  });
  it("a rep that was still going up at the stop is in the audit, not a foul", () => {
    const wOf = (/** @type {number} */ t) => (t < 12 ? 0.5 - 0.5 * Math.cos((2 * Math.PI * t) / 12) : 0);
    const r = run("sit_ups", situpFrames({ seconds: 14, wOf }), null, ATH, { goMs: 0 });
    explained(r, "in progress");
  });
});

describe("the caps applied after the scorer (short clip, phone limits, video quality)", () => {
  const green = () => run("vertical_jump", jumpFrames({}), TAPE);
  it("each cap turns a green result amber with its own reason and numbers", () => {
    const g = green();
    expect(explained(g, "base")).toEqual([]);
    expect(explained(applyShortClip(g, "vertical_jump", 8), "short")).toEqual(["SHORT_CLIP"]);
    expect(explained(applyPhoneLimits(g, { testKey: "vertical_jump", fps: 20, tier: "low" }), "phone")).toEqual([
      "FRAME_RATE_LOW",
      "POSE_ON_CPU",
    ]);
    expect(explained(applyVideoQuality(g, checkVideo({ width: 1280, height: 720, fps: 28 })), "video")).toEqual([
      "VIDEO_BELOW_REQUIRED",
    ]);
    expect(explained(applyVideoQuality(g, checkVideo({ width: 960, height: 540, fps: 30 })), "video size")).toEqual([
      "VIDEO_BELOW_REQUIRED",
    ]);
  });
  it("the caps add to the reasons the scorer already gave", () => {
    const amber = run("vertical_jump", jumpFrames({ shoulderRatio: 0.9 }), TAPE);
    expect(explained(applyShortClip(amber, "vertical_jump", 8), "short on amber")).toEqual([
      "NOT_SIDE_ON",
      "SHORT_CLIP",
    ]);
  });
  it("a result with a cap on a rejection is left alone", () => {
    const bad = run("vertical_jump", jumpFrames({ flightSec: 0, dipCm: 0 }), TAPE);
    expect(applyShortClip(bad, "vertical_jump", 8)).toBe(bad);
  });
});

describe("round trip: a freshly computed result is data, with no display text", () => {
  it("survives storage as JSON unchanged, is already schema 2 (the migration leaves it alone), and holds no sentence", () => {
    const made = [
      run("vertical_jump", jumpFrames({ shoulderRatio: 0.9 }), TAPE),
      run("vertical_jump", jumpFrames({ flightSec: 0, dipCm: 0 }), TAPE),
      run("sit_ups", situpFrames({ seconds: 50, wrist: 1.3 })),
      run("sit_ups", situpFrames({ seconds: 50 })),
      applyShortClip(run("vertical_jump", jumpFrames({}), TAPE), "vertical_jump", 5),
      run(
        "shuttle_run",
        motionFrames({ seconds: 17, at: shuttleAt({ leg: 2.7 }) }).map(f => ({ postureOk: true, ...f })),
        { trackLines: { startX: 0.1, finishX: 0.9 } },
      ),
    ];
    for (const r of made) {
      const back = JSON.parse(JSON.stringify(r));
      expect(back).toEqual(JSON.parse(JSON.stringify(r)));
      expect(isStructured(back)).toBe(true);
      expect(migrateResult(back)).toBe(back);
      const text = JSON.stringify(back);
      expect(text).not.toMatch(/"(label|detail)"/);
      expect(text).not.toMatch(/capped at amber|Rule 2|REJECTED —|FOUL —|Short clip:|AI motion timing/); // no sentence of the old text
      expect(typeof back.method === "string").toBe(false);
    }
  });
});

describe("manual entries", () => {
  it("the page's saveManual entry shapes are in the catalogue", () => {
    const entry = { code: "METHOD_MANUAL_OVERRIDE" };
    expect(renderMethod(entry, "hi").length).toBeGreaterThan(0);
    expect(renderAudit({ code: "AUDIT_MANUAL", params: { value: 150, unit: "cm" } }, "en")).toBe(
      "The assessor entered 150 cm",
    );
  });
});

describe("the page cannot grow a result path without a code", () => {
  // the scorer of every test (sit-ups, height, sit and reach and the vertical jump are checked in their own files
  // below)
  const SCORERS = [
    "capture/attemptResult",
    "tests/sit-reach/result",
    "tests/sprint-30m/result",
    "tests/shuttle/result",
    "tests/ball-throw/liveResult",
    "tests/run-800m/result",
    "tests/broad-jump/liveResult",
    "tests/broad-jump/liveFouls",
  ];
  const body = SCORERS.map(f =>
    fs.readFileSync(path.resolve(import.meta.dirname, `../../web/src/${f}.js`), "utf8"),
  ).join("\n");
  const lines = body.split("\n");
  it("every rejected(...) site names a code of the catalogue (or takes it from a gate the frames carry)", () => {
    const sites = [...body.matchAll(/\b(?:rejected|R)\(\s*(?:test,\s*)?([^,)]+)/g)].map(m => m[1].trim());
    const fouls = [...body.matchAll(/return \{ code: ("\w+")/g)].map(m => m[1]); // the broad jump's, handed to rejected()
    expect(sites.length).toBeGreaterThanOrEqual(28);
    expect(fouls.length).toBe(5);
    const dynamic = [
      "wrong.gate",
      'far.distanceError === "TOO_CLOSE" ? "TOO_CLOSE" : "TOO_FAR"',
      'last ? last.gate : "POSTURE_NOT_DETECTED"',
      "r.reject",
      "scored.reject.code",
      "fouls.reject.code",
      "size.line.foul.code",
      "code",
    ];
    sites.push(...fouls);
    for (const s of sites) {
      if (dynamic.includes(s)) continue;
      const code = JSON.parse(s);
      expect(CATALOGUE[code], `${code} is a rejection of the catalogue`).toMatchObject({ kind: "reject" });
    }
  });
  it("every object that sets a confidence of AMBER or GREEN also sets its reasons, next to it", () => {
    const at = lines.map((l, i) => (/\bconfidence:/.test(l) && /"(AMBER|GREEN)"/.test(l) ? i : -1)).filter(i => i >= 0);
    expect(at.length).toBe(5); // 30 m, shuttle, ball, 800 m, broad jump (sit-ups and sit and reach are scored in src/measure/)
    for (const i of at)
      expect(lines.slice(i, i + 4).join("\n"), `line ${i}: ${lines[i].trim()}`).toMatch(/\breasons[:,]/);
    // The vertical jump, in its own module since 25 Dec 2026: the same check, and every rejection there is a code of
    // the catalogue.
    const vj = fs.readFileSync(
        path.resolve(import.meta.dirname, "../../web/src/tests/vertical-jump/result.js"),
        "utf8",
      ),
      vl = vj.split("\n"),
      va = vl.findIndex(l => /\bconfidence:/.test(l) && /"(AMBER|GREEN)"/.test(l));
    expect(va).toBeGreaterThan(0);
    expect(vl.slice(va, va + 4).join("\n")).toMatch(/reasons:/);
    expect(body).toMatch(/jumpAttemptResult\(ok, \{\s+calib/);
    const rejects = [
      ...vj.matchAll(/reject: "(\w+)"/g),
      ...(/const MISSES = \[([^\]]*)\]/.exec(vj)?.[1] ?? "").matchAll(/"(\w+)"/g),
      ...vj.matchAll(/\?\? "(\w+)"/g),
    ].map(m => m[1]);
    expect(rejects).toHaveLength(8);
    // every miss the frames can give is in that list: a new one cannot be left out of it
    const misses = [
      ...fs
        .readFileSync(path.resolve(import.meta.dirname, "../../web/src/tests/vertical-jump/jumpsInFrames.js"), "utf8")
        .matchAll(/miss: "(\w+)"/g),
    ].map(m => m[1]);
    expect(misses).toHaveLength(6);
    expect(rejects).toEqual(expect.arrayContaining(misses));
    for (const code of rejects) expect(CATALOGUE[code], code).toMatchObject({ kind: "reject" });
    // Height sets its band in a variable first (src/tests/height/result.js): the conditions of that line, and a
    // reason for each, are in the same place.
    const hsrc = fs.readFileSync(path.resolve(import.meta.dirname, "../../web/src/tests/height/result.js"), "utf8");
    expect(hsrc.match(/const band =\s+\(?allA4/g)).toHaveLength(1);
    expect(body).toMatch(/heightAttemptResult\(ok, \{\s*buildId: BUILD_ID,\s*tilt: opts\.tilt,?\s*\}\)/);
    for (const code of [
      "HEIGHT_NO_REFERENCE",
      "HEIGHT_SPREAD",
      "HEIGHT_HEAD_ROLL",
      "HEIGHT_POSTURE_UNVERIFIED",
      "HEIGHT_UNSTEADY",
      "HEIGHT_VERTEX_ESTIMATED",
      "HEIGHT_VERTEX_DISAGREE",
      "HEIGHT_HEAD_ROLL_UNVERIFIED",
      "HEIGHT_EYES_NOT_SEEN",
    ])
      expect(hsrc).toContain(`"${code}"`);
  });
  it("no result of the scorer is built with a text method or a label and detail", () => {
    expect(body).not.toMatch(/\bmethod:\s*[`"]/);
    expect(body).not.toMatch(/\blabel:\s*[`"]/);
    expect(body).not.toMatch(/\bdetail:\s*[`"]/);
  });
  it("the scorers in src add no text either", () => {
    for (const f of [
      "tests/sit-ups/counter.js",
      "tests/sit-reach/measure.js",
      "scoring/confidence.js",
      "protocol/limits.js",
      "protocol/videoQuality.js",
    ]) {
      const t = fs.readFileSync(path.resolve(import.meta.dirname, "../../web/src", f), "utf8");
      expect(t, f).not.toMatch(/\bdetail:\s*[`"]/);
      expect(t, f).not.toMatch(/\bmethod:\s*`/);
    }
  });
});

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
