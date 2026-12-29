// Weight: what is stored from the typed number (src/tests/weight/entry.js).
import { describe, it, expect } from "vitest";
import { weightKg, weightPhoto } from "@src/tests/weight/entry.js";

describe("the typed weight", () => {
  it("is whole kilograms, with a comma or a point", () => {
    expect(weightKg("45,6")).toBe(46);
    expect(weightKg("45.4")).toBe(45);
    expect(weightKg(" 58 ")).toBe(58);
  });
  it("is not a number when nothing was typed", () => {
    expect(weightKg("")).toBeNaN();
    expect(weightKg("x") > 0).toBe(false);
  });
});

describe("the photo of the display", () => {
  const prev = { key: "p:1:weight:1", sizeBytes: 5000 },
    blob = new Blob([new Uint8Array(1234)]);
  const base = { athleteId: 1, readingNo: 2, blob: null, prevPhoto: prev, prevValue: 46, value: 46 };
  it("a new photo gets its own key, so an earlier one is never overwritten", () => {
    expect(weightPhoto({ ...base, blob })).toEqual({
      photo: { key: "p:1:weight:2", mime: "image/jpeg", sizeBytes: 1234 },
      store: { pk: "p:1:weight:2", blob },
    });
  });
  it("with no new photo the earlier one stays only when the number is the same", () => {
    expect(weightPhoto(base)).toEqual({ photo: prev, store: null });
    expect(weightPhoto({ ...base, value: 47 })).toEqual({ photo: undefined, store: null });
    expect(weightPhoto({ ...base, prevPhoto: null })).toEqual({ photo: undefined, store: null });
  });
});
