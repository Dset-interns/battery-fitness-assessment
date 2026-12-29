#!/usr/bin/env node
// Release hygiene: the checks that must hold before any build is handed over. Part of `npm run verify`.
//
//   node tools/release/hygiene.mjs            runs every check on the repository, prints one line each, exits 1 if
// any fails
//
// What it checks (each is a small pure function, tested in tests/project/hygiene.test.js):
//   - no secrets in tracked files (private keys, keystore passwords, API keys) and no tracked keystore or .env file;
//   - .gitignore keeps keystores, passwords and athlete media out of the repository;
//   - the web code that ships makes no request to a remote address (offline requirement; the CSP forbids it too);
//   - the Android manifest asks for the permissions the app needs and no more, forbids backup and cleartext traffic;
//   - nothing in package.json ships (no runtime dependencies) and every tool version is pinned exactly;
//   - the pose models and the runtime match their SHA256SUMS;
//   - the debug-only sit-up angle trace (web/debug) is not in the shipped web code, is not copied by the release
// build and is not in the APK;
//   - no test hook is in the shipped web code, and (given the release APK, `--apk path`, or automatically when one
// has been built) none is in the APK:
//     the pose-landmark injection of the end-to-end tests lives under e2e/ only and is served by the test, never by
// the app.
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import fs from "node:fs";
import { pathToFileURL } from "node:url";
import path from "node:path";
import zlib from "node:zlib";

const ROOT = path.resolve(import.meta.dirname, "../..");

/** The permissions the Android app may ask for. Add one here only with a reason in the comment. */
export const ALLOWED_PERMISSIONS = Object.freeze([
  "android.permission.CAMERA", // the camera records and analyses each attempt
  "android.permission.INTERNET", // sync to the programme server only; the battery works without it
  "android.permission.ACCESS_FINE_LOCATION", // the optional location sidecar, read only for a person who ticked the location item of the consent (not yet in the manifest: Maushmi)
]);

const SECRET_PATTERNS = /** @type {Array<[string, RegExp]>} */ ([
  ["private key", /-----BEGIN (?:RSA |EC |DSA |OPENSSH |ENCRYPTED )?PRIVATE KEY-----/],
  ["keystore password", /\b(?:store|key)Password\s*[=:]\s*["'][^"'\s]{3,}["']/i],
  ["AWS access key id", /\bAKIA[0-9A-Z]{16}\b/],
  ["API key or secret", /\b(?:api[_-]?key|secret[_-]?key|auth[_-]?token)\s*[:=]\s*["'][A-Za-z0-9_\-]{20,}["']/i],
]);
/** In a properties-style file a password is written without quotes: `storePassword=abc`. */
const PROPERTIES_PASSWORD = /^\s*(?:store|key)Password\s*=\s*[^\s#$"'][^\s#]*\s*$/im;
const PROPERTIES_FILE = /\.(?:properties|env|cfg|ini|txt)$|(?:^|\/)\.env(?:\..*)?$/i;
const FORBIDDEN_FILE = /(?:^|\/)(?:\.env(?:\..*)?|keystore\.properties|[^/]+\.(?:jks|keystore|p12|pfx))$/i;
/** Files where a password-looking value is a placeholder that documents the format, not a secret. */
const EXAMPLE_FILE = /(?:\.example|\.sample|\.md)$/i;

/**
 * Secrets in one file's text. A `.md` or `.example` file may show the format with a placeholder, so only private keys
 * are looked for there.
 * @param {string} file  repository-relative path
 * @param {string} text
 * @returns {string[]} one message per finding
 */
export function findSecrets(file, text) {
  const out = [];
  for (const [what, re] of SECRET_PATTERNS) {
    if (EXAMPLE_FILE.test(file) && what !== "private key") continue;
    if (re.test(text)) out.push(`${file}: looks like a ${what}`);
  }
  if (PROPERTIES_FILE.test(file) && !EXAMPLE_FILE.test(file) && PROPERTIES_PASSWORD.test(text))
    out.push(`${file}: looks like a keystore password`);
  return out;
}

/** @param {string[]} files tracked paths @returns {string[]} */
export function forbiddenFiles(files) {
  return files
    .filter(f => FORBIDDEN_FILE.test(f) && !/\.example$/i.test(f))
    .map(f => `${f}: a keystore, password or .env file must never be tracked`);
}

/**
 * A tracked symlink points outside the repository (or at itself in another checkout), so it dangles or collides with
 * a real directory elsewhere. The worktree
 * set-up links (node_modules, .cache, backend/.venv) are the usual culprits.
 * @param {string} lsFilesStage the output of `git ls-files -s`: "<mode> <sha> <stage>\t<path>" per line @returns
 * {string[]}
 */
export function trackedSymlinks(lsFilesStage) {
  return lsFilesStage
    .split("\n")
    .filter(l => l.startsWith("120000 "))
    .map(
      l =>
        `${l.slice(l.indexOf("\t") + 1)}: a symbolic link is tracked (mode 120000); remove it from the index and ignore it`,
    );
}

/** @param {string} gitignore @returns {string[]} */
export function missingIgnores(gitignore) {
  const lines = new Set(gitignore.split(/\r?\n/).map(l => l.trim()));
  const need = [
    "*.mp4",
    "*.mov",
    "*.jks",
    "*.keystore",
    "keystore.properties",
    ".env",
    "validation_work/",
    "situp_trace_*.csv",
  ];
  return need
    .filter(
      n =>
        ![...lines].some(l => l === n || l === "**/" + n || l === "/" + n || l === "app/" + n || l.endsWith("/" + n)),
    )
    .map(n => `.gitignore does not list ${n}`);
}

/**
 * Remote addresses in shipped web code. Namespace identifiers (w3.org) are not requests; localhost is the device
 * itself.
 * @param {string} file @param {string} text @returns {string[]}
 */
export function remoteUrls(file, text) {
  const out = [];
  for (const m of text.matchAll(/https?:\/\/[A-Za-z0-9._~:/?#@!$&'()*+,;=%-]+/g)) {
    const u = m[0];
    if (/^https?:\/\/(?:www\.w3\.org\/|localhost\b|127\.0\.0\.1\b)/.test(u)) continue;
    out.push(`${file}: remote address ${u}`);
  }
  return out;
}

/** @param {string} xml the AndroidManifest.xml text @returns {string[]} */
export function manifestProblems(xml) {
  const out = [],
    asked = [...xml.matchAll(/<uses-permission[^>]*android:name="([^"]+)"/g)].map(m => m[1]);
  for (const p of asked)
    if (!ALLOWED_PERMISSIONS.includes(p)) out.push(`manifest asks for ${p}, which is not in the allowed list`);
  if (!/android:allowBackup="false"/.test(xml)) out.push('manifest must set android:allowBackup="false"');
  if (!/android:usesCleartextTraffic="false"/.test(xml))
    out.push('manifest must set android:usesCleartextTraffic="false"');
  return out;
}

/** @param {{dependencies?: object, devDependencies?: Record<string,string>}} pkg @returns {string[]} */
export function packageProblems(pkg) {
  const out = [];
  if (pkg.dependencies && Object.keys(pkg.dependencies).length)
    out.push("package.json has runtime dependencies: nothing from npm ships with the app");
  for (const [name, v] of Object.entries(pkg.devDependencies || {}))
    if (!/^\d+\.\d+\.\d+$/.test(v)) out.push(`devDependency ${name} is not pinned exactly (${v})`);
  return out;
}

/**
 * Check the files listed in a SHA256SUMS against their contents.
 * @param {string} dir @param {string} sums text of SHA256SUMS @param {(file: string) => Buffer|null} read @returns
 * {string[]}
 */
export function checksumProblems(dir, sums, read) {
  const out = [];
  for (const line of sums.split(/\r?\n/).filter(l => l.trim())) {
    const m = /^([0-9a-f]{64})\s+\*?(.+)$/.exec(line.trim());
    if (!m) {
      out.push(`${dir}/SHA256SUMS: cannot read the line "${line}"`);
      continue;
    }
    const bytes = read(path.posix.join(dir, m[2])); // repository paths use "/" on every system (path.join gives "\\" on Windows)
    if (!bytes) out.push(`${dir}/${m[2]}: listed in SHA256SUMS but missing`);
    else if (createHash("sha256").update(bytes).digest("hex") !== m[1])
      out.push(`${dir}/${m[2]}: does not match SHA256SUMS`);
  }
  return out;
}

/**
 * Markers of the test-side injection (e2e/helpers/fakePose.mjs and the like). None may appear in anything that
 * ships.
 */
export const TEST_HOOK_MARKERS = Object.freeze([
  "__e2ePose",
  "__BFA_TEST",
  "fakePose",
  "FAKE_VISION_BUNDLE",
  "use-file-for-fake-video-capture",
  "SITUP_TRACE_V1",
]); // the last is the first line of the debug-only sit-up angle trace (web/debug/situpTrace.js): it must never be in shipped code
/** Paths that must not be inside the release APK's web assets. */
const TEST_ONLY_PATH = /(?:^|\/)(?:e2e|fixtures|testing|tests|debug)\/|\.(?:mjpeg|y4m)$/i;

/**
 * Test hooks in one file's text.
 * @param {string} file @param {string} text @returns {string[]}
 */
export function testHookProblems(file, text) {
  return TEST_HOOK_MARKERS.filter(m => text.includes(m)).map(m => `${file}: contains the test-hook marker "${m}"`);
}

/**
 * Test hooks in the release APK: entries that are test-only paths, and text entries (web code, JSON, scripts) that
 * carry a marker.
 * @param {string[]} entries  the file names inside the APK
 * @param {(name: string) => string} readText  the text of an entry (only called for web-asset text files)
 * @returns {string[]}
 */
export function apkTestHookProblems(entries, readText) {
  const out = [];
  for (const e of entries) {
    if (TEST_ONLY_PATH.test(e)) out.push(`APK entry ${e} is a test-only file`);
    if (/^assets\/www\/.*\.(?:html|js|mjs|json|css)$/i.test(e))
      for (const p of testHookProblems("APK " + e, readText(e))) out.push(p);
  }
  return out;
}

/** The only shipped files that may load the debug folder. */
const DEBUG_DOORS = ["web/src/tests/sit-ups/live.js", "web/src/ui/screens/about.js"];

/**
 * The debug-only folder (web/debug: the sit-up angle trace) may be reached from shipped web code only through the
 * guarded dynamic import in the
 * two files of DEBUG_DOORS (`import("../../../debug/situpTrace.js")`, which simply fails when the folder is not
 * there). Any other mention of the folder in shipped code is a leak.
 * @param {string} file repository-relative path of a shipped web file @param {string} text @returns {string[]}
 */
export function debugReferenceProblems(file, text) {
  const allowed = DEBUG_DOORS.includes(file.split(path.sep).join("/"))
    ? text.replace(/import\("\.\.\/\.\.\/\.\.\/debug\/situpTrace\.js"\)/g, "")
    : text;
  return /(?:^|[^A-Za-z0-9_])debug\//.test(allowed)
    ? [`${file}: refers to the debug-only folder other than through a guarded import`]
    : [];
}

/**
 * Does an Ant-style copy pattern (`*` within a folder, `**` across folders) match this path? Enough for the include
 * lists of build.gradle.kts.
 * @param {string} pattern @param {string} file @returns {boolean}
 */
export function globMatches(pattern, file) {
  const re = pattern
    .replace(/[.+^${}()|[\]\\]/g, "\\$&")
    .replace(/\*\*\//g, "\u0000")
    .replace(/\*\*/g, "\u0001")
    .replace(/\*/g, "[^/]*")
    .replace(/\u0000/g, "(?:.*/)?")
    .replace(/\u0001/g, ".*");
  return new RegExp("^" + re + "$").test(file);
}

/**
 * The Gradle copy of the web app into a release build must not list the debug folder. `copyWebApp` is the task for
 * every build type; the debug folder
 * has its own task (`copyDebugWebApp`) whose output goes into the debug assets only. A build file where the copy
 * cannot be found fails (never passes unseen).
 * @param {string} gradle the text of app/webapp/build.gradle.kts @returns {string[]}
 */
export function releaseCopyProblems(gradle) {
  const i = gradle.indexOf('register<Copy>("copyWebApp")');
  if (i < 0)
    return [
      "app/webapp/build.gradle.kts: the copyWebApp task was not found, so the release web assets cannot be checked",
    ];
  const j = gradle.indexOf("register<Copy>(", i + 10),
    block = gradle.slice(i, j < 0 ? undefined : j);
  // What is copied: every quoted pattern of the include lists and from() sources (not the comments around them). A
  // pattern is refused when it names the debug folder
  // or, read as a Gradle/Ant glob, would match a file in it (`**`, `*`, `**/*.js`, `d*/**`, a bare `debug`).
  const patterns = [...block.matchAll(/\b(?:include|from)\(([^)]*)\)/g)].flatMap(m =>
    [...m[1].matchAll(/"([^"]*)"/g)].map(q => q[1]),
  );
  const bad = patterns.filter(
    p => /debug/i.test(p) || globMatches(p, "debug/situpTrace.js") || globMatches(p, "debug"),
  );
  return bad.length
    ? [
        `app/webapp/build.gradle.kts: copyWebApp (the release web assets) would copy the debug folder (pattern ${bad.map(p => JSON.stringify(p)).join(", ")})`,
      ]
    : [];
}

/**
 * The entries of an APK and a reader for them. The archive is read here, in Node, so that the check does not depend
 * on an `unzip`
 * program being installed (there is none on Windows). Anything that cannot be read throws, so the caller reports it:
 * an entry that
 * cannot be read is never treated as empty.
 * @param {string} apk
 * @returns {{entries: string[], readText: (name: string) => string}}
 */
export function apkReader(apk) {
  const buf = fs.readFileSync(apk);
  // The end-of-central-directory record is the last one; only an archive comment (at most 65535 bytes) may follow it.
  let eocd = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 22 - 0xffff); i--)
    if (buf.readUInt32LE(i) === 0x06054b50) {
      eocd = i;
      break;
    }
  if (eocd < 0) throw new Error(`cannot list ${apk}: not a zip archive`);
  const count = buf.readUInt16LE(eocd + 10),
    directoryStart = buf.readUInt32LE(eocd + 16);
  if (count === 0xffff || directoryStart === 0xffffffff)
    throw new Error(`cannot list ${apk}: zip64 archives are not supported`);
  /** @type {Map<string, {method: number, size: number, local: number}>} */
  const index = new Map();
  let p = directoryStart;
  for (let n = 0; n < count; n++) {
    if (buf.readUInt32LE(p) !== 0x02014b50)
      throw new Error(`cannot list ${apk}: the central directory is damaged at entry ${n + 1}`);
    const nameLength = buf.readUInt16LE(p + 28),
      extraLength = buf.readUInt16LE(p + 30),
      commentLength = buf.readUInt16LE(p + 32);
    index.set(buf.toString("utf8", p + 46, p + 46 + nameLength), {
      method: buf.readUInt16LE(p + 10),
      size: buf.readUInt32LE(p + 20),
      local: buf.readUInt32LE(p + 42),
    });
    p += 46 + nameLength + extraLength + commentLength;
  }
  /** @param {string} name */
  const readText = name => {
    const e = index.get(name);
    if (!e) throw new Error(`cannot read ${name} in ${apk}: no such entry`);
    if (buf.readUInt32LE(e.local) !== 0x04034b50)
      throw new Error(`cannot read ${name} in ${apk}: its local header is damaged`);
    const dataStart = e.local + 30 + buf.readUInt16LE(e.local + 26) + buf.readUInt16LE(e.local + 28);
    if (dataStart + e.size > buf.length)
      throw new Error(`cannot read ${name} in ${apk}: its data runs past the end of the file`);
    const raw = buf.subarray(dataStart, dataStart + e.size);
    if (e.method === 0) return raw.toString("utf8"); // stored
    if (e.method === 8) return zlib.inflateRawSync(raw).toString("utf8"); // deflated
    throw new Error(`cannot read ${name} in ${apk}: compression method ${e.method} is not supported`);
  };
  return { entries: [...index.keys()], readText };
}

/** @param {string} dir @returns {string[]} files under dir (recursive), repository-relative */
function walk(dir) {
  /** @type {string[]} */
  const out = [];
  for (const e of fs.readdirSync(path.join(ROOT, dir), { withFileTypes: true })) {
    const rel = path.join(dir, e.name);
    if (e.isDirectory()) {
      if (e.name !== "models" && e.name !== "vendor") out.push(...walk(rel));
    } else out.push(rel);
  }
  return out;
}

/** @param {{apk?: string|null, requireApk?: boolean}} opt */
function runAll(opt = {}) {
  /** @type {Array<[string, string[]]>} */
  const results = [];
  const ls = spawnSync("git", ["ls-files"], { cwd: ROOT, encoding: "utf8" });
  if (ls.status !== 0) return [["git", ["git ls-files failed: is this a repository?"]]];
  const tracked = ls.stdout.split("\n").filter(Boolean);
  const text = tracked.filter(
    f =>
      !/\.(png|jpe?g|webp|task|wasm|ico|pdf|zip|keystore|jks)$/i.test(f) &&
      !/(^|\/)(package-lock\.json|requirements.*\.(txt|lock))$/.test(f),
  );
  results.push([
    "no secrets in tracked files",
    text.flatMap(f => {
      try {
        return findSecrets(f, fs.readFileSync(path.join(ROOT, f), "utf8"));
      } catch (e) {
        return [];
      }
    }),
  ]);
  results.push(["no keystore, password or .env file tracked", forbiddenFiles(tracked)]);
  const staged = spawnSync("git", ["ls-files", "-s"], { cwd: ROOT, encoding: "utf8" });
  results.push([
    "no symbolic link tracked",
    staged.status === 0 ? trackedSymlinks(staged.stdout) : ["git ls-files -s failed"],
  ]);
  results.push([
    ".gitignore keeps keys and media out",
    missingIgnores(fs.readFileSync(path.join(ROOT, ".gitignore"), "utf8")),
  ]);
  const web = [...walk("web/src"), ...walk("web/styles"), "web/index.html", "web/sw.js", "web/manifest.json"];
  results.push([
    "shipped web code makes no remote request",
    web.flatMap(f => remoteUrls(f, fs.readFileSync(path.join(ROOT, f), "utf8"))),
  ]);
  results.push([
    "Android manifest: least privilege, no backup, no cleartext",
    manifestProblems(fs.readFileSync(path.join(ROOT, "app/webapp/src/main/AndroidManifest.xml"), "utf8")),
  ]);
  results.push([
    "package.json: nothing ships, versions pinned",
    packageProblems(JSON.parse(fs.readFileSync(path.join(ROOT, "package.json"), "utf8"))),
  ]);
  const readFile = (/** @type {string} */ f) => {
    try {
      return fs.readFileSync(path.join(ROOT, f));
    } catch (e) {
      return null;
    }
  };
  for (const dir of ["web/models", "web/vendor/mediapipe"]) {
    const sums = readFile(path.join(dir, "SHA256SUMS"));
    results.push([
      `${dir} matches SHA256SUMS`,
      sums ? checksumProblems(dir, sums.toString("utf8"), readFile) : [`${dir}/SHA256SUMS is missing`],
    ]);
  }
  results.push([
    "no test hook in the shipped web code",
    web.flatMap(f => testHookProblems(f, fs.readFileSync(path.join(ROOT, f), "utf8"))),
  ]);
  results.push([
    "debug-only code is not reachable from shipped web code (only the guarded imports)",
    web.flatMap(f => debugReferenceProblems(f, fs.readFileSync(path.join(ROOT, f), "utf8"))),
  ]);
  results.push([
    "the release Gradle copy leaves out the debug folder",
    releaseCopyProblems(fs.readFileSync(path.join(ROOT, "app/webapp/build.gradle.kts"), "utf8")),
  ]);
  // The release APK, when there is one (or when one is required, as for a submission build).
  let apk = opt.apk || null;
  if (!apk) {
    const dir = path.join(ROOT, "app/webapp/build/outputs/apk/release");
    if (fs.existsSync(dir)) {
      const f = fs.readdirSync(dir).filter(n => n.endsWith(".apk"));
      if (f.length) apk = path.join(dir, f[0]);
    }
  }
  if (apk) {
    try {
      const r = apkReader(apk);
      results.push([`release APK ${path.basename(apk)} has no test hook`, apkTestHookProblems(r.entries, r.readText)]);
    } catch (e) {
      results.push(["release APK can be read", [String(e instanceof Error ? e.message : e)]]);
    }
  } else if (opt.requireApk)
    results.push(["release APK is present", ["no release APK found: build it, or pass --apk path"]]);
  else
    results.push([
      "release APK test-hook check (skipped: no release APK built here; run with --apk or --require-apk for a submission build)",
      [],
    ]);
  return results;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = process.argv.slice(2),
    i = args.indexOf("--apk");
  const results = runAll({ apk: i >= 0 ? args[i + 1] : null, requireApk: args.includes("--require-apk") });
  let bad = 0;
  for (const [name, problems] of results) {
    process.stdout.write(`${problems.length ? "FAIL" : "ok  "}  ${name}\n`);
    for (const p of problems) {
      process.stdout.write(`        ${p}\n`);
      bad++;
    }
  }
  process.stdout.write(bad ? `release hygiene: ${bad} problem(s)\n` : "release hygiene passed\n");
  process.exit(bad ? 1 : 0);
}
