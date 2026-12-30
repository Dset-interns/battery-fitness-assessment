// The colour of the page at its top and bottom edge, for the strips behind Android's status and navigation bars
// (Bridge.setEdges in WebAppActivity.kt). Without this a white bar or an open panel ends in a band of another
// colour. The colours are read from the page itself, so a new page needs nothing.

/**
 * How far from the left side the colour is read, px: cards and the floating menu keep 12 px or more, bars and
 * panels go to the side. Layout only.
 */
const SIDE_PX = 2;

/** The camera picture, or nothing behind it. */
const PICTURE = "rgb(17, 19, 24)";

/**
 * @param {string} css rgb(), rgba() or color(srgb …), as getComputedStyle gives them
 * @returns {[number, number, number, number]}
 */
export function rgba(css) {
  const n = (css.replace(/^color\(srgb/, "").match(/[\d.]+/g) || []).map(Number);
  const k = css.startsWith("color(") ? 255 : 1;
  return n.length < 3 ? [0, 0, 0, 0] : [n[0] * k, n[1] * k, n[2] * k, n[3] ?? 1];
}

/**
 * Layers from the top one down, mixed until nothing shines through.
 * @param {Array<[number, number, number, number]>} layers
 * @returns {string} #RRGGBB: Android reads no short form
 */
export function blend(layers) {
  let left = 1;
  const c = [0, 0, 0];
  for (const [r, g, b, a] of layers) {
    [r, g, b].forEach((v, i) => {
      c[i] += v * a * left;
    });
    left *= 1 - a;
    if (left <= 0) break;
  }
  return `#${c
    .map(v => Math.min(255, Math.round(v)).toString(16).padStart(2, "0"))
    .join("")
    .toUpperCase()}`;
}

/** @param {string} image  a computed background-image @param {"top"|"bottom"} edge @returns {string|null} */
export function gradientEnd(image, edge) {
  const c = /gradient\(/.test(image) ? image.match(/rgba?\([^)]*\)|color\([^)]*\)/g) : null;
  return c ? c[edge === "top" ? 0 : c.length - 1] : null;
}

/** Does this colour need light signs on it? (relative brightness, the usual weights) @param {string} hex */
export const isDark = hex =>
  0.299 * parseInt(hex.slice(1, 3), 16) +
    0.587 * parseInt(hex.slice(3, 5), 16) +
    0.114 * parseInt(hex.slice(5, 7), 16) <
  140;

/** @param {Element} e @param {"top"|"bottom"} edge @returns {[number, number, number, number]} */
function paintOf(e, edge) {
  if (e.tagName === "VIDEO") return rgba(PICTURE);
  const s = getComputedStyle(e);
  return rgba(gradientEnd(s.backgroundImage, edge) || s.backgroundColor);
}

/**
 * What is seen at the two edges now.
 * @param {Document} doc
 * @returns {{top: string, bottom: string}}
 */
export function edgesNow(doc) {
  const at = (/** @type {number} */ y, /** @type {"top"|"bottom"} */ edge) =>
    blend([
      ...doc.elementsFromPoint(SIDE_PX, y).map(e => paintOf(e, edge)),
      rgba(getComputedStyle(doc.body).backgroundColor),
      rgba(PICTURE),
    ]);
  return { top: at(1, "top"), bottom: at(innerHeight - 2, "bottom") };
}

/**
 * What the edges will be when a panel or a page that is still moving has arrived: the open panel, else the bar
 * with the buttons, else the page.
 * @param {Document} doc @param {string} page the page's own colour @returns {{top: string, bottom: string}}
 */
export function edgesSoon(doc, page) {
  const last = (/** @type {string} */ q) => [...doc.querySelectorAll(q)].pop();
  const base = rgba(page);
  const full = last(".ks-wrap, #jgBusy, #app .hm-bg");
  const dim = last(".scrim, .ks-scrim, .hm-veil");
  const low = last(".sheet, .k-ask") || last("#app .k-bar");
  const top = [...(dim ? [paintOf(dim, "top")] : []), ...(full ? [paintOf(full, "top")] : []), base];
  return {
    top: blend(top),
    bottom: blend([
      ...(low ? [paintOf(low, "bottom")] : [dim, full].flatMap(e => (e ? [paintOf(e, "bottom")] : []))),
      base,
    ]),
  };
}
