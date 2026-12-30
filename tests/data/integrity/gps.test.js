// The location sidecar: consent first (no consent, no position), then validity, then the hash that the declaration
// binds.
import { describe, it, expect } from "vitest";
import fc from "fast-check";
import { createHash } from "node:crypto";
import {
  buildSidecar,
  declarationGps,
  NO_FIX_REASONS,
  MAX_FIX_AGE_MS,
  MAX_GOOD_ACCURACY_M,
} from "@src/integrity/gps.js";
import { buildDeclaration } from "@src/integrity/declaration.js";
import { succeeded } from "../../helpers/narrow.js";

const T = Date.UTC(2026, 11, 5, 9, 30, 0);
/** @param {{ latitude?: number, longitude?: number, accuracy?: number, timestamp?: number }} [o] */
const fix = (o = {}) => ({ latitude: 12.971599, longitude: 77.594566, accuracy: 8.4, timestamp: T - 5000, ...o });

describe("consent comes first", () => {
  it("without consent there is no sidecar and the position is not used, even when one is supplied", () => {
    for (const consent of [false, undefined, null, "yes", 1, "true"])
      expect(buildSidecar({ consent: /** @type {any} */ (consent), fix: fix(), recordedAtMs: T })).toEqual({
        ok: false,
        noFix: "consent_not_given",
      });
  });
  it("the no-consent result carries no coordinates anywhere", () => {
    expect(JSON.stringify(buildSidecar({ consent: false, fix: fix(), recordedAtMs: T }))).not.toMatch(/12\.97|77\.59/);
  });
});

describe("a position that could not be had", () => {
  it("gives the reason: denied, timeout, otherwise unavailable", () => {
    expect(buildSidecar({ consent: true, fix: null, failure: "denied", recordedAtMs: T })).toEqual({
      ok: false,
      noFix: NO_FIX_REASONS.DENIED,
    });
    expect(buildSidecar({ consent: true, fix: null, failure: "timeout", recordedAtMs: T })).toEqual({
      ok: false,
      noFix: NO_FIX_REASONS.TIMEOUT,
    });
    expect(buildSidecar({ consent: true, fix: null, failure: "unavailable", recordedAtMs: T })).toEqual({
      ok: false,
      noFix: NO_FIX_REASONS.UNAVAILABLE,
    });
    expect(buildSidecar({ consent: true, fix: null, recordedAtMs: T })).toEqual({
      ok: false,
      noFix: NO_FIX_REASONS.UNAVAILABLE,
    });
  });
  it("treats a position out of range, not a number, or with a negative accuracy as no usable position", () => {
    for (const bad of [
      { latitude: 91 },
      { latitude: -91 },
      { longitude: 181 },
      { latitude: NaN },
      { longitude: Infinity },
      { accuracy: -1 },
      { accuracy: NaN },
      { timestamp: NaN },
    ])
      expect(buildSidecar({ consent: true, fix: fix(bad), recordedAtMs: T })).toEqual({
        ok: false,
        noFix: NO_FIX_REASONS.UNAVAILABLE,
      });
  });
  it("treats a stale position, or one from the future, as no usable position", () => {
    expect(buildSidecar({ consent: true, fix: fix({ timestamp: T - MAX_FIX_AGE_MS - 1 }), recordedAtMs: T }).ok).toBe(
      false,
    );
    expect(buildSidecar({ consent: true, fix: fix({ timestamp: T + MAX_FIX_AGE_MS + 1 }), recordedAtMs: T }).ok).toBe(
      false,
    );
    expect(buildSidecar({ consent: true, fix: fix({ timestamp: T - MAX_FIX_AGE_MS }), recordedAtMs: T }).ok).toBe(true);
  });
  it("accepts the edges of the valid range", () => {
    expect(
      buildSidecar({ consent: true, fix: fix({ latitude: 90, longitude: -180, accuracy: 0 }), recordedAtMs: T }).ok,
    ).toBe(true);
  });
});

describe("a good position", () => {
  const r = succeeded(buildSidecar({ consent: true, fix: fix(), recordedAtMs: T }));
  it("is rounded to six decimals and written in the canonical form", () => {
    expect(r.ok).toBe(true);
    expect(r.sidecar).toEqual({
      v: 1,
      lat: 12.971599,
      lon: 77.594566,
      accuracy_m: 8,
      fixed_at: "2026-12-05T09:29:55.000Z",
    });
    expect(r.text).toBe('{"accuracy_m":8,"fixed_at":"2026-12-05T09:29:55.000Z","lat":12.971599,"lon":77.594566,"v":1}');
  });
  it("hashes exactly the text it returns", () => {
    expect(r.sha256).toBe(createHash("sha256").update(r.text).digest("hex"));
  });
  it("flags a position less accurate than the limit, and not one at the limit", () => {
    expect(
      succeeded(buildSidecar({ consent: true, fix: fix({ accuracy: MAX_GOOD_ACCURACY_M + 1 }), recordedAtMs: T }))
        .sidecar.low_accuracy,
    ).toBe(true);
    expect(
      "low_accuracy" in
        succeeded(buildSidecar({ consent: true, fix: fix({ accuracy: MAX_GOOD_ACCURACY_M }), recordedAtMs: T }))
          .sidecar,
    ).toBe(false);
  });
  it("any change to the position changes the hash (property)", () => {
    fc.assert(
      fc.property(
        fc.double({ min: -89, max: 89, noNaN: true }),
        fc.double({ min: 0.0001, max: 1, noNaN: true }),
        (lat, d) => {
          const a = buildSidecar({ consent: true, fix: fix({ latitude: lat }), recordedAtMs: T }),
            b = buildSidecar({ consent: true, fix: fix({ latitude: lat + d }), recordedAtMs: T });
          return a.ok && b.ok && a.sha256 !== b.sha256;
        },
      ),
      { numRuns: 100 },
    );
  });
});

describe("binding into the declaration", () => {
  const base = {
    athleteLocalId: "1",
    testKey: "height",
    attemptNo: 1,
    recordedAtMs: T,
    athleteConfirmed: true,
    coachConfirmed: true,
    minor: false,
    assessor: "A",
    video: { sha256: "a".repeat(64), bytes: 10, mime: "video/mp4", durationSec: 12 },
    build: "b",
  };
  it("a sidecar gives the hash and no position leaks into the declaration", () => {
    const r = succeeded(buildSidecar({ consent: true, fix: fix(), recordedAtMs: T })),
      d = buildDeclaration({ ...base, gps: declarationGps(r) });
    expect(d.gps).toEqual({ sha256: r.sha256 });
    expect(JSON.stringify(d)).not.toMatch(/12\.97/);
  });
  it("no fix gives the reason, and the declaration still builds", () => {
    const d = buildDeclaration({
      ...base,
      gps: declarationGps(buildSidecar({ consent: false, fix: null, recordedAtMs: T })),
    });
    expect(d.gps).toEqual({ no_fix: "consent_not_given" });
  });
});
