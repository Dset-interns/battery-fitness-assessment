// The ground plane of the broad jump: a pinhole camera over a flat ground, from the phone's tilt sensor and the
// lens's focal length.
// - focal length in picture pixels: from the lens and sensor sizes the Android app reads (CameraCharacteristics),
// or the typical phone value;
// - the horizon row: where the flat ground would meet the sky in the picture;
// - the scale along the ground at the athlete's feet, from their measured height and their head and feet rows,
// with the camera's tilt taken out;
// - how far the camera is turned away from square to the lane, from the take-off tape (a line straight away from
// the camera points at the horizon's middle). Pure: numbers in, numbers out. Rows are picture px, down = +; the
// picture's middle is the lens's axis.

const R = Math.PI / 180;

/**
 * Over this camera pitch (up or down) the result is amber: the tilt correction then leans on the focal length,
 * which is not checked. Provisional: own design.
 */
export const GP_MAX_PITCH_DEG = 15;

/**
 * Over this roll (the phone not level side to side) the result is amber: the ground row slants and the distance
 * is read along a slanted row. Provisional: own design.
 */
export const GP_MAX_ROLL_DEG = 3;

/**
 * Over this turn away from square to the lane the result is amber: the lane's far end is deeper than its near
 * end, so the scale changes along the jump (3 degrees over a 2 m jump with the phone 3.5 m away is about 3 %
 * across the jump, worked out, not measured). Provisional: own design.
 */
export const GP_MAX_YAW_DEG = 3;

/**
 * A focal length from the lens that differs from the typical value by more than this share is not used (a wrong
 * camera, or a crop). Provisional: own design.
 */
export const GP_FOCAL_TRUST = 0.35;

/**
 * The typical phone lens: 25.4 mm (35 mm equivalent) across the picture's long side; the same value the height
 * scale uses (levelScale.js focalPx).
 */
export const typicalFocalPx = (/** @type {number} */ W, /** @type {number} */ H) => Math.max(W, H) / (34.61 / 25.4);

/**
 * The focal length in picture px from the lens list of the Android app, for the camera facing that way; the
 * typical value when there is none or it is far off. The video uses the sensor's long side across the picture's
 * long side (16:9 from a 4:3 sensor keeps the width).
 * @param {Array<{facing: string, focalMm: number[], sensorMm: number[]}>|null} lenses @param {"front"|"back"}
 *   facing @param {number} W @param {number} H
 * @returns {{fPx: number, from: "lens"|"typical"}}
 */
export function focalPxFor(lenses, facing, W, H) {
  const typ = typicalFocalPx(W, H);
  const c = Array.isArray(lenses)
    ? lenses.find(
        l =>
          l &&
          l.facing === facing &&
          Array.isArray(l.focalMm) &&
          l.focalMm[0] > 0 &&
          Array.isArray(l.sensorMm) &&
          Math.max(...l.sensorMm) > 0,
      )
    : null;
  if (!c) return { fPx: typ, from: "typical" };
  const f = (c.focalMm[0] * Math.max(W, H)) / Math.max(...c.sensorMm);
  return Math.abs(f / typ - 1) <= GP_FOCAL_TRUST ? { fPx: f, from: "lens" } : { fPx: typ, from: "typical" };
}

/**
 * The horizon's row: the camera pitched up by pitchUpDeg sees the horizon below the middle.
 * @param {number} pitchUpDeg
 * @param {number} fPx
 * @param {number} H
 */
export const horizonRow = (pitchUpDeg, fPx, H) => H / 2 + fPx * Math.tan(pitchUpDeg * R);

/**
 * The scale along the ground at the feet (cm per px across the picture), from the athlete's height and their
 * head and feet rows, the camera pitched up by pitchUpDeg. The feet and the head give the distance to the
 * athlete and the camera's height; the scale is the focal length over the depth of the feet along the lens's
 * axis. With no tilt this is the plain height over the height in px. Null when the rows do not fit a person
 * standing on the ground below the horizon.
 * @param {{heightCm: number, headY: number, footY: number, fPx: number, pitchUpDeg: number, H: number}} o
 */
export function bodyGroundCmPerPx({ heightCm, headY, footY, fPx, pitchUpDeg, H }) {
  if (!(heightCm > 0) || !(footY > headY) || !(fPx > 0)) return null;
  const down = -pitchUpDeg * R;
  const cy = H / 2;
  const tf = Math.tan(Math.atan((footY - cy) / fPx) + down);
  const th = Math.tan(Math.atan((headY - cy) / fPx) + down);
  if (!(tf > 0) || !(tf - th > 0)) return null;
  const Z = heightCm / (tf - th);
  const camH = Z * tf; // the distance to the athlete along the ground, the camera's height over the ground (cm)
  return (Z * Math.cos(down) + camH * Math.sin(down)) / fPx;
}

/**
 * How far the camera is turned from square to the lane (degrees): the take-off tape runs straight away from the
 * camera when it is square, and then points at the horizon's middle; turned by a yaw it points at f tan(yaw) /
 * cos(pitch) from the middle. The tape crosses the feet's row at xPx with a slant of dx per dy.
 * @param {{xPx: number, footY: number, slope: number, pitchUpDeg: number, fPx: number, W: number, H: number}} o
 */
export function yawFromTape({ xPx, footY, slope, pitchUpDeg, fPx, W, H }) {
  const xAtHorizon = xPx + (horizonRow(pitchUpDeg, fPx, H) - footY) * slope;
  return Math.atan(((xAtHorizon - W / 2) * Math.cos(pitchUpDeg * R)) / fPx) / R;
}
