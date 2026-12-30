// Makes a thing once for each input and keeps it, for made-up pictures and throws that take long to work out. What it
// gives back is shared: a test that wants to change it makes a copy first.

/** @template A, T @param {(a: A) => T} make @returns {(a: A) => T} */
export const kept = make => {
  const all = /** @type {Map<string, T>} */ (new Map());
  return a => {
    const key = JSON.stringify(a);
    if (!all.has(key)) all.set(key, make(a));
    return /** @type {T} */ (all.get(key));
  };
};
