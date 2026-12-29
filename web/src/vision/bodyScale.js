// A second scale from the athlete's own body: their height, measured by the camera in the Height test of this
// session, against their height in pixels while they stand still and straight before the jump. The A4 sheet stays
// the first scale; this one is compared with it on every attempt (a wrong sheet, a sheet not in the lane or a
// moved phone shows as a disagreement), and is the scale when no sheet was found (then the result is amber). Pure:
// frames in, numbers out.

/** The athlete stands still and straight this long before the jump (the guide's timer). Provisional. */
export const BODY_STILL_MS = 1500;

/** Standing straight: both knees at least this open (degrees). Provisional. */
export const BODY_STILL_KNEE_DEG = 160;

/** Still: the height in pixels varies by at most this share over the stand. Provisional. */
export const BODY_STILL_SPREAD = 0.02;

/** At least this many frames in the stand. Provisional. */
export const BODY_STILL_MIN_FRAMES = 12;

/** The two scales (sheet, body) may differ by this share before the result is amber. Provisional. */
export const BJ_SCALE_HEIGHT_DISAGREE = 0.06;

/**
 * The athlete's height in pixels while standing still and straight: the stand of at least BODY_STILL_MS (90
 * percent of it, for dropped frames) before `endT` where the height in pixels varies least, if it varies by at
 * most BODY_STILL_SPREAD.
 * @param {Array<{t: number, staturePx?: number|null, kneeDeg?: number|null, headY?: number|null, soleY?:
 *   number|null}>} frames in time order
 * @param {number} endT the take-off (ms): only frames before it
 * @returns {{px: number, frames: number, spread: number, fromT: number, toT: number, headY?: number, soleY?:
 *   number}|null} headY, soleY: the medians of the stand's head and sole rows, when the frames carry them (for
 *   the ground plane)
 */
export function standingStaturePx(frames, endT) {
  const f = frames.filter(
    q =>
      q.t < endT &&
      typeof q.staturePx === "number" &&
      Number.isFinite(q.staturePx) &&
      q.staturePx > 0 &&
      (q.kneeDeg ?? 0) >= BODY_STILL_KNEE_DEG,
  );
  /**
   * @type {{px: number, frames: number, spread: number, fromT: number, toT: number, headY?: number, soleY?:
   *   number}|null}
   */ let best = null;
  let j = 0;
  for (let i = 0; i < f.length; i++) {
    if (j < i) j = i;
    while (j + 1 < f.length && f[j + 1].t - f[i].t <= BODY_STILL_MS) j++;
    const win = f.slice(i, j + 1);
    if (win.length < BODY_STILL_MIN_FRAMES || f[j].t - f[i].t < 0.9 * BODY_STILL_MS) continue;
    // the frames must follow on (no gap of more than a third of the stand: a stand broken by the athlete leaving
    // the picture is not one stand)
    if (win.some((q, k) => k > 0 && q.t - win[k - 1].t > BODY_STILL_MS / 3)) continue;
    const v = win.map(q => /** @type {number} */ (q.staturePx)).sort((a, b) => a - b);
    const med = v[v.length >> 1];
    const spread = (v[v.length - 1] - v[0]) / med;
    if (spread > BODY_STILL_SPREAD) continue;
    if (!best || spread < best.spread) {
      best = { px: med, frames: win.length, spread, fromT: f[i].t, toT: f[j].t };
      const md = (/** @type {number[]} */ a) => a.sort((x, y) => x - y)[a.length >> 1];
      const hy = win.map(q => q.headY).filter(Number.isFinite);
      const sy = win.map(q => q.soleY).filter(Number.isFinite);
      if (hy.length === win.length && sy.length === win.length) {
        best.headY = md(/** @type {number[]} */ (hy));
        best.soleY = md(/** @type {number[]} */ (sy));
      }
    }
  }
  return best;
}

/**
 * The body scale and how far it is from the sheet's.
 * @param {{heightCm: number|null, stand: {px: number}|null, sheetCmPerPx: number|null, groundCmPerPx?:
 *   number|null}} o groundCmPerPx: the body scale worked out on the ground plane (src/vision/groundPlane.js
 *   bodyGroundCmPerPx, the camera's tilt taken out); used instead of the plain height over the height in px when
 *   given
 * @returns {{bodyCmPerPx: number|null, off: number|null, agree: boolean|null}} off: |sheet / body - 1|; agree
 *   null when either scale is missing
 */
export function compareScales({ heightCm, stand, sheetCmPerPx, groundCmPerPx = null }) {
  const bodyCmPerPx =
    heightCm && stand && stand.px > 0
      ? groundCmPerPx && groundCmPerPx > 0
        ? groundCmPerPx
        : heightCm / stand.px
      : null;
  if (bodyCmPerPx === null || !sheetCmPerPx) return { bodyCmPerPx, off: null, agree: null };
  const off = Math.abs(sheetCmPerPx / bodyCmPerPx - 1);
  return { bodyCmPerPx, off, agree: off <= BJ_SCALE_HEIGHT_DISAGREE };
}

/**
 * The top of the head (y, px) when the segmentation mask does not give it: the eyes plus the crown offset, the
 * same estimate as the Height test (Joint-Ratio Keypoint Offset Correction, the old page evalHeight).
 * @param {{eyeY: number, shY: number, ankY: number|null, torsoPx: number, H: number}} o
 */
export function crownOffsetPx({ eyeY, shY, ankY, torsoPx, H }) {
  const headNeckPx = Math.max(H * 0.025, shY - eyeY);
  const rawLegTorsoPx = ankY !== null ? ankY - shY : torsoPx * 2.48;
  const anatomicalLegTorsoPx = Math.max(rawLegTorsoPx, headNeckPx * 7.35, torsoPx * 2.42);
  return 0.5 * (0.62 * headNeckPx) + 0.5 * (0.075 * anatomicalLegTorsoPx);
}

/**
 * The broad jump's scale, chosen by the assessor (owner request 23 Dec: the athlete's height is the default,
 * the A4 sheet the other choice). "height": the body scale when there is one (the athlete's camera-measured
 * height of this session over their height in pixels while standing still); without it the sheet, then the leg
 * estimate, each amber with BJ_SCALE_HEIGHT_MISSING. The body scale can be green only if the Height result it
 * comes from was green (else BJ_SCALE_HEIGHT_AMBER). "a4": the sheet first, as before.
 * @param {{mode: "height"|"a4", bodyCmPerPx: number|null, sheetCmPerPx: number|null, legCmPerPx: number,
 *   heightGreen: boolean}} o
 * @returns {{cmPerPx: number, source: "body"|"sheet"|"leg", codes: string[], greenScale: boolean}} greenScale:
 *   the scale itself allows a green result
 */
export function pickBroadScale({ mode, bodyCmPerPx, sheetCmPerPx, legCmPerPx, heightGreen }) {
  if (mode === "height") {
    if (bodyCmPerPx !== null)
      return {
        cmPerPx: bodyCmPerPx,
        source: "body",
        codes: heightGreen ? [] : ["BJ_SCALE_HEIGHT_AMBER"],
        greenScale: heightGreen,
      };
    if (sheetCmPerPx)
      return { cmPerPx: sheetCmPerPx, source: "sheet", codes: ["BJ_SCALE_HEIGHT_MISSING"], greenScale: false };
    return { cmPerPx: legCmPerPx, source: "leg", codes: ["BJ_SCALE_HEIGHT_MISSING"], greenScale: false };
  }
  if (sheetCmPerPx) return { cmPerPx: sheetCmPerPx, source: "sheet", codes: [], greenScale: true };
  if (bodyCmPerPx !== null) return { cmPerPx: bodyCmPerPx, source: "body", codes: [], greenScale: false };
  return { cmPerPx: legCmPerPx, source: "leg", codes: [], greenScale: false };
}
