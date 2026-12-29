// Which files go to the server (ruling C42) and how a confirmed upload is written back.
import { describe, it, expect } from "vitest";
import { mediaItemsFor, markUploaded } from "@src/sync/mediaItems.js";
import { athleteFingerprint, fnv1a } from "@src/sync/fingerprint.js";

const H = "a".repeat(64);
/** @param {string} key @param {object} [o] */
const attempt = (key, o = {}) => ({
  valid: true,
  value: 20,
  video: { key, sizeBytes: 5000 },
  declaration: { signed: true, videoSha256: H },
  ...o,
});
const permitted = () => 3;

describe("the items of one athlete", () => {
  it("is the video of the attempt that counted, with the hash the signed declaration names, and the weight photo", () => {
    const results = { sit_ups: { ...attempt("v1"), attemptsHistory: [attempt("v1")] } };
    expect(
      mediaItemsFor({ athleteId: "7", results, permitted, weightPhoto: { key: "p1", sizeBytes: 200_000 } }),
    ).toEqual([
      {
        kind: "video",
        athleteId: "7",
        testKey: "sit_ups",
        attemptNo: 1,
        key: "v1",
        sha256: H,
        bytes: 5000,
        signed: true,
      },
      { kind: "photo", athleteId: "7", testKey: "weight", attemptNo: 0, key: "p1", bytes: 200_000, signed: true },
    ]);
  });
  it("not every attempt: only the best valid one of the permitted attempts (C42: nine videos and one photo)", () => {
    const worse = attempt("v1", { value: 10 }),
      better = attempt("v2", { value: 30 }),
      third = attempt("v3", { value: 20 });
    const results = { sit_ups: { ...third, attemptsHistory: [worse, better, third] } };
    const items = mediaItemsFor({ athleteId: "7", results, permitted: () => 3 });
    expect(items.map(i => [i.key, i.attemptNo])).toEqual([["v2", 2]]);
  });
  it("a test with no valid attempt sends nothing: a rejected attempt's clip stays on the phone", () => {
    const bad = attempt("v1", { valid: false, value: null });
    expect(
      mediaItemsFor({ athleteId: "7", results: { sit_ups: { ...bad, attemptsHistory: [bad] } }, permitted }),
    ).toEqual([]);
  });
  it("a video the server already confirmed is not queued again, and neither is a photo", () => {
    const done = attempt("v1", { video: { key: "v1", sizeBytes: 5000, uploaded: true } });
    const out = mediaItemsFor({
      athleteId: "7",
      results: { sit_ups: { ...done, attemptsHistory: [done] } },
      permitted,
      weightPhoto: { key: "p1", sizeBytes: 100, uploaded: true },
    });
    expect(out).toEqual([]);
  });
  it("a photo with no size (not stored) is not queued", () => {
    expect(mediaItemsFor({ athleteId: "7", results: {}, permitted, weightPhoto: { key: "p1" } })).toEqual([]);
  });
  it("a declaration that is not signed, has no hash or an unreadable hash is marked unsigned, so the queue refuses the video", () => {
    const mk = (/** @type {any} */ d) => {
      const a = attempt("v1", { declaration: d });
      return mediaItemsFor({ athleteId: "7", results: { sit_ups: { ...a, attemptsHistory: [a] } }, permitted })[0];
    };
    expect(mk({ signed: false, reason: "NO_BRIDGE", videoSha256: H })).toMatchObject({ signed: false, sha256: H });
    expect(mk({ signed: true })).toMatchObject({ signed: false });
    expect(mk({ signed: true, videoSha256: "XYZ" })).toMatchObject({ signed: false });
    expect(mk({ signed: true, videoSha256: "A".repeat(64) })).toMatchObject({ signed: false }); // not lower-case hexadecimal
    expect(mk(null)).toMatchObject({ signed: false });
    expect(mk(undefined)).toMatchObject({ signed: false });
  });
  it("an attempt with no stored video (storage was full) is not queued", () => {
    const a = attempt("v1", { video: null });
    expect(mediaItemsFor({ athleteId: "7", results: { sit_ups: { ...a, attemptsHistory: [a] } }, permitted })).toEqual(
      [],
    );
  });
  it("the nine camera tests give nine videos at most", () => {
    const keys = [
      "height",
      "sit_and_reach",
      "vertical_jump",
      "broad_jump",
      "medicine_ball_throw",
      "sprint_30m",
      "shuttle_run",
      "sit_ups",
      "endurance_run",
    ];
    const results = Object.fromEntries(
      keys.map(k => {
        const a = attempt("v:" + k);
        return [k, { ...a, attemptsHistory: [a] }];
      }),
    );
    expect(
      mediaItemsFor({ athleteId: "7", results, permitted, weightPhoto: { key: "p", sizeBytes: 10 } }),
    ).toHaveLength(10);
  });
});

describe("marking a confirmed upload", () => {
  it("marks the video uploaded with the time, and the local copy deleted only when it was", () => {
    const a = attempt("v1"),
      results = { sit_ups: { ...a, attemptsHistory: [a] } };
    expect(markUploaded({ results }, { kind: "video", testKey: "sit_ups", key: "v1" }, { now: 99 })).toBe(true);
    expect(a.video).toMatchObject({ uploaded: true, uploadedAt: 99 });
    expect(/** @type {any} */ (a.video).localDeleted).toBeUndefined();
    markUploaded({ results }, { kind: "video", testKey: "sit_ups", key: "v1" }, { now: 100, localDeleted: true });
    expect(/** @type {any} */ (a.video).localDeleted).toBe(true);
  });
  it("marks the photo of the weight result", () => {
    const results = { weight: { photo: { key: "p1" }, attemptsHistory: [] } };
    expect(markUploaded({ results }, { kind: "photo", testKey: "weight", key: "p1" }, { now: 5 })).toBe(true);
    expect(results.weight.photo).toMatchObject({ uploaded: true, uploadedAt: 5 });
  });
  it("marks nothing for an item whose result, attempt or key is not there, and says so", () => {
    const a = attempt("v1"),
      results = { sit_ups: { ...a, attemptsHistory: [a] } };
    expect(markUploaded({ results }, { kind: "video", testKey: "height", key: "v1" }, { now: 1 })).toBe(false);
    expect(markUploaded({ results }, { kind: "video", testKey: "sit_ups", key: "other" }, { now: 1 })).toBe(false);
    expect(markUploaded({ results }, { kind: "video", testKey: "sit_ups" }, { now: 1 })).toBe(false);
    expect(markUploaded({ results }, { kind: "photo", testKey: "weight", key: "p" }, { now: 1 })).toBe(false);
    expect(markUploaded({ results }, { kind: "video" }, { now: 1 })).toBe(false);
  });
});

describe("the fingerprint of an athlete", () => {
  const athlete = { id: "7", name: "A", age: 12 };
  it("is 8 hexadecimal characters and the same for the same data", () => {
    expect(fnv1a("")).toBe("811c9dc5");
    expect(fnv1a("a")).toBe("e40c292c"); // the published FNV-1a 32-bit values
    expect(athleteFingerprint(athlete, [{ v: 1 }])).toMatch(/^[0-9a-f]{8}$/);
    expect(athleteFingerprint(athlete, [{ v: 1 }])).toBe(athleteFingerprint({ ...athlete }, [{ v: 1 }]));
  });
  it("changes when the record or a result changes", () => {
    const base = athleteFingerprint(athlete, [{ value: 20 }]);
    expect(athleteFingerprint({ ...athlete, age: 13 }, [{ value: 20 }])).not.toBe(base);
    expect(athleteFingerprint(athlete, [{ value: 21 }])).not.toBe(base);
    expect(athleteFingerprint(athlete, [{ value: 20 }, { value: 5 }])).not.toBe(base);
    expect(athleteFingerprint(athlete, [undefined])).not.toBe(athleteFingerprint(athlete, []));
  });
  it("does not change when only the marks about the phone's copy of a video change", () => {
    const before = athleteFingerprint(athlete, [{ value: 20, video: { key: "v", sizeBytes: 9 } }]);
    const after = athleteFingerprint(athlete, [
      { value: 20, video: { key: "v", sizeBytes: 9, uploaded: true, uploadedAt: 123, localDeleted: true } },
    ]);
    expect(after).toBe(before);
  });
});
