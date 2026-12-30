// Standard: no empty catch and no empty promise handler. A failure is logged (structured) and, where the user is
// affected, said in both languages.
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";

const WEB = path.resolve(import.meta.dirname, "../../web");
/** @param {string} d @returns {string[]} */
const walk = d =>
  fs
    .readdirSync(d, { withFileTypes: true })
    .flatMap(e => (e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]));
const files = [
  path.join(WEB, "index.html"),
  path.join(WEB, "sw.js"),
  ...walk(path.join(WEB, "src")).filter(f => f.endsWith(".js")),
];
const EMPTY_CATCH = /catch\s*(?:\(\s*\w*\s*\))?\s*\{\s*(?:\/\*[^*]*(?:\*(?!\/)[^*]*)*\*\/\s*|\/\/[^\n]*\n\s*)*\}/g;
const EMPTY_HANDLER = /\.catch\(\s*(?:\(\s*\w*\s*\)|\w+)\s*=>\s*(?:null|undefined|\{\s*\})\s*\)/g;

describe("no swallowed errors", () => {
  for (const f of files) {
    it(`${path.relative(WEB, f)} has no empty catch and no empty promise handler`, () => {
      const text = fs.readFileSync(f, "utf8");
      const bad = [...text.matchAll(EMPTY_CATCH), ...text.matchAll(EMPTY_HANDLER)].map(
        m => text.slice(0, m.index).split("\n").length + ": " + m[0].slice(0, 60),
      );
      expect(bad).toEqual([]);
    });
  }
  it("the detector sees the shapes it is meant to find", () => {
    expect("try { x() } catch (e) { }".match(EMPTY_CATCH)).not.toBeNull();
    expect("try { x() } catch { /* ignore */ }".match(EMPTY_CATCH)).not.toBeNull();
    expect("p.catch(() => { })".match(EMPTY_HANDLER)).not.toBeNull();
    expect("p.catch(() => null)".match(EMPTY_HANDLER)).not.toBeNull();
    expect('try { x() } catch (e) { logEvent("warn", "X") }'.match(EMPTY_CATCH)).toBeNull();
  });
});
