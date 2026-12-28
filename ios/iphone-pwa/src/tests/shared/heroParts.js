// The pieces the drawings at the top of the test pages are made of, so that every page draws the phone, the ground and a distance the same way.
// The styles are the shared page's (hp2-svg in testPage.js). Pure: numbers in, SVG text out.

import { esc } from "../../ui/kit.js";

/** The drawing's frame. @param {string} label  what it shows, for screen readers @param {string} body */
export const heroSvg = (label, body) => `<svg class="hp2-svg" viewBox="0 0 390 236" preserveAspectRatio="xMidYMax meet" role="img" aria-label="${esc(label)}">${body}</svg>`;

/** The ground from this height down. @param {number} y */
export const ground = y => `<rect class="f" x="-800" y="${y}" width="2000" height="${236 - y}"/>`;

/** The phone sideways on its stand; x, y: the middle of the phone. @param {number} x @param {number} y @param {number} [leg]  the stand's height */
export const phoneFlat = (x, y, leg = 30) => `<path class="st" d="M${x} ${y + 10}V${y + leg}M${x} ${y + 16}L${x - 14} ${y + leg}M${x} ${y + 16}L${x + 14} ${y + leg}"/><rect class="ph" x="${x - 17}" y="${y - 10}" width="34" height="20" rx="4"/>`;

/** The phone upright on its stand, seen from its edge, the camera to the left; x, y: the middle of the phone. @param {number} x @param {number} y @param {number} leg  the stand's height */
export const phoneUp = (x, y, leg) => `<path class="st" d="M${x} ${y + 17}V${y + leg}M${x} ${y + leg - 26}L${x - 14} ${y + leg}M${x} ${y + leg - 26}L${x + 14} ${y + leg}"/><rect class="ph" x="${x - 4}" y="${y - 17}" width="8" height="34" rx="3"/>`;

/** What the phone sees: a dashed line to each place. @param {number} x @param {number} y @param {ReadonlyArray<readonly [number, number]>} to */
export const sight = (x, y, to) => `<path class="sl" d="${to.map(([a, b]) => `M${x} ${y}L${a} ${b}`).join("")}"/>`;

/** A distance between two places, with its words in the middle. @param {number} x1 @param {number} x2 @param {number} y @param {string} words @param {number} [w]  the width behind the words */
export const distance = (x1, x2, y, words, w = 48) => { const m = (x1 + x2) / 2; return `<path class="dm" d="M${x1} ${y}H${x2}M${x1} ${y - 5}v10M${x2} ${y - 5}v10"/><rect class="lb" x="${m - w / 2}" y="${y - 10}" width="${w}" height="20" rx="10"/><text x="${m}" y="${y + 4}" text-anchor="middle">${esc(words)}</text>`; };

/** A line across the lane, seen from the side it is filmed from. @param {number} x @param {number} top @param {number} bottom @param {number} [slant] */
export const laneLine = (x, top, bottom, slant = 0) => `<path class="hl" d="M${x} ${top}L${x + slant} ${bottom}"/>`;

/** A runner going right, the feet at x, y. @param {number} x @param {number} y @param {number} [s] @param {boolean} [left]  going left */
export const runner = (x, y, s = 0.42, left = false) => `<g transform="translate(${x} ${y}) scale(${left ? -s : s} ${s})"><path class="ln tk" d="M14 -138L2 -84M2 -84L30 -56L18 -18M2 -84L-14 -46L-44 -34M12 -126L-14 -108L-26 -82M12 -126L36 -108L56 -122"/><circle class="hd tk" cx="20" cy="-158" r="14"/></g>`;

/** The styles these pieces add to the shared drawing's. */
export const HERO_CSS = `
.hp2-svg .hl{fill:none;stroke:var(--k-accent);stroke-width:3;stroke-linecap:round}.hp2-svg .tk{stroke-width:5;stroke-linejoin:round}
.hp2-svg .tr{fill:none;stroke:var(--k-card);stroke-width:14}
.hp2-svg .pt{fill:var(--k-accent)}.hp2-svg .ar{fill:none;stroke:var(--k-accent);stroke-width:2.4;stroke-linecap:round;stroke-linejoin:round}
`;
