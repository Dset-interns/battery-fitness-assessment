import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";

const WEB = path.resolve(import.meta.dirname, "../../ios/iphone-pwa");
/** @param {string} d @returns {string[]} */
const walk = d => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]);
// src/core/types.js holds only JSDoc type definitions for the type check; nothing imports it at run time, so it is not shipped.
const srcFiles = walk(path.join(WEB, "src")).map(f => path.relative(WEB, f).split(path.sep).join("/")).filter(f => f !== "src/core/types.js");

describe("every module the page can import is shipped", () => {
  it("is listed in the service worker, so the Home Screen app works offline", () => {
    const sw = fs.readFileSync(path.join(WEB, "sw.js"), "utf8");
    for (const f of srcFiles) expect(sw, `${f} missing from sw.js`).toContain(`"${f}"`);
  });
  it("the models and the runtime are listed in the service worker as well", () => {
    const sw = fs.readFileSync(path.join(WEB, "sw.js"), "utf8");
    const files = [...walk(path.join(WEB, "models")).filter(f => f.endsWith(".task")), ...walk(path.join(WEB, "vendor/mediapipe")).filter(f => /\.(mjs|js|wasm)$/.test(f))]
      .map(f => path.relative(WEB, f).split(path.sep).join("/"));
    expect(files.length).toBeGreaterThanOrEqual(7);
    for (const f of files) expect(sw, `${f} missing from sw.js`).toContain(`"${f}"`);
  });
  it("is covered by the Android asset copy", () => {
    const gradle = fs.readFileSync(path.resolve(import.meta.dirname, "../../app/webapp/build.gradle.kts"), "utf8");
    expect(gradle).toContain('"src/**"');
  });
  it("every import in index.html points at a file that exists", () => {
    const html = fs.readFileSync(path.join(WEB, "index.html"), "utf8");
    const imports = [...html.matchAll(/from "\.\/(src\/[^"]+)"/g)].map(m => m[1]);
    expect(imports.length).toBeGreaterThan(0);
    for (const f of imports) expect(fs.existsSync(path.join(WEB, f)), `${f} does not exist`).toBe(true);
  });
});
