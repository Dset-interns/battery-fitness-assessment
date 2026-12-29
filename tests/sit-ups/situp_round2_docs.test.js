// Owner decisions of 8 Dec (STEP2 J-E2): what the documents must say, and the page wiring of the new rules.
import { appText } from "../helpers/source.js";
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "../..");
const read = (/** @type {string} */ f) => fs.readFileSync(path.join(ROOT, f), "utf8");

describe("clasped fingers and held feet are not visible side-on: recorded as a known limit", () => {
  it("docs/Known_Issues.md has an entry for it", () => {
    const t = read("docs/Known_Issues.md");
    expect(t).toMatch(/## KI-012[^\n]*sit-up/i);
    expect(t).toMatch(/fingers[\s\S]{0,400}(held|feet)[\s\S]{0,400}(side-on|side view)/i);
    expect(t).toMatch(/wrist[\s\S]{0,120}(ear|head)/i);
  });
  it("docs/MODEL_CARDS.md says it in the rule-checks card", () => {
    const t = read("docs/MODEL_CARDS.md"),
      card = t.slice(t.indexOf("## 4. Rule checks"), t.indexOf("## Confidence bands"));
    expect(card).toMatch(/clasped fingers/i);
    expect(card).toMatch(/held by the partner|feet held|held feet/i);
    expect(card).toMatch(/side-on/i);
  });
});

describe("docs/validation/SITUP_TRACE_PLAN.md (owner records the traces, values are set by 11 Dec)", () => {
  const plan = () => read("docs/validation/SITUP_TRACE_PLAN.md");
  it("says how to record: the debug build, 10 to 20 sets, adults, consent, no video or photo is ever opened or sent", () => {
    expect(plan()).toMatch(/debug (build|APK)/i);
    expect(plan()).toMatch(/10 to 20/);
    expect(plan()).toMatch(/adult/i);
    expect(plan()).toMatch(/consent/i);
    expect(plan()).toMatch(/never[^\n]*(video|photo)/i);
  });
  it("says where the CSV lands and how to pull it", () => {
    expect(plan()).toMatch(/Downloads/);
    expect(plan()).toMatch(/adb pull/);
    expect(plan()).toMatch(/situp_trace_attempt/);
  });
  it("gives the exact replay commands at FLAT_TORSO_MAX_DEG 20, 24 and 28 and the other start values", () => {
    const t = plan();
    for (const v of [20, 24, 28]) expect(t).toContain(`--set FLAT_TORSO_MAX_DEG=${v}`);
    expect(t).toContain("tools/validation/situp_replay.mjs");
    for (const name of [
      "WRIST_EAR_MAX_RATIO",
      "PUSHOFF_TORSO_RISE_DEG",
      "ELBOW_FLAT_TOLERANCE_RATIO",
      "TOP_HIP_MAX_DEG",
    ])
      expect(t, name).toContain(name);
  });
  it("names the columns used, what to report (numbers only, sample size) and the 11 Dec decision", () => {
    const t = plan();
    for (const c of ["torso_deg", "elbow_y", "floor_y", "wrist_ear", "heel_buttock_px"]) expect(t, c).toContain(c);
    expect(t).toMatch(/sample size/i);
    expect(t).toMatch(/numbers only/i);
    expect(t).toMatch(/11 Dec/);
  });
});

describe("senior review round 1: the plan can be followed exactly", () => {
  const plan = () => read("docs/validation/SITUP_TRACE_PLAN.md");
  it("keeps the files in a gitignored folder (traces, truth sheet and outputs), and .gitignore lists it", () => {
    expect(plan()).toContain("validation_work/traces");
    expect(plan()).toContain("validation_work/out");
    expect(plan()).toContain("validation_work/truth.csv");
    const ignore = read(".gitignore");
    expect(ignore).toMatch(/^validation_work\/$/m);
    expect(ignore).toMatch(/^situp_trace_\*\.csv$/m);
  });
  it("loops over the trace files only (not the truth sheet) and has one loop for every other threshold", () => {
    expect(plan()).toContain("validation_work/traces/situp_trace_*.csv");
    expect(plan()).not.toMatch(/traces\/\*\.csv/);
    expect(plan()).toMatch(/replay_sweep\(\) \{/);
    expect(plan()).toContain("replay_sweep PUSHOFF_TORSO_RISE_DEG 15 10 20 25");
    expect(plan()).toContain('for v in "$@"');
    expect(plan(), "no unquoted list variable: zsh does not split it").not.toMatch(/for v in \$VALUES/);
  });
  it("says plainly what the file holds: body measurements of a consenting adult, not anonymous", () => {
    expect(plan()).toMatch(/body measurements/i);
    expect(plan()).toMatch(/not (shared|on a shared drive)|off (shared drives|any shared)/i);
    expect(plan()).not.toMatch(/ref_height_cm/);
  });
  it("app/BUILD.md makes the release APK hygiene check (--require-apk) part of the release steps", () => {
    expect(read("app/BUILD.md")).toContain("hygiene.mjs --require-apk");
  });
  it("docs/VALIDATION.md shows a threshold the replay tool accepts", () => {
    expect(read("docs/VALIDATION.md")).not.toContain("PUSHOFF_DROP_RATIO");
    expect(read("docs/VALIDATION.md")).toContain("PUSHOFF_TORSO_RISE_DEG=20");
  });
});

describe("the page applies the owner's reading", () => {
  const page = appText();
  it("scores with the measured height of this session as the only scale (measuredHeightCm), never the age table", () => {
    expect(page).toMatch(
      /measuredHeightCm\(state\.results\[cellKey\(athlete\.id, "height"\)\], state\.session\?\.startedAt\)/,
    );
    expect(page).not.toMatch(/scoreSitUps\([^)]*refH\.fromTest1/);
  });
  it("counts only rule fouls as fouls on the live bar and says why an incomplete rep was not counted", () => {
    expect(page).toMatch(/liveSit\.reps\.filter\(r => r\.fouls\.length\)\.length/);
    expect(page).toMatch(/notCountedText\(ev\.rep\)/);
  });
  it("lists an incomplete rep in the report's rep list", () => {
    expect(page).toMatch(/x\.code === "REP_INCOMPLETE"/);
  });
  it("gives the body outline of the athlete (not the partner's) to the posture gate", () => {
    expect(page).toMatch(/if \(sitUps && masks\.length > at\) masks\.unshift\(masks\.splice\(at, 1\)\[0\]\)/);
    expect(page).toMatch(/readAthlete\(people\[0\], maskReader\(masks\[0\]\), at\)/);
  });
});
