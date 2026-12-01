// The video the phone delivers (Concept Note 6.3 and 9.1 item 5: video must be at least 720p at 30 fps; ruling C27 covers duration only, so nothing
// overrides this). Owner decision of 2 Dec, applied here:
//   - delivered resolution below 1280x720 (either way up), or a measured frame rate below 27 fps: the recording is BLOCKED, with a message;
//   - 27 fps up to (not including) 29: recording is allowed and a green result is capped at amber, with the reason;
//   - 29 fps and above counts as 30 fps (cameras deliver 29.97 and a short measurement jitters).
// A fact that could not be read (no frame rate, no size) is never counted against the phone.
// The 27 and 29 are "confirm from probe": they are checked against the device probe results (docs/TUNABLES.md).
//
// Pure: no DOM, no clock.

/** The shortest side and the longest side of a 720p picture, and the frame rate asked for. The shape of the phone (portrait or landscape) does not matter. */
export const VIDEO_REQUIRED = Object.freeze({ shortSide: 720, longSide: 1280, fps: 30 });
/** Below this measured frame rate the recording is blocked. Owner decision; confirm from the probe. */
export const BLOCK_BELOW_FPS = 27;
/** From this measured frame rate up the video counts as 30 fps; between BLOCK_BELOW_FPS and this the result is capped at amber. Confirm from the probe. */
export const FULL_FPS_FROM = 29;

/** @param {unknown} x @returns {number|null} */
const num = x => (typeof x === "number" && Number.isFinite(x) && x > 0 ? x : null);

/**
 * @param {{width?: unknown, height?: unknown, fps?: unknown}} v  what the camera delivers
 * @returns {{ok: boolean, known: boolean, meetsResolution: boolean|null, meetsFps: boolean|null, blocked: boolean, capped: boolean, shortfalls: Array<"resolution"|"fps">, width: number|null, height: number|null, fps: number|null}}
 *   ok: no shortfall; blocked: the recording must not start; capped: it may, but a green result is capped at amber
 */
export function checkVideo(v) {
  const w = num(v && v.width), h = num(v && v.height), fps = num(v && v.fps);
  const meetsResolution = w === null || h === null ? null : Math.min(w, h) >= VIDEO_REQUIRED.shortSide && Math.max(w, h) >= VIDEO_REQUIRED.longSide;
  const meetsFps = fps === null ? null : fps >= FULL_FPS_FROM;
  /** @type {Array<"resolution"|"fps">} */
  const shortfalls = [];
  if (meetsResolution === false) shortfalls.push("resolution");
  if (meetsFps === false) shortfalls.push("fps");
  const blocked = meetsResolution === false || (fps !== null && fps < BLOCK_BELOW_FPS);
  return { ok: shortfalls.length === 0, known: meetsResolution !== null && meetsFps !== null, meetsResolution, meetsFps, blocked, capped: shortfalls.length > 0 && !blocked, shortfalls, width: w, height: h, fps };
}

/**
 * What to do about this video.
 * @param {{ok: boolean, blocked: boolean}} check
 * @returns {"allow"|"warn"|"block"}
 */
export function videoAction(check) {
  if (check.blocked) return "block";
  return check.ok ? "allow" : "warn";
}

/**
 * The shortfall in one English sentence, for the result's method and audit line.
 * @param {ReturnType<typeof checkVideo>} c
 * @returns {string}
 */
export function videoShortfallText(c) {
  const have = `${c.width ?? "?"}x${c.height ?? "?"} at ${c.fps === null ? "an unknown rate of" : Math.round(c.fps * 10) / 10} fps`;
  return `Video quality: the camera gave ${have}, below ${VIDEO_REQUIRED.longSide}x${VIDEO_REQUIRED.shortSide} at ${VIDEO_REQUIRED.fps} fps, so the result is capped at amber`;
}

/**
 * Cap a green result at amber when the video was below the requirement. Never raises a confidence, never changes the input.
 * @template {{valid?: boolean, confidence?: string, method?: string, audit?: Array<Object>}} R
 * @param {R} result
 * @param {ReturnType<typeof checkVideo>|null|undefined} check
 * @returns {R}
 */
export function applyVideoQuality(result, check) {
  if (!result || !result.valid || result.confidence !== "GREEN" || !check || check.ok) return result;
  const why = videoShortfallText(check);
  return { ...result, confidence: "AMBER", method: `${result.method} · ${why}`, audit: [...(result.audit || []), { label: "Video quality", detail: why, valid: true }] };
}
