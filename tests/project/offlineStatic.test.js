// Nothing the app ships can load from the network, and the privacy texts say so.
import { appText } from "../helpers/source.js";
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { present } from "../helpers/narrow.js";

const ROOT = path.resolve(import.meta.dirname, "../..");
const WEB = path.join(ROOT, "web");
/** @param {string} p */
const read = p => fs.readFileSync(path.join(ROOT, p), "utf8");
/** @param {string} d @returns {string[]} */
const walk = d =>
  fs
    .readdirSync(d, { withFileTypes: true })
    .flatMap(e => (e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]));
// Everything the app serves from its own files, except the third-party runtime (vendor/) and binary model files.
const shipped = [
  ...["index.html", "probe.html", "a4_marker.html", "sw.js", "manifest.json"].map(f => path.join(WEB, f)),
  ...walk(path.join(WEB, "src")),
  ...walk(path.join(WEB, "styles")),
  ...walk(path.join(WEB, "models")).filter(f => /\.(md|js)$/.test(f)),
];
const ALLOWED_URL = /^http:\/\/www\.w3\.org\//; // an SVG namespace is a name, not a request
/** @param {string} text */
const urlsIn = text => [...text.matchAll(/https?:\/\/[^\s"'`)<>]+/g)].map(m => m[0]);

describe("nothing the app ships can load from the network (Concept Note 7.1 and 7.3)", () => {
  it("has no remote URL in the page, the probe, the service worker, the manifest or the modules", () => {
    const bad = /** @type {string[]} */ ([]);
    for (const f of shipped.filter(f => !f.endsWith(".md")))
      for (const u of urlsIn(fs.readFileSync(f, "utf8")))
        if (!ALLOWED_URL.test(u)) bad.push(`${path.relative(ROOT, f)}: ${u}`);
    expect(bad).toEqual([]);
  });
  it("no CDN, no OCR engine and no remote model is mentioned in the page", () => {
    const html = appText();
    for (const word of ["jsdelivr", "googleapis", "unpkg", "cdnjs", "tesseract"])
      expect(html.toLowerCase(), word).not.toContain(word);
  });
  it("the pose loader has no fallback to a remote copy", () => {
    const html = appText();
    expect(html).toContain("fetchVerified(APP_BASE + m.file, m)");
    expect(html).not.toMatch(/import\(\s*`?https?:/);
  });
  it("the page carries a Content Security Policy that only allows its own files and an https sync server", () => {
    const m = read("web/index.html").match(/http-equiv="Content-Security-Policy"\s+content="([^"]+)"/);
    expect(m).not.toBeNull();
    const csp = Object.fromEntries(
      present(m)[1]
        .split(";")
        .map(s => s.trim())
        .filter(Boolean)
        .map(s => {
          const [k, ...v] = s.split(/\s+/);
          return [k, v];
        }),
    );
    expect(csp["default-src"]).toEqual(["'self'"]);
    expect(csp["object-src"]).toEqual(["'none'"]);
    expect(csp["connect-src"]).toEqual(["'self'", "https:"]);
    expect(csp["script-src"]).toEqual(["'self'", "'unsafe-inline'", "'wasm-unsafe-eval'"]);
    expect(present(m)[1]).not.toMatch(/\*|http:(?!\/\/)/);
  });
  it("the service worker caches the models, and the Android build verifies and copies them", () => {
    const sw = read("web/sw.js"),
      g = read("app/webapp/build.gradle.kts");
    for (const f of [
      "models/pose_landmarker_full.task",
      "models/pose_landmarker_lite.task",
      "src/vision/modelVerify.js",
      "src/vision/modelManifest.js",
    ])
      expect(sw).toContain(`"${f}"`);
    expect(g).toContain("verifyModelChecksums");
    expect(g).toContain("dependsOn(verifyModelChecksums)");
    expect(g).toContain('"models/**"');
    expect(read("ios/webapp/scripts/copy-web.sh")).toContain("models/pose_landmarker_full.task");
  });
  it("there is no script that downloads models", () => {
    expect(fs.existsSync(path.join(WEB, "fetch_vendor.py"))).toBe(false);
  });
});

describe("privacy statements match behaviour (FSR 9, Concept Note 7.1)", () => {
  const html = () => appText();
  it("no screen says video is 'never uploaded' or 'not uploaded' while an opt-in upload exists", () => {
    expect(html()).not.toMatch(/never uploaded|not uploaded|कभी अपलोड नहीं|अपलोड नहीं हुआ/);
  });
  it("the settings note, the PDF footer, the consent and the About screen all say video stays on the phone unless the assessor chooses to upload", () => {
    const home = read("web/src/ui/screens/settingsPage.js"),
      h = html() + home; // under "Offline and video" on the settings page; the home page is a plain start page
    expect(home).toContain("stays on this phone unless you choose to upload it to the SAI or NeGD servers");
    expect(html(), "the About screen").toContain(
      "stays on this phone unless you choose to upload it to the SAI or NeGD servers",
    ); // the old home page had the sentence twice, once for each offline state; the new one says it once, always
    expect(h).toContain("leaves the phone only if the assessor chooses to upload it to the SAI or NeGD servers");
    expect(h).toContain(
      "It stays on that phone unless the assessor chooses to upload it to the SAI or NeGD servers. It is never sent to a commercial cloud service.",
    );
  });
  it("the consent names the location, its purpose and its retention, in both languages, and the version was raised", () => {
    const h = html();
    expect(h).toContain('{ k: "location", req: false, en: "Optional: the phone\'s location (GPS)');
    expect(h).toContain("same audit period"); // retention
    expect(h).toContain("to show where the test was done"); // purpose
    expect(h).toContain("लोकेशन (GPS)"); // Hindi
    expect(h).toContain("const CONSENT_V = 2;");
  });
  it("the location choice is stored with the consent and sent to the server, which accepts it", () => {
    const h = html();
    expect(h).toContain("location: !!C.location }");
    expect(h).toContain("location: !!c.items.location }");
    expect(read("backend/app/schemas.py")).toMatch(/location: bool = Field\(\s*False/);
  });
  it("the consent text in the docs is the text the app shows", () => {
    const doc = read("docs/DATA_PROTECTION.md");
    expect(doc).toContain("It stays on that phone unless the assessor chooses to");
    expect(doc).toContain("Optional: the phone's location (GPS)");
  });
});
