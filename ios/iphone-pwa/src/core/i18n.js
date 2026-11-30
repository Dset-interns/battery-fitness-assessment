// The page's t(en, hi) as a module, so measurement code can word its messages without importing the page.
// The page calls bindLang(() => state.lang) once; until then (and in tests) the language is English.
let getLang = () => "en";
export const bindLang = fn => { getLang = fn; };
export const t = (en, hi) => (getLang() === "hi" && hi ? hi : en);
