// What the About page shows (src/ui/screens/aboutPage.js).
import { describe, it, expect } from "vitest";
import { aboutModel } from "@src/ui/screens/aboutPage.js";
import { BUILD_INFO } from "@src/app/buildInfo.js";
import { MODEL_MANIFEST } from "@src/vision/modelManifest.js";

describe("About screen data (FSR 2.1)", () => {
  const m = aboutModel({ build: BUILD_INFO, models: MODEL_MANIFEST, log: [] });
  it("shows the version, the build date and the team name from the one version source", () => {
    expect([m.version, m.buildDate, m.team]).toEqual([
      BUILD_INFO.version,
      BUILD_INFO.buildDate,
      "DSeT Consulting (AthleteIQ)",
    ]);
  });
  it("lists both pose models with their size and the start of their SHA-256", () => {
    expect(m.models.map(x => x.id)).toEqual(["full", "lite"]);
    expect(m.models[0]).toMatchObject({ file: "pose_landmarker_full.task", megabytes: "9.0" });
    expect(m.models[0].shaShort).toBe(MODEL_MANIFEST.full.sha256.slice(0, 16));
  });
  it("shows only warnings and errors as problems, newest first, at most ten", () => {
    /** @type {import("@src/ui/screens/aboutPage.js").LogLine[]} */
    const log = [
      { at: 1, level: "info", code: "OK" },
      ...Array.from({ length: 12 }, (_, i) => ({
        at: 10 + i,
        level: /** @type {"warn"|"error"} */ (i % 2 ? "warn" : "error"),
        code: "E" + i,
      })),
    ];
    const p = aboutModel({ build: BUILD_INFO, models: MODEL_MANIFEST, log }).problems;
    expect(p).toHaveLength(10);
    expect(p[0].code).toBe("E11");
    expect(p.some(x => x.code === "OK")).toBe(false);
  });
  it("has no problems when the log is empty", () => {
    expect(m.problems).toEqual([]);
  });
});
