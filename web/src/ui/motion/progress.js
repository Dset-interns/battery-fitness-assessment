// What was just done is seen: coming back to a page, its ring goes on from the old number to the new one; in the list
// of an assessment the border of the new result draws itself around its number, and then the next test turns blue.
import { EASE, T, still } from "./tokens.js";

/** ms. The ring is slower than the rest: it is looked at, not waited for. Own design. */
const RING_MS = 640;

/** The results of the list, by the class of their border (src/ui/screens/sessionPage.js). */
const RESULTS = ".sn-ok,.sn-est,.sn-no,.sn-full";

/** The share that a ring shows, from its dashes. @param {Element} ring */
const shareOf = ring => parseFloat(ring.getAttribute("stroke-dasharray") || "0") || 0;

/**
 * From which share a ring starts: only the same ring that has grown moves.
 * @param {number|undefined} before @param {number} now @returns {number|null} null: it does not move
 */
export const ringFrom = (before, now) => (before !== undefined && before < now ? before : null);

/**
 * What is in the list now and was not there before.
 * @param {Set<string>|undefined} before @param {string[]} now @returns {string[]} nothing when the list is new
 */
export const added = (before, now) => (before ? now.filter(x => !before.has(x)) : []);

/** Which result, and what it says: a test done again draws its border again. @param {Element} row */
const resultOf = row =>
  [
    row.getAttribute("data-key") || `${row.getAttribute("data-a")}:${row.getAttribute("data-t")}`,
    row.querySelector(".sn-v")?.textContent,
  ].join("|");

/** @param {HTMLElement} ico the number's square @param {number} delay ms */
function drawBorder(ico, delay) {
  const box = ico.offsetWidth;
  if (!box) return; // in a fold that is closed
  const line = 1.5;
  const round = parseFloat(getComputedStyle(ico).borderTopLeftRadius) - line / 2;
  ico.insertAdjacentHTML(
    "beforeend",
    `<svg class="mo-border" viewBox="0 0 ${box} ${box}" fill="none" aria-hidden="true"><rect x="${line / 2}" y="${line / 2}" width="${box - line}" height="${box - line}" rx="${round}" pathLength="100" stroke-width="${line}" stroke-dasharray="100"/></svg>`,
  );
  const svg = /** @type {Element} */ (ico.lastElementChild);
  const time = { duration: T.page, delay, easing: EASE.page, fill: /** @type {const} */ ("backwards") };
  ico.animate([{ outlineColor: "transparent" }, { outlineColor: "transparent" }], time);
  const drawn = svg.children[0].animate([{ strokeDashoffset: "100" }, { strokeDashoffset: "0" }], time);
  const away = () => svg.remove();
  drawn.finished.then(away, away);
}

/** @param {Document} doc @returns {(root: HTMLElement, arrived: boolean) => void} to be called after each drawing */
export function createProgress(doc) {
  const /** @type {Map<string, number>} */ rings = new Map();
  const /** @type {Map<string, Set<string>>} */ lists = new Map();
  return (root, arrived) => {
    const moves = arrived && !still(doc);
    const ring = root.querySelector("[data-ring]");
    if (!ring) return;
    const key = ring.getAttribute("data-ring") || "";
    const share = shareOf(ring);
    const from = ringFrom(rings.get(key), share);
    rings.set(key, share);
    if (moves && from !== null)
      ring.animate([{ strokeDasharray: `${from || 0.01} 100` }, { strokeDasharray: `${share} 100` }], {
        duration: RING_MS,
        delay: T.move,
        easing: EASE.out,
        fill: "backwards",
      });
    const rows = [...root.querySelectorAll(RESULTS)];
    const now = rows.map(resultOf);
    const fresh = added(lists.get(key), now);
    lists.set(key, new Set(now));
    if (!moves || !fresh.length) return;
    rows.forEach((row, i) => {
      const ico = /** @type {HTMLElement|null} */ (row.querySelector(":scope > .k-ico, :scope > summary > .k-ico"));
      if (ico && fresh.includes(now[i])) drawBorder(ico, T.move);
    });
    root
      .querySelector(".sn-nx > .k-ico, .sn-nx > summary > .k-ico")
      ?.animate([{ backgroundColor: "var(--k-chip)", color: "var(--k-ink)" }, {}], {
        duration: T.move,
        delay: T.move + T.page,
        easing: "ease-out",
        fill: "backwards",
      });
  };
}
