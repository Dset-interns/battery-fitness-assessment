// A bottom sheet that moves like the ones in common phone apps (maps, music players): drag it anywhere, it follows
// the finger; let go and it snaps open or closed, a quick flick going the way it was flicked; with a list inside,
// the list scrolls first and the sheet moves only when the list is at its top (pull down to close) or when the
// sheet is not fully open (push up to open). Owner request 23 Dec 2026. The snapping rule is pure (snapTarget,
// tested); attachSheet only wires touch, mouse and keyboard to it. Nothing here measures or saves.

import { T } from "../motion/tokens.js";

/**
 * A flick: at least this fast (px per ms) when the finger is lifted snaps the way it was moving. Own design,
 * from common practice (~0.4-0.6).
 */
export const FLICK_PX_PER_MS = 0.45;

/** The finger must move this far (px) before a drag starts, so a tap still reaches the buttons inside the sheet. */
export const DRAG_SLOP_PX = 6;

/**
 * How long the sheet takes to snap, and how long after the last touch it still counts as moving (ms), so a
 * touch that never ends cannot block anything. Own design.
 */
export const SNAP_MS = T.page;
export const TOUCH_HOLD_MS = 400;

/** Room under the end of a list (px). Layout only. */
const LIST_END_PX = 24;

const clock = () => (typeof performance !== "undefined" ? performance.now() : Date.now());

let busyUntil = 0;

/**
 * True while a finger moves a sheet or it snaps: the camera page leaves out its picture analysis then, so the
 * sheet follows the finger (owner, 25 Dec 2026: it lagged).
 * @returns {boolean}
 */
export const sheetMoving = () => clock() < busyUntil;

/**
 * Where the sheet should come to rest.
 * @param {number} offset   where it is now: 0 is fully open, `closed` is fully closed (px down)
 * @param {number} velocity px per ms, positive when moving down (closing)
 * @param {number} closed   the offset of the closed position
 * @returns {number} 0 or `closed`
 */
export function snapTarget(offset, velocity, closed) {
  if (velocity > FLICK_PX_PER_MS) return closed;
  if (velocity < -FLICK_PX_PER_MS) return 0;
  return offset > closed / 2 ? closed : 0;
}

/**
 * The same with a resting place in between: a slow release goes to the nearest place, a flick to the next one
 * the way it was flicked.
 * @param {number} offset @param {number} velocity @param {number[]} stops every place it can rest, in px
 *   @returns {number}
 */
export function nearestStop(offset, velocity, stops) {
  const s = [...stops].sort((a, b) => a - b);
  const near = s.reduce((a, b) => (Math.abs(b - offset) < Math.abs(a - offset) ? b : a));
  if (velocity > FLICK_PX_PER_MS) return s.find(x => x > offset) ?? s[s.length - 1];
  if (velocity < -FLICK_PX_PER_MS) return s.reverse().find(x => x < offset) ?? s[s.length - 1];
  return near;
}

/**
 * Who moves for a vertical drag: the sheet or the list inside it.
 * @param {number} dy        the finger's move so far (px, positive down)
 * @param {number} offset    the sheet's offset at the start
 * @param {number} scrollTop the list's scroll at the start (0 when there is no list)
 * @returns {"sheet"|"scroll"}
 */
export function dragOwner(dy, offset, scrollTop) {
  if (offset > 0) return "sheet"; // not fully open: any drag moves the sheet
  // fully open: pulling down at the top of the list closes; otherwise the list scrolls
  return dy > 0 && scrollTop <= 0 ? "sheet" : "scroll";
}

/**
 * @param {{sheet: HTMLElement, scroller?: HTMLElement|null, handle?: HTMLElement|null, closed: () => number,
 *   start?: "open"|"closed"|"mid", mid?: () => number, onMove?: (offset: number, closed: number, animated:
 *   boolean) => void}} o closed(): the closed offset, read when needed (it can change with the sheet's content);
 *   mid(): a resting place between open and closed; a list inside can then be scrolled to its end there too;
 *   handle: tapped or Enter/Space toggles open and closed.
 * @returns {{set: (open: boolean) => void, isOpen: () => boolean, offset: () => number}}
 */
export function attachSheet(o) {
  const { sheet, scroller = null, handle = null } = o;
  let offset = 0;
  let startY = 0;
  let startOff = 0;
  let startScroll = 0;
  let limit = 0;
  let mode = /** @type {null|"sheet"|"scroll"} */ (null);
  let tracking = false;
  let dragged = false;
  /** @type {Array<{y: number, t: number}>} */ let trail = [];
  const ease = "cubic-bezier(.2,.8,.2,1)";
  const place = (/** @type {number} */ off, /** @type {boolean} */ anim) => {
    // measured once for a drag: reading the size on every move made the page lay out again each time
    const c = tracking ? limit : Math.max(0, o.closed());
    offset = Math.max(0, Math.min(c, off));
    sheet.style.transition = anim ? `transform ${SNAP_MS}ms ${ease}` : "none";
    sheet.style.transform = `translateY(${offset}px)`;
    if (anim) busyUntil = clock() + SNAP_MS;
    // at rest the end of the list is not left under the edge of the screen
    if (o.mid && scroller && !tracking) scroller.style.paddingBottom = `${offset + LIST_END_PX}px`;
    if (o.onMove) o.onMove(offset, c, anim);
  };
  const begin = (/** @type {number} */ y, /** @type {number} */ t) => {
    tracking = true;
    dragged = false;
    mode = null;
    startY = y;
    startOff = offset;
    startScroll = scroller ? scroller.scrollTop : 0;
    trail = [{ y, t }];
    limit = Math.max(0, o.closed());
    busyUntil = clock() + TOUCH_HOLD_MS;
  };
  /** @returns {boolean} true when the sheet took the move (the page must not scroll) */
  const move = (/** @type {number} */ y, /** @type {number} */ t) => {
    if (!tracking) return false;
    const dy = y - startY;
    if (!mode) {
      if (Math.abs(dy) < DRAG_SLOP_PX) return false;
      mode = dragOwner(dy, startOff, startScroll);
    }
    busyUntil = clock() + TOUCH_HOLD_MS;
    if (mode !== "sheet") return false;
    dragged = true;
    trail.push({ y, t });
    if (trail.length > 5) trail.shift();
    place(startOff + dy, false);
    return true;
  };
  const end = () => {
    if (!tracking) return;
    tracking = false;
    if (mode !== "sheet") {
      mode = null;
      return;
    }
    mode = null;
    const a = trail[0];
    const b = trail[trail.length - 1];
    const v = b && a && b.t > a.t ? (b.y - a.y) / (b.t - a.t) : 0;
    const c = Math.max(0, o.closed());
    place(o.mid ? nearestStop(offset, v, [0, o.mid(), c]) : snapTarget(offset, v, c), true);
  };
  const now = () => (typeof performance !== "undefined" ? performance.now() : Date.now());
  sheet.addEventListener(
    "touchstart",
    e => {
      const p = e.touches[0];
      if (p) begin(p.clientY, now());
    },
    { passive: true },
  );
  sheet.addEventListener(
    "touchmove",
    e => {
      const p = e.touches[0];
      if (p && move(p.clientY, now()) && e.cancelable) e.preventDefault();
    },
    { passive: false },
  );
  sheet.addEventListener("touchend", end);
  sheet.addEventListener("touchcancel", end);
  if (handle) {
    // mouse (a desktop check) on the handle, and the keyboard
    handle.addEventListener("mousedown", e => {
      begin(e.clientY, now());
      const mm = (/** @type {MouseEvent} */ ev) => move(ev.clientY, now());
      const mu = () => {
        end();
        removeEventListener("mousemove", mm);
        removeEventListener("mouseup", mu);
      };
      addEventListener("mousemove", mm);
      addEventListener("mouseup", mu);
    });
    handle.addEventListener("click", () => {
      if (!dragged) tap();
      dragged = false;
    }); // a tap toggles; the click that ends a drag does not
    handle.addEventListener("keydown", e => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        tap();
      }
    });
  }
  const tap = () =>
    o.mid
      ? place(offset < o.mid() - 1 ? o.mid() : offset > o.mid() + 1 ? o.mid() : 0, true)
      : api.set(offset > o.closed() / 2); // with a middle place: open from there, and back to it
  const api = {
    set: (/** @type {boolean} */ open) => place(open ? 0 : o.closed(), true),
    isOpen: () => offset < o.closed() / 2,
    offset: () => offset,
  };
  place(o.start === "closed" ? o.closed() : o.start === "mid" && o.mid ? o.mid() : 0, false);
  if (typeof ResizeObserver !== "undefined")
    new ResizeObserver(() => {
      if (!tracking && offset > 0 && !o.mid) place(o.closed(), false);
    }).observe(sheet); // a closed sheet stays closed when a line in it comes or goes
  return api;
}
