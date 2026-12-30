// Reading the phone's position once for a result (src/integrity/position.js).
import { describe, it, expect } from "vitest";
import { readPosition } from "@src/integrity/position.js";
import { buildSidecar } from "@src/integrity/gps.js";

const T = Date.UTC(2026, 11, 5, 9, 0, 0);
/** @param {(ok: any, err: any) => void} f */ const geo = f => ({ getCurrentPosition: f });

describe("readPosition", () => {
  it("returns the fix the phone gives", async () => {
    const r = await readPosition(
      geo(ok => ok({ coords: { latitude: 12.9, longitude: 77.6, accuracy: 9 }, timestamp: T })),
    );
    expect(r).toEqual({ fix: { latitude: 12.9, longitude: 77.6, accuracy: 9, timestamp: T }, failure: null });
  });
  it("says denied for permission refused (code 1), timeout for code 3, unavailable for anything else", async () => {
    expect((await readPosition(geo((ok, err) => err({ code: 1 })))).failure).toBe("denied");
    expect((await readPosition(geo((ok, err) => err({ code: 3 })))).failure).toBe("timeout");
    expect((await readPosition(geo((ok, err) => err({ code: 2 })))).failure).toBe("unavailable");
    expect((await readPosition(geo((ok, err) => err({})))).failure).toBe("unavailable");
  });
  it("is unavailable with no geolocation object at all, or one that throws", async () => {
    expect((await readPosition(null)).failure).toBe("unavailable");
    expect((await readPosition(/** @type {any} */ ({}))).failure).toBe("unavailable");
    expect(
      (
        await readPosition(
          geo(() => {
            throw new Error("x");
          }),
        )
      ).failure,
    ).toBe("unavailable");
  });
  it("gives up after the time limit when the phone never answers, and ignores a late answer", async () => {
    let late = () => {};
    const r = await readPosition(
      geo(ok => {
        late = () => ok({ coords: { latitude: 1, longitude: 1, accuracy: 1 }, timestamp: T });
      }),
      { timeoutMs: 20 },
    );
    expect(r).toEqual({ fix: null, failure: "timeout" });
    late(); // an answer after the timeout changes nothing
  });
  it("only the first answer counts", async () => {
    const r = await readPosition(
      geo((ok, err) => {
        ok({ coords: { latitude: 1, longitude: 2, accuracy: 3 }, timestamp: T });
        err({ code: 1 });
      }),
    );
    expect(r.failure).toBeNull();
  });
  it("feeds the sidecar: a fix becomes a hashed sidecar, a refusal becomes the reason, and no consent discards the fix", async () => {
    const fix = await readPosition(
      geo(ok => ok({ coords: { latitude: 12.9, longitude: 77.6, accuracy: 9 }, timestamp: T })),
    );
    expect(buildSidecar({ consent: true, fix: fix.fix, failure: fix.failure, recordedAtMs: T }).ok).toBe(true);
    const denied = await readPosition(geo((ok, err) => err({ code: 1 })));
    expect(buildSidecar({ consent: true, fix: denied.fix, failure: denied.failure, recordedAtMs: T })).toEqual({
      ok: false,
      noFix: "permission_denied",
    });
    expect(buildSidecar({ consent: false, fix: fix.fix, failure: fix.failure, recordedAtMs: T })).toEqual({
      ok: false,
      noFix: "consent_not_given",
    });
  });
});
