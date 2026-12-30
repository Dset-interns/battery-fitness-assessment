// A name for a small place: the whole name when it is short, else the first name, never longer than the place.

/** The signs as they are read: a Hindi letter with its vowel sign counts as one. @param {string} text */
const signs = text =>
  typeof Intl.Segmenter === "function" ? [...new Intl.Segmenter().segment(text)].map(s => s.segment) : Array.from(text);

/**
 * An initial in front ("K. Sample") is not a first name and is passed over.
 * @param {string} name @param {number} max signs, with spaces and dots @returns {string}
 */
export function shortName(name, max) {
  const full = name.trim().replace(/\s+/g, " ");
  if (signs(full).length <= max) return full;
  const parts = full.split(" ");
  const first = parts.find(p => !p.includes(".") && signs(p).length > 2) || parts[0];
  const s = signs(first);
  return s.length <= max ? first : `${s.slice(0, max - 1).join("")}…`;
}
