// The app's own list for a drop-down, in place of the phone's. The <select> stays in the page and keeps the value:
// what listens to its "change" works as before. Works for every <select> inside a <label>, with one listener for
// the whole page.
import { leave } from "../motion/leave.js";
import { ICON, esc } from "./kit.js";

/** Space between the button and its list, and to the edge of the screen (px). Layout only. */
const GAP_PX = 8;
const EDGE_PX = 12;

/** @param {{value: string, text: string}[]} options @param {string} value  the chosen one @param {string} label */
export const pickListHtml = (options, value, label) =>
  `<div class="pk-back" data-pk="close"></div><div class="pk-list" role="listbox" aria-label="${esc(label)}">${options
    .map(
      o =>
        `<button type="button" class="pk-row" role="option" aria-selected="${o.value === value}" data-pk-v="${esc(o.value)}"><span>${esc(o.text)}</span>${o.value === value ? ICON.tick : ""}</button>`,
    )
    .join("")}</div>`;

/** @param {Document} doc @param {HTMLSelectElement} sel */
function open(doc, sel) {
  const box = doc.createElement("div");
  box.className = "pk";
  box.innerHTML = pickListHtml(
    [...sel.options].map(o => ({ value: o.value, text: o.text })),
    sel.value,
    sel.labels?.[0]?.querySelector("span")?.textContent || "",
  );
  (sel.closest(".cam-wrap") || doc.body).appendChild(box); // inside the camera page, so it goes when that page goes
  const list = /** @type {HTMLElement} */ (box.querySelector(".pk-list"));
  const r = sel.getBoundingClientRect();
  const W = doc.documentElement.clientWidth;
  const H = doc.defaultView?.innerHeight || 0;
  const up = r.bottom + GAP_PX + list.offsetHeight > H - EDGE_PX && r.top > H - r.bottom;
  list.style.minWidth = `${r.width}px`;
  list.style.maxHeight = `${(up ? r.top : H - r.bottom) - GAP_PX - EDGE_PX}px`;
  list.style.left = `${Math.max(EDGE_PX, Math.min(r.right - list.offsetWidth, W - EDGE_PX - list.offsetWidth))}px`;
  if (up) list.style.bottom = `${H - r.top + GAP_PX}px`;
  else list.style.top = `${r.bottom + GAP_PX}px`;
  list.style.transformOrigin = up ? "100% 100%" : "100% 0";
  const close = () => {
    if (box.isConnected) leave(doc, box);
    sel.focus({ preventScroll: true });
  };
  box.addEventListener("click", e => {
    const row = /** @type {HTMLElement} */ (e.target).closest("[data-pk-v]");
    const v = row && row.getAttribute("data-pk-v");
    if (v !== null && v !== sel.value) {
      sel.value = v;
      sel.dispatchEvent(new Event("change", { bubbles: true }));
    }
    close();
  });
  box.addEventListener("keydown", e => {
    const rows = /** @type {HTMLElement[]} */ ([...box.querySelectorAll(".pk-row")]);
    const i = rows.indexOf(/** @type {HTMLElement} */ (doc.activeElement));
    const d = e.key === "ArrowDown" ? 1 : e.key === "ArrowUp" ? -1 : 0;
    if (e.key === "Escape") close();
    else if (d) {
      e.preventDefault();
      rows[(i + d + rows.length) % rows.length].focus();
    }
  });
  /** @type {HTMLElement|null} */ (box.querySelector("[aria-selected=true]"))?.focus({ preventScroll: true });
}

/** @param {Document} doc */
export function bindPickLists(doc) {
  doc.addEventListener("click", e => {
    // the select itself takes no touch (PICK_CSS), so a tap on it reaches its label
    const sel = /** @type {HTMLElement} */ (e.target).closest?.("label")?.querySelector("select");
    if (!sel || sel.disabled) return;
    e.preventDefault();
    open(doc, sel);
  });
  doc.addEventListener("keydown", e => {
    const s = /** @type {HTMLElement} */ (e.target);
    if (s.nodeName === "SELECT" && s.closest("label") && [" ", "Enter", "ArrowDown"].includes(e.key)) {
      e.preventDefault();
      open(doc, /** @type {HTMLSelectElement} */ (s));
    }
  });
}
