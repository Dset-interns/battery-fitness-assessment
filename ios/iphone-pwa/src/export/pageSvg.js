// The SVG document that holds one A4 page of the report, to be drawn on a canvas and saved as a JPEG for the PDF (src/export/pdf.js). A foreignObject
// carries the page's own HTML and CSS, so the engine draws the text (Devanagari included) with the phone's own fonts. Pure string work: no DOM.
//
// The page script turns the report's HTML into well-formed XHTML, puts any image inside it as a data URL (an SVG drawn as an image may not load
// anything from outside itself), and passes both here.

/** A4 in CSS pixels at 96 per inch: 210 x 297 mm. The report page (`.page`, 210mm x 297mm) is laid out in this box. */
export const A4_CSS_PX = Object.freeze({ width: 794, height: 1123 });

/** Resolution of the page image, dots per inch: the owner order of 9 Dec 2026 (about 150 dpi; 1240 x 1754 pixels for A4). */
export const REPORT_DPI = 150;

/** JPEG quality of the page image: the owner order of 9 Dec 2026 (about 0.85). */
export const REPORT_JPEG_QUALITY = 0.85;

/** @param {number} dpi @returns {{width: number, height: number}} the pixel size of an A4 page at that resolution */
export const rasterSize = dpi => ({ width: Math.round(210 / 25.4 * dpi), height: Math.round(297 / 25.4 * dpi) });

/**
 * The smallest scale a report page may be shrunk to when its content is taller than A4. The smallest text on the page is 6.4 pt (`.page .rec-r .a em`);
 * at 0.75 it is 4.8 pt, about the least that stays legible at 150 dpi. A judgement of the developer, to be confirmed on the phones: docs/TUNABLES.md,
 * "Report PDF: smallest fit scale". Below it the PDF is refused and the print screen opens instead.
 */
export const MIN_FIT_SCALE = 0.75;

/**
 * How far to shrink a page so that its content fits the A4 box and nothing is cut off (the page is a fixed 297 mm box that hides what runs past it).
 * @param {number} contentPx  the height the content needs
 * @param {number} pagePx  the height of the page box
 * @returns {number | null}  1 if it fits, else a scale from MIN_FIT_SCALE to 0.99 rounded down to two decimals; null if it would need less than MIN_FIT_SCALE or the sizes are not usable
 */
export function pageFitScale(contentPx, pagePx) {
  if (!(Number.isFinite(contentPx) && Number.isFinite(pagePx) && contentPx > 0 && pagePx > 0)) return null;
  if (contentPx <= pagePx) return 1;
  const s = Math.floor(pagePx / contentPx * 100 + 1e-9) / 100;
  return s >= MIN_FIT_SCALE ? s : null;
}

/**
 * @param {string} xhtml  the page's markup, as well-formed XHTML (not escaped)
 * @param {string} css    the CSS the markup needs
 * @param {number} [scale]  from pageFitScale: below 1 the `.page` is drawn smaller, in a box that grows by the same factor, so the text re-flows at the smaller size
 * @returns {string}  the SVG document text
 */
export function pageSvg(xhtml, css, scale = 1) {
  const { width: w, height: h } = A4_CSS_PX;
  const fit = scale < 1 ? `\n.page{transform:scale(${scale});transform-origin:0 0;width:calc(210mm / ${scale});height:calc(297mm / ${scale})}` : "";
  const safeCss = (css + fit).split("]]>").join("]]]]><![CDATA[>");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><foreignObject x="0" y="0" width="${w}" height="${h}">` +
    `<div xmlns="http://www.w3.org/1999/xhtml" style="width:${w}px;height:${h}px;background:#fff;overflow:hidden"><style><![CDATA[${safeCss}]]></style>${xhtml}</div></foreignObject></svg>`;
}
