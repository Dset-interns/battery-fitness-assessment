// KI-006 and KI-007 through the page's scorer: every result that is not green says why, in codes of the catalogue
// with all their numbers,
// and a stored result holds no display text. The paths are driven with the synthetic generators
// (tests/helpers/gen.js) and hand-made frames.
// Nothing here uses footage of a person.
import { describe, it, expect, beforeAll, beforeEach, afterEach } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { loadLegacy, tEn, moduleGlobals } from "../../helpers/legacy.js";
import { measuredHeightResult, SESSION_START } from "../../helpers/situpSession.js";
import { situpFrames, jumpFrames, motionFrames, shuttleAt } from "../../helpers/gen.js";
import { CATALOGUE, placeholders, renderReason, renderAudit, renderMethod } from "@src/scoring/reasons.js";
import { isStructured, migrateResult } from "@src/storage/migrate.js";
import { applyShortClip } from "@src/protocol/limits.js";
import { applyPhoneLimits } from "@src/scoring/confidence.js";
import { applyVideoQuality, checkVideo } from "@src/protocol/videoQuality.js";
import { HEIGHT_GREEN_SPREAD_CM, HEIGHT_VALID_SPREAD_CM } from "@src/scoring/bands.js";
import { CHECKS_READ } from "../../helpers/sitReachFrames.js";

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
  // 3 step 1; see pageScorerKhoj.test.js).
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
    fs.readFileSync(path.resolve(import.meta.dirname, `../../../web/src/${f}.js`), "utf8"),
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
        path.resolve(import.meta.dirname, "../../../web/src/tests/vertical-jump/result.js"),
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
        .readFileSync(
          path.resolve(import.meta.dirname, "../../../web/src/tests/vertical-jump/jumpsInFrames.js"),
          "utf8",
        )
        .matchAll(/miss: "(\w+)"/g),
    ].map(m => m[1]);
    expect(misses).toHaveLength(6);
    expect(rejects).toEqual(expect.arrayContaining(misses));
    for (const code of rejects) expect(CATALOGUE[code], code).toMatchObject({ kind: "reject" });
    // Height sets its band in a variable first (src/tests/height/result.js): the conditions of that line, and a
    // reason for each, are in the same place.
    const hsrc = fs.readFileSync(path.resolve(import.meta.dirname, "../../../web/src/tests/height/result.js"), "utf8");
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
      const t = fs.readFileSync(path.resolve(import.meta.dirname, "../../../web/src", f), "utf8");
      expect(t, f).not.toMatch(/\bdetail:\s*[`"]/);
      expect(t, f).not.toMatch(/\bmethod:\s*`/);
    }
  });
});
