// Small helpers that narrow a value for the type check and fail the test with a clear message when the narrowing is
// wrong.
// `expect(r.err).toBeUndefined()` checks at run time but does not tell tsc anything, so the tests call these instead.

/**
 * The value itself, once it is known not to be null or undefined.
 * @template T
 * @param {T} v
 * @param {string} [what]  what was expected, for the failure message
 * @returns {NonNullable<T>}
 */
export function present(v, what = "a value") {
  if (v == null) throw new Error(`expected ${what}, got ${v}`);
  return v;
}

/**
 * An analyser result once it is known not to be an error (`err` unset). Throws, with the error, otherwise.
 * @template {{ err?: unknown }} T
 * @param {T} r
 * @returns {Exclude<T, { err: string }>}
 */
export function ok(r) {
  if (r.err !== undefined) throw new Error("expected a result, got the error " + JSON.stringify(r));
  return /** @type {Exclude<T, { err: string }>} */ (r);
}

/**
 * An analyser result once it is known to be an error. Throws, with the result, otherwise.
 * @template {{ err?: unknown }} T
 * @param {T} r
 * @returns {Extract<T, { err: string }>}
 */
export function failed(r) {
  if (r.err === undefined) throw new Error("expected an error, got a result " + JSON.stringify(r));
  return /** @type {Extract<T, { err: string }>} */ (r);
}

/**
 * A torso crossing once it is known to have been found (no `reason` given). Throws, with the result, otherwise.
 * @template {{ reason?: unknown }} T
 * @param {T} r
 * @returns {Extract<T, { reason?: undefined }>}
 */
export function crossed(r) {
  if (r.reason !== undefined) throw new Error("expected a crossing, got " + JSON.stringify(r));
  return /** @type {Extract<T, { reason?: undefined }>} */ (r);
}

/**
 * A result that carries `ok: true` once it is known to be one. Throws, with the result, otherwise.
 * @template {{ ok: boolean }} T
 * @param {T} r
 * @returns {Extract<T, { ok: true }>}
 */
export function succeeded(r) {
  if (r.ok !== true) throw new Error("expected ok, got " + JSON.stringify(r));
  return /** @type {Extract<T, { ok: true }>} */ (r);
}
