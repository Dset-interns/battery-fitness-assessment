// The camera set-up screen of a test that has things to mark instead of the A4 sheet (the lines of a run, the line and the marker of a throw): the shared
// sheet (setupSheet.js) with one row for each, which is tapped before the place is tapped in the picture. Page wiring only: the page keeps the places
// and says which are set; nothing here measures or saves.

import { kBtn } from "../../ui/kit.js";
import { setupSheetHtml, bindSetupSheet } from "./setupSheet.js";

/** @param {string} lang @param {readonly [string, string]} w */
const say = (lang, w) => (lang === "hi" ? w[1] : w[0]);

/** @typedef {readonly [string, string]} Words  English and Hindi */
/**
 * What a test gives to this screen.
 * @typedef {{rows: ReadonlyArray<{id: string, icon: string, title: Words, todo: Words, set: Words, tap?: Words}>, pill: Words, pillOk: Words, need: Words,
 *   extra?: (lang: string, d: any) => string}} RowsOf
 *   rows: id is the button's own id, todo and set the line under it, tap the pill while the place is waited for; pill, pillOk: before and after all is set;
 *   need: what is missing, above Done; extra: more controls (safe HTML), such as the length of a lap
 */
/** @typedef {import("./setupSheet.js").SetupState & {rows: Record<string, boolean>, tapping: string|null, linesOk: boolean}} RowsState  tapping: the row whose place is waited for */

/** @param {string} lang @param {RowsOf} cfg @param {any} [d]  what cfg.extra needs */
export const rowsSetupHtml = (lang, cfg, d) => setupSheetHtml(lang, null, {
  rows: cfg.rows.map(r => ({ id: r.id, icon: r.icon, title: say(lang, r.title) })),
  tool: kBtn(say(lang, ["Reset", "रीसेट"]), "plain", { id: "btnSprintReset", "aria-label": say(lang, ["Reset lines", "रेखाएँ रीसेट"]) }),
  extra: cfg.extra ? cfg.extra(lang, d) : "",
});

/** @param {RowsOf} cfg @returns {(s: RowsState, lang: string) => import("./setupSheet.js").SetupWords} */
export const rowsSetupWords = cfg => (s, lang) => {
  const at = cfg.rows.find(r => r.id === s.tapping), tick = s.declNeeded ? say(lang, ["Before Done: tick both statements.", "हो गया से पहले: दोनों कथनों पर टिक करें।"]) : "";
  return {
    pill: at && at.tap ? say(lang, at.tap) : say(lang, s.linesOk ? cfg.pillOk : cfg.pill), good: s.linesOk && !at, a4: "", ground: "", problem: "",
    rows: Object.fromEntries(cfg.rows.map(r => [r.id, say(lang, s.rows[r.id] ? r.set : r.todo)])),
    need: [s.linesOk ? "" : say(lang, cfg.need), tick].filter(Boolean).join("\n"), done: s.ready,
  };
};

/**
 * @param {Document} doc @param {RowsOf} cfg
 * @param {Omit<Parameters<typeof bindSetupSheet>[1], "words"|"rows">} o
 */
export const bindRowsSetup = (doc, cfg, o) => bindSetupSheet(doc, { ...o, words: rowsSetupWords(cfg), rows: cfg.rows.map(r => r.id) });

/** While a place is waited for, only the picture, the pill and the back button are there: a line near the edge is not under the sheet. */
export const ROWS_SETUP_CSS = `
.cam-wrap.hs.tapping:not(.fs):not(.rd):not(.spm) .hs-sheet,.cam-wrap.hs.tapping:not(.fs):not(.rd):not(.spm) .hs-bar{display:none}
.cam-wrap.hs.tapping .hs-right{visibility:hidden}
.hs-extra{display:flex;flex-direction:column;gap:8px;padding:10px 0;border-top:1px solid var(--k-line);font-size:var(--t-s);color:var(--k-grey)}
.hs-extra:empty{display:none}
.hs-seg{display:grid;grid-auto-flow:column;grid-auto-columns:1fr;gap:4px;padding:4px;border-radius:999px;background:var(--k-chip)}
.hs-seg button{display:flex;align-items:center;justify-content:center;text-align:center;min-height:44px;border:0;border-radius:999px;background:none;color:var(--k-grey);font:inherit;font-size:var(--t-s);font-weight:600;cursor:pointer}
.hs-seg button[aria-pressed=true]{background:var(--k-sel);color:var(--k-ink);box-shadow:0 1px 3px rgba(0,0,0,.14)}
.hs-line{display:flex;align-items:center;gap:12px;font-size:var(--t-s);color:var(--k-ink)}.hs-line>:first-child{flex:1}
.hs-line select,.hs-line input:not([type=checkbox]){flex:none;height:44px;min-width:88px;box-sizing:border-box;border:0;border-radius:12px;padding:0 12px;background:var(--k-chip);color:var(--k-ink);font:inherit;font-size:var(--t-m);font-weight:600}
.gcam.ht .cam-wrap.needls.q0 .lswarn{top:calc(74px + var(--st,0px));left:76px;right:76px;padding:8px 14px;border-radius:18px;background:#fff;color:#111318;font-size:var(--t-s);font-weight:600;box-shadow:0 2px 10px rgba(0,0,0,.15)}
.gcam.ht .cam-wrap.needls.q0.rd .lswarn,.gcam.ht .cam-wrap.needls.q0.fs .lswarn{top:calc(112px + var(--st,0px));left:76px;right:16px}
`;
