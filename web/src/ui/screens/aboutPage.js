// What the About screen shows, as data, so it can be tested without a page.
//
// Implements: FSR 2.1 (About screen with the version, the build date and the team name) and the disclosure of the
// pre-trained models the app uses (Concept Note 7.2). The page renders this; it adds nothing of its own.

/**
 * @typedef {{ version: string, buildDate: string, team: string, buildId: string }} BuildInfo
 * @typedef {{ file: string, sha256: string, bytes: number }} ModelEntry
 * @typedef {{ at: number, level: "info"|"warn"|"error", code: string }} LogLine
 */

const RECENT_LIMIT = 10;

/**
 * @param {{ build: BuildInfo, models: Record<string, ModelEntry>, log: LogLine[] }} input
 * @returns {{ version: string, buildDate: string, team: string, buildId: string,
 *   models: { id: string, file: string, megabytes: string, shaShort: string }[],
 *   problems: { at: number, level: string, code: string }[] }}
 */
export function aboutModel({ build, models, log }) {
  return {
    version: build.version,
    buildDate: build.buildDate,
    team: build.team,
    buildId: build.buildId,
    models: Object.entries(models).map(([id, m]) => ({
      id,
      file: m.file.split("/").pop() ?? m.file,
      megabytes: (m.bytes / 1048576).toFixed(1),
      shaShort: m.sha256.slice(0, 16),
    })),
    // Only warnings and errors are problems; the newest first.
    problems: log
      .filter(l => l.level !== "info")
      .slice(-RECENT_LIMIT)
      .reverse()
      .map(l => ({ at: l.at, level: l.level, code: l.code })),
  };
}
