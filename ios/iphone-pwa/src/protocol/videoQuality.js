// The video the phone delivers: 720p at 30 fps (Concept Note 6.3.4: "video is 720p, 30 fps; below that is rejected"; second-hand, the document
// is not on this machine). What happens to a phone below that is a policy, chosen by one constant until the owner decides from the device probe
// results (docs/ORGANISER_QUESTIONS.md, docs/TUNABLES.md):
//   warn_amber (default): say so on the capture screen, record, and cap the result at amber with the reason (as for a short clip, C27);
//   block: do not let the recording start.
// A fact that could not be read (no frame rate, no size) is never counted against the phone.
//
// Pure: no DOM, no clock.

/** The shortest side and the longest side of a 720p picture, and the frame rate. The shape of the phone (portrait or landscape) does not matter. */
export const VIDEO_REQUIRED = Object.freeze({ shortSide: 720, longSide: 1280, fps: 30 });
/** Cameras never deliver exactly 30: 28.5 is a 30 fps camera (the device probe uses the same figure). */
export const MIN_FPS_MEASURED = 28.5;

export const POLICY = Object.freeze({ WARN_AMBER: "warn_amber", BLOCK: "block" });
/** The policy in force. Warn and cap at amber until the owner has the probe results and decides on "block". */
export const VIDEO_QUALITY_POLICY = POLICY.WARN_AMBER;

/** @param {unknown} x @returns {number|null} */
const num = x => (typeof x === "number" && Number.isFinite(x) && x > 0 ? x : null);

/**
 * @param {{width?: number|null, height?: number|null, fps?: number|null}} v  what the camera delivers
 * @returns {{ok: boolean, known: boolean, meetsResolution: boolean|null, meetsFps: boolean|null, shortfalls: Array<"resolution"|"fps">, width: number|null, height: number|null, fps: number|null}}
 */
export function checkVideo(v) {
  const w = num(v && v.width), h = num(v && v.height), fps = num(v && v.fps);
  const meetsResolution = w === null || h === null ? null : Math.min(w, h) >= VIDEO_REQUIRED.shortSide && Math.max(w, h) >= VIDEO_REQUIRED.longSide;
  const meetsFps = fps === null ? null : fps >= MIN_FPS_MEASURED;
  /** @type {Array<"resolution"|"fps">} */
  const shortfalls = [];
  if (meetsResolution === false) shortfalls.push("resolution");
  if (meetsFps === false) shortfalls.push("fps");
  return { ok: shortfalls.length === 0, known: meetsResolution !== null && meetsFps !== null, meetsResolution, meetsFps, shortfalls, width: w, height: h, fps };
}

/**
 * What to do about this video under a policy.
 * @param {{ok: boolean}} check
 * @param {string} [policy]
 * @returns {"allow"|"warn"|"block"}  an unknown policy fails closed to "block"
 */
export function videoAction(check, policy = VIDEO_QUALITY_POLICY) {
  if (check.ok) return "allow";
  return policy === POLICY.WARN_AMBER ? "warn" : "block";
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
