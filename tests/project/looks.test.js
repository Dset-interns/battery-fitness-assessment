// One look: how many different colours, text sizes, corners, shadows and icon sets the app has. A new one is a
// decision, not an accident: use what is there (:root in styles/tokens.css, src/ui/parts/kit.js).
import { appText, packedStyles } from "../helpers/source.js";
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "../../web");
const files = (/** @type {string} */ d) =>
  /** @type {string[]} */ (fs.readdirSync(path.join(root, d), { recursive: true }))
    .filter(f => String(f).endsWith(".js"))
    .map(f => path.join(root, d, String(f)));
const all = [appText(), ...[...files("src/ui"), ...files("src/tests")].map(f => fs.readFileSync(f, "utf8"))].join("\n");
const set = (/** @type {RegExp} */ re) => [...new Set([...all.matchAll(re)].map(m => m[1].toLowerCase()))].sort();

describe("one look", () => {
  it("at most 24 colours, white and black beside them", () => {
    expect(set(/(?<![&\w])#([0-9a-f]{6})\b/gi).length).toBeLessThanOrEqual(24);
  });
  it("six text sizes on the screen, four in the printed report, by name or in points only", () => {
    expect(set(/--(t-\w+):/g)).toEqual(["t-l", "t-m", "t-n", "t-s", "t-xl", "t-xs"]);
    expect(set(/font-size:([\d.]+pt)/g)).toEqual(["12pt", "15pt", "7pt", "8.5pt"]);
    expect(set(/font-size:([\d.]+(?:px|rem))/g), "a size that is not one of the six").toEqual([]);
  });
  it("three thicknesses", () => {
    expect(set(/font-weight:(\d+)/g)).toEqual(["400", "600", "700"]);
  });
  it("four corners, beside a full pill and a circle", () => {
    expect(set(/border-radius:([\d.]+(?:px|rem|mm))/g)).toEqual(["999px"]);
    expect(set(/--(r-\w+):/g)).toEqual(["r-1", "r-2", "r-3", "r-4"]);
  });
  it("one icon set and one kind of button, card and row", () => {
    expect(all).not.toMatch(/\bconst IC = /);
    expect(all).not.toMatch(/class="(?:btn|card|li|sn-c|hm-c|sn-r|bb|ib)[ "]/);
  });
  it("every animation is written in the motion folder; only the title screen's own safety one stays in the page", () => {
    const sheets = fs
      .readdirSync(path.join(root, "styles"))
      .filter(f => f !== "motion.css")
      .map(f => path.join(root, "styles", f));
    const out = [...sheets, ...files("src/ui"), ...files("src/tests")].flatMap(f =>
      [...fs.readFileSync(f, "utf8").matchAll(/@keyframes ([\w-]+) ?\{/g)].map(m => m[1]),
    );
    expect(out).toEqual(["sp-late"]);
  });
});

describe("the printed report", () => {
  it("the PDF is measured on a page of fixed height; the print screen lets a long one go on to a second sheet, and no row is split", () => {
    const page = packedStyles(),
      rule = /** @type {RegExpMatchArray} */ (page.match(/\n\.page\{([^}]*)\}/))[1];
    expect(rule).toMatch(/height:297mm/);
    expect(rule).toMatch(/overflow:hidden/); // fitScaleOf compares scrollHeight with clientHeight
    const print = page.slice(page.indexOf("@page{size:A4 portrait;margin:6mm 0}"));
    expect(print).toMatch(/#print-root \.page\{height:auto;min-height:284mm;overflow:visible\}/);
    expect(print).toMatch(/\.page \.rec-r,[^{]*\{break-inside:avoid\}/);
  });
});
