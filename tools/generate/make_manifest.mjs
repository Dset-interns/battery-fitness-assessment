#!/usr/bin/env node
// Writes web/src/vision/modelManifest.js from web/models/SHA256SUMS, so the page knows the SHA-256 and size of each
// model it may load. tests/project/models.test.js fails if the two differ. Run:  npm run models:manifest
//
// Also exports verifySums(dir): recomputes every hash listed in a SHA256SUMS file and returns the problems (used by
// the tests).
import fs from "node:fs";
import { pathToFileURL } from "node:url";
import path from "node:path";
import crypto from "node:crypto";

const WEB = path.resolve(import.meta.dirname, "../../web");

/** @param {string} text contents of a SHA256SUMS file */
export function parseSums(text) {
  return text
    .split("\n")
    .filter(l => l.trim())
    .map(l => {
      const m = l.match(/^([0-9a-f]{64})\s+\*?(.+)$/);
      if (!m) throw new Error(`bad SHA256SUMS line: ${l}`);
      return { sha256: m[1], file: m[2] };
    });
}

/**
 * @param {string} dir directory holding SHA256SUMS
 * @returns {string[]} problems, empty when every listed file matches
 */
export function verifySums(dir) {
  const problems = [];
  for (const { sha256, file } of parseSums(fs.readFileSync(path.join(dir, "SHA256SUMS"), "utf8"))) {
    const p = path.join(dir, file);
    if (!fs.existsSync(p)) {
      problems.push(`${file}: missing`);
      continue;
    }
    const actual = crypto.createHash("sha256").update(fs.readFileSync(p)).digest("hex");
    if (actual !== sha256) problems.push(`${file}: SHA-256 is ${actual}, expected ${sha256}`);
  }
  return problems;
}

/** @param {string} dir @returns {string} source of src/vision/modelManifest.js */
export function manifestSource(dir) {
  const entries = parseSums(fs.readFileSync(path.join(dir, "SHA256SUMS"), "utf8")).map(({ sha256, file }) => {
    const id = file.match(/^pose_landmarker_(\w+)\.task$/);
    if (!id) throw new Error(`unexpected model file ${file}`);
    return [
      `  ${id[1]}: Object.freeze({`,
      `    file: ${JSON.stringify("models/" + file)},`,
      `    sha256: ${JSON.stringify(sha256)},`,
      `    bytes: ${fs.statSync(path.join(dir, file)).size},`,
      "  }),",
    ].join("\n");
  });
  return `// GENERATED from models/SHA256SUMS by tools/generate/make_manifest.mjs. Do not edit by hand: run npm run
// models:manifest. The pose models the page may load, with the SHA-256 each must have. See src/vision/modelVerify.js.
export const MODEL_MANIFEST = Object.freeze({
${entries.join("\n")}
});
`;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const dir = path.join(WEB, "models");
  fs.writeFileSync(path.join(WEB, "src/vision/modelManifest.js"), manifestSource(dir));
  console.log("wrote web/src/vision/modelManifest.js");
}
