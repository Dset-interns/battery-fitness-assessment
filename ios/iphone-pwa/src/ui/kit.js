// The app's shared look (owner request 23 Dec 2026: "the same thing looks the same on every page"): one back button, one main button, one
// plain button, one bottom sheet with its handle, one row with an icon and a tick, one pill, and one set of line icons. Every new screen uses
// these; a screen that cannot changes it in one place here. Pure: strings in, HTML out; the sheet's movement is src/ui/bottomSheet.js.
// Colours: one ink for text (black), one grey, the accent only on main buttons. Works in light and dark (the page's own variables).

/** @param {string} s */
export const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c] || c);

const svg = (/** @type {string} */ body, /** @type {number} */ size = 20, /** @type {number} */ sw = 1.8) =>
  `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;

/** The line icons, one style (24 grid, round ends). */
export const ICON = Object.freeze({
  back: svg('<path d="M15 6l-6 6 6 6"/>'),
  close: svg('<path d="M6 6l12 12M18 6L6 18"/>'),
  flip: svg('<path d="M4 10a8.5 8.5 0 0 1 15-3M20 14a8.5 8.5 0 0 1-15 3M19.5 3v4.5H15M4.5 21v-4.5H9"/><circle cx="12" cy="12" r="2.5"/>', 22),
  chevDown: svg('<path d="M6 9l6 6 6-6"/>', 18, 2),
  chevRight: svg('<path d="M9 6l6 6-6 6"/>', 18, 2),
  tick: svg('<path d="M5 12l5 5 9-10"/>', 14, 3),
  refresh: svg('<path d="M20 12a8 8 0 1 1-2.3-5.7M20 4v5h-5"/>', 16, 2),
  sheet: svg('<path d="M6 2.5h8l4 4v15H6z"/><path d="M14 2.5v4h4"/>', 18, 1.7),
  ground: svg('<path d="M3 17h18M8 17v-3M16 17v-3"/>', 18, 1.7),
  line: svg('<path d="M12 3v18M7 21h10"/>', 18, 1.7),
  flag: svg('<path d="M6 21V4M6 4h11l-2.5 4L17 12H6"/>', 18, 1.7),
  ruler: svg('<rect x="8" y="2" width="8" height="20" rx="1.5"/><path d="M8 6h3M8 10h4M8 14h3M8 18h4"/>', 18, 1.7),
  plus: svg('<path d="M12 5v14M5 12h14"/>', 18, 1.7),
  person: svg('<circle cx="12" cy="8" r="4"/><path d="M4.5 20.5a7.5 7.5 0 0 1 15 0"/>', 18, 1.7),
  people: svg('<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0M15.5 4.8a3.5 3.5 0 0 1 0 6.4M18 14.2a6.5 6.5 0 0 1 3.5 5.8"/>', 18, 1.7),
  list: svg('<path d="M9 6h12M9 12h12M9 18h12M3.5 6h1.5M3.5 12h1.5M3.5 18h1.5"/>', 18, 1.7),
  start: svg('<path d="M6 21V4M6 4h12l-3 4 3 4H6"/>', 18, 1.7),
  sun: svg('<circle cx="12" cy="12" r="4"/><path d="M12 2v2.5M12 19.5V22M4.2 4.2L6 6M18 18l1.8 1.8M2 12h2.5M19.5 12H22M4.2 19.8L6 18M18 6l1.8-1.8"/>', 22),
  camera: svg('<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>', 18, 1.7),
  gear: svg('<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>', 20, 1.7),
});

/** Words without emoji, for a line made elsewhere that still has them. @param {string} s */
export const noEmoji = s => String(s).replace(/[\p{Extended_Pictographic}\uFE0F]+\s*/gu, "").trim();

/** Attributes as text: {id: "x", "data-act": "back"} -> ` id="x" data-act="back"`; true gives a bare attribute, false/null leaves it out. */
const attrs = (/** @type {Record<string, string|boolean|null|undefined>} */ a) =>
  Object.entries(a).map(([k, v]) => (v === true ? ` ${k}` : v === false || v == null ? "" : ` ${k}="${esc(String(v))}"`)).join("");

/**
 * The round button at the top left (back) or top right (another icon).
 * @param {string} label  what it does, for screen readers
 * @param {Record<string, string|boolean|null|undefined>} [a]  e.g. {"data-act": "back"} or {id: "hsBack"}
 * @param {{icon?: string, right?: boolean}} [o]
 */
export function kBack(label, a = {}, o = {}) {
  return `<button type="button" class="k-round${o.right ? " k-right" : ""}" aria-label="${esc(label)}"${attrs(a)}>${o.icon || ICON.back}</button>`;
}

/**
 * A pill button: the main one (accent) or a plain one (grey), or a text link under the main one.
 * @param {string} html  its words (already safe HTML)
 * @param {"main"|"plain"|"link"} kind
 * @param {Record<string, string|boolean|null|undefined>} [a]
 */
export function kBtn(html, kind, a = {}) {
  return `<button type="button" class="k-btn k-${kind}"${attrs(a)}>${html}</button>`;
}

/** The handle at the top of a bottom sheet. @param {string} label @param {Record<string, string|boolean|null|undefined>} [a] */
export function kGrab(label, a = {}) {
  return `<button type="button" class="k-grab" aria-label="${esc(label)}"${attrs(a)}><span></span></button>`;
}

/**
 * A row: an icon in a round chip, a title and a line under it, and on the right a tick, a chevron or nothing.
 * @param {{icon: string, title: string, sub?: string, end?: "tick"|"chev"|"", on?: boolean, tickId?: string, subId?: string, tag?: "div"|"button"} & Record<string, any>} r
 */
export function kRow(r) {
  const tag = r.tag || "div";
  const end = r.end === "tick" ? `<span class="k-tick${r.on ? " on" : ""}"${r.tickId ? ` id="${esc(r.tickId)}"` : ""}>${ICON.tick}</span>` : r.end === "chev" ? `<span class="k-chev">${ICON.chevRight}</span>` : "";
  const a = /** @type {Record<string, any>} */ ({}); for (const k of Object.keys(r)) if (/^(id|data-|aria-)/.test(k)) a[k] = r[k];
  return `<${tag}${tag === "button" ? ' type="button"' : ""} class="k-row"${attrs(a)}><span class="k-ico">${r.icon}</span><span class="k-tx"><b>${r.title}</b>${r.sub != null ? `<small${r.subId ? ` id="${esc(r.subId)}"` : ""}>${r.sub}</small>` : ""}</span>${end}</${tag}>`;
}

/** A small pill: neutral, amber, green or red. @param {string} html @param {"n"|"a"|"g"|"r"} [tone] */
export function kPill(html, tone = "n") { return `<span class="k-pill k-${tone}">${html}</span>`; }

/** A part that is folded away until it is tapped. @param {string} title  safe HTML @param {string} body  safe HTML */
export function kFold(title, body) { return `<details class="k-fold"><summary>${title}<span class="k-chev">${ICON.chevDown}</span></summary><div class="k-fold-in">${body}</div></details>`; }

/** A thin bar: how much is done. Say the numbers in words beside it. @param {number} done @param {number} total */
export function kProgress(done, total) { return `<div class="k-progress" aria-hidden="true"><i style="width:${(total ? done / total * 100 : 0).toFixed(1)}%"></i></div>`; }

/** The shared styles. Added once to the page. */
export const KIT_CSS = `
:root{--t-n:48px;--t-xl:30px;--t-l:20px;--t-m:16px;--t-s:14px;--t-xs:12px}      /* the only text sizes of the new screens: numbers, page title, sheet title, main text and buttons, second line, small label */
:root{--k-accent:#5265A0;--k-ink:#111318;--k-grey:#6B7079;--k-chip:#F2F3F5;--k-line:#E3E5E8;--k-card:#fff;--k-page:#F2F3F5;--k-sel:#fff;--k-soft:#E8EBF5;--k-soft-ink:#2F3B66}
:root[data-theme=dark]{--k-accent:#5B70BC;--k-ink:#ECEFF5;--k-grey:#9DA6B5;--k-chip:#28303E;--k-line:#2C3442;--k-card:#1A202B;--k-page:#0E1218;--k-sel:#3D485C;--k-soft:#27304C;--k-soft-ink:#D9DFF3}
.k-round{width:44px;height:44px;flex:none;border-radius:50%;border:0;background:#fff;color:#111318;display:flex;align-items:center;justify-content:center;box-shadow:0 2px 10px rgba(0,0,0,.14);cursor:pointer}
.k-btn{border:0;font:inherit;cursor:pointer;display:flex;align-items:center;justify-content:center;gap:6px;text-align:center}
.k-main{height:56px;width:100%;border-radius:999px;background:var(--k-accent);color:#fff;font-size:var(--t-m);font-weight:600}
.k-plain{height:48px;padding:0 16px;border-radius:999px;background:var(--k-chip);color:var(--k-ink);font-size:var(--t-m);font-weight:600}
.k-link{height:44px;width:100%;background:none;color:var(--k-grey);font-size:var(--t-s)}.k-link b{color:var(--k-ink);font-weight:600}
.k-btn:disabled{opacity:.42;cursor:default}
.k-grab{flex:none;height:28px;width:100%;border:0;background:none;display:flex;align-items:center;justify-content:center;cursor:grab;touch-action:none}
.k-grab span{width:40px;height:5px;border-radius:3px;background:var(--k-line)}
.k-sheet{background:var(--k-card);color:var(--k-ink);border-radius:28px 28px 0 0;box-shadow:0 -6px 24px rgba(0,0,0,.12);touch-action:pan-y;will-change:transform;overscroll-behavior:contain}
.k-bar{background:var(--k-card);padding:10px 16px calc(12px + var(--sb,0px));display:flex;flex-direction:column;gap:2px;box-shadow:0 -1px 0 var(--k-line)}
.k-fix{position:sticky;bottom:0;z-index:6;margin-top:auto}      /* the bar with the main button on a page that scrolls */
.k-fold{border-top:1px solid var(--k-line)}
.k-fold summary{list-style:none;display:flex;align-items:center;justify-content:space-between;gap:12px;min-height:52px;cursor:pointer;font-size:var(--t-m);font-weight:600;color:var(--k-ink)}
.k-fold summary::-webkit-details-marker{display:none}.k-fold[open]>summary .k-chev{transform:rotate(180deg)}.k-fold-in{padding-bottom:14px}
.k-progress{height:4px;border-radius:2px;background:var(--k-line);overflow:hidden}.k-progress i{display:block;height:100%;background:var(--k-accent)}
.k-row{display:flex;align-items:center;gap:12px;padding:10px 0;width:100%;border:0;border-top:1px solid var(--k-line);background:none;color:inherit;font:inherit;text-align:left}
.k-row:first-child{border-top:0}
.k-ico{flex:none;width:36px;height:36px;border-radius:50%;background:var(--k-chip);color:var(--k-ink);display:flex;align-items:center;justify-content:center}
.k-tx{flex:1;display:flex;flex-direction:column;min-width:0}.k-tx b{font-size:var(--t-m);font-weight:600}.k-tx small{font-size:var(--t-xs);color:var(--k-grey)}
.k-tick{flex:none;width:26px;height:26px;border-radius:50%;border:2px solid var(--k-line);color:transparent;display:flex;align-items:center;justify-content:center}
.k-tick.on{background:var(--k-ink);border-color:var(--k-ink);color:var(--k-card)}
.k-chev{flex:none;color:var(--k-grey)}
.k-pill{display:inline-flex;align-items:center;gap:6px;font-size:var(--t-xs);font-weight:600;padding:5px 10px;border-radius:999px;white-space:nowrap}
.k-n{background:var(--k-chip);color:var(--k-ink)}.k-a{background:var(--amber-bg,#FBEED8);color:var(--amber,#8C4F00)}.k-g{background:var(--green-bg,#E2F1E9);color:var(--green,#13704A)}.k-r{background:var(--red-bg,#FAE6E3);color:var(--red,#B0261E)}
.ks-wrap{position:fixed;inset:0;z-index:40;background:#05080C}
.ks-scrim{position:absolute;inset:0;background:rgba(0,0,0,.35)}
.ks-sheet{position:absolute;left:0;right:0;bottom:calc(var(--ks-bar,130px) + var(--sb,0px));max-height:70dvh;display:flex;flex-direction:column}
.ks-body{overflow-y:auto;padding:2px 20px 16px;display:flex;flex-direction:column;gap:8px}
.ks-head{display:flex;align-items:center;justify-content:space-between;gap:12px}
.ks-val{display:flex;align-items:baseline;gap:6px}.ks-v{font-family:var(--font-num);font-size:var(--t-n);font-weight:700;line-height:1;color:var(--k-ink)}.ks-u{font-size:var(--t-l);font-weight:600;color:var(--k-grey)}
.ks-no{font-size:var(--t-xl);font-weight:800;color:var(--red,#B0261E);letter-spacing:-.01em}
.ks-line{margin:0;font-size:var(--t-m);line-height:1.45;color:var(--k-ink)}.ks-line b{font-weight:600}.ks-limit{color:var(--k-grey);font-size:var(--t-s)}
.ks-why{margin:0;padding-left:18px;font-size:var(--t-s);line-height:1.45;color:var(--k-grey);display:flex;flex-direction:column;gap:4px}
.ks-say{font-weight:600}#savedWhy{color:var(--k-ink)}.ks-good{color:var(--green,#13704A)}.ks-estimate{color:var(--amber,#8C4F00)}
.km{display:flex;flex-direction:column;gap:8px;padding:12px 0;border-top:1px solid var(--k-line,rgba(0,0,0,.12));border-bottom:1px solid var(--k-line,rgba(0,0,0,.12))}.km p{margin:0}
.km-top{display:flex;justify-content:space-between;gap:12px;font-size:var(--t-m);color:var(--k-ink)}.km-top b{font-weight:600}.km-pts{font-variant-numeric:tabular-nums;white-space:nowrap}
.km-bar{position:relative;height:8px;border-radius:4px;background:var(--k-chip)}.km-bar i{display:block;height:100%;border-radius:4px;background:var(--amber,#8C4F00)}.km-g .km-bar i{background:var(--green,#13704A)}.km-r .km-bar i{background:var(--red,#B0261E)}
.km-bar u{position:absolute;top:-3px;width:2px;height:14px;background:var(--k-ink)}.km-say{font-size:var(--t-s);line-height:1.45;color:var(--k-ink)}
.km-rows{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:12px}.km-row{display:flex;flex-direction:column;gap:2px}.km-what{font-size:var(--t-s);line-height:1.45;color:var(--k-grey)}
.km-says{font-size:var(--t-s);line-height:1.45;color:var(--k-ink)}.km-rows+.km-what{padding-top:12px}.km-ok .km-says{color:var(--green,#13704A)}
.ks-two{display:flex;gap:8px}.ks-two .k-btn{flex:1;width:auto}
.ks-bar{position:absolute;left:0;right:0;bottom:0;z-index:2}
.k-over{position:fixed;inset:0;z-index:90;display:flex;align-items:flex-end}
.k-ask{position:relative;width:100%;padding:24px 20px calc(16px + var(--sb,0px));display:flex;flex-direction:column;gap:12px}
.k-ask h2{margin:0;font-size:var(--t-l);font-weight:800;letter-spacing:-.01em}.k-ask p{margin:0 0 4px;font-size:var(--t-m);line-height:1.45;color:var(--k-grey)}
.k-h1{margin:0;font-size:var(--t-xl);font-weight:800;letter-spacing:-.02em;line-height:1.1;color:var(--k-ink)}
.k-sub{margin:0;font-size:var(--t-s);color:var(--k-grey)}
`;
