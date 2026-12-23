// Field test 23 Dec 2026: after a rejected Height attempt the sheet said "Saved · Green · 148.0 cm" (the earlier counted reading).
// The sheet must be built from the attempt just recorded (src/core/lastRecorded.js), and say "Not saved" when it holds no value.
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";

const page = fs.readFileSync(path.resolve(import.meta.dirname, "../ios/iphone-pwa/index.html"), "utf8");
const sheet = page.slice(page.indexOf("SCR.saved = () => {"), page.indexOf("SCR.reports ="));

describe("the sheet after a recording", () => {
  it("is built from the attempt just recorded", () => {
    expect(page).toMatch(/import \{ lastRecorded \} from "\.\/src\/core\/lastRecorded\.js";/);
    expect(sheet).toMatch(/const lr = lastRecorded\(te\.key, hist, nPerm\);/);
  });
  it("says Not saved, with the reason, when the attempt holds no value, in both languages", () => {
    expect(sheet).toMatch(/lr && !lr\.saved/);
    expect(sheet).toMatch(/shortWhy\(lr\.attempt\)/);
    expect(sheet).toMatch(/t\("Not saved", "सहेजा नहीं"\)/);
  });
  it("names the result that still counts apart from the attempt just made", () => {
    expect(sheet).toMatch(/lr\.stillCounts\.value/);
    expect(sheet).toMatch(/Result that counts/);
  });
});
