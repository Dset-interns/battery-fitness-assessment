// From a point in the picture to a point on the floor.
import { R, TOES_AHEAD } from "../tests/sit-reach/handAndHeels.js";
/** @typedef {import("../tests/sit-reach/handAndHeels.js").Pt} Pt */
/** @typedef {import("../tests/sit-reach/handAndHeels.js").Floor} Floor */

// ---- The floor ----

/**
 * A point's direction: right and down for each unit ahead, in a level camera.
 * @param {Pt} p
 * @param {Omit<Floor, "camH">} f
 */
export function ray(p, f) {
  const x0 = p.x - f.w / 2;
  const y0 = p.y - f.h / 2;
  const c = Math.cos(f.roll);
  const s = Math.sin(f.roll);
  const x = x0 * c - y0 * s;
  const y = x0 * s + y0 * c;
  const ahead = f.fPx * Math.cos(f.pitch) + y * Math.sin(f.pitch);
  return { x: x / ahead, down: (y * Math.cos(f.pitch) - f.fPx * Math.sin(f.pitch)) / ahead };
}

/**
 * The phone's height over the floor, from a person of known height who stands on it and faces the phone.
 * @param {{heightCm: number, head: Pt, toes: Pt, pitchUpDeg: number, rollDeg: number, fPx: number, w: number,
 *   h: number}} o toes: their front end on the floor
 * @returns {Floor|null}
 */
export function floorFrom({ heightCm, head, toes, pitchUpDeg, rollDeg, fPx, w, h }) {
  if (!(heightCm > 0) || !(fPx > 0) || !Number.isFinite(pitchUpDeg) || !Number.isFinite(rollDeg)) return null;
  const f = { pitch: pitchUpDeg * R, roll: rollDeg * R, fPx, w, h };
  const a = ray(head, f).down;
  const b = ray(toes, f).down;
  // toes at z = camH / b, the head over z + TOES_AHEAD
  return b > 0.02 && b > a ? { ...f, camH: (heightCm + a * TOES_AHEAD * heightCm) / (1 - a / b) } : null;
}

/**
 * Where a point of the floor is: cm to the right of the phone and ahead of it. Null at or over the horizon.
 * @param {Pt} p
 * @param {Floor} f
 */
export function onFloor(p, f) {
  const r = ray(p, f);
  return r.down > 0.02 ? { x: (f.camH / r.down) * r.x, z: f.camH / r.down } : null;
}

/** How many px are 1 cm across the picture at a place on the floor. @param {Pt} p @param {Floor} f */
export function pxPerCm(p, f) {
  const q = onFloor(p, f);
  return q ? f.fPx / q.z : null;
}
