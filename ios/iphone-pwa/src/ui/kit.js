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
  info: svg('<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.5"/>', 18, 1.7),
  trash: svg('<path d="M4 7h16M9 7V4.5h6V7M6.5 7l.9 12.2a1 1 0 001 .8h7.2a1 1 0 001-.8L17.5 7M10 11v6M14 11v6"/>', 18, 1.7),
  dl: svg('<path d="M12 3v12M7.5 10.5L12 15l4.5-4.5M5 20h14"/>', 18, 1.7),
  print: svg('<path d="M7 8V3h10v5M7 17H4V9h16v8h-3"/><path d="M7 14h10v7H7z"/>', 18, 1.7),
  share: svg('<path d="M12 3v12M7.5 7.5L12 3l4.5 4.5M5 13v7h14v-7"/>', 18, 1.7),
  shield: svg('<path d="M12 2.5l8 3v6c0 5-3.5 8.5-8 10-4.5-1.5-8-5-8-10v-6z"/><path d="M8.5 12l2.5 2.5 4.5-5"/>', 18, 1.7),
  stopwatch: svg('<circle cx="12" cy="14" r="7.5"/><path d="M12 10v4l2.5 2M10 2.5h4M12 2.5v4"/>', 18, 1.7),
  camOff: svg('<path d="M3 8h3.5l2-3h7l2 3H21v11H3z"/><circle cx="12" cy="13" r="3.6"/><path d="M3 3l18 18"/>', 40, 1.7),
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
  pen: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 20l1-4.2L16.2 4.6a1.7 1.7 0 0 1 2.4 0l.8.8a1.7 1.7 0 0 1 0 2.4L8.2 19z"/><path d="M14.5 6.5l3 3"/></svg>',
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
.k-round{width:44px;height:44px;flex:none;border-radius:50%;border:0;background:#fff;color:#111318;display:flex;align-items:center;justify-content:center;box-shadow:var(--sh-2);cursor:pointer}
.k-btn{border:0;font:inherit;cursor:pointer;display:flex;align-items:center;justify-content:center;gap:6px;text-align:center}
.k-main{min-height:56px;padding:6px 16px;line-height:1.2;width:100%;border-radius:999px;background:var(--k-accent);color:#fff;font-size:var(--t-m);font-weight:600}
.k-plain{min-height:48px;padding:6px 16px;line-height:1.2;border-radius:999px;background:var(--k-chip);color:var(--k-ink);font-size:var(--t-m);font-weight:600}
.k-link{min-height:44px;width:100%;background:none;color:var(--k-grey);font-size:var(--t-s)}.k-link b{color:var(--k-ink);font-weight:600}
.k-btn:disabled{opacity:.42;cursor:default}
.k-grab{flex:none;height:28px;width:100%;border:0;background:none;display:flex;align-items:center;justify-content:center;cursor:grab;touch-action:none}
.k-grab{position:relative}.k-grab::before{content:"";position:absolute;inset:-10px 0 -6px}      /* easier to catch than it looks */
.k-grab span{width:40px;height:5px;border-radius:var(--r-1);background:var(--k-line)}
.k-sheet{background:var(--k-card);color:var(--k-ink);border-radius:var(--r-4) var(--r-4) 0 0;box-shadow:var(--sh-3);touch-action:pan-y;will-change:transform;overscroll-behavior:contain}
.k-bar{background:var(--k-card);padding:10px 16px calc(12px + var(--sb,0px));display:flex;flex-direction:column;gap:2px;border-top:1px solid var(--k-line)}
.k-fix{position:sticky;bottom:0;z-index:6;margin-top:auto}      /* the bar with the main button on a page that scrolls */
.k-fold{border-top:1px solid var(--k-line)}
.k-fold summary{list-style:none;display:flex;align-items:center;justify-content:space-between;gap:12px;min-height:52px;cursor:pointer;font-size:var(--t-m);font-weight:600;color:var(--k-ink)}
.k-fold summary::-webkit-details-marker{display:none}.k-fold[open]>summary .k-chev{transform:rotate(180deg)}.k-fold-in{padding-bottom:14px}
.k-progress{height:4px;border-radius:var(--r-1);background:var(--k-line);overflow:hidden}.k-progress i{display:block;height:100%;background:var(--k-accent)}
.k-tick{flex:none;width:26px;height:26px;border-radius:50%;border:2px solid var(--k-line);color:transparent;display:flex;align-items:center;justify-content:center}
.k-tick.on{background:var(--k-ink);border-color:var(--k-ink);color:var(--k-card)}
.k-chev{flex:none;color:var(--k-grey)}
.k-pill{display:inline-flex;align-items:center;gap:6px;font-size:var(--t-xs);font-weight:600;padding:5px 10px;border-radius:999px;white-space:nowrap}
.k-n{background:var(--k-chip);color:var(--k-ink)}.k-a{background:var(--amber-bg);color:var(--amber)}.k-g{background:var(--green-bg);color:var(--green)}.k-r{background:var(--red-bg);color:var(--red)}
.ks-wrap{position:fixed;inset:0;z-index:40;display:flex;flex-direction:column;color:#fff;background:linear-gradient(172deg,#6679BA 0%,#5265A0 38%,#36457A 100%)}
.ks-hero{position:relative;flex:none;padding:calc(28px + var(--st,env(safe-area-inset-top,0px))) 24px 46px;display:flex;flex-direction:column;align-items:flex-start;gap:14px;min-height:31dvh;justify-content:flex-end}
.ks-hero p{margin:0}.ks-sub{font-size:var(--t-s);line-height:1.4;color:#DDE3F5;margin-bottom:auto!important;padding-right:64px}
.ks-val{display:flex;align-items:baseline;gap:8px}.ks-v{font-family:var(--font-num);font-size:var(--t-n);font-weight:700;line-height:1;letter-spacing:-.02em}.ks-u{font-size:var(--t-l);font-weight:600;color:#DDE3F5}
.ks-no{font-size:var(--t-xl);font-weight:700;line-height:1.1;letter-spacing:-.01em}
.ks-say{display:flex;align-items:center;gap:10px;font-size:var(--t-m);line-height:1.4;padding-right:56px}.ks-say span{flex:none;width:26px;height:26px;border-radius:50%;background:#fff;color:#36457A;display:flex;align-items:center;justify-content:center}.ks-say svg{width:14px;height:14px}
.ks-is-good .ks-say span{color:#13704A}.ks-is-estimate .ks-say span{color:#D97B4E}.ks-is-rejected .ks-say span,.ks-is-technical .ks-say span{color:#B0261E}
.ks-rule{position:absolute;right:0;top:0;bottom:0;pointer-events:none;width:44px;opacity:.5;background:repeating-linear-gradient(180deg,#fff 0 1.5px,transparent 1.5px 60px) right/38px 100% no-repeat,repeating-linear-gradient(180deg,rgba(255,255,255,.7) 0 1.5px,transparent 1.5px 12px) right/18px 100% no-repeat;-webkit-mask:linear-gradient(180deg,transparent,#000 110px);mask:linear-gradient(180deg,transparent,#000 110px)}
.ks-sheet{position:absolute;left:0;right:0;top:calc(104px + var(--st,env(safe-area-inset-top,0px)));bottom:var(--ks-bar,0px);background:var(--k-page);display:flex;flex-direction:column;overflow:hidden;box-shadow:none}
.ks-body{flex:1;min-height:0;overflow-y:auto;padding:4px 16px 24px;display:flex;flex-direction:column;gap:12px}.ks-body>*{flex:none}
.ks-part>.km{border:0;padding-top:0}.ks-part{background:var(--k-card);border-radius:var(--r-3);padding:16px}.ks-part>.km{padding:0}.ks-att{display:flex;flex-direction:column;gap:12px}
.ks-att .hp2-tries li{background:var(--k-card);border-radius:var(--r-3);padding:14px 6px}.ks-att .hp2-tries b{color:var(--k-ink)}.ks-att .hp2-tries small{color:var(--k-grey)}.ks-att .hp2-tries .best small{color:var(--k-ink)}
.ks-part{display:flex;flex-direction:column;gap:12px}.ks-part h2{margin:0;font-size:var(--t-l);line-height:1.25;font-weight:700;color:var(--k-ink)}
.ks-line{margin:0;font-size:var(--t-m);line-height:1.45;color:var(--k-ink)}.ks-line b{font-weight:600}.ks-limit{color:var(--k-grey);font-size:var(--t-s)}
.ks-why{margin:0;padding:0;list-style:none;font-size:var(--t-m);line-height:1.5;color:var(--k-grey);display:flex;flex-direction:column;gap:10px}
#savedWhy{color:var(--k-ink)}
.km{display:flex;flex-direction:column;gap:8px;padding:12px 0;border-top:1px solid var(--k-line,rgba(0,0,0,.12));border-bottom:1px solid var(--k-line,rgba(0,0,0,.12))}.km p{margin:0}
.km-top{display:flex;justify-content:space-between;gap:12px;font-size:var(--t-m);color:var(--k-ink)}.km-top b{font-weight:600}.km-pts{font-variant-numeric:tabular-nums;white-space:nowrap}
.km-bar{position:relative;height:8px;border-radius:var(--r-1);background:var(--k-chip)}.km-bar i{display:block;height:100%;border-radius:var(--r-1);background:#D97B4E}.km-g .km-bar i{background:var(--green)}.km-r .km-bar i{background:var(--red)}
.km-bar u{position:absolute;top:-3px;width:2px;height:14px;background:var(--k-ink)}.km-say{font-size:var(--t-s);line-height:1.45;color:var(--k-ink)}.km-whys{margin:0;padding-left:18px;display:grid;gap:6px;font-size:var(--t-s);line-height:1.45;color:var(--k-ink)}
.km-rows{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:12px}.km-row{display:flex;flex-direction:column;gap:2px}.km-what{font-size:var(--t-s);line-height:1.45;color:var(--k-grey)}
.km-says{font-size:var(--t-s);line-height:1.45;color:var(--k-ink)}.km-rows+.km-what{padding-top:12px}.km-ok .km-says{color:var(--green)}
.ks-bar{flex:none;margin-top:auto;position:relative;padding-top:12px;gap:8px}#savedMainWords{display:flex;flex-direction:column;align-items:flex-start;gap:14px;transform-origin:0 0}
.bz{position:fixed;inset:0;z-index:80;display:flex;flex-direction:column;align-items:center;justify-content:center;padding:32px;color:#fff;text-align:center;background:linear-gradient(172deg,#6679BA 0%,#5265A0 42%,#36457A 100%);animation:bz-in .3s ease-out}
.bz-in{display:flex;flex-direction:column;align-items:center;width:100%;max-width:320px}.bz h2{margin:36px 0 8px;font-size:var(--t-xl);line-height:1.15;font-weight:700;letter-spacing:-.01em}.bz p{margin:0;font-size:var(--t-m);line-height:1.5;color:#DDE3F5}
.bz-rule{display:flex;align-items:flex-end;justify-content:space-between;width:100%;height:84px;border-bottom:2px solid rgba(255,255,255,.55)}
.bz-rule i{width:2px;height:30px;border-radius:var(--r-1);background:#fff;opacity:.45;transform-origin:50% 100%;animation:bz-wave 2.6s cubic-bezier(.45,0,.55,1) infinite;will-change:transform}.bz-rule i.l{height:46px;opacity:.95}
.bz-far{width:100%}.bz-bar{width:100%;height:4px;margin-top:32px;border-radius:var(--r-1);background:rgba(255,255,255,.22);overflow:hidden}.bz-bar b{display:block;height:100%;border-radius:var(--r-1);background:#fff;transform:scaleX(0);transform-origin:0 50%;transition:transform .4s ease-out}
.bz small{margin-top:10px;font-size:var(--t-s);font-variant-numeric:tabular-nums;color:#DDE3F5}.bz .bz-foot{position:absolute;left:0;right:0;bottom:calc(28px + var(--sb,0px));font-size:var(--t-s)}


.ks-scrim{position:absolute;inset:0;background:rgba(0,0,0,.35)}
.k-over{position:fixed;inset:0;z-index:90;display:flex;align-items:flex-end}
.k-ask{position:relative;width:100%;padding:24px 20px calc(16px + var(--sb,0px));display:flex;flex-direction:column;gap:12px}
.k-ask h2{margin:0;font-size:var(--t-l);font-weight:700;letter-spacing:-.01em}.k-ask p{margin:0 0 4px;font-size:var(--t-m);line-height:1.45;color:var(--k-grey)}
.k-h1{margin:0;font-size:var(--t-xl);font-weight:700;letter-spacing:-.02em;line-height:1.1;color:var(--k-ink)}
.k-sub{margin:0;font-size:var(--t-s);color:var(--k-grey)}
/* ---- the shared parts: a white card, a blue card, a list row, a note, a small button. A page uses these and adds only what is its own. ---- */
.k-card{background:var(--k-card);border-radius:var(--r-3);padding:14px 16px}.k-lines{padding:4px 16px}.k-lines>*+*{border-top:1px solid var(--k-line)!important}
.k-lines.sn-long>*{content-visibility:auto;contain-intrinsic-height:auto 60px}      /* a long list: what is not on the screen is not drawn */
.k-blue{background:var(--k-accent);color:#fff;border-radius:var(--r-3);padding:18px}.k-blue h2{margin:2px 0;font-size:var(--t-l);font-weight:700}.k-blue p{margin:0;font-size:var(--t-s);overflow-wrap:anywhere}
.k-blue .k-progress{height:6px;margin-bottom:6px;background:rgba(255,255,255,.28)}.k-blue .k-progress i{background:#fff}.k-blue small{color:#fff!important;opacity:.85}
.k-row{display:flex;align-items:center;gap:12px;width:100%;min-height:52px;padding:6px 0;border:0;background:none;color:inherit;font:inherit;text-align:left;list-style:none}
.k-row::-webkit-details-marker{display:none}summary.k-row,button.k-row{cursor:pointer}.k-row>svg{flex:none;color:var(--k-grey)}.k-row>svg:last-child{transition:transform .2s}details[open]>.k-row>svg:last-child{transform:rotate(180deg)}
.k-ico{flex:none;width:32px;height:32px;border-radius:var(--r-2);background:var(--k-chip);color:var(--k-ink);display:grid;place-items:center;font-size:var(--t-s);font-weight:600}
.k-tx{flex:1;min-width:0;font-size:var(--t-m);font-weight:600;line-height:1.3;overflow-wrap:anywhere}.k-tx b{display:block;font-weight:600}.k-tx small{display:block;font-size:var(--t-xs);font-weight:400;color:var(--k-grey)}
.sn-b{height:40px;padding:0 16px;border-radius:999px;background:var(--k-chip);color:var(--k-ink);font-size:var(--t-s);font-weight:600;display:inline-flex;align-items:center;justify-content:center;gap:7px;flex:none}.sn-b:disabled{opacity:.5}.sn-s{padding-right:10px}.k-blue .sn-b{background:#fff;color:#36457A}
.note{display:flex;align-items:center;gap:12px;padding:14px 16px;border-radius:var(--r-3);background:var(--k-card);font-size:var(--t-s);line-height:1.45}.sheet .note{background:var(--k-chip)}.note.am{background:var(--k-accent)!important;color:#fff;font-weight:600}.note.gr{background:var(--green-bg)}
.note.am>svg:first-child{flex:none;box-sizing:border-box;width:32px;height:32px;padding:6px;border-radius:var(--r-2);background:#fff;color:#5265A0}
.k-duo{flex-direction:row;gap:8px}.k-duo .k-btn{flex:1;width:auto}.sheet .k-bar{position:static}.sheet .k-round{margin-right:10px;background:var(--k-chip);color:var(--k-ink);box-shadow:none}.sn .k-bar{background:var(--k-page);border-top:0}.sn .main .k-plain{background:var(--k-card)}.sn .main .k-card .k-plain{background:var(--k-chip)}
.stat b{display:block;font-family:var(--font-num);font-size:var(--t-xl);line-height:1.1}.stat b small{font-size:var(--t-m);color:var(--k-grey);font-weight:400}.stat span{display:block;margin-top:2px;font-size:var(--t-xs);line-height:1.3;color:var(--k-grey)}
.recsheet{display:flex;flex-direction:column;gap:16px}.rt-wrap{overflow-x:auto;padding:6px 16px}.k-grab-line{flex:none;width:40px;height:5px;margin:10px auto 0;border-radius:var(--r-1);background:var(--k-line)}
.k-card>summary,.k-card>.k-fold>summary{list-style:none;display:flex;align-items:center;gap:12px;min-height:52px;cursor:pointer;font-size:var(--t-m);font-weight:600}.k-card>summary::-webkit-details-marker{display:none}.cfoldb{padding:4px 0 14px;display:flex;flex-direction:column;gap:10px;font-size:var(--t-s)}
.k-lines.hs-list:empty{display:none}
`;
