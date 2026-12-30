// Every amber or red result of the runs, the ball throw and the jumps carries a reason code with its numbers.
import { describe, it, expect, beforeAll } from "vitest";
import { loadLegacy, tEn, moduleGlobals } from "../../helpers/legacy.js";
import { SESSION_START } from "../../helpers/situpSession.js";
import {
  jumpFrames,
  motionFrames,
  sprintAt,
  shuttleAt,
  lapsAt,
  withPose,
  linearTorso,
  overrunAt,
} from "../../helpers/gen.js";
import { CATALOGUE, placeholders, renderReason } from "@src/scoring/reasons.js";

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
