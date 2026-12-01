import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "..");
const WEB = path.join(ROOT, "ios/iphone-pwa");
const read = p => fs.readFileSync(path.join(ROOT, p), "utf8");
const walk = d => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]);
// Everything the app serves from its own files, except the third-party runtime (vendor/) and binary model files.
const shipped = [...["index.html", "probe.html", "a4_marker.html", "sw.js", "manifest.json"].map(f => path.join(WEB, f)), ...walk(path.join(WEB, "src")), ...walk(path.join(WEB, "models")).filter(f => /\.(md|js)$/.test(f))];
const ALLOWED_URL = /^http:\/\/www\.w3\.org\//;       // an SVG namespace is a name, not a request
const urlsIn = text => [...text.matchAll(/https?:\/\/[^\s"'`)<>]+/g)].map(m => m[0]);

describe("nothing the app ships can load from the network (Concept Note 7.1 and 7.3)", () => {
  it("has no remote URL in the page, the probe, the service worker, the manifest or the modules", () => {
    const bad = [];
    for (const f of shipped.filter(f => !f.endsWith(".md"))) for (const u of urlsIn(fs.readFileSync(f, "utf8"))) if (!ALLOWED_URL.test(u)) bad.push(`${path.relative(ROOT, f)}: ${u}`);
    expect(bad).toEqual([]);
  });
  it("no CDN, no OCR engine and no remote model is mentioned in the page", () => {
    const html = read("ios/iphone-pwa/index.html");
    for (const word of ["jsdelivr", "googleapis", "unpkg", "cdnjs", "tesseract"]) expect(html.toLowerCase(), word).not.toContain(word);
  });
  it("the pose loader has no fallback to a remote copy", () => {
    const html = read("ios/iphone-pwa/index.html");
    expect(html).toContain("fetchVerified(APP_BASE + m.file, m)");
    expect(html).not.toMatch(/import\(\s*`?https?:/);
  });
  it("the page carries a Content Security Policy that only allows its own files and an https sync server", () => {
    const m = read("ios/iphone-pwa/index.html").match(/http-equiv="Content-Security-Policy" content="([^"]+)"/);
    expect(m).not.toBeNull();
    const csp = Object.fromEntries(m[1].split(";").map(s => s.trim()).filter(Boolean).map(s => { const [k, ...v] = s.split(/\s+/); return [k, v]; }));
    expect(csp["default-src"]).toEqual(["'self'"]);
    expect(csp["object-src"]).toEqual(["'none'"]);
    expect(csp["connect-src"]).toEqual(["'self'", "https:"]);
    expect(csp["script-src"]).toEqual(["'self'", "'unsafe-inline'", "'wasm-unsafe-eval'"]);
    expect(m[1]).not.toMatch(/\*|http:(?!\/\/)/);
  });
  it("the service worker caches the models, and the Android build verifies and copies them", () => {
    const sw = read("ios/iphone-pwa/sw.js"), g = read("app/webapp/build.gradle.kts");
    for (const f of ["models/pose_landmarker_full.task", "models/pose_landmarker_lite.task", "src/models/verify.js", "src/models/manifest.js"]) expect(sw).toContain(`"${f}"`);
    expect(g).toContain("verifyModelChecksums"); expect(g).toContain("dependsOn(verifyModelChecksums)"); expect(g).toContain('"models/**"');
    expect(read("ios/webapp/scripts/copy-web.sh")).toContain("models/pose_landmarker_full.task");
  });
  it("there is no script that downloads models", () => {
    expect(fs.existsSync(path.join(WEB, "fetch_vendor.py"))).toBe(false);
  });
});
