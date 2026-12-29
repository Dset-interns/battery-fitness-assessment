// The title screen when the app opens. It is still (the plain blue Android shows too) until the app has loaded and
// the first page is drawn behind it: before that the phone is busy and would skip frames. Then its parts come in
// one after the other, stay a moment, and the whole is lifted off the page behind it. Only opacity and translate
// move.
import { EASE, still } from "./tokens.js";

/**
 * ms. One part after the other; how long the whole is seen; the same when the phone is set to less movement.
 * Own design.
 */
const STEP_MS = 90;
const SHOWN_MS = 1500;
const SHOWN_STILL_MS = 700;
const IN_MS = 640;
const OUT_MS = 640;

/** @param {Document} doc @param {() => void} bars  gives the phone's bars the colours of the page */
export function playStart(doc, bars) {
  const sp = doc.getElementById("splash");
  const win = doc.defaultView;
  if (!sp || !win) return;
  const quiet = still(doc);
  let gone = false;
  const go = () => {
    sp.classList.add("go");
    if (quiet) return;
    const rule = sp.querySelector(".sp-rule");
    if (rule)
      rule.animate(
        [
          { opacity: 0, translate: "0 -100%" },
          { opacity: 0.55, translate: "0 0" },
        ],
        { duration: IN_MS + 4 * STEP_MS, easing: EASE.page, fill: "backwards" },
      );
    [...sp.children]
      .filter(e => e !== rule)
      .forEach((e, i) =>
        e.animate(
          [
            { opacity: 0, translate: "0 28px" },
            { opacity: 1, translate: "0 0" },
          ],
          { duration: IN_MS, delay: i * STEP_MS, easing: EASE.out, fill: "backwards" },
        ),
      );
  };
  const hide = () => {
    if (gone) return;
    gone = true;
    sp.style.pointerEvents = "none";
    if (quiet) {
      sp.remove();
      bars();
      return;
    }
    sp.animate(
      [
        { translate: "0 0", opacity: 1 },
        { opacity: 1, offset: 0.12 },
        { translate: "0 -100%", opacity: 0 },
      ],
      { duration: OUT_MS, easing: EASE.page, fill: "forwards" },
    ); // lifted off the page like a cover: never words over words
    const main = doc.querySelector("#app main");
    if (main) main.animate([{ translate: "0 48px" }, { translate: "0 0" }], { duration: OUT_MS, easing: EASE.page });
    setTimeout(() => sp.remove(), OUT_MS);
    setTimeout(bars, OUT_MS / 2); // the bars cannot move: they change when the cover is nearly off
  };
  win.requestAnimationFrame(() =>
    win.requestAnimationFrame(() => {
      go();
      setTimeout(hide, quiet ? SHOWN_STILL_MS : SHOWN_MS);
    }),
  );
  sp.addEventListener("click", hide);
}
