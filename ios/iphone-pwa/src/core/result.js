// Moved unchanged from ios/iphone-pwa/index.html by tools/refactor/extract_core_situps.py (task A1).

export function fail(liveMetric, reason, extra = {}) {
  return { postureOk: false, liveMetric, reason, ...extra };
}
