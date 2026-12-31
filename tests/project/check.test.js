// What the quick check runs for which change (tools/dev/check.mjs).
import { describe, it, expect } from "vitest";
import { plan } from "../../tools/dev/check.mjs";

const names = (/** @type {string[]} */ changed) => plan(changed, ["tests/wiring/a.test.js"]).map(s => s.name);

describe("the quick check", () => {
  it("app code: its style, the tests that use it and the tests that read it as text", () => {
    expect(names(["web/src/app/render.js"])).toEqual(["code style", "tests of the changed files", "order and wiring"]);
  });
  it("a style sheet: only order and wiring", () => {
    expect(names(["web/styles/lit.css"])).toEqual(["order and wiring"]);
  });
  it("a test: only itself; a document or nothing: no test", () => {
    expect(names(["tests/data/a.test.js"])).toEqual(["code style", "tests of the changed files"]);
    expect(names(["README.md"])).toEqual([]);
    expect(names([])).toEqual([]);
  });
});
