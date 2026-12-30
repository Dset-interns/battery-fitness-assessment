// A name imported twice into the page's script stops the whole app from starting (24 Dec 2026: heelGapCm came from
// two modules), and no unit test saw it.
import fs from "node:fs";
import { appFiles } from "../../helpers/source.js";
import { describe, it, expect } from "vitest";

/** @param {string} html @returns {string[]} names imported more than once */
const twice = html => {
  const names = [...html.matchAll(/^\s*import\s*\{([^}]*)\}\s*from/gm)].flatMap(m =>
    m[1]
      .split(",")
      .map(x =>
        String(
          x
            .trim()
            .split(/\s+as\s+/)
            .pop(),
        ),
      )
      .filter(Boolean),
  );
  return names.filter((n, i) => names.indexOf(n) !== i);
};
describe("the page's imports", () => {
  it("no name is imported twice in a file", () => {
    for (const f of appFiles()) expect(twice(fs.readFileSync(f, "utf8")), f).toEqual([]);
  });
  it("a clash is seen, also through `as`", () => {
    expect(twice('import { a, b } from "x";\nimport { c as a } from "y";')).toEqual(["a"]);
  });
});
