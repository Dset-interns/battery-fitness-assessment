// Weight: the parts of the typed-entry page that only Weight has. Pure: data in, HTML out.

/** @param {string} lang @param {string} en @param {string} hi */
const L = (lang, en, hi) => (lang === "hi" ? hi : en);

/** The line under the number. @param {string} lang */
export const weightHint = lang => L(lang, "Enter weight to the nearest kg.", "नज़दीकी किग्रा तक वज़न दर्ज करें।");

/**
 * The card with the optional photo of the scale's display.
 * @param {{lang: string, photoUrl: string|null|undefined, icon: string}} d  photoUrl: the photo just taken (a blob address of this page)
 * @returns {string}
 */
export function weightPhotoHtml({ lang, photoUrl, icon }) {
  return `<div class="card stack" style="gap:10px"><span class="eyebrow">${L(lang, "Photo of the scale display (optional)", "मशीन के डिस्प्ले की फोटो (वैकल्पिक)")}</span>
  ${photoUrl ? `<img src="${photoUrl}" alt="" style="width:100%;max-height:220px;object-fit:contain;border-radius:12px;background:var(--surface-2)">` : `<span class="small">${L(lang, "Optional. Photograph the weight shown on the display if you want it kept so it can be checked later.", "वैकल्पिक। चाहें तो डिस्प्ले पर दिख रहे वज़न की फोटो लें, ताकि बाद में जाँच हो सके।")}</span>`}
  <label class="btn s" for="inp-photo" style="cursor:pointer">${icon}${photoUrl ? L(lang, "Retake photo", "फोटो दोबारा लें") : L(lang, "Take photo", "फोटो लें")}</label><input id="inp-photo" type="file" accept="image/*" capture="environment" hidden></div>`;
}
