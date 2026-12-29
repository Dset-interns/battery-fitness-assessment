// The phone's Back always goes up the page tree. The browser history used to grow with every page shown, so after
// a recording Back went from the session "back" into the old result or the Height page (field test 23 Dec 2026).
// Here the history holds one entry per level of the tree (home, session, test, camera, then an open sheet), never
// more: going up or sideways goes back to that level, going down adds one. What is shown always comes from the
// page's own state.

/**
 * @template E
 * @typedef {{state: any, go: (n: number) => void, pushState: (s: any, t: string) => void, replaceState: (s:
 *   any, t: string) => void}} HistoryLike
 */
/** If the browser never answers a go() (there was nothing to go to), carry on after this long (ms). Own design. */
export const GO_TIMEOUT_MS = 800;

/**
 * @template E
 * @param {{history: HistoryLike<E>, chain: () => E[], show: (level: E) => void}} o
 *   chain(): the levels from home to what is shown now; show(level): the user went back to that level
 */
export function createNavStack({ history, chain, show }) {
  let moving = false;
  let timer = /** @type {any} */ (0);
  const depth = () => (history.state && Number.isInteger(history.state.d) ? history.state.d : 0);
  /** Makes the history match what is shown. Call after every render. */
  function sync() {
    if (moving) return; // done again when the browser gets there
    const top = chain().length - 1;
    const d = depth();
    if (d > top) {
      moving = true;
      history.go(top - d);
      timer = setTimeout(() => {
        if (moving) {
          moving = false;
          history.replaceState({ d: top }, "");
        }
      }, GO_TIMEOUT_MS);
      return;
    }
    if (!history.state || history.state.d !== d) history.replaceState({ d }, "");
    for (let i = d + 1; i <= top; i++) history.pushState({ d: i }, "");
  }
  /** The browser moved (popstate). @param {any} state */
  function popped(state) {
    if (moving) {
      moving = false;
      clearTimeout(timer);
      sync();
      return;
    }
    if (!state) return;
    const c = chain();
    const d = Number.isInteger(state.d) ? state.d : 0;
    if (d < c.length - 1) show(c[d]);
    else sync(); // sync: a swipe forward to a level that is gone goes back again
  }
  return { sync, popped };
}
