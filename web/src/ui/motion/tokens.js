// The few times and curves every movement of the app uses. Change them here and the whole app follows. Own design.

/**
 * ms. press: a button gives way and comes back; move: a tick, a switch, a colour; open: a fold or a sheet;
 * page: a whole page.
 */
export const T = Object.freeze({ press: 180, move: 280, open: 360, page: 420 });

/** out: comes quickly and settles; page: a sheet of paper being pushed; both without a bounce. */
export const EASE = Object.freeze({ out: "cubic-bezier(.2,.8,.2,1)", page: "cubic-bezier(.32,.72,0,1)" });

/** The person asked the phone for less movement: then nothing moves. @param {Document} doc */
export const still = doc => !!doc.defaultView?.matchMedia("(prefers-reduced-motion:reduce)").matches;
