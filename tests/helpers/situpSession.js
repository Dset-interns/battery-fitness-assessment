// The scale of the sit-up heel check is the athlete's MEASURED height of the same session. Saved-result shapes for
// the page-level tests.
export const SESSION_START = 1_800_000_000_000;
/**
 * A height the camera measured one minute after the session began (a typed one has METHOD_MANUAL_ENTRY and no
 * video).
 * @param {number} cm
 */
export const measuredHeightResult = cm => ({
  valid: true,
  value: cm,
  unit: "cm",
  confidence: "GREEN",
  reasons: [],
  method: { code: "METHOD_HEIGHT_WALL" },
  video: { decl: { at: SESSION_START + 60_000 } },
});
/** A height typed in by hand. @param {number} cm */
export const typedHeightResult = cm => ({
  valid: true,
  value: cm,
  unit: "cm",
  confidence: "GREEN",
  reasons: [],
  method: { code: "METHOD_MANUAL_ENTRY" },
  audit: [],
});
/** @param {Record<string, unknown>} results @param {string} [lang] */
export const stateWith = (results, lang = "en") => ({
  lang,
  athletes: [],
  results,
  calib: {},
  session: { startedAt: SESSION_START },
});
