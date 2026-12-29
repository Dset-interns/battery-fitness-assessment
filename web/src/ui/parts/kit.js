// The app's shared look (owner request 23 Dec 2026: "the same thing looks the same on every page"): one back
// button, one main button, one plain button, one bottom sheet with its handle, one row with an icon and a tick,
// one pill, and one set of line icons. Every new screen uses these; a screen that cannot changes it in one place
// here. Pure: strings in, HTML out; the sheet's movement is src/ui/parts/bottomSheet.js. Colours: one ink for text
// (black), one grey, the accent only on main buttons. Works in light and dark (the page's own variables).

/** @param {string} s */
export const esc = s =>
  String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c] || c);

const svg = (/** @type {string} */ body, /** @type {number} */ size = 20, /** @type {number} */ sw = 1.8) =>
  `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;

/** The line icons, one style (24 grid, round ends). */
export const ICON = Object.freeze({
  info: svg('<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.5"/>', 18, 1.7),
  trash: svg(
    '<path d="M4 7h16M9 7V4.5h6V7M6.5 7l.9 12.2a1 1 0 001 .8h7.2a1 1 0 001-.8L17.5 7M10 11v6M14 11v6"/>',
    18,
    1.7,
  ),
  dl: svg('<path d="M12 3v12M7.5 10.5L12 15l4.5-4.5M5 20h14"/>', 18, 1.7),
  print: svg('<path d="M7 8V3h10v5M7 17H4V9h16v8h-3"/><path d="M7 14h10v7H7z"/>', 18, 1.7),
  share: svg('<path d="M12 3v12M7.5 7.5L12 3l4.5 4.5M5 13v7h14v-7"/>', 18, 1.7),
  shield: svg(
    '<path d="M12 2.5l8 3v6c0 5-3.5 8.5-8 10-4.5-1.5-8-5-8-10v-6z"/><path d="M8.5 12l2.5 2.5 4.5-5"/>',
    18,
    1.7,
  ),
  stopwatch: svg('<circle cx="12" cy="14" r="7.5"/><path d="M12 10v4l2.5 2M10 2.5h4M12 2.5v4"/>', 18, 1.7),
  camOff: svg(
    '<path d="M3 8h3.5l2-3h7l2 3H21v11H3z"/><circle cx="12" cy="13" r="3.6"/><path d="M3 3l18 18"/>',
    40,
    1.7,
  ),
  back: svg('<path d="M15 6l-6 6 6 6"/>'),
  close: svg('<path d="M6 6l12 12M18 6L6 18"/>'),
  flip: svg(
    '<path d="M4 10a8.5 8.5 0 0 1 15-3M20 14a8.5 8.5 0 0 1-15 3M19.5 3v4.5H15M4.5 21v-4.5H9"/><circle cx="12" cy="12" r="2.5"/>',
    22,
  ),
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
  people: svg(
    '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0M15.5 4.8a3.5 3.5 0 0 1 0 6.4M18 14.2a6.5 6.5 0 0 1 3.5 5.8"/>',
    18,
    1.7,
  ),
  list: svg('<path d="M9 6h12M9 12h12M9 18h12M3.5 6h1.5M3.5 12h1.5M3.5 18h1.5"/>', 18, 1.7),
  start: svg('<path d="M6 21V4M6 4h12l-3 4 3 4H6"/>', 18, 1.7),
  sun: svg(
    '<circle cx="12" cy="12" r="4"/><path d="M12 2v2.5M12 19.5V22M4.2 4.2L6 6M18 18l1.8 1.8M2 12h2.5M19.5 12H22M4.2 19.8L6 18M18 6l1.8-1.8"/>',
    22,
  ),
  camera: svg('<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>', 18, 1.7),
  gear: svg(
    '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
    20,
    1.7,
  ),
});

/** Words without emoji, for a line made elsewhere that still has them. @param {string} s */
export const noEmoji = s =>
  String(s)
    .replace(/[\p{Extended_Pictographic}\uFE0F]+\s*/gu, "")
    .trim();

/**
 * Attributes as text: {id: "x", "data-act": "back"} -> ` id="x" data-act="back"`; true gives a bare attribute,
 * false/null leaves it out.
 */
const attrs = (/** @type {Record<string, string|boolean|null|undefined>} */ a) =>
  Object.entries(a)
    .map(([k, v]) => (v === true ? ` ${k}` : v === false || v == null ? "" : ` ${k}="${esc(String(v))}"`))
    .join("");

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

/**
 * The handle at the top of a bottom sheet.
 * @param {string} label
 * @param {Record<string, string|boolean|null|undefined>} [a]
 */
export function kGrab(label, a = {}) {
  return `<button type="button" class="k-grab" aria-label="${esc(label)}"${attrs(a)}><span></span></button>`;
}

/**
 * A row: an icon in a round chip, a title and a line under it, and on the right a tick, a chevron or nothing.
 * @param {{icon: string, title: string, sub?: string, end?: "tick"|"chev"|"", on?: boolean, tickId?: string,
 *   subId?: string, tag?: "div"|"button"} & Record<string, any>} r
 */
export function kRow(r) {
  const tag = r.tag || "div";
  const end =
    r.end === "tick"
      ? `<span class="k-tick${r.on ? " on" : ""}"${r.tickId ? ` id="${esc(r.tickId)}"` : ""}>${ICON.tick}</span>`
      : r.end === "chev"
        ? `<span class="k-chev">${ICON.chevRight}</span>`
        : "";
  const a = /** @type {Record<string, any>} */ ({});
  for (const k of Object.keys(r)) if (/^(id|data-|aria-)/.test(k)) a[k] = r[k];
  return `<${tag}${tag === "button" ? ' type="button"' : ""} class="k-row"${attrs(a)}><span class="k-ico">${r.icon}</span><span class="k-tx"><b>${r.title}</b>${r.sub != null ? `<small${r.subId ? ` id="${esc(r.subId)}"` : ""}>${r.sub}</small>` : ""}</span>${end}</${tag}>`;
}

/** A small pill: neutral, amber, green or red. @param {string} html @param {"n"|"a"|"g"|"r"} [tone] */
export function kPill(html, tone = "n") {
  return `<span class="k-pill k-${tone}">${html}</span>`;
}

/** A part that is folded away until it is tapped. @param {string} title  safe HTML @param {string} body  safe HTML */
export function kFold(title, body) {
  return `<details class="k-fold"><summary>${title}<span class="k-chev">${ICON.chevDown}</span></summary><div class="k-fold-in">${body}</div></details>`;
}

/** A thin bar: how much is done. Say the numbers in words beside it. @param {number} done @param {number} total */
export function kProgress(done, total) {
  return `<div class="k-progress" aria-hidden="true"><i style="width:${(total ? (done / total) * 100 : 0).toFixed(1)}%"></i></div>`;
}
