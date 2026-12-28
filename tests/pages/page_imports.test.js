// A name imported twice into the page's script stops the whole app from starting (24 Dec 2026: heelGapCm came from two modules), and no unit test saw it.
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";

/** @param {string} html @returns {string[]} names imported more than once */
const twice = html => {
  const names = [...html.matchAll(/^\s*import\s*\{([^}]*)\}\s*from/gm)].flatMap(m => m[1].split(",").map(x => String(x.trim().split(/\s+as\s+/).pop())).filter(Boolean));
  return names.filter((n, i) => names.indexOf(n) !== i);
};
describe("the page's imports", () => {
  it("no name is imported twice", () => { const html = readFileSync(new URL("../../ios/iphone-pwa/index.html", import.meta.url), "utf8"); expect(html).toMatch(/^\s*import \{/m); expect(twice(html)).toEqual([]); });
  it("a clash is seen, also through `as`", () => { expect(twice('import { a, b } from "x";\nimport { c as a } from "y";')).toEqual(["a"]); });
});
