// Keeps the camera at 30 frames a second in a dim room. Automatic exposure slows the camera when the light is low,
// and the recording is then blocked under 27 fps. The exposure is then set by hand, short enough for 30 frames,
// and the sensor gain (ISO) raised until the picture is as bright as it was: noisier, not slower. The camera's own
// exposure and ISO numbers are not used to decide: on the A001 (front camera, dim room, 24 Dec 2026) they were old
// ones while the exposure was automatic (30 ms, ISO 100), so the camera gave 25.0 fps and an earlier guard, which
// waited for more than 34 ms, did nothing. What is measured is used instead: the frames the camera delivers and
// how bright the picture is. Same phone and room, exposure set by hand (30, 20 or 10 ms): 29.9 to 30.1 fps each
// time. Pure: numbers in, a decision out. Exposure times are in units of 100 microseconds (MediaTrack
// exposureTime, W3C Image Capture), so 1/30 s is 333.3.

/**
 * The exposure set by hand: 30 ms, under 1/30 s, and three whole flickers of lamps on 50 Hz mains (one each 10
 * ms), so no dark bands run through the picture.
 */
export const HAND_EXPOSURE = 300;

/**
 * The camera is slow when it delivers fewer frames a second than this, in SLOW_LOOKS looks one after the other.
 * Own design: under the 29 that count as 30 (videoQuality.js), with room for one frame of jitter.
 */
export const SLOW_FPS = 28.5;
export const SLOW_LOOKS = 2;

/** The gain tried first, and the most it changes in one step (times). Own design. */
export const ISO_START = 800;
export const ISO_STEP_MAX = 4;

/**
 * Bright enough while the gain is being found; and once found, how far the picture may drift before it is set
 * again (shares of the wanted brightness). Own design.
 */
export const BRIGHT_TOL = 0.12;
export const BRIGHT_DRIFT = 0.35;

/**
 * With the gain at its limit and the picture still under this share of the wanted brightness, the room is too
 * dark for this. Own design.
 */
export const TOO_DARK = 0.5;

/**
 * @param {{iso: number, bright: number, want: number, isoMin: number, isoMax: number, tol: number}} s iso: the
 *   gain set now; bright: how bright the picture is; want: how bright it was with automatic exposure
 * @returns {{do: "keep"|"set"|"auto"|"dark", iso: number}} set: use this gain; auto: there is light enough for
 *   automatic exposure again; dark: too dark even with the most gain
 */
export function gainStep({ iso, bright, want, isoMin, isoMax, tol }) {
  const share = bright / Math.max(want, 1);
  if (Math.abs(share - 1) <= tol) return { do: "keep", iso };
  const next = Math.round(
    Math.max(
      isoMin,
      Math.min(isoMax, iso * Math.max(1 / ISO_STEP_MAX, Math.min(ISO_STEP_MAX, 1 / Math.max(share, 0.01)))),
    ),
  );
  if (next !== iso) return { do: "set", iso: next };
  return { do: share > 1 ? "auto" : share < TOO_DARK ? "dark" : "keep", iso };
}
