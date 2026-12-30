// The accuracy targets of the Concept Note, section 2 (tools/validation/targets.js).
import { describe, it, expect } from "vitest";
import { ACCURACY_TARGETS as T } from "../../../tools/validation/targets.js";

describe("production accuracy targets, Concept Note section 2", () => {
  it("absolute tolerances", () => {
    expect(T.height).toMatchObject({ kind: "abs", tolerance: 1, unit: "cm" });
    expect(T.sit_and_reach).toMatchObject({ tolerance: 2, unit: "cm" });
    expect(T.vertical_jump).toMatchObject({ tolerance: 2, unit: "cm" });
    expect(T.broad_jump).toMatchObject({ tolerance: 2, unit: "cm" });
    expect(T.medicine_ball_throw).toMatchObject({ tolerance: 5, unit: "cm" });
    expect(T.sprint_30m).toMatchObject({ tolerance: 1, unit: "s" });
    expect(T.shuttle_run).toMatchObject({ tolerance: 5, unit: "s" });
    expect(T.endurance_run).toMatchObject({ tolerance: 10, unit: "s" });
  });
  it("sit-up counts must agree with the expert count at least 95% of the time", () => {
    expect(T.sit_ups).toEqual({ kind: "count", minAgreement: 0.95 });
  });
  it("covers the nine camera tests and cannot be edited", () => {
    expect(Object.keys(T)).toHaveLength(9);
    expect(() => {
      "use strict";
      /** @type {any} */ (T.height).tolerance = 5;
    }).toThrow();
  });
});
