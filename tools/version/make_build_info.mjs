#!/usr/bin/env node
// Writes ios/iphone-pwa/src/core/build-info.js from version.json, the ONE source of the version, the build date and the team name.
// The Android versionName and versionCode, the iOS MARKETING_VERSION, the page's BUILD_ID, the version sent with every sync and the
// About line all come from it (tests/project/version.test.js fails if any of them drifts).
//
//   node tools/version/make_build_info.mjs          (or: npm run build-info)
//
// The build date is written in version.json by hand when a build is cut, not read from the clock, so the same commit always
// produces the same APK (ruling C57: an evaluator must be able to reproduce it).
import fs from "node:fs";
import { pathToFileURL } from "node:url";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "../..");
const v = JSON.parse(fs.readFileSync(path.join(root, "version.json"), "utf8"));
if (!/^\d+\.\d+\.\d+$/.test(v.version)) throw new Error(`version.json: "version" must be X.Y.Z, got ${v.version}`);
if (!/^\d{4}-\d{2}-\d{2}$/.test(v.buildDate)) throw new Error(`version.json: "buildDate" must be YYYY-MM-DD, got ${v.buildDate}`);
if (!v.team || typeof v.team !== "string") throw new Error('version.json: "team" is required');

/** @param {{ version: string, buildDate: string, team: string }} v */
export function buildInfoSource(v) {
  return `// GENERATED from version.json by tools/version/make_build_info.mjs. Do not edit by hand: run  npm run build-info.
export const BUILD_INFO = Object.freeze({
  version: ${JSON.stringify(v.version)},
  buildDate: ${JSON.stringify(v.buildDate)},
  team: ${JSON.stringify(v.team)},
  buildId: ${JSON.stringify(`${v.version} · ${v.buildDate}`)},
});
`;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const out = path.join(root, "ios/iphone-pwa/src/core/build-info.js");
  fs.writeFileSync(out, buildInfoSource(v));
  console.log("wrote", path.relative(root, out), "for", v.version, v.buildDate);
}
