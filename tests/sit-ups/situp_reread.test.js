// The count from the recording: the judge, the second count and the result (src/tests/sit-ups,
// src/tests/sit-ups/secondCount.js). Drawn numbers only, no person.
import { describe, it, expect } from "vitest";
import { judgeSitups } from "@src/tests/sit-ups/judge.js";
import { situpsResult } from "@src/tests/sit-ups/result.js";
import { mainChange, moves } from "@src/tests/sit-ups/secondCount.js";
import { gapBetween, under, floorOf, looksOf } from "@src/tests/sit-ups/read.js";
import { tileWords, tileOf, inLines, situpsSumLines } from "@src/tests/sit-ups/pictures.js";

const GO = 3000,
  FPS = 15,
  PERIOD = 2000;
/**
 * A set with a sit-up every 2 s. `change(k, w, t)` gives what is different in sit-up k (from 1).
 * @param {{n?: number, sec?: number, change?: (k: number, w: number, t: number) => Record<string, any>}} [o]
 */
function set({ n = 22, sec = 45.8, change = () => ({}) } = {}) {
  const looks = [],
    greys = [];
  for (let t = GO - 1200; t <= GO + sec * 1000; t += 1000 / FPS) {
    const s = t - GO,
      k = Math.floor(s / PERIOD) + 1,
      on = s >= 0 && k <= n,
      w = on ? 0.5 - 0.5 * Math.cos((2 * Math.PI * (s % PERIOD)) / PERIOD) : 0,
      c = change(k, w, s),
      noise = Math.sin(t * 0.7),
      top = c.top ?? 66,
      low = c.low ?? 6,
      W = c.w ?? w;
    looks.push({
      t,
      torso: low + (top - low) * W + noise,
      knee: 80,
      reach: 1.1 - 0.85 * W,
      gap: W > 0.8 ? false : null,
      hand: 0.3,
      handSure: 0.9,
      elbow: 0.08 + 0.9 * W,
      elbowSure: 0.9,
      ...(c.look || {}),
    });
    const seenW = c.pictureW ?? W;
    greys.push({
      t,
      px: Float32Array.from(
        { length: 64 },
        (_, i) => 100 + (i % 8 < 4 ? 60 : -60) * seenW + 0.6 * Math.sin(t * 0.31 + i * 7),
      ),
    });
  }
  return { looks, greys, legPx: 400, seatPx: [100, 100, 100, 101], heelSeen: 1 };
}
const J = (/** @type {any} */ s) => judgeSitups(s.looks, { goMs: GO, windowSec: 45 });
const R = (/** @type {any} */ s, o = {}) =>
  situpsResult(s, { goMs: GO, windowSec: 45, heightCm: 165, tiltKnown: true, pitchUpDeg: 1, rollDeg: 0, ...o });
/**
 * Different in one sit-up only, and in the first 0.7 s of lying and rising after it: what the arms do at the end
 * of a sit-up lasts until the next one.
 */
const only = (/** @type {number} */ k0, /** @type {any} */ c) =>
  set({ change: (k, w, t) => (k === k0 ? (typeof c === "function" ? c(w, t) : c) : {}) });
const onlyEnd = (/** @type {number} */ k0, /** @type {any} */ c) =>
  set({ change: (k, w, t) => (k === k0 || (k === k0 + 1 && t % PERIOD < 700) ? c(w, t) : {}) });

describe("the judge", () => {
  it("counts a clean set, every one sure", () => {
    const j = J(set());
    expect(j.reps).toHaveLength(22);
    expect(j.reps.every(r => r.counted && !r.unsure.length && !r.unverified.length)).toBe(true);
    expect(j.open).toBe(1 - 1);
  });
  it.each([
    ["the hands off the neck", { look: { hand: 0.8 } }, "FOUL_2A"],
    ["not up to the knees", (/** @type {number} */ w) => ({ look: { reach: 1.1 - 0.4 * w } }), "INCOMPLETE_REP"],
    [
      "an elbow that stays down",
      (/** @type {number} */ w) => ({ look: { elbow: w < 0.75 ? 0.08 : 0.8 } }),
      "FOUL_2B_PUSHOFF",
    ],
  ])("a clear foul is not counted: %s", (_n, c, code) => {
    const j = J(only(5, c)),
      r = j.reps[4];
    expect(r.counted).toBe(false);
    expect(r.fouls).toContain(code);
    expect(j.reps.filter(q => q.counted).length).toBeGreaterThanOrEqual(20);
  });
  it.each([
    ["the hands", { look: { hand: 0.52 } }, "FOUL_2A"],
    ["the knees", (/** @type {number} */ w) => ({ look: { reach: 1.1 - 0.6 * w } }), "INCOMPLETE_REP"],
    ["a clear reading of a point the model is not sure of", { look: { hand: 0.8, handSure: 0.4 } }, "FOUL_2A"],
  ])("an unsure foul counts and is marked: %s", (_n, c, code) => {
    const r = J(only(5, c)).reps[4];
    expect(r.counted).toBe(true);
    expect(r.unsure).toContain(code);
  });
  it("the elbows not back on the floor: clear, and not sure", () => {
    const e = (/** @type {number} */ v) =>
      J(onlyEnd(5, (/** @type {number} */ w) => ({ look: { elbow: Math.max(v, 0.9 * w) } }))).reps[4];
    expect(e(0.55)).toMatchObject({ counted: false, fouls: ["FOUL_2C"] });
    expect(e(0.32)).toMatchObject({ counted: true, unsure: ["FOUL_2C"] });
  });
  it("background between elbow and knee makes a middling reach a clear miss", () => {
    expect(
      J(only(5, (/** @type {number} */ w) => ({ look: { reach: 1.1 - 0.55 * w, gap: w > 0.8 ? true : null } }))).reps[4]
        .fouls,
    ).toEqual(["INCOMPLETE_REP"]);
  });
  it("just past the touching limit it stays unsure, also with a gap", () => {
    expect(
      J(only(5, (/** @type {number} */ w) => ({ look: { reach: 1.1 - 0.65 * w, gap: w > 0.8 ? true : null } })))
        .reps[4],
    ).toMatchObject({ counted: true, unsure: ["INCOMPLETE_REP"] });
  });
  it("a back that does not come down: clear over 20 degrees, unsure from 10", () => {
    const low = (/** @type {number} */ v) =>
      set({ change: (k, w, t) => (t > 4 * PERIOD + PERIOD / 2 && t < 5 * PERIOD + PERIOD / 2 ? { low: v } : {}) });
    expect(J(low(34)).reps[4]).toMatchObject({ counted: false, fouls: ["FOUL_2C_BACK"] });
    expect(J(low(34)).reps).toHaveLength(22);
    expect(J(low(21)).reps[4]).toMatchObject({ counted: true, unsure: ["FOUL_2C_BACK"] });
  });
  it("one still going on when the time ends is not counted", () => {
    const j = J(set({ n: 30 }));
    expect([j.reps.length, j.open]).toEqual([22, 1]);
  });
  it("one begun before 'go' is not counted", () => {
    expect(J(set({ change: k => (k < 1 ? { w: 1 } : {}) })).reps.length).toBeLessThanOrEqual(22);
  });
  it("points that are not seen are said, not guessed", () => {
    const r = J(onlyEnd(5, () => ({ look: { hand: null, elbow: null, reach: null, gap: null } }))).reps[4];
    expect(r).toMatchObject({ counted: true, fouls: [] });
    expect(r.unverified).toEqual(["2a", "2b", "incomplete", "2c"]);
  });
});

describe("the second count", () => {
  it("counts the movement of the picture without any body point, whichever way the picture gets brighter", () => {
    const s = set(),
      v = mainChange(s.greys.map(g => g.px)) || [];
    for (const k of [1, -1])
      expect(
        moves(
          s.greys.map((g, i) => ({ t: g.t, v: k * v[i] })),
          GO,
          GO + 45000,
        ),
      ).toBe(22);
  });
  it("a picture in which nothing moves gives none", () => {
    const s = set({ n: 0 }),
      v = mainChange(s.greys.map(g => g.px)) || [];
    expect(
      moves(
        s.greys.map((g, i) => ({ t: g.t, v: v[i] })),
        GO,
        GO + 45000,
      ),
    ).toBeNull();
    expect(mainChange([])).toBeNull();
  });
});

describe("the result", () => {
  it("a clean set is green, with its count", () => {
    expect(R(set()).result).toMatchObject({ valid: true, value: 22, confidence: "GREEN", reasons: [] });
  });
  it("names the unsure ones and stays at the full count", () => {
    const r = R(only(5, { look: { hand: 0.52 } })).result;
    expect([r.value, r.confidence]).toEqual([22, "AMBER"]);
    expect(r.reasons).toEqual([{ code: "SITUP_HANDS_UNSURE", params: { list: "5" } }]);
    expect(r.audit[4]).toMatchObject({ code: "REP_UNSURE", valid: true });
  });
  it("a clear foul alone does not make the rest unsure", () => {
    const r = R(only(5, { look: { hand: 0.8 } })).result;
    expect([r.value, r.confidence, r.fouls]).toEqual([21, "GREEN", 1]);
    expect(r.audit[4]).toMatchObject({ code: "REP_FOUL", rule: "2a" });
  });
  it("counts that differ are amber", () => {
    const r = R(only(5, { look: { torso: 6 } })).result;
    expect(r.reasons.map((/** @type {any} */ q) => q.code)).toContain("SITUP_COUNT_DIFFERS");
  });
  it("all fouled, and nothing done, are not valid", () => {
    expect(R(set({ change: () => ({ look: { hand: 0.9 } }) })).result.reasons[0].code).toBe("SITUP_ALL_FOULED");
    expect(R(set({ n: 0 })).result.reasons[0].code).toBe("SITUP_NONE_SEEN");
  });
  it("no tilt and no height of this session are said", () => {
    expect(R(set(), { tiltKnown: false, heightCm: null }).result.reasons.map((/** @type {any} */ q) => q.code)).toEqual(
      ["SITUP_HEEL_GAP_UNVERIFIED", "PHONE_TILT_UNKNOWN"],
    );
  });
});

describe("the parts of the reader", () => {
  const m = {
    w: 100,
    h: 100,
    thr: 0.5,
    data: Float32Array.from({ length: 10000 }, (_, i) =>
      (i % 100 < 40 || i % 100 >= 60) && Math.floor(i / 100) < 70 ? 1 : 0,
    ),
  };
  it("sees a gap in the outline, and the lower end of the body", () => {
    expect(gapBetween(m, 100, { x: 30, y: 50 }, { x: 70, y: 50 }, 15)).toBe(true);
    expect(gapBetween(m, 100, { x: 10, y: 50 }, { x: 35, y: 50 }, 5)).toBe(false);
    expect(under(m, 100, { x: 20, y: 40 })).toEqual({ x: 20, y: 70 });
    expect(under(m, 100, { x: 50, y: 40 })).toBeNull();
  });
  it("the floor goes through the places the body rests on, else level through the heel", () => {
    const f = floorOf(
      Array.from({ length: 4 }, () => ({ head: { x: 0, y: 100 }, feet: { x: 200, y: 110 } })),
      [],
    );
    expect(f).toMatchObject({ y0: 100, byOutline: true });
    expect(f?.slope).toBeCloseTo(0.05, 9);
    expect(floorOf([], [90, 92, 91])).toEqual({ y0: 91, slope: 0, byOutline: false });
    expect(floorOf([], [])).toBeNull();
  });
  it("turns points into angles and shares", () => {
    const p = (/** @type {number} */ x, /** @type {number} */ y) => ({ x, y, v: 0.9 }),
      pts = {
        sh: p(0, 0),
        hip: p(100, 0),
        kn: p(150, -50),
        an: p(200, 0),
        heel: p(200, 5),
        el: p(10, 5),
        wr: p(-10, 0),
        ear: p(-30, 0),
      },
      L = looksOf(
        [
          { t: 1, pts, gap: null },
          { t: 2, pts: null, gap: null },
        ],
        { y0: 10, slope: 0, byOutline: true },
      ).looks;
    expect(L[0].torso).toBeCloseTo(0, 6);
    expect(L[0].knee).toBeCloseTo(90, 6);
    expect(L[0].hand).toBeCloseTo(0.2, 6);
    expect(L[0].elbow).toBeCloseTo(0.05, 6);
    expect(L[1].torso).toBeNull();
  });
});

describe("the picture of each sit-up", () => {
  const rep = { ...J(only(5, { look: { hand: 0.8 } })).reps[4] };
  it("says what it was and why", () => {
    expect(tileWords(rep, "en")).toEqual({
      state: "no",
      head: "5 · Not counted",
      why: "hands unclasped from neck/head",
    });
    expect(tileWords({ ...rep, counted: true, fouls: [], unsure: ["FOUL_2C"] }, "hi").state).toBe("unsure");
  });
  it("takes the kept picture with the back highest in that sit-up", () => {
    const k = (/** @type {number} */ t, /** @type {number} */ torso) => /** @type {any} */ ({ t, torso });
    expect(tileOf(rep, [k(rep.startMs - 500, 90), k(rep.topMs, 60), k(rep.topMs + 100, 50)])).toMatchObject({
      torso: 60,
    });
    expect(tileOf(rep, [])).toBeNull();
  });
  it("keeps the words to two lines", () => {
    expect(inLines(s => s.length, "one two three four five six", 9)).toEqual(["one two", "three…"]);
    expect(situpsSumLines({ counted: 21, reps: 22, unsure: 1, byPicture: 22 }, "en")).toHaveLength(2);
  });
});
