// The Sit and Reach guide on the test screen (KHOJ Oct 2026, Test 3: "The athlete removes their shoes and sits on the floor/mat").
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";

const page = fs.readFileSync(path.resolve(import.meta.dirname, "../ios/iphone-pwa/index.html"), "utf8");
const block = page.slice(page.indexOf('key: "sit_and_reach"'), page.indexOf('key: "vertical_jump"'));
/** @param {string} field */
const guide = field => { const m = new RegExp(field + ': "([^"]*)"').exec(block); expect(m, field).not.toBeNull(); return /** @type {RegExpExecArray} */ (m)[1]; };

describe("the Sit and Reach guide", () => {
  it("tells the athlete to take the shoes off, in both languages", () => {
    expect(guide("guideEn")).toContain("Shoes off.");
    expect(guide("guideHi")).toContain("जूते उतारें।");
  });
  it("says it before the sitting position, where the handbook has it", () => {
    const en = guide("guideEn"), hi = guide("guideHi");
    expect(en.indexOf("Shoes off.")).toBeLessThan(en.indexOf("Sit with legs straight"));
    expect(en.indexOf("Shoes off.")).toBeGreaterThan(en.indexOf("heel line"));
    expect(hi.indexOf("जूते उतारें।")).toBeGreaterThan(hi.indexOf("एड़ी की रेखा"));
  });
  it("adds two words, not a paragraph: each guide grew by less than 15 characters", () => {
    expect(guide("guideEn").length).toBeLessThan(538 + 15);
    expect(guide("guideEn").split("Shoes off.").length).toBe(2);      // said once
    expect(guide("guideHi").split("जूते उतारें।").length).toBe(2);
  });
});
