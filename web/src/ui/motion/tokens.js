// The few times and curves every movement of the app uses. Change them here and the whole app follows. Own design.

/**
 * ms, the same four in styles/tokens.css (--ms-...). press: a button gives way and comes back; fade: from tab to tab;
 * move: a tick, a switch, a colour, and a page going back; page: a page, a sheet or a fold that opens.
 */
export const T = Object.freeze({ press: 160, fade: 200, move: 260, page: 320 });

/** out: comes quickly and settles; page: a sheet of paper being pushed; both without a bounce. */
export const EASE = Object.freeze({ out: "cubic-bezier(.2,.8,.2,1)", page: "cubic-bezier(.32,.72,0,1)" });

/** The person asked the phone for less movement: then nothing moves. @param {Document} doc */
export const still = doc => !!doc.defaultView?.matchMedia("(prefers-reduced-motion:reduce)").matches;
