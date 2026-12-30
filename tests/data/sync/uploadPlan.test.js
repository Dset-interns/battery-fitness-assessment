// The upload set (ruling C42): nine videos at most, one per camera test, from the attempt that counted, and one photo.
import { describe, it, expect } from "vitest";
import fc from "fast-check";
import { planUpload, CAMERA_TESTS, MAX_VIDEOS, MAX_PHOTOS } from "@src/sync/uploadPlan.js";

/** @param {number|null} value @param {string|null} key @param {Record<string, unknown>} [extra] */
const att = (value, key, extra = {}) => ({
  valid: value !== null,
  value,
  video: key ? { key, sizeBytes: 1000 } : null,
  ...extra,
});
/** @param {Array<Record<string, unknown>>} hist */
const test1 = hist => ({ attemptsHistory: hist, ...hist[hist.length - 1] });

/** The attempts the rules in force allow: any number for the tests of these checks (they are not about the limit). */
const P = { permitted: () => 99 };

describe("planUpload", () => {
  it("sends the video of the best attempt, not of every attempt", () => {
    const r = { vertical_jump: test1([att(30, "v1"), att(42, "v2"), att(38, "v3")]) };
    expect(planUpload(r, P).items).toEqual([
      { kind: "video", testKey: "vertical_jump", attemptNo: 2, key: "v2", sizeBytes: 1000 },
    ]);
  });
  it("follows the rule for a lower-is-better test (the fastest 30 m run) and for Height (the latest)", () => {
    const r = {
      sprint_30m: test1([att(5.8, "s1"), att(5.4, "s2"), att(5.6, "s3")]),
      height: test1([att(150.1, "h1"), att(150.6, "h2")]),
    };
    const p = planUpload(r, P).items;
    expect(p.find(i => i.testKey === "sprint_30m")).toMatchObject({ attemptNo: 2, key: "s2" });
    expect(p.find(i => i.testKey === "height")).toMatchObject({ attemptNo: 2, key: "h2" });
  });
  it("sends no video for a test with no valid attempt, and says so; a rejected clip stays on the phone", () => {
    const r = { sit_ups: test1([att(null, "x1")]) };
    expect(planUpload(r, P)).toEqual({ items: [], missing: [{ testKey: "sit_ups", reason: "no_valid_attempt" }] });
  });
  it("lists a test whose counted attempt has no stored clip (storage was full) and does not substitute another clip", () => {
    const r = { broad_jump: test1([att(180, null), att(170, "b2")]) };
    expect(planUpload(r, P)).toEqual({ items: [], missing: [{ testKey: "broad_jump", reason: "no_stored_video" }] });
  });
  it("adds the weight photo when there is one, as the only photo", () => {
    const p = planUpload({}, { ...P, weightPhotoKey: "photo:1" });
    expect(p.items).toEqual([{ kind: "photo", testKey: "weight", attemptNo: 0, key: "photo:1" }]);
  });
  it("treats a result with no history as a single attempt", () => {
    expect(planUpload({ sit_and_reach: att(21.5, "r1") }, P).items).toHaveLength(1);
  });
  it("ignores weight (typed, not filmed) and tests that were not run", () => {
    expect(planUpload({ weight: att(52, "w1") }, P).items).toEqual([]);
  });
  it("never plans more than nine videos and one photo, one video per test (property)", () => {
    const arb = fc.record(
      Object.fromEntries(
        CAMERA_TESTS.map(k => [
          k,
          fc.array(
            fc.record({
              valid: fc.boolean(),
              value: fc.option(fc.integer({ min: 1, max: 500 }), { nil: null }),
              video: fc.option(fc.record({ key: fc.string({ minLength: 1, maxLength: 5 }) }), { nil: null }),
            }),
            { maxLength: 5 },
          ),
        ]),
      ),
    );
    fc.assert(
      fc.property(arb, hists => {
        const results = Object.fromEntries(
          Object.entries(hists)
            .filter(([, h]) => h.length)
            .map(([k, h]) => [k, { attemptsHistory: h }]),
        );
        const p = planUpload(results, { ...P, weightPhotoKey: "p" });
        const videos = p.items.filter(i => i.kind === "video");
        return (
          videos.length <= MAX_VIDEOS &&
          p.items.filter(i => i.kind === "photo").length <= MAX_PHOTOS &&
          new Set(videos.map(v => v.testKey)).size === videos.length
        );
      }),
      { numRuns: 100 },
    );
  });
});

describe("planUpload and the attempt limit (KHOJ: best of the permitted attempts; C23)", () => {
  it("does not pick a video from an attempt beyond the permitted number", () => {
    const r = { vertical_jump: test1([att(30, "v1"), att(35, "v2"), att(33, "v3"), att(50, "v4")]) };
    expect(planUpload(r, { permitted: () => 3 }).items).toEqual([
      { kind: "video", testKey: "vertical_jump", attemptNo: 2, key: "v2", sizeBytes: 1000 },
    ]);
  });
  it("does not pick the video of an attempt the assessor set aside", () => {
    const r = {
      vertical_jump: test1([
        att(30, "v1"),
        att(60, "v2", { retake: { code: "RETAKE_OTHER", atMs: 1, by: "" } }),
        att(35, "v3"),
      ]),
    };
    expect(planUpload(r, { permitted: () => 3 }).items).toMatchObject([{ attemptNo: 3, key: "v3" }]);
  });
});

describe("planUpload fails closed without the permitted attempts (integrity fails closed)", () => {
  it("throws when `permitted` is not given, instead of counting every attempt", () => {
    expect(() => planUpload({ vertical_jump: test1([att(30, "v1")]) }, /** @type {any} */ (undefined))).toThrow(
      /permitted/,
    );
    expect(() => planUpload({}, /** @type {any} */ ({ weightPhotoKey: "p" }))).toThrow(/permitted/);
  });
});
