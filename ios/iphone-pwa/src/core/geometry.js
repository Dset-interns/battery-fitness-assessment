// Moved unchanged from ios/iphone-pwa/index.html by tools/refactor/extract_core_situps.py (task A1).
// Pose-landmark geometry. Landmarks are normalised {x, y, visibility}; W and H turn them into pixels.

export function P(lm, i, W, H) {
  return { x: lm[i].x * W, y: lm[i].y * H };
}

export function vis(lm, i, min = 0.42) {
  const p = lm[i];
  return !!p && (p.visibility === undefined || p.visibility >= min) &&
         p.x > 0.003 && p.x < 0.997 && p.y > 0.003 && p.y < 0.997;
}

export function dist2D(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

export function angleDeg(a, b, c) {
  const v1x = a.x - b.x, v1y = a.y - b.y;
  const v2x = c.x - b.x, v2y = c.y - b.y;
  const n1 = Math.hypot(v1x, v1y), n2 = Math.hypot(v2x, v2y);
  if (n1 < 1e-6 || n2 < 1e-6) return 180;
  const cos = Math.max(-1, Math.min(1, (v1x * v2x + v1y * v2y) / (n1 * n2)));
  return Math.acos(cos) * 180 / Math.PI;
}

export function sideChain(lm) {
  const score = (ids) => ids.reduce((s, i) => s + (lm[i]?.visibility ?? 0), 0);
  const left = score([11, 13, 15, 23, 25, 27, 31]);
  const right = score([12, 14, 16, 24, 26, 28, 32]);
  return left >= right
    ? { sh: 11, el: 13, wr: 15, idx: 19, hip: 23, kn: 25, an: 27, heel: 29, ft: 31, ear: 7 }
    : { sh: 12, el: 14, wr: 16, idx: 20, hip: 24, kn: 26, an: 28, heel: 30, ft: 32, ear: 8 };
}
