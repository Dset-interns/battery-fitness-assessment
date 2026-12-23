// Keeps the camera at 30 frames a second in a dim room. With automatic exposure a phone camera holds each frame open longer when the light is low,
// and once a frame takes more than 1/30 s the camera can no longer give 30 frames a second (the recording is then blocked under 27 fps). When that
// happens the exposure is set by hand just under 1/30 s and the sensor gain (ISO) is raised by the same factor, so the picture stays as bright and
// the frame rate stays at 30; the picture is noisier, not slower. Measured on the A001 (23 Dec 2026): the camera offers 30 fps at most at 720p,
// automatic exposure 10 ms in a lit room. Pure: numbers in, a plan out.
// Exposure times are in units of 100 microseconds (MediaTrack exposureTime, W3C Image Capture), so 1/30 s is 333.3.

/** The longest exposure that still allows 30 frames a second, with a margin: 32 ms. Own design (1/30 s is 33.3 ms). */
export const MAX_EXPOSURE_30FPS = 320;
/** Do nothing until the automatic exposure is past 1/30 s (333.3) by this much, so a lit room is never touched. Own design. */
export const EXPOSURE_TRIGGER = 340;

/**
 * @param {{exposureTime?: number|null, iso?: number|null, isoMin?: number|null, isoMax?: number|null}} now  the camera's settings and limits now
 * @returns {{exposureTime: number, iso: number}|null} the manual setting to apply, or null to leave the camera alone
 */
export function exposurePlan(now) {
  const e = now.exposureTime, iso = now.iso;
  if (!(typeof e === "number" && Number.isFinite(e) && e > EXPOSURE_TRIGGER)) return null;
  if (!(typeof iso === "number" && Number.isFinite(iso) && iso > 0)) return null;      // the gain is unknown: a manual exposure could only darken the picture
  const want = iso * (e / MAX_EXPOSURE_30FPS);
  const hi = typeof now.isoMax === "number" && now.isoMax > 0 ? now.isoMax : want, lo = typeof now.isoMin === "number" && now.isoMin > 0 ? now.isoMin : 1;
  return { exposureTime: MAX_EXPOSURE_30FPS, iso: Math.round(Math.max(lo, Math.min(hi, want))) };
}
