// Draws a page again without throwing it away: only what differs is changed, in place. So a tick, a switch or a
// bar is the same thing before and after, and can move from one state to the other; opened folds stay open, the
// field being typed in stays as it is. For pages whose buttons use data-act (one listener for the whole page):
// what has listeners of its own is drawn new instead.
import { EASE, T, still } from "./tokens.js";

/** What makes a part the same one as before, among its neighbours. @param {Element} e */
export const keyOf = e =>
  e.id ||
  e.getAttribute("data-key") ||
  ["data-act", "data-a", "data-t", "data-s", "data-v", "data-k"]
    .map(k => e.getAttribute(k) || "")
    .join("|")
    .replace(/^\|+$/, "");

const kind = (/** @type {any} */ n) =>
  n.nodeType === 1 ? `${n.nodeName}.${(n.getAttribute("class") || "").split(" ")[0]}` : n.nodeName;

const going = new WeakSet();

/** On its way out, or a line that is just being drawn (progress.js): not a part of the page. @param {any} n */
const passing = n => going.has(n) || !!n.classList?.contains("mo-border");

/** @param {Element} a  as it is @param {Element} b  as it should be */
function attributes(a, b) {
  const fold = a.nodeName === "DETAILS";
  for (const { name } of [...a.attributes])
    if (!b.hasAttribute(name) && !(fold && name === "open")) a.removeAttribute(name);
  for (const { name, value } of [...b.attributes]) if (a.getAttribute(name) !== value) a.setAttribute(name, value);
  if (a.nodeName === "INPUT" && a !== a.ownerDocument.activeElement) {
    const x = /** @type {HTMLInputElement} */ (a);
    const y = /** @type {HTMLInputElement} */ (b);
    if (x.type === "checkbox" || x.type === "radio") x.checked = y.checked;
    else if (x.type !== "file" && x.value !== y.value) x.value = y.value;
  }
}

/** @param {Element} a @param {ParentNode & Node} b @param {boolean} quiet */
function children(a, b, quiet) {
  const old = [...a.childNodes].filter(n => !passing(n));
  const used = new Set();
  let at = /** @type {ChildNode|null} */ (old[0] || null);
  for (const n of [...b.childNodes]) {
    const key = n.nodeType === 1 ? keyOf(/** @type {Element} */ (n)) : "";
    const m = old.find(
      o => !used.has(o) && kind(o) === kind(n) && (o.nodeType === 1 ? keyOf(/** @type {Element} */ (o)) : "") === key,
    );
    if (m) {
      used.add(m);
      if (m !== at) a.insertBefore(m, at);
      else at = m.nextSibling;
      while (at && (used.has(at) || passing(at))) at = at.nextSibling;
      if (m.nodeType !== 1) {
        if (m.nodeValue !== n.nodeValue) m.nodeValue = n.nodeValue;
      } else if (!m.isEqualNode(n) || /** @type {Element} */ (m).querySelector("input,details")) {
        attributes(/** @type {Element} */ (m), /** @type {Element} */ (n));
        children(/** @type {Element} */ (m), /** @type {any} */ (n), quiet);
      }
    } else {
      a.insertBefore(n, at);
      if (!quiet && n.nodeType === 1 && n.parentElement?.closest("main"))
        /** @type {HTMLElement} */ (n).animate(
          [
            { opacity: 0, translate: "0 8px" },
            { opacity: 1, translate: "0 0" },
          ],
          { duration: T.move, easing: EASE.out },
        );
    }
  }
  for (const o of old) {
    if (!used.has(o)) {
      const e = /** @type {HTMLElement} */ (o);
      if (quiet || o.nodeType !== 1 || !e.hasAttribute("data-key")) {
        o.remove?.();
        if (o.parentNode) o.parentNode.removeChild(o);
        continue;
      }
      going.add(o);
      e.setAttribute("inert", "");
      e.style.overflow = "hidden"; // a row that is gone closes the gap
      e.animate(
        [
          { height: `${e.offsetHeight}px`, opacity: 1 },
          { height: "0px", minHeight: "0px", paddingBlock: "0px", opacity: 0 },
        ],
        { duration: T.move, easing: EASE.out },
      ).finished.then(
        () => e.remove(),
        () => e.remove(),
      );
    }
  }
}

/** @param {HTMLElement} root @param {string} html */
export function patch(root, html) {
  const tpl = root.ownerDocument.createElement("template");
  tpl.innerHTML = html;
  children(root, tpl.content, still(root.ownerDocument));
}
