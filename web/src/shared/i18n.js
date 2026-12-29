// The page's t(en, hi) as a module, so measurement code can word its messages without importing the page.
// The page calls bindLang(() => state.lang) once; until then (and in tests) the language is English.
let getLang = () => "en";

/** @param {() => string} fn  returns the current language, "en" or "hi" */
export const bindLang = fn => {
  getLang = fn;
};

/** @param {string} en @param {string} [hi] @returns {string} */
export const t = (en, hi) => (getLang() === "hi" && hi ? hi : en);

/** The language the page is in now, "en" or "hi". @returns {"en"|"hi"} */
export const currentLang = () => (getLang() === "hi" ? "hi" : "en");
