// The athlete's MEASURED height, the scale for the sit-up heel check (STEP2 J-E2): the height the camera measured
// in Test 1 in the same session. A typed height (manual entry or override) does not count, nor does a height from
// another session or an age-table guess.
//
// Pure: no DOM, no clock, no global state (the session start is given).

/**
 * A saved height outside 90 to 220 cm is a bad reading and would scale every other test wrongly: the same
 * limits the page already applies to Test 1 (refHeightInfo in the old page).
 */
export const MIN_HEIGHT_CM = 90;
export const MAX_HEIGHT_CM = 220;

/**
 * @param {{valid?: boolean, value?: unknown, method?: {code?: string}|null, video?: {decl?: {at?:
 *   unknown}}|null}|null|undefined} result the saved Height result of the athlete
 * @param {number|undefined} sessionStartedAt when this session began (ms), `state.session.startedAt`
 * @returns {number|null} the height in cm, or null when there is no camera-measured height from this session
 */
export function measuredHeightCm(result, sessionStartedAt) {
  if (!result || result.valid !== true) return null; // fails closed: a result that does not say valid: true is not used
  if (typeof sessionStartedAt !== "number" || !Number.isFinite(sessionStartedAt)) return null;
  const code = result.method && result.method.code;
  // a camera method; METHOD_MANUAL_* is typed
  if (typeof code !== "string" || !code.startsWith("METHOD_HEIGHT_")) return null;
  const at = result.video && result.video.decl ? result.video.decl.at : undefined; // when the recording was made
  if (typeof at !== "number" || !Number.isFinite(at) || at < sessionStartedAt) return null;
  const v = result.value;
  return typeof v === "number" && Number.isFinite(v) && v >= MIN_HEIGHT_CM && v <= MAX_HEIGHT_CM ? v : null;
}
