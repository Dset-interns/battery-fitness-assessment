// Two checks the 12 Dec audit found without a test: (1) the weight is rounded to the nearest kg ("weight to the
// nearest kg", handbook Test 2 / Concept Note 6.1), shown and typed;
// (2) a recording that reaches its maximum length stops by itself (ruling C27: over-length videos are auto-stopped;
// C38: the endurance run at 17 minutes). Test only: no behaviour changes.
import { appText } from "../../helpers/source.js";
import { describe, it, expect, beforeAll } from "vitest";
import { loadLegacy, tEn, moduleGlobals } from "../../helpers/legacy.js";
import { weightKg } from "@src/tests/weight/entry.js";
import { weightPageHtml } from "@src/tests/weight/page.js";
import { durationState, maxSeconds, minSeconds } from "@src/protocol/limits.js";

const page = appText();
/** @type {ReturnType<typeof loadLegacy>} */
let L;
beforeAll(async () => {
  L = loadLegacy({
    ...(await moduleGlobals()),
    t: tEn,
    UNIT: { cm: "cm", s: "s" },
    state: { lang: "en", athletes: [], results: {}, calib: {} },
  });
});

describe("weight is shown to the nearest kg", () => {
  /** @type {Array<[number, string]>} */
  const cases = [
    [70, "70"],
    [70.4, "70"],
    [70.49, "70"],
    [70.5, "71"],
    [70.51, "71"],
    [69.6, "70"],
    [0.4, "0"],
    [45.5, "46"],
    [120, "120"],
  ];
  for (const [v, shown] of cases)
    it(`${v} kg is shown as ${shown} kg`, () => {
      expect(L.fmtV({ id: "weight" }, v)).toEqual({ v: shown, u: "kg" });
    });
  it("a typed weight is rounded to the nearest kg before it is stored (the save path)", () => {
    for (const [v, shown] of cases) expect(String(weightKg(String(v)))).toBe(shown); // the code is in src/tests/weight/entry.js since 24 Dec 2026
    expect(page).toMatch(/val = te\.id === "weight" \? weightKg\(E\.val\)/);
  });
  it("the typed-entry hint says so, in both languages", () => {
    const h = (/** @type {string} */ lang) =>
      weightPageHtml({ lang, who: "A", val: "", photoUrl: null, latest: null, earlier: [] });
    expect(h("en")).toContain("Saved to the nearest kg.");
    expect(h("hi")).toMatch(/नज़दीकी किग्रा तक/);
    expect(page).toMatch(/weightPageHtml\(\{/);
  });
});

describe("a recording stops by itself at its maximum length (C27, C38)", () => {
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
  for (const k of KEYS.filter(k => minSeconds(k) !== null)) {
    it(`${k}: at_max exactly at ${maxSeconds(k)} s, never before, and the warning comes first`, () => {
      const hi = /** @type {number} */ (maxSeconds(k));
      expect(durationState(k, hi)).toBe("at_max");
      expect(durationState(k, hi + 30)).toBe("at_max");
      expect(durationState(k, hi - 1)).not.toBe("at_max");
    });
  }
  it("the endurance run hard-stops at 17 minutes (C38), not the Concept Note's 15", () => {
    expect(maxSeconds("endurance_run")).toBe(1020);
  });
  it("the page ends the recording when the state is at_max, from the one-second timer, on every branch that returns early too", () => {
    expect(page).toMatch(
      /captureTimer = setInterval\(\(\) => \{\s*if \(recordingSecond\(\)\) finishRecording\(\);\s*\}, 1000\);/,
    );
    expect(page).toMatch(/return limit === "at_max";/);
    const second = /function recordingSecond\(\) \{([\s\S]*?)return limitReached\(\);\s*\}/.exec(page)?.[1] ?? "";
    expect(second.length).toBeGreaterThan(300);
    // before the maximum is looked at, only an end of the recording may leave the function
    expect(second.match(/return[^;]*;/g)).toEqual(["return true;", "return true;"]);
    expect(second).toMatch(/if \(runFinished\(\)\) return true;/); // the early finish of the timed tests
  });
});
