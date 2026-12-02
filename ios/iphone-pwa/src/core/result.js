// Moved unchanged from ios/iphone-pwa/index.html by tools/refactor/extract_core_situps.py (task A1).

/**
 * The answer of a posture gate when the pose cannot be used.
 * @param {string} liveMetric  what to show the assessor now
 * @param {string} reason
 * @param {{isWrongExercise?: boolean, gate?: string, gateParams?: Record<string, unknown>}} [extra]  gate: the code (core/reasons.js) the stored result carries when this gate stopped the attempt
 * @returns {import("./types.js").PostureFail}
 */
export function fail(liveMetric, reason, extra = {}) {
  return { postureOk: false, liveMetric, reason, ...extra };
}
