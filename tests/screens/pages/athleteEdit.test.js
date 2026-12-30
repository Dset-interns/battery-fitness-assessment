// Editing an athlete's details with an audit trail (who, when, old to new). Owner decision 8 Dec 2026: never for
// recorded results.
import { describe, it, expect } from "vitest";
import {
  athleteChanges,
  applyAthleteEdit,
  EDITABLE_FIELDS,
  ageChangeNeedsNewConsent,
  externalIdFromForm,
} from "@src/app/athleteEdit.js";

const ATH = {
  id: 7,
  name: "Test Adult",
  age: 20,
  gender: "F",
  school: "Synthetic School",
  idType: "LOCAL",
  externalId: "",
  date: "2026-12-05",
  consent: { v: 2 },
  motherCm: 160,
};

describe("athlete edit: each change is recorded with who, when and old to new", () => {
  it("one entry per changed field, in the fixed order, with the time and the assessor", () => {
    const next = applyAthleteEdit(ATH, { age: 21, name: "Test Adult B" }, 1000, "Assessor A");
    expect(next?.edits).toEqual([
      { at: 1000, by: "Assessor A", field: "name", from: "Test Adult", to: "Test Adult B" },
      { at: 1000, by: "Assessor A", field: "age", from: 20, to: 21 },
    ]);
  });
  it("nothing changed: no new record and no audit entry (null)", () => {
    expect(applyAthleteEdit(ATH, { name: "Test Adult", age: 20 }, 1, "A")).toBeNull();
  });
  it("earlier entries are kept and the new ones are added after them (the trail is never rewritten)", () => {
    const first = /** @type {any} */ (applyAthleteEdit(ATH, { age: 21 }, 1, "A"));
    const second = /** @type {any} */ (applyAthleteEdit(first, { age: 22 }, 2, "B"));
    expect(second.edits.map((/** @type {any} */ e) => [e.at, e.by, e.from, e.to])).toEqual([
      [1, "A", 20, 21],
      [2, "B", 21, 22],
    ]);
  });
  it("what is not an editable field (the id, the consent, the parents' heights, results) is never changed by an edit", () => {
    const next = /** @type {any} */ (
      applyAthleteEdit(ATH, { id: 99, consent: null, motherCm: 1, results: { x: 1 }, school: "Other School" }, 1, "A")
    );
    expect([next.id, next.consent, next.motherCm, next.results, next.school]).toEqual([
      7,
      { v: 2 },
      160,
      undefined,
      "Other School",
    ]);
    expect(next.edits.map((/** @type {any} */ e) => e.field)).toEqual(["school"]);
  });
  it("the original record is not mutated", () => {
    const copy = JSON.parse(JSON.stringify(ATH));
    applyAthleteEdit(ATH, { age: 25 }, 1, "A");
    expect(ATH).toEqual(copy);
  });
  it("a missing assessor name is recorded as an empty string, not undefined", () => {
    expect(athleteChanges(ATH, { ...ATH, age: 21 }, 1, /** @type {any} */ (undefined))[0].by).toBe("");
  });
  it("the editable fields are the details of the registration form only", () => {
    expect([...EDITABLE_FIELDS]).toEqual(["name", "age", "gender", "school", "idType", "externalId", "date"]);
  });
});

describe("an age edit across 18 would leave the wrong person's consent: not allowed", () => {
  const adult = { consent: { minor: false } },
    child = { consent: { minor: true } };
  it("adult to under 18 and under 18 to adult need a new consent; staying on the same side does not", () => {
    expect(ageChangeNeedsNewConsent(adult, 17)).toBe(true);
    expect(ageChangeNeedsNewConsent(adult, 18)).toBe(false);
    expect(ageChangeNeedsNewConsent(child, 18)).toBe(true);
    expect(ageChangeNeedsNewConsent(child, 17)).toBe(false);
    expect(ageChangeNeedsNewConsent(child, 5)).toBe(false);
  });
  it("an athlete without a consent has nothing to be wrong", () => {
    expect(ageChangeNeedsNewConsent({}, 16)).toBe(false);
  });
});

describe("the ID number of the edit form", () => {
  it("none: no number; other types: the typed number trimmed", () => {
    expect(externalIdFromForm({ idType: "none", idNo: "123" })).toBe("");
    expect(externalIdFromForm({ idType: "APAAR", idNo: "  A1B2  " })).toBe("A1B2");
  });
  it("Aadhaar: stored masked with the last 4 digits; an empty box keeps the stored mask; a new number replaces it", () => {
    const prev = { idType: "Aadhaar", externalId: "XXXX XXXX 9999" };
    expect(externalIdFromForm({ idType: "Aadhaar", idNo: "" }, prev)).toBe("XXXX XXXX 9999");
    expect(externalIdFromForm({ idType: "Aadhaar", idNo: "1234 5678 4321" }, prev)).toBe("XXXX XXXX 4321");
    expect(externalIdFromForm({ idType: "Aadhaar", idNo: "" })).toBe("XXXX XXXX ");
  });
  it("Aadhaar chosen for an athlete who had another type: an empty box does not keep the old number", () => {
    expect(externalIdFromForm({ idType: "Aadhaar", idNo: "" }, { idType: "APAAR", externalId: "A1B2" })).toBe(
      "XXXX XXXX ",
    );
  });
});
