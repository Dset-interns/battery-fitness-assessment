// The strips behind Android's status and navigation bars take the colour of the page at that edge (field test 27 Dec
// 2026: a blue band under the white result page).
import { appText } from "../../helpers/source.js";
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { rgba, blend, gradientEnd, isDark } from "@src/ui/parts/edgeColours.js";

describe("the colours at the edges of the page", () => {
  it("always gives six digits: Android refuses the short form (#fff), which left the old blue in place", () => {
    for (const c of ["rgb(255, 255, 255)", "rgba(0, 0, 0, 1)", "color(srgb 0.1 0.2 0.3)"])
      expect(blend([rgba(c)])).toMatch(/^#[0-9A-F]{6}$/);
    expect(blend([rgba("rgb(255, 255, 255)")])).toBe("#FFFFFF");
  });
  it("a see-through layer (the dimmed page behind an open panel) is mixed with what is under it", () => {
    expect(blend([rgba("rgba(0, 0, 0, 0.5)"), rgba("rgb(255, 255, 255)")])).toBe("#808080");
    expect(blend([rgba("rgba(0, 0, 0, 0)"), rgba("rgb(82, 101, 160)"), rgba("rgb(255, 0, 0)")])).toBe("#5265A0");
  });
  it("a gradient counts with its first colour at the top and its last at the bottom", () => {
    const g = "linear-gradient(172deg, rgb(102, 121, 186) 0%, rgb(82, 101, 160) 38%, rgb(54, 69, 122) 100%)";
    expect(gradientEnd(g, "top")).toBe("rgb(102, 121, 186)");
    expect(gradientEnd(g, "bottom")).toBe("rgb(54, 69, 122)");
    expect(gradientEnd("none", "top")).toBeNull();
  });
  it("light signs on dark colours, dark signs on light ones", () => {
    expect(["#6679BA", "#111318", "#FFFFFF", "#F2F3F5"].map(isDark)).toEqual([true, true, false, false]);
  });
  it("the page and the app speak through one call, and the app says so in its log when it cannot read a colour", () => {
    const at = (/** @type {string} */ p) => fs.readFileSync(path.resolve(import.meta.dirname, "../../..", p), "utf8"),
      page = appText(),
      app = at("app/webapp/src/main/java/com/batteryfitness/webapp/WebAppActivity.kt");
    expect(page).toMatch(/\.setEdges\(/);
    expect(page).not.toMatch(/setBarPair|\.setBars\(/);
    expect(app).toMatch(/fun setEdges\(top: String\?, topDark: Boolean, bottom: String\?, bottomDark: Boolean\)/);
    expect(app).toMatch(/Log\.w\([^\n]*colour/);
  });
});
