// From one page to the next. Opening a page pushes it in from the right over the old one; Back slides it away
// again and the page under it is where it was left; the tabs at the bottom change softly, and the mark on the bar
// glides to the new tab; the camera fades. The new page is real and can be tapped from the first moment: only a
// picture of the old one leaves (leave.js).
import { leave, picture } from "./leave.js";
import { EASE, T, still } from "./tokens.js";

/** The pages at the bottom bar: between them there is no forward or back. */
const TABS = ["home", "athletes", "reports", "settings"];

/** The athletes page opened by "One person" or "Group" is a page of its own from home, but has the bar too. */
const tab = (/** @type {string} */ r, /** @type {string} */ other) =>
  TABS.includes(r) || (r === "setup" && other !== "home");

/** ms that each way takes, as in styles/motion.css: Back is quicker, one has seen that page already. */
const LASTS = Object.freeze({ f: T.page, b: T.move, t: T.fade, c: T.page });

/** What scrolls inside a page, beside the page itself. */
const SCROLLERS = ".hm .main,.lit .main,.hp2-body,.hpm-body,.sheet .sbody,.ks-body";

/**
 * @param {string|null} from the page shown before; null when the app has just opened
 * @param {string} to @param {string[]} trail the pages from home to `from`, as they were opened
 *   (src/app/navTrail.js)
 * @returns {"f"|"b"|"t"|"c"|""} forward, back, between tabs, to or from the camera, or no movement (the same
 *   page drawn again)
 */
export function pageWay(from, to, trail) {
  if (from === null || from === to) return "";
  if (from === "capture" || to === "capture") return "c";
  if (tab(from, to) && tab(to, from)) return "t";
  return trail.includes(to) ? "b" : "f";
}

/** @param {Document} doc @param {Window} win */
export function createPageMotion(doc, win) {
  const /** @type {Map<string, number[]>} */ places = new Map();
  let /** @type {string|null} */ last = null;
  let before = /** @type {string[]} */ ([]);
  let lastOver = "";
  let lastToast = "";
  let at = -Infinity;
  /** @type {null|(() => void)} */ let finish = null;
  /** @type {ReturnType<typeof setTimeout>|undefined} */ let timer;
  const inner = (/** @type {ParentNode} */ p) => [...p.querySelectorAll(SCROLLERS)];
  return {
    /**
     * Before the page is drawn. @param {HTMLElement} root @param {{route: string, trail: string[], over:
     * string, toast: string}} d trail: the pages from home to this one; over: which sheet or pop-up is open (""
     * for none): it rises once, not each time the page behind it is drawn
     * @returns {() => void} to be called when the page has been drawn
     */
    begin(root, d) {
      const from = last;
      const way = pageWay(from, d.route, before);
      const quiet = still(doc);
      const now = win.performance.now();
      if (way && finish) finish(); // the page before was still on its way
      const y = root.classList.contains("mo-live") ? root.scrollTop : win.scrollY;
      const inn = inner(root).map(e => e.scrollTop);
      if (from !== null) places.set(from, [y, ...inn]);
      if (lastOver && !d.over)
        for (const e of root.querySelectorAll(":scope > .scrim, :scope > .sheet, :scope > .k-over"))
          leave(doc, /** @type {HTMLElement} */ (e));
      if (lastToast && !d.toast) root.querySelector(":scope > .toast")?.remove();
      root.toggleAttribute("data-over-still", !!d.over && d.over === lastOver);
      root.toggleAttribute("data-toast-still", !!d.toast && d.toast === lastToast);
      last = d.route;
      before = [...d.trail];
      lastOver = d.over;
      lastToast = d.toast;
      // drawn again while it arrives: go on from there
      root.style.setProperty("--go-late", way ? "0ms" : `${Math.round(at - now)}ms`);
      const p = places.get(d.route);
      const back = () => {
        if (!p) return;
        inner(root).forEach((e, i) => {
          if (p[i + 1]) e.scrollTop = p[i + 1];
        });
      };
      if (!way)
        return () => {
          back();
          if (p && !root.classList.contains("mo-live") && win.scrollY !== p[0]) win.scrollTo(0, p[0]);
        };
      at = now;
      const toY = way === "b" || way === "t" ? (p ? p[0] : 0) : 0;
      const old = /** @type {HTMLElement|null} */ (root.querySelector(":scope > .scr, :scope > .ks-wrap"));
      const covered = !!doc.getElementById("jgBusy");
      if (quiet || !old)
        return () => {
          if (toY || way === "b") {
            back();
            win.scrollTo(0, toY);
          }
        };
      const box = root.getBoundingClientRect();
      const pill = way === "t" ? old.querySelector(".hm-nav b")?.getBoundingClientRect() : null;
      /** @type {HTMLElement|null} */ let shot = null;
      if (!covered) {
        // under the loading screen nobody sees the old page
        shot = doc.createElement("div");
        shot.className = `mo-shot mo-${way}`;
        shot.style.left = `${box.left}px`;
        shot.style.width = `${box.width}px`;
        shot.style.setProperty("--y", `${y}px`);
        shot.appendChild(old);
        picture(shot);
        doc.body.appendChild(shot);
        shot.scrollTop = y;
        inner(shot).forEach((e, i) => {
          e.scrollTop = inn[i] || 0;
        });
      }
      return () => {
        const slides = !covered && (way === "f" || way === "b");
        root.dataset.go = covered ? "c" : way;
        if (slides) {
          root.style.setProperty("--y", `${toY}px`);
          root.style.left = `${box.left}px`;
          root.style.width = `${box.width}px`;
          root.classList.add("mo-live");
          root.scrollTop = toY;
        } else win.scrollTo(0, toY);
        if (way !== "f") back();
        const nb = pill ? /** @type {HTMLElement|null} */ (root.querySelector(".hm-nav b")) : null;
        if (pill && nb) {
          const q = nb.getBoundingClientRect();
          nb.animate(
            [
              { translate: `${pill.left - q.left}px 0`, width: `${pill.width}px` },
              { translate: "0 0", width: `${q.width}px` },
            ],
            { duration: T.move, easing: EASE.out },
          );
        }
        finish = () => {
          clearTimeout(timer);
          finish = null;
          if (shot) shot.remove();
          delete root.dataset.go;
          if (slides) {
            root.classList.remove("mo-live");
            root.style.left = root.style.width = "";
            win.scrollTo(0, toY);
          }
        };
        timer = setTimeout(() => {
          if (finish) finish();
        }, LASTS[way]);
      };
    },
  };
}
