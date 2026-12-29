import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";

const WEB = path.resolve(import.meta.dirname, "../../web");
/** @param {string} d @returns {string[]} */
const walk = d =>
  fs
    .readdirSync(d, { withFileTypes: true })
    .flatMap(e => (e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]));
// src/shared/types.js holds only JSDoc type definitions for the type check; nothing imports it at run time, so it is
// not shipped.
const srcFiles = walk(path.join(WEB, "src"))
  .map(f => path.relative(WEB, f).split(path.sep).join("/"))
  .filter(f => f !== "src/shared/types.js");

describe("every module the page can import is shipped", () => {
  it("is listed in the service worker, so the Home Screen app works offline", () => {
    const sw = fs.readFileSync(path.join(WEB, "sw.js"), "utf8");
    for (const f of srcFiles) expect(sw, `${f} missing from sw.js`).toContain(`"${f}"`);
  });
  it("the models and the runtime are listed in the service worker as well", () => {
    const sw = fs.readFileSync(path.join(WEB, "sw.js"), "utf8");
    const files = [
      ...walk(path.join(WEB, "models")).filter(f => f.endsWith(".task")),
      ...walk(path.join(WEB, "vendor/mediapipe")).filter(f => /\.(mjs|js|wasm)$/.test(f)),
    ].map(f => path.relative(WEB, f).split(path.sep).join("/"));
    expect(files.length).toBeGreaterThanOrEqual(7);
    for (const f of files) expect(sw, `${f} missing from sw.js`).toContain(`"${f}"`);
  });
  it("is covered by the Android asset copy", () => {
    const gradle = fs.readFileSync(path.resolve(import.meta.dirname, "../../app/webapp/build.gradle.kts"), "utf8");
    expect(gradle).toContain('"src/**"');
  });
  it("every import in the code points at a file that exists", () => {
    let seen = 0;
    for (const f of srcFiles) {
      for (const m of fs.readFileSync(path.join(WEB, f), "utf8").matchAll(/^import [^;]*? from "(\.[^"]+)"/gms)) {
        seen++;
        expect(fs.existsSync(path.join(WEB, path.dirname(f), m[1])), `${m[1]} in ${f}`).toBe(true);
      }
    }
    expect(seen).toBeGreaterThan(500);
  });
  it("the page starts the app, and every style sheet it links is there and kept for offline use", () => {
    const html = fs.readFileSync(path.join(WEB, "index.html"), "utf8");
    const sw = fs.readFileSync(path.join(WEB, "sw.js"), "utf8");
    expect(html).toContain('<script type="module" src="src/app/main.js"></script>');
    const linked = [...html.matchAll(/href="(styles\/[^"]+)"/g)].map(m => m[1]);
    const there = fs.readdirSync(path.join(WEB, "styles")).map(f => `styles/${f}`);
    expect([...linked].sort()).toEqual(there.sort());
    for (const f of linked) expect(sw).toContain(`"${f}"`);
  });
});
