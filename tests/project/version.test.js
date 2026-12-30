// One source for the version number (version.json).
import { appText } from "../helpers/source.js";
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { buildInfoSource } from "../../tools/generate/make_build_info.mjs";
import { BUILD_INFO } from "@src/app/buildInfo.js";

const root = path.resolve(import.meta.dirname, "../..");
/** @param {string} f */
const read = f => fs.readFileSync(path.join(root, f), "utf8");
const V = JSON.parse(read("version.json"));

describe("one source for the version (version.json)", () => {
  it("has a version X.Y.Z, a build date and the team name", () => {
    expect(V.version).toMatch(/^\d+\.\d+\.\d+$/);
    expect(V.buildDate).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(V.team).toBe("DSeT Consulting (AthleteIQ)");
  });
  it("the generated page file matches version.json (run npm run build-info if this fails)", () => {
    expect(read("web/src/app/buildInfo.js")).toBe(buildInfoSource(V));
    expect(BUILD_INFO).toMatchObject({ version: V.version, buildDate: V.buildDate, team: V.team });
    expect(BUILD_INFO.buildId).toBe(`${V.version} · ${V.buildDate}`);
  });
  it("the Android build reads it instead of a literal", () => {
    const g = read("app/webapp/build.gradle.kts");
    expect(g).toContain("version.json");
    expect(g).not.toMatch(/val versionNameValue = "/);
  });
  it("the iPhone app has the same version", () => {
    expect(read("ios/webapp/project.yml")).toContain(`MARKETING_VERSION: "${V.version}"`);
  });
  it("the page shows and sends the same version, with no literal left", () => {
    const html = appText();
    expect(read("web/src/app/buildId.js")).toContain("BUILD_INFO.buildId");
    expect(html).toContain("app_version: BUILD_INFO.version");
    expect(html).not.toContain('"web-1"');
    expect(html).not.toMatch(/const BUILD_ID = "/);
  });
});
