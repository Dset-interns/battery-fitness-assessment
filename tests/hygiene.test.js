// The release-hygiene checks (tools/release/hygiene.mjs) on small examples: what they must catch and what they must leave alone.
import { describe, it, expect } from "vitest";
import { createHash } from "node:crypto";
// The fake secrets below are assembled at run time so that this file does not itself look like a leak to the scan it tests.
const PEM = (kind = "") => "-----BEGIN " + kind + "PRIVATE KEY" + "-----";
const AWS = "AKIA" + "ABCDEFGHIJKLMNOP";
/** @param {string} key @param {string} v */
const PASS = (key, v) => key + "Password" + v;
import { findSecrets, forbiddenFiles, missingIgnores, remoteUrls, manifestProblems, packageProblems, checksumProblems, apkReader, ALLOWED_PERMISSIONS } from "../tools/release/hygiene.mjs";
import { makeZip } from "./helpers/zip.js";

describe("findSecrets", () => {
  it("finds a private key block anywhere, even in a document", () => {
    expect(findSecrets("a.txt", "x\n" + PEM() + "\nabc")).toHaveLength(1);
    expect(findSecrets("docs/x.md", PEM("RSA "))).toHaveLength(1);
  });
  it("finds a quoted keystore password in code, and an unquoted one in a properties file", () => {
    expect(findSecrets("x.kts", PASS("store", ' = "hunter2x"'))).toHaveLength(1);
    expect(findSecrets("keystore.properties", PASS("store", "=hunter2x") + "\nkeyAlias=a")).toHaveLength(1);
  });
  it("does not flag code that reads the password from somewhere else", () => {
    expect(findSecrets("build.gradle.kts", PASS("store", " = signStorePassword") + "\n" + PASS("key", " = signKeyPassword"))).toEqual([]);
    expect(findSecrets("keystore.properties", PASS("store", "="))).toEqual([]);
  });
  it("does not flag a placeholder shown in a document or an example file", () => {
    expect(findSecrets("app/BUILD.md", PASS("store", "=<your password>"))).toEqual([]);
    expect(findSecrets("keystore.properties.example", PASS("store", "=changeme"))).toEqual([]);
  });
  it("finds an AWS key id and a long API key", () => {
    expect(findSecrets("a.js", "const k = '" + AWS + "'")).toHaveLength(1);
    expect(findSecrets("a.js", "const api" + "Key = \"abcdefghijklmnopqrstuvwxyz123456\"")).toHaveLength(1);
  });
  it("finds nothing in ordinary code", () => { expect(findSecrets("a.js", "const key = hash(x); // the device key comes from the server")).toEqual([]); });
});

describe("forbiddenFiles", () => {
  it("names a tracked keystore, a keystore.properties and a .env file, and allows an example", () => {
    expect(forbiddenFiles(["app/release.jks", "app/keystore.properties", ".env", "x/.env.local", "a.p12", "app/keystore.properties.example", "src/a.js"]).map(m => m.split(":")[0]))
      .toEqual(["app/release.jks", "app/keystore.properties", ".env", "x/.env.local", "a.p12"]);
  });
});

describe("missingIgnores", () => {
  it("is empty when everything is listed, and names what is missing", () => {
    const all = "*.mp4\n*.mov\n*.jks\n*.keystore\nkeystore.properties\n.env\n";
    expect(missingIgnores(all)).toEqual([]);
    expect(missingIgnores("*.mp4\n")).toHaveLength(5);
  });
});

describe("remoteUrls", () => {
  it("flags a remote address and leaves the SVG namespace and localhost alone", () => {
    expect(remoteUrls("a.js", 'fetch("https://cdn.example.com/x.js")')).toHaveLength(1);
    expect(remoteUrls("a.js", 'xmlns="http://www.w3.org/2000/svg" http://localhost:8000 http://127.0.0.1/x')).toEqual([]);
  });
});

describe("manifestProblems", () => {
  const ok = '<manifest><uses-permission android:name="android.permission.CAMERA"/><uses-permission android:name="android.permission.INTERNET"/><application android:allowBackup="false" android:usesCleartextTraffic="false"/></manifest>';
  it("accepts the camera and the internet only", () => { expect(manifestProblems(ok)).toEqual([]); });
  it("names an extra permission, a backup that is allowed and cleartext traffic", () => {
    expect(manifestProblems(ok.replace("</manifest>", '<uses-permission android:name="android.permission.READ_CONTACTS"/></manifest>'))).toHaveLength(1);
    expect(manifestProblems(ok.replace('allowBackup="false"', 'allowBackup="true"'))).toHaveLength(1);
    expect(manifestProblems(ok.replace('usesCleartextTraffic="false"', ""))).toHaveLength(1);
  });
  it("the allowed list holds only what the app needs", () => { expect([...ALLOWED_PERMISSIONS].sort()).toEqual(["android.permission.ACCESS_FINE_LOCATION", "android.permission.CAMERA", "android.permission.INTERNET"]); });
});

describe("packageProblems", () => {
  it("accepts pinned tools and no runtime dependencies", () => { expect(packageProblems({ devDependencies: { a: "1.2.3" } })).toEqual([]); });
  it("names a runtime dependency and a range", () => {
    expect(packageProblems({ dependencies: { x: "1.0.0" } })).toHaveLength(1);
    expect(packageProblems({ devDependencies: { a: "^1.2.3", b: "~2.0.0", c: "latest" } })).toHaveLength(3);
  });
});

describe("checksumProblems", () => {
  /** @param {string} b */
  const h = b => createHash("sha256").update(b).digest("hex");
  /** @type {Record<string, Buffer>} */
  const files = { "m/a.bin": Buffer.from("aaa"), "m/b.bin": Buffer.from("bbb") };
  /** @param {string} f */
  const read = f => files[f] || null;
  it("accepts matching files", () => { expect(checksumProblems("m", `${h("aaa")}  a.bin\n${h("bbb")} *b.bin\n`, read)).toEqual([]); });
  it("names a changed file, a missing file and an unreadable line", () => {
    expect(checksumProblems("m", `${h("zzz")}  a.bin`, read)).toHaveLength(1);
    expect(checksumProblems("m", `${h("aaa")}  gone.bin`, read)).toHaveLength(1);
    expect(checksumProblems("m", "not a checksum line", read)).toHaveLength(1);
  });
});

describe("test hooks must not ship", () => {
  it("finds each test-hook marker in a web file and leaves ordinary code alone", async () => {
    const { testHookProblems, TEST_HOOK_MARKERS } = await import("../tools/release/hygiene.mjs");
    for (const m of TEST_HOOK_MARKERS) expect(testHookProblems("index.html", `x ${m} y`)).toHaveLength(1);
    expect(testHookProblems("index.html", "const detect = poseLandmarker.detectForVideo(video, ts);")).toEqual([]);
  });
  it("finds a test-only file inside an APK, and a marker inside its web assets, but not in other entries", async () => {
    const { apkTestHookProblems } = await import("../tools/release/hygiene.mjs");
    /** @type {Record<string, string>} */
    const text = { "assets/www/index.html": "ok", "assets/www/src/a.js": "window.__e2ePose = 1" };
    const p = apkTestHookProblems(["assets/www/index.html", "assets/www/src/a.js", "assets/www/e2e/helpers/fakePose.mjs", "assets/www/x/clip.mjpeg", "classes.dex", "resources.arsc"], n => text[n] || "");
    expect(p.filter(m => /__e2ePose/.test(m))).toHaveLength(1);
    expect(p.filter(m => /test-only file/.test(m))).toHaveLength(2);
    expect(apkTestHookProblems(["assets/www/index.html", "classes.dex"], () => "fine")).toEqual([]);
  });
  it("reads a real zip the way it reads an APK: the command line fails when the zip holds a hook and passes when it does not", async () => {
    const fs = await import("node:fs"), os = await import("node:os"), path = await import("node:path"), cp = await import("node:child_process");
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "apk-")), www = path.join(dir, "assets/www");
    fs.mkdirSync(path.join(www, "src"), { recursive: true });
    fs.writeFileSync(path.join(www, "index.html"), "<html></html>"); fs.writeFileSync(path.join(www, "src/a.js"), "export const a = 1;");
    // The archive is made here, not with a `zip` program (there is none on Windows): tests/helpers/zip.js.
    /** @param {string} name */
    const make = name => { fs.writeFileSync(path.join(dir, name), makeZip({ "assets/www/index.html": fs.readFileSync(path.join(www, "index.html")), "assets/www/src/a.js": fs.readFileSync(path.join(www, "src/a.js")) })); return path.join(dir, name); };
    const clean = make("clean.apk");
    fs.writeFileSync(path.join(www, "src/a.js"), "window.__e2ePose = () => 1;");
    const dirty = make("dirty.apk");
    const cli = path.resolve(import.meta.dirname, "../tools/release/hygiene.mjs");
    /** @param {string} apk */
    const run = apk => cp.spawnSync("node", [cli, "--apk", apk], { encoding: "utf8" });
    const a = run(clean), b = run(dirty);
    expect(b.status).toBe(1); expect(b.stdout).toMatch(/__e2ePose/);
    expect(a.stdout).toMatch(/has no test hook/); expect(a.stdout).not.toMatch(/__e2ePose/);
    expect(a.status).toBe(0);
  });
});

describe("apkReader: the APK is read without an unzip program", () => {
  /** @param {Buffer} bytes @returns {Promise<string>} the path of a temporary file holding them */
  const onDisk = async bytes => { const fs = await import("node:fs"), os = await import("node:os"), path = await import("node:path"); const f = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "apk-")), "x.apk"); fs.writeFileSync(f, bytes); return f; };
  const files = { "assets/www/index.html": "<html>नमस्ते</html>", "assets/www/src/a.js": "export const a = 1;\n".repeat(200), "classes.dex": Buffer.from([0, 1, 2, 255]) };

  it("lists every entry and reads stored entries as they were written", async () => {
    const r = apkReader(await onDisk(makeZip(files)));
    expect(r.entries).toEqual(Object.keys(files));
    expect(r.readText("assets/www/index.html")).toBe(files["assets/www/index.html"]);
    expect(r.readText("assets/www/src/a.js")).toBe(files["assets/www/src/a.js"]);
  });
  it("reads deflated entries, the form the web files have in a real APK", async () => {
    const zip = makeZip(files, { deflate: true });
    expect(zip.length).toBeLessThan(makeZip(files).length);      // the long file really was compressed
    const r = apkReader(await onDisk(zip));
    expect(r.entries).toEqual(Object.keys(files));
    expect(r.readText("assets/www/src/a.js")).toBe(files["assets/www/src/a.js"]);
    expect(r.readText("assets/www/index.html")).toBe(files["assets/www/index.html"]);
  });
  it("an archive with no entry is listed as empty", async () => { expect(apkReader(await onDisk(makeZip({}))).entries).toEqual([]); });
  it("a file that is missing, empty or not a zip throws: it is never read as an APK with nothing in it", async () => {
    expect(() => apkReader("/no/such/file.apk")).toThrow();
    expect(() => apkReader(/** @type {any} */ (undefined))).toThrow();
    for (const bytes of [Buffer.alloc(0), Buffer.from("this is not an archive at all, only some text"), Buffer.alloc(4096)]) {
      const f = await onDisk(bytes);
      expect(() => apkReader(f), String(bytes.length)).toThrow(/not a zip archive/);
    }
  });
  it("a cut-off or damaged archive throws when it is listed or when the damaged entry is read", async () => {
    const whole = makeZip(files);
    const noDirectory = Buffer.concat([whole.subarray(0, 40), whole.subarray(whole.length - 22)]);      // the end record points at a directory that is gone
    const f1 = await onDisk(noDirectory);
    expect(() => apkReader(f1)).toThrow();
    const brokenHeader = Buffer.from(whole); brokenHeader.writeUInt32LE(0, 0);                         // the first entry's local header no longer starts with its signature
    const r = apkReader(await onDisk(brokenHeader));
    expect(() => r.readText("assets/www/index.html")).toThrow(/local header is damaged/);
    expect(r.readText("assets/www/src/a.js")).toBe(files["assets/www/src/a.js"]);                       // the others are still readable
  });
  it("an entry that is not in the archive, or is packed in a way that cannot be read, throws: it is never read as empty text", async () => {
    const r = apkReader(await onDisk(makeZip(files)));
    expect(() => r.readText("assets/www/missing.js")).toThrow(/no such entry/);
    const odd = apkReader(await onDisk(makeZip(files, { method: 12 })));
    expect(() => odd.readText("assets/www/index.html")).toThrow(/compression method 12 is not supported/);
  });
  it("the command line reports an unreadable APK as a failure, not as a pass", async () => {
    const cp = await import("node:child_process"), path = await import("node:path");
    const cli = path.resolve(import.meta.dirname, "../tools/release/hygiene.mjs");
    const r = cp.spawnSync("node", [cli, "--apk", await onDisk(Buffer.from("not an archive"))], { encoding: "utf8" });
    expect(r.status).toBe(1);
    expect(r.stdout).toMatch(/FAIL\s+release APK can be read/);
    expect(r.stdout).not.toMatch(/has no test hook/);
  });
});
