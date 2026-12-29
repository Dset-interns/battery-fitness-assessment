// The camera set-up screen of a test that has things to mark instead of the A4 sheet (the lines of a run, the line
// and the marker of a throw): the shared sheet (setupSheet.js) with one row for each, which is tapped before the
// place is tapped in the picture. Page wiring only: the page keeps the places and says which are set; nothing here
// measures or saves.
import { kBtn } from "../../ui/parts/kit.js";
import { bindSetupSheet, setupSheetHtml } from "./setupSheet.js";

/** @param {string} lang @param {readonly [string, string]} w */
const say = (lang, w) => (lang === "hi" ? w[1] : w[0]);

/** @typedef {readonly [string, string]} Words  English and Hindi */
/**
 * What a test gives to this screen.
 * @typedef {{rows: ReadonlyArray<{id: string, icon: string, title: Words, todo: Words, set: Words, tap?:
 *   Words}>, pill: Words, pillOk: Words, need: Words, extra?: (lang: string, d: any) => string}} RowsOf rows: id
 *   is the button's own id, todo and set the line under it, tap the pill while the place is waited for; pill,
 *   pillOk: before and after all is set; need: what is missing, above Done; extra: more controls (safe HTML),
 *   such as the length of a lap
 */
/**
 * @typedef {import("./setupSheet.js").SetupState & {rows: Record<string, boolean>, tapping: string|null,
 *   linesOk: boolean}} RowsState tapping: the row whose place is waited for
 */

/** @param {string} lang @param {RowsOf} cfg @param {any} [d]  what cfg.extra needs */
export const rowsSetupHtml = (lang, cfg, d) =>
  setupSheetHtml(lang, null, {
    rows: cfg.rows.map(r => ({ id: r.id, icon: r.icon, title: say(lang, r.title) })),
    tool: kBtn(say(lang, ["Reset", "रीसेट"]), "plain", {
      id: "btnSprintReset",
      "aria-label": say(lang, ["Reset lines", "रेखाएँ रीसेट"]),
    }),
    extra: cfg.extra ? cfg.extra(lang, d) : "",
  });

/** @param {RowsOf} cfg @returns {(s: RowsState, lang: string) => import("./setupSheet.js").SetupWords} */
export const rowsSetupWords = cfg => (s, lang) => {
  const at = cfg.rows.find(r => r.id === s.tapping);
  const tick = s.declNeeded
    ? say(lang, ["Before Done: tick both statements.", "हो गया से पहले: दोनों कथनों पर टिक करें।"])
    : "";
  return {
    pill: at && at.tap ? say(lang, at.tap) : say(lang, s.linesOk ? cfg.pillOk : cfg.pill),
    good: s.linesOk && !at,
    a4: "",
    ground: "",
    problem: "",
    rows: Object.fromEntries(cfg.rows.map(r => [r.id, say(lang, s.rows[r.id] ? r.set : r.todo)])),
    need: [s.linesOk ? "" : say(lang, cfg.need), tick].filter(Boolean).join("\n"),
    done: s.ready,
  };
};

/**
 * @param {Document} doc @param {RowsOf} cfg
 * @param {Omit<Parameters<typeof bindSetupSheet>[1], "words"|"rows">} o
 */
export const bindRowsSetup = (doc, cfg, o) =>
  bindSetupSheet(doc, { ...o, words: rowsSetupWords(cfg), rows: cfg.rows.map(r => r.id) });
