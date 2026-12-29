// Weight: what is stored when the assessor types the number on the scale. Pure: no page, no storage.
// "Weight to the nearest kg" (handbook Test 2, Concept Note 6.1). The photo of the display is optional.
import { photoForReading } from "../../scoring/attempts.js";

/**
 * The typed text as whole kilograms. NaN when it is not a number.
 * @param {string|number} text  a comma is read as a decimal point; Hindi digits are read too
 * @returns {number}
 */
export const weightKg = text =>
  Math.round(
    parseFloat(
      String(text)
        .replace(/[०-९]/g, d => String(d.charCodeAt(0) - 0x0966))
        .replace(",", "."),
    ),
  );

/**
 * Outside this range (kg) a typed weight is more often a slip of the finger (6 or 600 for 60) than a weight:
 * the page asks once more. It is never refused. Own design.
 */
export const WEIGHT_ASK_BELOW_KG = 15;
export const WEIGHT_ASK_ABOVE_KG = 150;

/** @param {number} kg @returns {boolean} */
export const weightUnusual = kg => kg < WEIGHT_ASK_BELOW_KG || kg > WEIGHT_ASK_ABOVE_KG;

/**
 * The photo of the display that belongs to a new reading: the one just taken, or the earlier one when the
 * number did not change.
 * @template {object} P
 * @param {{athleteId: string|number, readingNo: number, blob: Blob|null|undefined, prevPhoto: P|null|undefined,
 *   prevValue: number|null|undefined, value: number}} o
 * @returns {{photo: P|{key: string, mime: string, sizeBytes: number}|undefined, store: {pk: string, blob:
 *   Blob}|null}} photo: for the stored reading; store: what is still to be written to the photo store
 */
export function weightPhoto(o) {
  if (!o.blob)
    return {
      photo: photoForReading(/** @type {any} */ (o.prevPhoto), /** @type {any} */ (o.prevValue), o.value),
      store: null,
    }; // the earlier photo shows the earlier number: carried only when the number is the same
  // one key per reading, so a later photo never overwrites the photo of the reading it replaces
  const pk = `p:${o.athleteId}:weight:${o.readingNo}`;
  return { photo: { key: pk, mime: "image/jpeg", sizeBytes: o.blob.size }, store: { pk, blob: o.blob } };
}
