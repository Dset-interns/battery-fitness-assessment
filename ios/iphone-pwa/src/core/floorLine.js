// Finds the line where the wall meets the floor in a picture, so a ground line can be drawn and used by any test (the height's feet, the jump's heels, a take-off line).
// No trained model: the wall and the floor differ in brightness, so along that line almost every column shows the same step (wall one side, floor the other). For each row the
// share of columns with a step of the same sign is counted, the person's own columns are left out, and the row with the highest share is the line. Several pictures must agree.
// Pure: gray values in, numbers out. A picture with no clear step gives no line; the caller then keeps what it had (the heel landmark).

/** Rows searched, as shares of the picture height from the top. The wall base of a phone on a stand at waist height is in the lower half. Provisional. */
export const FLOOR_FROM = 0.45, FLOOR_TO = 0.97;
/** A column shows a step when the mean of 3 rows below differs from the mean of 3 rows above by at least this (gray levels). Provisional. */
export const FLOOR_STEP = 5;
/** The line must be seen in at least this share of the columns that are searched (the person's columns left out). Provisional. */
export const FLOOR_MIN_SHARE = 0.28;
/** Pictures that must agree, and how far apart (share of the picture height) their lines may be. Provisional. */
export const FLOOR_AGREE_N = 3, FLOOR_AGREE_TOL = 0.012;

/** @typedef {{ok: true, y: number, share: number}} FloorFound */
/** @typedef {{ok: false, code: "NO_FLOOR_LINE"}} FloorNone */

/**
 * @param {Uint8Array|Uint8ClampedArray|number[]} gray  w*h luminance, row by row
 * @param {number} w @param {number} h
 * @param {Array<[number, number]>} [skipX]  column ranges (picture px of the same width w) to leave out, e.g. the person
 * @returns {FloorFound|FloorNone}
 */
export function detectFloorLine(gray, w, h, skipX = []) {
  const skip = new Uint8Array(w); for (const [a, b] of skipX) for (let x = Math.max(0, Math.floor(a)); x <= Math.min(w - 1, Math.ceil(b)); x++) skip[x] = 1;
  const cols = []; for (let x = 0; x < w; x++) if (!skip[x]) cols.push(x);
  if (cols.length < w * 0.3) return { ok: false, code: "NO_FLOOR_LINE" };
  const r0 = Math.max(3, Math.floor(h * FLOOR_FROM)), r1 = Math.min(h - 4, Math.floor(h * FLOOR_TO));
  /** @type {number[]} */ const score = new Array(h).fill(0);
  for (let r = r0; r <= r1; r++) {
    let pos = 0, neg = 0;
    for (const x of cols) {
      const a = (gray[(r - 3) * w + x] + gray[(r - 2) * w + x] + gray[(r - 1) * w + x]) / 3, b = (gray[(r + 1) * w + x] + gray[(r + 2) * w + x] + gray[(r + 3) * w + x]) / 3, d = b - a;
      if (d >= FLOOR_STEP) pos++; else if (d <= -FLOOR_STEP) neg++;
    }
    score[r] = Math.max(pos, neg) / cols.length;
  }
  let best = -1, bs = 0; for (let r = r0; r <= r1; r++) if (score[r] > bs) { bs = score[r]; best = r; }
  if (best < 0 || bs < FLOOR_MIN_SHARE) return { ok: false, code: "NO_FLOOR_LINE" };
  // the step is a few rows wide: the line is the middle of the rows that are nearly as strong
  let lo = best, hi = best; while (lo > r0 && score[lo - 1] >= bs * 0.85) lo--; while (hi < r1 && score[hi + 1] >= bs * 0.85) hi++;
  return { ok: true, y: (lo + hi) / 2 + 0.5, share: bs };
}

/**
 * Do the pictures agree? All lines found, within FLOOR_AGREE_TOL of the picture height of each other; the median is the line.
 * @param {Array<FloorFound|FloorNone>} found @param {number} h
 * @returns {{ok: true, y: number}|{ok: false}}
 */
export function agreeFloor(found, h) {
  const ys = found.filter(f => f.ok).map(f => /** @type {FloorFound} */ (f).y).sort((a, b) => a - b);
  if (ys.length < Math.min(FLOOR_AGREE_N, found.length) || ys.length < FLOOR_AGREE_N) return { ok: false };
  if ((ys[ys.length - 1] - ys[0]) / h > FLOOR_AGREE_TOL) return { ok: false };
  return { ok: true, y: ys[Math.floor(ys.length / 2)] };
}

/** A weaker line may still be the wall-floor line (a white wall on a white floor): every local peak of the row score from this share up is a candidate; peaks closer than this share of the height are one. Provisional. */
export const FLOOR_CAND_MIN = 0.12, FLOOR_CAND_GAP = 0.02;

/**
 * All the horizontal edges that run across (nearly) the whole picture, strongest first: the wall-floor line is one of them, so is a dark line on the tiles.
 * @param {Uint8Array|Uint8ClampedArray|number[]} gray @param {number} w @param {number} h @param {Array<[number, number]>} [skipX]
 * @returns {Array<{y: number, share: number}>}
 */
export function floorCandidates(gray, w, h, skipX = []) {
  const skip = new Uint8Array(w); for (const [a, b] of skipX) for (let x = Math.max(0, Math.floor(a)); x <= Math.min(w - 1, Math.ceil(b)); x++) skip[x] = 1;
  const cols = []; for (let x = 0; x < w; x++) if (!skip[x]) cols.push(x);
  if (cols.length < w * 0.3) return [];
  const r0 = Math.max(3, Math.floor(h * FLOOR_FROM)), r1 = Math.min(h - 4, Math.floor(h * FLOOR_TO));
  /** @type {number[]} */ const score = new Array(h).fill(0);
  for (let r = r0; r <= r1; r++) {
    let pos = 0, neg = 0;
    for (const x of cols) {
      const d = (gray[(r + 1) * w + x] + gray[(r + 2) * w + x] + gray[(r + 3) * w + x] - gray[(r - 3) * w + x] - gray[(r - 2) * w + x] - gray[(r - 1) * w + x]) / 3;
      if (d >= FLOOR_STEP) pos++; else if (d <= -FLOOR_STEP) neg++;
    }
    score[r] = Math.max(pos, neg) / cols.length;
  }
  /** @type {Array<{y: number, share: number}>} */ const peaks = [];
  for (let r = r0; r <= r1; r++) {
    if (score[r] < FLOOR_CAND_MIN) continue;
    let top = true; for (let k = -3; k <= 3; k++) if (score[r + k] > score[r] || (k < 0 && score[r + k] === score[r])) { top = false; break; }
    if (top) peaks.push({ y: r + 0.5, share: score[r] });
  }
  peaks.sort((a, b) => b.share - a.share);
  /** @type {Array<{y: number, share: number}>} */ const kept = [];
  for (const p of peaks) if (kept.every(q => Math.abs(q.y - p.y) / h >= FLOOR_CAND_GAP)) kept.push(p);
  return kept;
}

/**
 * The candidate nearest to a row, within maxDist (picture px); null when none is that near.
 * @param {Array<{y: number, share: number}>} cands @param {number} y @param {number} maxDist
 * @returns {{y: number, share: number}|null}
 */
export function nearestFloor(cands, y, maxDist) {
  let best = null, bd = Infinity;
  for (const c of cands) { const d = Math.abs(c.y - y); if (d < bd) { bd = d; best = c; } }
  return best && bd <= maxDist ? best : null;
}
