// Every button answers the finger: it gives way a little when touched and comes back, without a bounce, when let go,
// also after a very quick tap, when a plain :active style is gone before it is seen. A row of a list only gets a tint
// (styles/motion.css). The picture inside some buttons moves in its own way: the arrow of Back steps to the left, the
// camera switch turns over, the gear turns. One listener for the whole page.
import { EASE, T, still } from "./tokens.js";

const PRESSED = "button:not(.k-grab,.k-row,.at-w,.at-p,.rec-r,:disabled),a[href],[role=button]:not(.k-row)";

/**
 * Small round buttons give way more than wide ones, so both can be seen. The width (px) that divides them, and
 * the sizes: own design.
 */
const SMALL_PX = 72;
const SMALL_SCALE = 0.92;
const WIDE_SCALE = 0.98;

/** What the picture inside does when the button is used: the first that fits. */
const PICTURES = /** @type {Array<[string, Keyframe[]]>} */ ([
  [
    "[data-act=back],#hsBack,#jrCancel,#btnCancelCam",
    [{ translate: "0 0" }, { translate: "-7px 0", offset: 0.4 }, { translate: "0 0" }],
  ],
  ["#hsFlip,#btnFlipCam", [{ rotate: "0deg" }, { rotate: "-180deg" }]],
  ["#hsFind,#hsReset,#spFind", [{ rotate: "0deg" }, { rotate: "360deg" }]],
  ["#hsGear", [{ rotate: "0deg" }, { rotate: "90deg" }]],
  ["[data-act=dark],[data-act=theme]", [{ rotate: "0deg" }, { rotate: "45deg", offset: 0.5 }, { rotate: "0deg" }]],
  [
    "[data-act=rmath],[data-act=editath]",
    [{ rotate: "0deg" }, { rotate: "-14deg", offset: 0.3 }, { rotate: "10deg", offset: 0.65 }, { rotate: "0deg" }],
  ],
]);

/** @param {Element} b @returns {Keyframe[]|null} */
export const pictureMove = b => (PICTURES.find(([s]) => b.matches(s)) || [null, null])[1];

/** @param {Document} doc */
export function bindPress(doc) {
  let /** @type {HTMLElement|null} */ el = null;
  /** @type {Animation|null} */ let down = null;
  const letGo = () => {
    const b = el;
    const a = down;
    el = down = null;
    if (!b || !a) return;
    const back = () => {
      a.cancel();
      b.animate([{ scale: a.id }, { scale: "1" }], { duration: T.press, easing: EASE.out });
    };
    if (a.playState === "finished") back();
    else a.finished.then(back, () => {}); // a quick tap: first all the way in
  };
  doc.addEventListener(
    "pointerdown",
    e => {
      const b = /** @type {HTMLElement|null} */ (/** @type {HTMLElement} */ (e.target).closest?.(PRESSED));
      if (!b || still(doc)) return;
      letGo();
      const to = String(b.offsetWidth <= SMALL_PX ? SMALL_SCALE : WIDE_SCALE);
      el = b;
      down = b.animate([{ scale: "1" }, { scale: to }], {
        duration: T.press / 2,
        easing: "ease-out",
        fill: "forwards",
      });
      down.id = to;
    },
    { capture: true, passive: true },
  );
  for (const n of ["pointerup", "pointercancel"]) doc.addEventListener(n, letGo, { capture: true, passive: true });
  doc.addEventListener(
    "click",
    e => {
      const b = /** @type {HTMLElement} */ (e.target).closest?.("button");
      const move = b && !b.disabled && pictureMove(b);
      const svg = move && b.querySelector("svg");
      if (svg && move && !still(doc)) svg.animate(move, { duration: T.page, easing: EASE.out });
    },
    { capture: true },
  );
}

/**
 * The camera's picture while it changes from back to front: it fades out, and in again when the new picture is
 * there.
 * @param {HTMLVideoElement|null} video
 */
export function switchPicture(video) {
  if (!video || still(video.ownerDocument)) return;
  const out = video.animate(
    [
      { opacity: 1, scale: "1" },
      { opacity: 0, scale: ".94" },
    ],
    { duration: T.press, easing: "ease-out", fill: "forwards" },
  );
  let done = false;
  const show = () => {
    if (done) return;
    done = true;
    out.cancel();
    video.animate(
      [
        { opacity: 0, scale: "1.05" },
        { opacity: 1, scale: "1" },
      ],
      { duration: T.page, easing: EASE.out },
    );
  };
  video.addEventListener("playing", show, { once: true });
  setTimeout(show, SWITCH_MAX_MS);
}

/**
 * The picture is shown again after this long even when the phone never says that the new camera plays (ms). Own
 * design.
 */
const SWITCH_MAX_MS = 1500;
