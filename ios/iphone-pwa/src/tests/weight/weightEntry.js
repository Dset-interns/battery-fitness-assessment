// Weight: what is stored when the assessor types the number on the scale. Pure: no page, no storage.
// "Weight to the nearest kg" (handbook Test 2, Concept Note 6.1). The photo of the display is optional.

import { photoForReading } from "../../measure/attempts.js";

/**
 * The typed text as whole kilograms. NaN when it is not a number.
 * @param {string|number} text  a comma is read as a decimal point
 * @returns {number}
 */
export const weightKg = text => Math.round(parseFloat(String(text).replace(",", ".")));

/**
 * The photo of the display that belongs to a new reading: the one just taken, or the earlier one when the number did not change.
 * @template {object} P
 * @param {{athleteId: string|number, readingNo: number, blob: Blob|null|undefined, prevPhoto: P|null|undefined, prevValue: number|null|undefined, value: number}} o
 * @returns {{photo: P|{key: string, mime: string, sizeBytes: number}|undefined, store: {pk: string, blob: Blob}|null}} photo: for the stored reading; store: what is still to be written to the photo store
 */
export function weightPhoto(o) {
  if (!o.blob) return { photo: photoForReading(/** @type {any} */ (o.prevPhoto), /** @type {any} */ (o.prevValue), o.value), store: null };      // the earlier photo shows the earlier number: carried only when the number is the same
  const pk = `p:${o.athleteId}:weight:${o.readingNo}`;      // one key per reading, so a later photo never overwrites the photo of the reading it replaces
  return { photo: { key: pk, mime: "image/jpeg", sizeBytes: o.blob.size }, store: { pk, blob: o.blob } };
}
