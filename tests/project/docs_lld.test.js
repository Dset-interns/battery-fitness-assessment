// The LLD (docs/LLD.md) and the HLD (docs/HLD.md) cite files, functions and constants. A citation that no longer
// matches the code is a
// document that lies, so this test fails when one does not exist. It checks that the thing is named in the code;
// whether the sentence about it is
// right is a matter for review, not for this test.
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
/** @param {string} d @param {string[]} [out] @returns {string[]} */
const walk = (d, out = []) => {
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    if (["node_modules", ".venv", ".git", ".cache", "build", "__pycache__"].includes(e.name)) continue;
    const p = path.join(d, e.name);
    if (e.isDirectory()) walk(p, out);
    else out.push(p);
  }
  return out;
};
const all = walk(ROOT).map(p => path.relative(ROOT, p).split(path.sep).join("/")); // "/" as the documents write them, on Windows too
// The corpus is code only. A name that exists only in another document (TUNABLES.md, Known_Issues.md, a JSON or YAML
// file) is not in the code.
const CODE = /\.(js|mjs|html|py|kt)$/;
const corpusFiles = all.filter(f => CODE.test(f) && f !== "tests/project/docs_lld.test.js");
const codeText = corpusFiles.map(f => fs.readFileSync(path.join(ROOT, f), "utf8")).join("\n");

/**
 * The backticked tokens of a document, outside the fenced code (diagram) blocks.
 * @param {string} doc
 * @returns {string[]}
 */
const ticks = doc => {
  const text = fs.readFileSync(path.join(ROOT, doc), "utf8").replace(/```[\s\S]*?```/g, "");
  return [...text.matchAll(/`([^`\n]+)`/g)].map(m => m[1].trim());
};

// Tokens that are words, protocol names or file formats rather than names in the code.
const IGNORE = new Set([
  "A4",
  "AES",
  "GCM",
  "ECDSA",
  "HTTP",
  "HTTPS",
  "PNG",
  "DER",
  "JSON",
  "SHA",
  "UK",
  "PK",
  "FK",
  "TLS",
  "CPU",
  "GPU",
  "PDF",
  "CSV",
  "SQL",
  "BMI",
  "KHOJ",
  "APK",
  "URL",
  "UUID",
  "GET",
  "PUT",
  "POST",
  "DELETE",
  "OPTIONS",
  "LOCAL",
  "APAAR",
  "AADHAAR",
  "NSRS",
  "WAIT",
  "DOWN",
  "UP",
  "NULL",
]);

// Files the documents name on purpose although they do not exist in this branch: the evidence file the Keystore
// device run is to write, and the review folder of
// the structured-results job (another branch), and DEPENDENCIES.md (on the document schedule, not yet written). Each
// is said to be planned or elsewhere in the text.
const NOT_YET = new Set([
  "docs/test-evidence/KEYSTORE-001.md",
  "docs/history/reviews/structured-results",
  "DEPENDENCIES.md",
]);

/**
 * The names in `tokens` (calls, constants, camelCase) that no code file contains.
 * @param {string[]} tokens
 * @param {string} [text]
 * @returns {string[]}
 */
export function missingNames(tokens, text = codeText) {
  /** @type {Set<string>} */
  const names = new Set();
  for (const t of tokens) {
    for (const m of t.matchAll(/\b([A-Za-z_][A-Za-z0-9_]*)\(/g)) names.add(m[1]); // a call: persist(), stepSitUpCount(state, frame)
    const colon = t.match(/\.js: *([A-Za-z_][A-Za-z0-9_]*)$/);
    if (colon) names.add(colon[1]); // `file.js: fn`
    if (/^[A-Z][A-Z0-9]*(_[A-Z0-9]+)+$/.test(t) && !IGNORE.has(t)) names.add(t); // CONSTANTS_AND_CODES
    if (/^[a-z]+[A-Z][A-Za-z0-9]*$/.test(t)) names.add(t); // camelCase identifiers: judgeRep, sprPrelude
  }
  return [...names].filter(n => !["t", "fn", "e", "x", "p"].includes(n) && !new RegExp(`\\b${n}\\b`).test(text));
}

it("the corpus holds code files only, so a name that appears only in a document is reported", () => {
  expect(corpusFiles.length).toBeGreaterThan(50);
  expect(corpusFiles.filter(f => /\.(md|json|ya?ml|sql|sh)$/.test(f))).toEqual([]);
  expect(missingNames(["onlyInAMarkdownFile(x)"], corpusFiles.map(() => "no such name here").join("\n"))).toEqual([
    "onlyInAMarkdownFile",
  ]);
});

it("the check itself catches a name that is not in the code", () => {
  expect(
    missingNames([
      "renamedAwayFunction(x)",
      "NO_SUCH_CONSTANT_ANYWHERE",
      "x.js: nothingNamedThisAnywhere",
      "stepSitUpCount(state, frame)",
    ]),
  ).toEqual(["renamedAwayFunction", "NO_SUCH_CONSTANT_ANYWHERE", "nothingNamedThisAnywhere"]);
});

describe.each(["docs/LLD.md", "docs/HLD.md"])("%s cites only what exists", doc => {
  const tokens = [...new Set(ticks(doc))];

  it("every file path it names exists", () => {
    const paths = tokens.filter(
      t =>
        /^[A-Za-z0-9_./-]+\.(js|mjs|html|py|kt|json|sql|yml|yaml|md|sh)$/.test(t) ||
        /^(src|tests|ios|backend|app|docs|tools)\/[A-Za-z0-9_./{}-]+$/.test(t),
    );
    const missing = paths.filter(p => {
      if (p.includes("{") || NOT_YET.has(p)) return false;
      const q = p.replace(/^\.\.\//, "");
      if (all.includes(q) || all.some(f => f.startsWith(q.replace(/\/$/, "") + "/"))) return false;
      if (!q.includes("/")) return !all.some(f => f.endsWith("/" + q) || f === q); // a bare file name: anywhere in the repository
      return !all.some(
        f =>
          f.endsWith("/" + q) ||
          f === q ||
          f.startsWith("web/" + q) ||
          f.startsWith("web/" + q + "/") ||
          f.startsWith("backend/" + q),
      );
    });
    expect(missing).toEqual([]);
  });

  it("every function, constant and code it names appears in the code", () => {
    const missing = missingNames(tokens);
    expect(missing).toEqual([]);
  });
});

describe("docs/LLD.md section I lists the error cases the FSR names (FSR-4.2.8)", () => {
  const lld = fs.readFileSync(path.join(ROOT, "docs/LLD.md"), "utf8");
  const section = lld.slice(lld.indexOf("## I. Error cases"), lld.indexOf("## J. Threat model"));
  const cases = {
    crash: /\*\*Crash/,
    "storage full": /\*\*Storage full/,
    "permission denied (camera)": /\*\*Camera permission denied/,
    "permission denied (location)": /\*\*Location permission denied/,
    "athlete leaving the frame": /\*\*Athlete leaves the frame/,
    "dark or bright video": /\*\*Dark or bright video/,
    "multiple people": /\*\*More than one person/,
    "low frame rate": /\*\*Low frame rate/,
    "moved camera": /\*\*Moved camera/,
    rotation: /\*\*Phone rotated/,
    "failed signature": /\*\*Failed signature/,
    "failed sync": /\*\*Failed sync/,
    "altered stored file": /\*\*Altered stored file/,
  };
  it.each(Object.entries(cases))("has a row for %s, with what is seen and what is logged", (_name, re) => {
    const row = section.split("\n").find(l => re.test(l)) ?? "";
    expect(row, "no row").toBeTruthy();
    expect(row.split("|").length).toBeGreaterThanOrEqual(7); // case, detected, seen, logged, status
    expect(row.split("|")[3].trim().length).toBeGreaterThan(10); // what the assessor sees
    expect(row.split("|")[4].trim().length).toBeGreaterThan(0); // what is logged ("none" is an answer)
  });
});
