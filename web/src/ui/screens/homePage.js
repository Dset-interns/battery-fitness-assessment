// The home page (owner's design, 30 Dec 2026): one ring that says how far the next athlete is, their short name, and
// two things to do; behind it the living light (src/ui/motion/homeLight.js). Nothing open: a plus sign, and the choice
// between one person and a group. Also the floating menu of the main pages. Pure: data in, HTML out; the buttons use
// the page's data-act hooks.
import { ICON, esc } from "../parts/kit.js";
import { shortName } from "../parts/shortName.js";

/**
 * @typedef {{lang: string, dark: boolean, offlineReady: boolean, choosing: boolean, session: null|{done: number,
 *   total: number, name: string, more: number}}} HomeData choosing: the menu of "Start new" is open; session: of the athlete whose turn it is; name: "" when a whole group is
 *   done, then more says how many they are
 */

/** Owner, 30 Dec 2026: the name on the home page has at most 8 signs. */
export const NAME_MAX = 8;

const HOUSE =
  '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 11l8-7 8 7v9h-5v-6H9v6H4z"/></svg>';

const MOON =
  '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" aria-hidden="true"><path d="M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5z"/></svg>';

const PLUS =
  '<svg class="hm-plus" viewBox="0 0 96 96" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round" aria-hidden="true"><path d="M48 8v80M8 48h80"/></svg>';

/**
 * The small menu at the bottom of the main pages, and under it who built the app.
 * @param {string} lang
 * @param {"home"|"athletes"|"reports"|"settings"} at the page shown
 * @returns {string}
 */
export function navHtml(lang, at) {
  const L = (/** @type {string} */ en, /** @type {string} */ hi) => (lang === "hi" ? hi : en);
  const items = [
    ["home", HOUSE, L("Home", "होम"), 'data-act="go" data-s="home"'],
    ["athletes", ICON.people, L("Athletes", "एथलीट"), 'data-act="go" data-s="athletes"'],
    ["reports", ICON.sheet, L("Reports", "रिपोर्ट"), 'data-act="viewreport"'],
    ["settings", ICON.sliders, L("Settings", "सेटिंग"), 'data-act="go" data-s="settings"'],
  ];
  return `<nav class="hm-nav">${items.map(([k, icon, name, act]) => (k === at ? `<b aria-current="page">${icon}${name}</b>` : `<button ${act} aria-label="${name}">${icon}</button>`)).join("")}</nav><p class="hm-by">${L("Built by DSeT Consulting", "DSeT Consulting द्वारा निर्मित")}</p>`;
}

/**
 * The two things to do. The left one begins and the right one ends exactly at the ring's edges, the line is in the
 * middle, and both keep the same distance from it. That works because the two words are about equally long: `mid` is
 * the distance (px, for a ring of 280 px) that leaves each picture beside its word.
 * @param {string} lang @param {"go"|"done"|"none"} what @param {boolean} choosing the menu hangs below them
 */
function actions(lang, what, choosing) {
  const hi = lang === "hi";
  /** @type {Record<string, [number, string[], string[]]>} */
  const all = {
    go: [
      hi ? 53 : 41,
      ["startflow", ICON.play, hi ? "जारी रखें" : "Continue", "p"],
      ["modal", ICON.plus, hi ? "नया शुरू" : "Start new", "a"],
    ],
    done: [
      hi ? 41 : 36,
      ["viewreport", ICON.sheet, hi ? "रिपोर्ट देखें" : "See report", "s"],
      ["modal", ICON.plus, hi ? "नया शुरू" : "Start new", "a"],
    ],
    none: [
      hi ? 41 : 22,
      ["newone", ICON.person, hi ? "एक व्यक्ति" : "One person", "o"],
      ["newgroup", ICON.people, hi ? "एक समूह" : "One group", "g"],
    ],
  };
  const [mid, ...two] = all[what];
  const one = (/** @type {string[]} */ [act, icon, word, k]) =>
    `<button class="hm-${k}" data-act="${act}"${act === "modal" ? ' data-v="new"' : ""}>${icon}<span>${word}</span></button>`;
  return `<div class="hm-act" style="--mid:${mid}">${two.map(one).join("")}${choosing ? choice(lang) : ""}</div>`;
}

/** Under "Start new" or the big plus: for whom. @param {string} lang */
function choice(lang) {
  const hi = lang === "hi";
  return `<div class="hm-veil" data-act="back"></div><div class="hm-menu" role="group" aria-label="${hi ? "नया मूल्यांकन" : "New assessment"}"><button data-act="newone">${ICON.person}${hi ? "एक व्यक्ति" : "One person"}</button><button data-act="newgroup">${ICON.people}${hi ? "एक समूह" : "One group"}</button></div>`;
}

/** @param {HomeData} d @returns {string} */
export function homeHtml(d) {
  const L = (/** @type {string} */ en, /** @type {string} */ hi) => (d.lang === "hi" ? hi : en);
  const s = d.session;
  const share = s?.total ? Math.round((100 * s.done) / s.total) : 0;
  const over = !!s && s.done >= s.total;
  const name = s && (s.name ? shortName(s.name, NAME_MAX) : L(`${s.more} athletes`, `${s.more} एथलीट`));
  const said = s && L(`${s.done} of ${s.total} tests done`, `${s.total} में से ${s.done} टेस्ट हो गए`);
  const ring = `<svg viewBox="0 0 280 280" fill="none" stroke="#fff" aria-hidden="true"><circle cx="140" cy="140" r="138.5" stroke-opacity=".28"/><circle class="hm-arc" ${s ? `data-ring="home|${esc(s.name)}|${s.total}"` : ""} cx="140" cy="140" r="138.5" pathLength="100" stroke-width="3" stroke-linecap="round" stroke-dasharray="${share} 100" ${share ? "" : 'opacity="0"'} transform="rotate(-90 140 140)"/></svg>`;
  return `<div class="scr hm${d.choosing ? " hm-open" : ""}${s ? "" : " hm-none"}"><div class="hm-bg" aria-hidden="true"></div>
<main class="main">
 <div class="hm-bar"><img class="hm-sai" src="sai-logo-white.svg" alt="Sports Authority of India"><button class="hm-l hm-d" data-act="dark" aria-label="${d.dark ? L("Light mode", "लाइट मोड") : L("Dark mode", "डार्क मोड")}">${d.dark ? ICON.sun : MOON}</button><button class="hm-l" data-act="lang">${d.lang === "en" ? "हिन्दी" : "English"}</button></div>
 <h1 class="hm-h">${L("Fitness assessment", "फिटनेस मूल्यांकन")}</h1>
 <div class="hm-ring" ${s ? `role="img" aria-label="${said}"` : ""}>${ring}${s ? `<b>${s.done}<small>/${s.total}</small></b>` : `<button class="hm-new" data-act="modal" data-v="new" aria-label="${L("New assessment", "नया मूल्यांकन")}">${PLUS}</button>`}</div>
 <p class="hm-who">${name ? esc(name) : ""}</p>
 ${actions(d.lang, !s ? "none" : over ? "done" : "go", d.choosing)}
 ${d.offlineReady ? "" : `<p class="hm-net">${L("Connect to the internet once", "एक बार इंटरनेट से जोड़ें")}</p>`}
</main>
${navHtml(d.lang, "home")}</div>`;
}
