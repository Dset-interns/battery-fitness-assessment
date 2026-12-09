// The laptop script that gives the printed participant IDs (P001...) to the app's codes. Pure parts on synthetic CSV text; no footage.
import { describe, it, expect } from "vitest";
import { mapCodes, relabel } from "../tools/validation/field_ids.mjs";

describe("the app's participant codes are the last six digits of the registration time, so ascending code = registration order", () => {
  it("maps the codes, sorted ascending, to the IDs in registration order", () => {
    expect(mapCodes(["P482913", "P481002", "P482100"], ["P001", "P002", "P003"])).toEqual({ ok: true, map: { P481002: "P001", P482100: "P002", P482913: "P003" } });
  });
  it("a code is counted once however many rows it has", () => {
    expect(mapCodes(["P000002", "P000001", "P000002", "P000001"], ["A", "B"]).ok).toBe(true);
  });
  it("a different number of codes and IDs is refused with both counts, never guessed", () => {
    expect(mapCodes(["P000001", "P000002"], ["A"])).toEqual({ ok: false, message: "2 participant codes in the files but 1 IDs given: an athlete was registered and not tested, or the other way round. Fix the list, do not guess." });
  });
  it("a six-digit code that wrapped past the millisecond clock rollover would sort wrongly: codes that are not P and six digits are refused", () => {
    expect(mapCodes(["P12", "P000002"], ["A", "B"]).ok).toBe(false);
  });
  it("an ID list with a repeat is refused", () => { expect(mapCodes(["P000001", "P000002"], ["A", "A"]).ok).toBe(false); });
});

describe("rewriting a file", () => {
  const csv = "participant_code,test_key,attempt_no\nP000002,height,1\nP000001,height,1\n";
  it("replaces the code column and leaves every other cell as it was", () => {
    const r = relabel(csv, { P000001: "P001", P000002: "P002" });
    expect(r.split("\n").slice(0, 3)).toEqual(["participant_code,test_key,attempt_no", "P002,height,1", "P001,height,1"]);
  });
  it("a code with no mapping is an error, not a silent pass", () => { expect(() => relabel(csv, { P000001: "P001" })).toThrow(/P000002/); });
});
