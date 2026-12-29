// Which page Back returns to: the one the user really came from (field test 25 Dec 2026: Reports opened from home
// went back to the session). The trail is the list of pages from home to the one shown. Pages that are only a step
// (typing a result, recording, the result, the forms) are not returned to.

/** Left behind once the user goes on from them. */
const STEPS = ["manual", "capture", "saved", "register", "consent"];

/**
 * @param {string[]} trail  the pages up to the one shown before; empty when the app has just opened
 * @param {string} route  the page shown now
 * @param {(route: string) => string} parentOf  the usual way up, for an app opened again on a deep page
 * @param {boolean} [fromList]  a result opened from the list of attempts: Back returns to that list
 * @returns {string[]}
 */
export function stepTrail(trail, route, parentOf, fromList = false) {
  if (route === "home") return ["home"];
  if (!trail.length) {
    const t = [route];
    while (t[0] !== "home" && t.length < 9) t.unshift(parentOf(t[0]));
    return t;
  }
  const at = trail.indexOf(route);
  if (at >= 0) return trail.slice(0, at + 1);
  const t = [...trail];
  // after a recording Back never goes into the test again
  const over = route === "saved" && !fromList ? [...STEPS, "cell"] : STEPS;
  while (over.includes(t[t.length - 1])) t.pop();
  return [...(t.length ? t : ["home"]), route];
}
