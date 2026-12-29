// Things that go: moved out of the page at once, so nothing can be tapped or found in them any more, and only
// their picture leaves softly.
import { T, still } from "./tokens.js";

/** Makes a part of the page a picture only: no ids, no actions, not read out. @param {HTMLElement} el */
export function picture(el) {
  for (const e of [el, ...el.querySelectorAll("[id],[data-act]")]) {
    e.removeAttribute("id");
    e.removeAttribute("data-act");
  }
  el.setAttribute("inert", "");
  el.setAttribute("aria-hidden", "true");
}

/** A sheet sinks, everything else fades. @param {Document} doc @param {HTMLElement} el */
export function leave(doc, el) {
  el.remove();
  if (still(doc)) return;
  picture(el);
  el.classList.add("mo-out");
  doc.body.appendChild(el);
  setTimeout(() => el.remove(), T.move);
}

/** A change of the whole look (light and dark) as one soft change. @param {Document} doc @param {() => void} change */
export function soften(doc, change) {
  const d = /** @type {any} */ (doc);
  if (still(doc) || !d.startViewTransition) return change();
  d.startViewTransition(change);
}
