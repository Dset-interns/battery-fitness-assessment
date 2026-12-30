// The order of athletes and tests, resuming, and which tests may be typed.
import { appText } from "../../helpers/source.js";
import { describe, it, expect, beforeAll } from "vitest";
import { loadLegacy, tEn, moduleGlobals } from "../../helpers/legacy.js";

// Rulings C26/C28/C52 (both sequencings) and C39 (typed entry only for height and weight). The BMI scale (C44) is
// tested in tests/screens/report/bmiScale.test.js and tests/wiring/reportCard.test.js.
const KEYS = [
  "height",
  "weight",
  "sit_and_reach",
  "vertical_jump",
  "broad_jump",
  "medicine_ball_throw",
  "sprint_30m",
  "shuttle_run",
  "sit_ups",
  "endurance_run",
];
const BATTERY_TESTS = KEYS.map((key, i) => ({ number: i + 1, key }));
const ATH = [
  { id: "a1", age: 20 },
  { id: "a2", age: 20 },
  { id: "a3", age: 20 },
];

/** @param {Record<string, unknown>} state */
const make = async state =>
  loadLegacy({
    ...(await moduleGlobals()),
    t: tEn,
    BATTERY_TESTS,
    dT: () => ({ m: "ai" }),
    state: { lang: "en", athletes: ATH, results: {}, calib: {}, ...state },
  });

/** @typedef {{ athleteId: string, testKey: string }} Cell */
/** @param {Record<string, any>} L @returns {Cell[]} */
const cells = L => L.getTraversal();

describe("sequencing: both orders cover every athlete and every test exactly once (C26, C28, C52)", () => {
  /** @type {Record<string, any>} */ let ath;
  /** @type {Record<string, any>} */ let tst;
  beforeAll(async () => {
    ath = await make({ sequencing: "ATHLETE_WISE" });
    tst = await make({ sequencing: "TEST_WISE" });
  });
  it("athlete-wise: one athlete finishes all ten tests before the next starts", () => {
    const c = cells(ath);
    expect(c).toHaveLength(30);
    expect(c.slice(0, 10).every(x => x.athleteId === "a1")).toBe(true);
    expect(c.slice(10, 20).every(x => x.athleteId === "a2")).toBe(true);
    expect(c.slice(0, 10).map(x => x.testKey)).toEqual(KEYS);
  });
  it("test-wise: one test is done for the whole roster before the next test starts", () => {
    const c = cells(tst);
    expect(c).toHaveLength(30);
    expect(c.slice(0, 3).map(x => x.athleteId)).toEqual(["a1", "a2", "a3"]);
    expect(c.slice(0, 3).every(x => x.testKey === "height")).toBe(true);
    expect(c.slice(3, 6).every(x => x.testKey === "weight")).toBe(true);
  });
  it("both orders give the same set of athlete and test pairs", () => {
    const set = (/** @type {Cell[]} */ c) => c.map(x => x.athleteId + "|" + x.testKey).sort();
    expect(set(cells(ath))).toEqual(set(cells(tst)));
  });
  it("a session roster limits both orders to the chosen athletes", async () => {
    const s = await make({ sequencing: "TEST_WISE", session: { athleteIds: ["a2"] } });
    expect(cells(s).map(x => x.athleteId)).toEqual(Array(10).fill("a2"));
  });
});

describe("a part-finished battery resumes where it stopped (C26)", () => {
  const TESTS = KEYS.map((key, i) => ({ id: key, key, n: i + 1, m: "ai" }));
  const done = new Set(["a1|height", "a1|weight", "a2|height"]);
  /** @param {string} sequencing */
  const next = async sequencing => {
    const bandOf = (/** @type {{ id: string }} */ a, /** @type {string} */ tid) =>
      done.has(a.id + "|" + tid) ? "G" : "P";
    const L = loadLegacy({
      ...(await moduleGlobals()),
      t: tEn,
      BATTERY_TESTS,
      TESTS,
      ATH,
      bandOf,
      __replace: ["bandOf"],
      state: { lang: "en", athletes: ATH, results: {}, calib: {}, sequencing },
    });
    return L.pendingList().map(
      (/** @type {{ a: { id: string }, te: { key: string } }} */ q) => q.a.id + "|" + q.te.key,
    );
  };
  it("athlete-wise carries on with the same athlete's next test, and leaves nothing out", async () => {
    const q = await next("ATHLETE_WISE");
    expect(q[0]).toBe("a1|sit_and_reach");
    expect(q).toHaveLength(27);
    expect(q.some((/** @type {string} */ x) => done.has(x))).toBe(false);
  });
  it("test-wise carries on with the next athlete for the same test", async () => {
    const q = await next("TEST_WISE");
    expect(q[0]).toBe("a3|height");
    expect(q).toHaveLength(27);
  });
});

describe("typed entry is for height and weight only (C39)", () => {
  it("sit-ups, shuttle and every other camera test cannot be typed in", () => {
    const line = appText().match(/const canManual = (.*?);/);
    expect(line).not.toBeNull();
    const canManual = new Function("return (" + (line ? line[1] : "") + ")")();
    for (const [id, m] of [
      ["situps", "ai"],
      ["shuttle", "ai"],
      ["sprint", "ai"],
      ["vjump", "ai"],
      ["endurance", "ai"],
    ])
      expect(canManual({ id, m }), id).toBe(false);
    expect(canManual({ id: "height", m: "ai" })).toBe(true);
    expect(canManual({ id: "weight", m: "manual" })).toBe(true);
  });
});

describe("the battery list the page uses", () => {
  it("has the ten tests with distinct keys", () => {
    const block = appText().match(/const BATTERY_TESTS = \[(.*?)\];/);
    const keys = [...(block ? block[1] : "").matchAll(/number: \d+, key: "(\w+)"/g)].map(m => m[1]);
    expect(keys).toHaveLength(10);
    expect(new Set(keys).size).toBe(10);
  });
});
