// The scale picker (drag two handles onto the ends of a thing of known length). Pure geometry, no page: the page
// draws the handles and the magnifier.

/** Known lengths offered as one tap (cm). An A4 sheet is 29.7 by 21.0 cm. */
export const SCALE_PRESETS = Object.freeze([
  { id: "a4long", cm: 29.7, en: "A4 long side", hi: "A4 की लंबी भुजा" },
  { id: "a4short", cm: 21.0, en: "A4 short side", hi: "A4 की छोटी भुजा" },
]);

/** The lengths typed in by hand must lie between these (cm). Provisional. */
export const SCALE_MIN_CM = 5;

export const SCALE_MAX_CM = 300;

/**
 * A reference shorter than this share of the picture's height is refused. At 3 m a phone picture 1280 px tall
 * covers about 4 m, so an A4 long side (29.7 cm) is about 90 px, 7 % of the height: the limit must let that
 * through. Two px of placing error on 64 px is about 3 %, under 1.5 cm on a 40 cm jump. Provisional.
 */
export const SCALE_MIN_PX_SHARE = 0.05;

/** A handle is picked up when the finger lands within this many screen px of it (a 56 px circle). */
export const HANDLE_GRAB_PX = 44;

/** The magnifier shows this many picture px across, and sits this many screen px above the handle. */
export const LOUPE_SPAN_PX = 40;

export const LOUPE_LIFT_PX = 110;

/** @typedef {{x: number, y: number}} Pt */
/**
 * @typedef {{x: number, y: number, s: number}} Fit where a W x H picture lies in a box when fitted whole: its
 *   top-left and the scale
 */

/**
 * Where a picture lies when it is fitted whole into a box (the video is shown that way).
 * @param {number} boxW @param {number} boxH @param {number} W @param {number} H
 * @returns {Fit}
 */
export function containFit(boxW, boxH, W, H) {
  const s = Math.min(boxW / W, boxH / H);
  return { x: (boxW - W * s) / 2, y: (boxH - H * s) / 2, s };
}

/** @param {Pt} p picture px @param {Fit} f @returns {Pt} box px */
export const toBox = (p, f) => ({ x: f.x + p.x * f.s, y: f.y + p.y * f.s });

/** @param {Pt} p box px @param {Fit} f @returns {Pt} picture px */
export const toPicture = (p, f) => ({ x: (p.x - f.x) / f.s, y: (p.y - f.y) / f.s });

/** @param {Pt} p @param {number} W @param {number} H @returns {Pt} the point kept inside the picture */
export const clampToPicture = (p, W, H) => ({ x: Math.min(W, Math.max(0, p.x)), y: Math.min(H, Math.max(0, p.y)) });

/**
 * The two handles when the picker opens: one above the other in the middle of the picture, a third of its height apart.
 * @param {number} W @param {number} H @returns {[Pt, Pt]}
 */
export function defaultHandles(W, H) {
  return [
    { x: W / 2, y: H * 0.35 },
    { x: W / 2, y: H * 0.65 },
  ];
}

/**
 * Which handle a finger at a box point picks up, or -1 when neither is near enough.
 * @param {[Pt, Pt]} handles in box px @param {Pt} at @param {number} [grab]
 */
export function pickHandle(handles, at, grab = HANDLE_GRAB_PX) {
  const d = handles.map(h => Math.hypot(h.x - at.x, h.y - at.y));
  const i = d[0] <= d[1] ? 0 : 1;
  return d[i] <= grab ? i : -1;
}

/**
 * The length typed in by hand: a number between the limits, or null.
 * @param {string|number} v
 */
export function parseLengthCm(v) {
  const n = typeof v === "number" ? v : parseFloat(String(v).replace(",", "."));
  return Number.isFinite(n) && n >= SCALE_MIN_CM && n <= SCALE_MAX_CM ? n : null;
}

/**
 * The scale from a known length and where its two ends were put.
 * @param {number} cm @param {Pt} a picture px @param {Pt} b picture px @param {number} H the picture's height
 * @returns {{ok: true, cmPerPx: number, px: number} | {ok: false, code: "TOO_SHORT"|"BAD_LENGTH", px: number,
 *   needPx?: number}}
 */
export function scaleFrom(cm, a, b, H) {
  const px = Math.hypot(a.x - b.x, a.y - b.y);
  if (!(cm >= SCALE_MIN_CM && cm <= SCALE_MAX_CM)) return { ok: false, code: "BAD_LENGTH", px };
  if (px < SCALE_MIN_PX_SHARE * H)
    return { ok: false, code: "TOO_SHORT", px, needPx: Math.ceil(SCALE_MIN_PX_SHARE * H) };
  return { ok: true, cmPerPx: cm / px, px };
}

/**
 * The magnifier: the part of the picture to show (a square around the handle) and where to draw it in the box
 * (above the handle, or below it near the top).
 * @param {Pt} handlePic picture px @param {Pt} handleBox box px @param {number} loupeSize box px
 */
export function loupeView(handlePic, handleBox, loupeSize) {
  const half = LOUPE_SPAN_PX / 2;
  const above = handleBox.y - LOUPE_LIFT_PX - loupeSize / 2 >= 0;
  return {
    sx: handlePic.x - half,
    sy: handlePic.y - half,
    sw: LOUPE_SPAN_PX,
    sh: LOUPE_SPAN_PX,
    cx: handleBox.x,
    cy: above ? handleBox.y - LOUPE_LIFT_PX : handleBox.y + LOUPE_LIFT_PX,
  };
}
