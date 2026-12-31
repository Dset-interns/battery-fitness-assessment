// The pieces the drawings at the top of the test pages are made of, so that every page draws the phone, the ground
// and a distance the same way. The styles are the shared page's (hp2-svg in testPage.js). Pure: numbers in, SVG
// text out.
import { esc } from "../../ui/parts/kit.js";

/** The drawing's frame. @param {string} label  what it shows, for screen readers @param {string} body */
export const heroSvg = (label, body) =>
  `<svg class="hp2-svg" viewBox="0 0 390 236" preserveAspectRatio="xMidYMax meet" role="img" aria-label="${esc(label)}">${body}</svg>`;

/** The ground from this height down. @param {number} y */
export const ground = y => `<rect class="f" x="-800" y="${y}" width="2000" height="${236 - y}"/>`;

/**
 * The phone sideways on its stand; x, y: the middle of the phone.
 * @param {number} x
 * @param {number} y
 * @param {number} [leg] the stand's height
 */
export const phoneFlat = (x, y, leg = 30) =>
  `<path class="st" d="M${x} ${y + 10}V${y + leg}M${x} ${y + 16}L${x - 14} ${y + leg}M${x} ${y + 16}L${x + 14} ${y + leg}"/><rect class="ph" x="${x - 17}" y="${y - 10}" width="34" height="20" rx="4"/>`;

/**
 * The phone upright on its stand, seen from its edge, the camera to the left; x, y: the middle of the phone.
 * @param {number} x
 * @param {number} y
 * @param {number} leg the stand's height
 */
export const phoneUp = (x, y, leg) =>
  `<path class="st" d="M${x} ${y + 17}V${y + leg}M${x} ${y + leg - 26}L${x - 14} ${y + leg}M${x} ${y + leg - 26}L${x + 14} ${y + leg}"/><rect class="ph" x="${x - 4}" y="${y - 17}" width="8" height="34" rx="3"/>`;

/**
 * What the phone sees: a dashed line to each place.
 * @param {number} x
 * @param {number} y
 * @param {ReadonlyArray<readonly [number, number]>} to
 */
export const sight = (x, y, to) => `<path class="sl" d="${to.map(([a, b]) => `M${x} ${y}L${a} ${b}`).join("")}"/>`;

/**
 * A distance between two places, with its words in the middle.
 * @param {number} x1
 * @param {number} x2
 * @param {number} y
 * @param {string} words
 * @param {number} [w] the width behind the words
 */
export const distance = (x1, x2, y, words, w = 48) => {
  const m = (x1 + x2) / 2;
  return `<path class="dm" d="M${x1} ${y}H${x2}M${x1} ${y - 5}v10M${x2} ${y - 5}v10"/><rect class="lb" x="${m - w / 2}" y="${y - 10}" width="${w}" height="20" rx="10"/><text x="${m}" y="${y + 4}" text-anchor="middle">${esc(words)}</text>`;
};

/**
 * A line across the lane, seen from the side it is filmed from.
 * @param {number} x
 * @param {number} top
 * @param {number} bottom
 * @param {number} [slant]
 */
export const laneLine = (x, top, bottom, slant = 0) => `<path class="hl" d="M${x} ${top}L${x + slant} ${bottom}"/>`;

/**
 * A runner going right, the feet at x, y.
 * @param {number} x
 * @param {number} y
 * @param {number} [s]
 * @param {boolean} [left] going left
 */
export const runner = (x, y, s = 0.42, left = false) =>
  `<g transform="translate(${x} ${y}) scale(${left ? -s : s} ${s})"><path class="ln tk" d="M14 -138L2 -84M2 -84L30 -56L18 -18M2 -84L-14 -46L-44 -34M12 -126L-14 -108L-26 -82M12 -126L36 -108L56 -122"/><circle class="hd tk" cx="20" cy="-158" r="14"/></g>`;

/**
 * The room of the moving drawings: one white wall and the floor, wide and high enough for every screen and for the
 * zoom. It lies in a group of the class hr-view, which goes up to the athlete when the panel is pulled down.
 * @param {number} y where the wall meets the floor
 */
export const room = y => `<defs>
<linearGradient id="hrWall" x1="0" y1="0" x2="0" y2="1"><stop class="hr-w1" offset="0"/><stop class="hr-w2" offset=".75"/></linearGradient>
<linearGradient id="hrFloor" x1="0" y1="0" x2="0" y2="1"><stop class="hr-f1" offset="0"/><stop class="hr-f2" offset="1"/></linearGradient>
<radialGradient id="hrShade"><stop offset="0" stop-color="#000" stop-opacity=".34"/><stop offset=".45" stop-color="#000" stop-opacity=".15"/><stop offset="1" stop-color="#000" stop-opacity="0"/></radialGradient>
</defs>
<rect x="-900" y="-400" width="2200" height="${y + 401}" fill="url(#hrWall)"/><rect x="-900" y="${y}" width="2200" height="86" fill="url(#hrFloor)"/>`;

/** A soft shadow on the floor. @param {number} x @param {number} y @param {number} rx @param {string} [cls] */
export const shade = (x, y, rx, cls = "") =>
  `<g transform="translate(${x} ${y})"><ellipse class="${cls}" rx="${rx}" ry="${+(rx * 0.17).toFixed(2)}" fill="url(#hrShade)"/></g>`;

/**
 * The phone on its tripod with its shadows: a soft one below it and a small one under each foot.
 * @param {string} href the picture (tools/generate/make_phone_stand.py) @param {number} x @param {number} y where the
 * middle of the tripod meets the floor @param {number} size @param {number} [side] -1 turns the picture round
 */
export const phoneStand = (href, x, y, size, side = 1) =>
  `<g transform="translate(${x} ${y}) scale(${size})">${shade(0, 0, 34)}${shade(-20, 1.5, 8)}${shade(20, 1.5, 8)}<image href="${href}" transform="scale(${side} 1)" x="-55" y="-129.3" width="110" height="140"/></g>`;

/**
 * The app's timer beside the athlete, who stays still while it counts down; its times are in the film's styles.
 * @param {string} film @param {number} x @param {number} y @param {number} seconds
 */
export const timer = (film, x, y, seconds) => {
  const count = Array.from({ length: seconds }, (_, i) => seconds - i);
  const words = count.map(n => `<text class="${film}-n${n}" text-anchor="middle" y="5">${n}</text>`).join("");
  return `<g class="hr-timer ${film}-timer" transform="translate(${x} ${y})"><circle class="hr-back" r="17"/><circle class="hr-mark ${film}-ring" r="17" pathLength="1" transform="rotate(-90)"/>${words}</g>`;
};

/**
 * A line that is drawn while the film plays; its time is in the film's styles.
 * @param {string} film the short name of the test in those styles
 * @param {string} name
 * @param {string} cls
 * @param {string} d
 */
export const drawnPart = (film, name, cls, d) =>
  `<path class="${cls} ${film}-draw ${film}-show-${name}" pathLength="1" d="${d}"/>`;
