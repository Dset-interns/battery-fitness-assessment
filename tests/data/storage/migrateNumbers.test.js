// Every number of an old result survives the move, and the limits of the bands are named once (src/storage/migrate.js).
import { describe, it, expect } from "vitest";
import fc from "fast-check";
import fs from "node:fs";
import path from "node:path";
import { migrateResult } from "@src/storage/migrate.js";
import {
  HEIGHT_GREEN_SPREAD_CM_LEGACY,
  HEIGHT_VALID_SPREAD_CM,
  GREEN_FRAME_MS,
  GREEN_MAX_GAPS,
  GREEN_MIN_START_RATIO,
  SITREACH_MIN_EXCURSION_CM,
} from "@src/scoring/bands.js";
import { KNEE_AMBER_DEG } from "@src/tests/sit-ups/limits.js";
import { CATALOGUE, placeholders, renderReason, renderAudit } from "@src/scoring/reasons.js";

/** @param {any} r @returns {string[]} */
const codes = r => r.reasons.map((/** @type {any} */ x) => x.code);
/** Every code in a migrated record is known and carries every number its templates name. @param {any} r */
function complete(r) {
  for (const x of [...r.reasons, ...(r.method ? [r.method] : []), ...r.audit]) {
    const e = CATALOGUE[x.code];
    expect(e, x.code).toBeDefined();
    for (const n of placeholders(e.en)) expect(x.params && x.params[n] !== undefined, `${x.code} ${n}`).toBe(true);
    expect(renderReason(x, "en")).not.toMatch(/undefined|NaN|\{/);
  }
  expect(typeof r.method).not.toBe("string");
  for (const a of r.audit) {
    expect(a.label).toBeUndefined();
    expect(a.detail).toBeUndefined();
  }
}
const finishPose = {
  label: "Finish",
  detail: "finish read from the torso midpoint with the pose AI (12 pose frames; 140 ms from the motion estimate)",
  valid: true,
};

// ---- M2: nothing readable in an old height record is dropped ----
describe("migrateResult: the scale, the off-wall correction and the posture line of an old height record", () => {
  const heightLine = (/** @type {string} */ tail) =>
    `Height: 170.2 cm (wall reference, unvalidated) · Dist 2.50 m · Body 630 px × 0.2700 cm/px · vertex: segmentation_mask${tail} · build 0.2.0 · 2026-11-30`;
  const method = "Height: 170.2 cm (wall reference, unvalidated) · Dist 2.50 m · 120 frames median";
  const old = (/** @type {string} */ tail) => ({
    valid: true,
    value: 170.2,
    unit: "cm",
    confidence: "AMBER",
    method,
    audit: [{ label: "Standing Height", detail: heightLine(tail), valid: true }],
  });
  it("a wall-mark record with all three: each becomes its own line, the way the scorer writes them now", () => {
    const r = migrateResult(
      old(
        " · scale: sticky note 150 cm · off-wall 12 cm (corrected) · spread 2.1 cm · ⚠ posture not verified (legs not in view)",
      ),
    );
    expect(r.audit).toEqual([
      {
        code: "AUDIT_HEIGHT",
        params: {
          h: 170.2,
          distM: 2.5,
          bodyPx: 630,
          cmPerPx: 0.27,
          vertex: "segmentation_mask",
          spread: 2.1,
          build: "0.2.0 · 2026-11-30",
        },
        valid: true,
      },
      { code: "AUDIT_HEIGHT_SCALE", params: { scale: "sticky note 150 cm" }, valid: true },
      { code: "AUDIT_HEIGHT_OFF_WALL", params: { cm: 12 }, valid: true },
      { code: "AUDIT_HEIGHT_POSTURE_UNVERIFIED", valid: false },
    ]);
    expect(codes(r)).toEqual(["HEIGHT_POSTURE_UNVERIFIED"]);
    expect(r.legacy).toBeUndefined();
    const words = r.audit.map((/** @type {any} */ a) => renderAudit(a, "en")).join(" | ");
    expect(words).toContain("sticky note 150 cm");
    expect(words).toContain("12 cm off the wall");
    expect(words).toContain("Posture not verified");
    complete(r);
  });
  it("only the parts that were there come back: none, or one of them", () => {
    expect(migrateResult(old(" · spread 2.1 cm")).audit.map((/** @type {any} */ a) => a.code)).toEqual([
      "AUDIT_HEIGHT",
    ]);
    expect(migrateResult(old(" · scale: marker · spread 2.1 cm")).audit.map((/** @type {any} */ a) => a.code)).toEqual([
      "AUDIT_HEIGHT",
      "AUDIT_HEIGHT_SCALE",
    ]);
    expect(
      migrateResult(old(" · off-wall 0 cm (corrected) · spread 2.1 cm")).audit.map((/** @type {any} */ a) => [
        a.code,
        a.params && a.params.cm,
      ]),
    ).toEqual([
      ["AUDIT_HEIGHT", undefined],
      ["AUDIT_HEIGHT_OFF_WALL", 0],
    ]);
  });
  it("a rejected height keeps the same lines, and the validity of the old line", () => {
    const bad = migrateResult({
      valid: false,
      value: null,
      unit: "cm",
      confidence: "RED",
      method,
      audit: [
        {
          label: "Standing Height",
          detail: heightLine(
            " · scale: marker · off-wall 5 cm (corrected) · spread 7.5 cm · ⚠ posture not verified (legs not in view)",
          ),
          valid: false,
        },
      ],
    });
    expect(codes(bad)).toEqual(["HEIGHT_UNSTEADY"]);
    expect(bad.audit.map((/** @type {any} */ a) => [a.code, a.valid])).toEqual([
      ["AUDIT_HEIGHT", false],
      ["AUDIT_HEIGHT_SCALE", false],
      ["AUDIT_HEIGHT_OFF_WALL", false],
      ["AUDIT_HEIGHT_POSTURE_UNVERIFIED", false],
    ]);
  });
});

describe("migrateResult: every number of a recognised old audit line is in the migrated record (property)", () => {
  /**
   * Every number written in a piece of data, as numbers: from number values and from the digits of strings.
   * @param {unknown} v
   * @returns {number[]}
   */
  const numbersIn = v => (JSON.stringify(v).match(/-?\d+(?:\.\d+)?/g) || []).map(Number);
  /**
   * One old audit line of each kind the migration recognises, built from the numbers the property chooses (in the
   * format the old code wrote).
   */
  const d = (/** @type {number} */ n, /** @type {number} */ k) => (n / 10 ** k).toFixed(k);
  const int = fc.integer({ min: 1, max: 9999 });
  const lines = fc.oneof(
    fc
      .record({
        h: int,
        dist: int,
        px: int,
        cpp: int,
        spread: int,
        off: fc.option(fc.integer({ min: 0, max: 99 }), { nil: undefined }),
        scale: fc.boolean(),
        posture: fc.boolean(),
      })
      .map(o => ({
        label: "Standing Height",
        valid: true,
        nums: {
          h: o.h / 10,
          dist: o.dist / 100,
          px: o.px,
          cpp: o.cpp / 10000,
          spread: o.spread / 10,
          ...(o.off === undefined ? {} : { off: o.off }),
        },
        detail: `Height: ${d(o.h, 1)} cm (wall reference, unvalidated) · Dist ${d(o.dist, 2)} m · Body ${o.px} px × ${d(o.cpp, 4)} cm/px · vertex: mask${o.scale ? " · scale: marker" : ""}${o.off === undefined ? "" : ` · off-wall ${o.off} cm (corrected)`} · spread ${d(o.spread, 1)} cm${o.posture ? " · ⚠ posture not verified (legs not in view)" : ""} · build x`,
      })),
    fc.record({ s: int, e: int, h: int, k: fc.integer({ min: 100, max: 180 }) }).map(o => ({
      label: "Peak Held Reach",
      valid: true,
      nums: { s: o.s / 10, e: o.e / 10, h: o.h / 100, k: o.k },
      detail: `${d(o.s, 1)} cm (tape reading, 23 cm = heel line) · Excursion ${d(o.e, 1)} cm · Hold ${d(o.h, 2)}s · Knee ≥${o.k}° PASS`,
    })),
    fc.record({ t: int, f: int, g: fc.integer({ min: 0, max: 99 }), r: int }).map(o => ({
      label: "Timing",
      valid: true,
      nums: { t: o.t / 100, f: o.f, g: o.g, r: o.r / 10 },
      detail: `${d(o.t, 2)} s · ${o.f} frames · ${o.g} tracking gaps · start signal ${d(o.r, 1)}× noise`,
    })),
    fc.record({ t: int, a: int, b: int, c: int, d: int, r: int }).map(o => ({
      label: "Timing",
      valid: true,
      nums: { t: o.t / 100, a: o.a / 100, b: o.b / 100, c: o.c / 100, d: o.d / 100, r: o.r / 10 },
      detail: `Total ${d(o.t, 2)} s · legs ${d(o.a, 2)} + ${d(o.b, 2)} + ${d(o.c, 2)} + ${d(o.d, 2)} s · start signal ${d(o.r, 1)}× noise`,
    })),
    fc.record({ p: fc.integer({ min: 1, max: 99 }), dt: fc.integer({ min: -900, max: 900 }) }).map(o => ({
      label: "Finish",
      valid: true,
      nums: { p: o.p, dt: o.dt },
      detail: `finish read from the torso midpoint with the pose AI (${o.p} pose frames; ${o.dt} ms from the motion estimate)`,
    })),
    fc.record({ m: int, a: fc.integer({ min: 0, max: 99 }) }).map(o => ({
      label: "Landing",
      valid: true,
      nums: { m: o.m / 100, a: o.a },
      detail: `${d(o.m, 2)} m · ${o.a} tracked points in flight`,
    })),
    fc
      .record({
        n: fc.integer({ min: 1, max: 9 }),
        j: int,
        a: int,
        hp: int,
        sh: int,
        f: fc.integer({ min: 100, max: 900 }),
      })
      .map(o => ({
        label: `Jump #${o.n}`,
        valid: true,
        nums: { n: o.n, j: o.j / 10, a: o.a / 10, hp: o.hp / 10, sh: o.sh / 10, f: o.f },
        detail: `${d(o.j, 1)} cm (Ankles +${d(o.a, 1)} cm · Hips +${d(o.hp, 1)} cm · Shoulders +${d(o.sh, 1)} cm · Airborne ${o.f} ms)`,
      })),
    fc.record({ j: int, th: int, c: int, l: int, sp: int }).map(o => ({
      label: "Standing Broad Jump",
      valid: true,
      nums: { j: o.j / 10, th: o.th / 10, c: o.c / 10, l: o.l / 10, sp: o.sp / 10 },
      detail: `✅ Valid Two-Foot Jump: ${d(o.j, 1)} cm (Toe→Heel ${d(o.th, 1)} cm · CoM ΔX ${d(o.c, 1)} cm · Lift +${d(o.l, 1)} cm · Landing spread ${d(o.sp, 1)} cm ✓)`,
    })),
    fc
      .record({
        n: fc.integer({ min: 1, max: 60 }),
        fl: fc.integer({ min: 0, max: 40 }),
        cu: fc.integer({ min: 45, max: 120 }),
        kn: fc.integer({ min: 40, max: 170 }),
      })
      .map(o => ({
        label: `Rep #${o.n}`,
        valid: true,
        nums: { n: o.n, fl: o.fl, cu: o.cu, kn: o.kn },
        detail: `✅ Valid rep · Flat ${o.fl}° → Curl ${o.cu}° (Knee ${o.kn}°✓)`,
      })),
    fc
      .record({ v: int })
      .map(o => ({ label: "Manual", valid: true, nums: { v: o.v / 10 }, detail: `Assessor entered ${d(o.v, 1)} cm` })),
  );
  it("the numbers the old line held are all found again, and the line is recognised (not kept as old text)", () => {
    fc.assert(
      fc.property(lines, line => {
        const out = migrateResult({
          valid: true,
          value: 1,
          unit: "cm",
          confidence: "GREEN",
          method: "Assessor Protocol Entry",
          audit: [{ label: line.label, detail: line.detail, valid: line.valid }],
        });
        expect(out.legacy, `${line.label}: recognised`).toBeUndefined();
        const found = numbersIn(out.audit);
        for (const [name, n] of Object.entries(line.nums))
          expect(found, `${line.label}: ${name}=${n} in ${JSON.stringify(out.audit)}`).toContain(n);
      }),
      { numRuns: 300 },
    );
  });
});

// ---- m3: one constant for the band, the reason and the migration ----
describe("the limits of the bands are named once", () => {
  const read = (/** @type {string} */ f) => fs.readFileSync(path.resolve(import.meta.dirname, "../../..", f), "utf8");
  it("migrate.js writes the same limits as the scorer's reasons, from the same constants", () => {
    const sprint = migrateResult({
      valid: true,
      value: 5.2,
      unit: "s",
      confidence: "AMBER",
      method: "AI motion timing · first movement → torso at the finish line · 52 ms per frame",
      audit: [
        { label: "Timing", detail: "5.20 s · 160 frames · 9 tracking gaps · start signal 1.2× noise", valid: true },
        finishPose,
      ],
    });
    expect(sprint.reasons.map((/** @type {any} */ x) => x.params)).toEqual([
      { frameMs: 52, maxMs: GREEN_FRAME_MS },
      { gaps: 9, maxGaps: GREEN_MAX_GAPS },
      { ratio: 1.2, minRatio: GREEN_MIN_START_RATIO },
    ]);
    const height = migrateResult({
      valid: true,
      value: 170,
      unit: "cm",
      confidence: "AMBER",
      method: "Height: 170.0 cm (tape/person reference, unvalidated) · Dist 2.50 m · 120 frames median",
      audit: [
        {
          label: "Standing Height",
          detail:
            "Height: 170.0 cm (tape/person reference, unvalidated) · Dist 2.50 m · Body 630 px × 0.2700 cm/px · vertex: m · spread 4.1 cm · build x",
          valid: true,
        },
      ],
    });
    expect(height.reasons[0].params.maxCm).toBe(HEIGHT_GREEN_SPREAD_CM_LEGACY);
    expect(HEIGHT_GREEN_SPREAD_CM_LEGACY).toBe(3.5); // the limit the old build used: an old record is explained by the rule it was made under
    const unsteady = migrateResult({
      valid: false,
      value: null,
      unit: "cm",
      confidence: "RED",
      method: "Height: 170.0 cm (tape/person reference, unvalidated) · Dist 2.50 m · 120 frames median",
      audit: [
        {
          label: "Standing Height",
          detail:
            "Height: 170.0 cm (tape/person reference, unvalidated) · Dist 2.50 m · Body 630 px × 0.2700 cm/px · vertex: m · spread 7.5 cm · build x",
          valid: false,
        },
      ],
    });
    expect(unsteady.reasons[0].params.maxCm).toBe(HEIGHT_VALID_SPREAD_CM);
    expect(
      migrateResult({
        valid: false,
        value: null,
        unit: "cm",
        confidence: "RED",
        method: "REJECTED — sitting still (<5.0 cm forward reach)",
        audit: [{ label: "Rejected", detail: "x", valid: false }],
      }).reasons[0].params,
    ).toEqual({ minCm: SITREACH_MIN_EXCURSION_CM });
    const never = migrateResult({
      valid: false,
      value: null,
      unit: "reps",
      confidence: "RED",
      method: "FOUL (Rule 2c) — never lay flat on the back (lowest torso 40° > 28°)",
      audit: [{ label: "No valid reps", detail: "x", valid: false }],
    });
    expect(never.reasons[0].params).toEqual({ minTorso: 40, maxFlat: 28, minHip: 104 });
    const cycle = migrateResult({
      valid: false,
      value: null,
      unit: "reps",
      confidence: "RED",
      method: "No sit-up curl cycle (torso 12° range)",
      audit: [{ label: "No valid reps", detail: "x", valid: false }],
    });
    expect(cycle.reasons[0].params).toMatchObject({ maxFlat: 28, minTop: 46 });
    const knee = migrateResult({
      valid: true,
      value: 22,
      unit: "reps",
      confidence: "AMBER",
      method: "AI State Machine (45s window) · 22/22 valid reps · Knees 150° (over 90°)",
      audit: [],
    });
    expect(knee.reasons[0].params).toEqual({ kneeDeg: 150, limit: KNEE_AMBER_DEG });
  });
  it("no band condition and no reason in the page or in migrate.js carries a bare limit", () => {
    const page = read("web/index.html"),
      mig = read("web/src/storage/migrate.js");
    const bare = [
      /\ban\.frameMs\s*[<>]=?\s*\d/,
      /\ban\.gaps\s*[<>]=?\s*\d/,
      /\ban\.ratio\s*[<>]=?\s*\d/,
      /\bspread\s*[<>]=?\s*\d/,
      /\broll\s*[<>]=?\s*\d/,
      /\bframeMs\s*[<>]=?\s*\d/,
      /max(?:Ms|Cm|Deg|Gaps)\s*:\s*\d/,
      /minRatio\s*:\s*\d/,
      /minCm\s*:\s*\d/,
      /limit\s*:\s*\d/,
      /maxFlat\s*:\s*\d/,
      /minHip\s*:\s*\d/,
      /minTop\s*:\s*\d/,
      /\bexcursion\s*<\s*\d/,
      /crossDiffCm\s*[<>]=?\s*-?\d/,
      /0\.65\s*\*\s*centerTravelCm|1\.05\s*\*\s*centerTravelCm/,
    ];
    for (const re of bare) {
      expect(re.test(page), `index.html has a bare limit: ${re}`).toBe(false);
      expect(re.test(mig), `migrate.js has a bare limit: ${re}`).toBe(false);
    }
  });
});
