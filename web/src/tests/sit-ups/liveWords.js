// Sit-ups: what the recording screen shows over the picture: ready and go, then the count, the fouls and the time
// left, and a word for every sit-up that was counted or not. The counting is src/tests/sit-ups/measure.js; nothing here
// counts. Pure but for showSitupsLive, which writes the words.
import { L } from "../shared/testPage.js";

/** How long the word for the last sit-up stays (ms); as long as the older drawing on the picture kept it. */
export const FLASH_MS = 1100;

/**
 * @typedef {{lang: string, phase: string, why?: string|null, counting: boolean, done: boolean, reps: number,
 *   fouls: number, leftSec: number, flash: {ok: boolean, why?: string}|null, flashAgeMs: number}} LiveState
 *   phase: lie, ready or go; why: what is still missing before "ready" (src/tests/sit-ups/guide.js); counting: "go"
 *   was given; leftSec: what is left of the window
 */

/** @param {string|null|undefined} why @param {string} lang */
const missing = (why, lang) =>
  why === "seen"
    ? L(lang, "Whole body in the picture, side-on", "पूरा शरीर तस्वीर में, बगल से")
    : why === "knees"
      ? L(lang, "Bend the knees more", "घुटने और मोड़ें")
      : why === "hands"
        ? L(lang, "Hands behind the neck", "हाथ गर्दन के पीछे")
        : why === "flat"
          ? L(lang, "Lie flat on the back", "पीठ के बल सीधे लेटें")
          : L(lang, "Stay like this", "ऐसे ही रहें");

/**
 * @param {LiveState} s
 * @returns {{count: string, big: string, small: string, last: string, bad: boolean}} count: the line a screen
 *   reader hears
 */
export function situpsLiveWords(s) {
  const { lang } = s;
  const fouls = `${L(lang, "FOULS", "फाउल")} ${s.fouls}`;
  const on = !!s.flash && s.flashAgeMs < FLASH_MS;
  return {
    count: `${L(lang, "REPS", "सिट-अप")} ${s.reps} · ${fouls}`,
    big: s.counting
      ? String(s.reps)
      : s.phase === "ready"
        ? L(lang, "Ready", "तैयार")
        : s.phase === "go"
          ? L(lang, "Go", "शुरू")
          : "",
    small: s.counting
      ? `${s.done ? L(lang, "Time up", "समय पूरा") : `${Math.ceil(s.leftSec)} s`} · ${L(lang, "Fouls", "फाउल")} ${s.fouls}`
      : s.phase === "lie"
        ? missing(s.why, lang)
        : "",
    last: !on || !s.flash ? "" : s.flash.ok ? "+1" : `${L(lang, "Not counted", "गिना नहीं गया")}: ${s.flash.why || ""}`,
    bad: on && !!s.flash && !s.flash.ok,
  };
}

/** Hidden from screen readers: the same count is in the page's polite live region (liveRepCount). */
export const SITUPS_LIVE_HTML = `<div class="su-live" aria-hidden="true"><b id="suBig"></b><span id="suSmall"></span><em id="suLast"></em></div>`;

/** Writes only what changed: it is called for every frame. @param {Document} doc @param {LiveState} s */
export function showSitupsLive(doc, s) {
  const w = situpsLiveWords(s);
  for (const [id, text] of [
    ["liveRepCount", w.count],
    ["jgStep", w.count],
    ["suBig", w.big],
    ["suSmall", w.small],
    ["suLast", w.last],
  ]) {
    const el = doc.getElementById(id);
    if (el && el.textContent !== text) el.textContent = text;
  }
  const last = doc.getElementById("suLast");
  if (last) last.classList.toggle("bad", w.bad);
}
