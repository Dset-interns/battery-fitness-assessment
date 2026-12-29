// Height: the line where the wall meets the floor, for the ground line. The body model only guesses where the
// heels are: on five recordings of one student against one wall (24 Dec 2026) that guess moved by about 3 cm
// against the wall while the student stood on the same floor. The line beside the feet does not move. It decides
// where the ground line is; it is not a correction. How: a strip of the picture around the heels is averaged over
// several pictures, the student's own columns are left out, and a straight line is looked for that nearly every
// part of the wall shows the same way: a thin line (a joint, lighter or darker than both sides) or a step (wall
// one brightness, floor another). Nothing clear: null, and the heels are used. Pure: grey values in, numbers out.

/**
 * Only this near the heel points (cm, by the sheet's scale): the top edge of a dark skirting board is about 10
 * cm up and must not be taken. Own design.
 */
export const FOOT_NEAR_CM = 4;

/**
 * The line may slant this much (rows per column) either way from the floor's own direction, in steps of
 * FOOT_SLOPE_STEP. Own design.
 */
export const FOOT_SLOPE_MAX = 0.035;
export const FOOT_SLOPE_STEP = 0.0025;

/**
 * Columns are read in groups this wide (px); at least this many groups; the share of them that must show the
 * line the same way, less the share that shows the opposite (a speckled floor gives half of each by chance);
 * and how strongly: at least FOOT_STEP_MIN grey levels and FOOT_OVER_USUAL times what is usual in that group.
 * On the six recordings of 24 Dec 2026, with a desk in front of part of the wall, 48 to 65 % showed it, about
 * 25 levels strong. Tune from the field.
 */
export const FOOT_BLOCK_PX = 16;
export const FOOT_BLOCKS_MIN = 10;
export const FOOT_SHARE_MIN = 0.45;
export const FOOT_STEP_MIN = 3;
export const FOOT_OVER_USUAL = 3;

/**
 * Pictures averaged, one every FOOT_EVERY_MS (FOOT_HELD_MS once it is found); the line is kept this long (ms)
 * after it was last seen (the phone stands on a stand). Own design.
 */
export const FOOT_N = 6;
export const FOOT_EVERY_MS = 400;
export const FOOT_HELD_MS = 1000;
export const FOOT_KEEP_MS = 30000;

/** Rows needed above and below the searched band by the two filters. */
export const FOOT_PAD = 6;

/** @param {number[]} v */
const median = v => [...v].sort((a, b) => a - b)[v.length >> 1];

/**
 * @typedef {{y: number, slope: number, share: number, strength: number, kind: "line"|"step"}} WallFoot y: the
 *   row at column xRef
 */

/**
 * @param {ArrayLike<number>} g the strip, W wide, `rows` high, grey @param {number} W @param {number} rows
 *   @param {number} y0 the picture row of the strip's first row
 * @param {{heelY: number, xRef: number, skip: [number, number], nearPx: number, slope0: number}} a skip: the
 *   student's columns; slope0: the floor's direction from the phone's lean
 * @returns {WallFoot|null}
 */
export function findWallFoot(g, W, rows, y0, { heelY, xRef, skip, nearPx, slope0 }) {
  /** @type {Array<{x: number, v: Float64Array}>} */ const blocks = [];
  for (let x = 0; x + FOOT_BLOCK_PX <= W; x += FOOT_BLOCK_PX) {
    if (x + FOOT_BLOCK_PX > skip[0] && x < skip[1]) continue;
    const v = new Float64Array(rows);
    for (let r = 0; r < rows; r++) {
      let t = 0;
      for (let c = 0; c < FOOT_BLOCK_PX; c++) t += g[r * W + x + c];
      v[r] = t / FOOT_BLOCK_PX;
    }
    blocks.push({ x: x + FOOT_BLOCK_PX / 2, v });
  }
  if (blocks.length < FOOT_BLOCKS_MIN) return null;
  // each group's two readings at every row, and what is usual for that group: a speckled or patterned wall has
  // many edges, and one of them is no line
  const read = blocks.map(({ x, v }) => {
    const L = new Float64Array(rows);
    const S = new Float64Array(rows);
    for (let k = 4; k <= rows - 5; k++) {
      const up = (v[k - 4] + v[k - 3]) / 2;
      const dn = (v[k + 3] + v[k + 4]) / 2;
      const mid = (v[k - 1] + 2 * v[k] + v[k + 1]) / 4;
      L[k] =
        (mid > up && mid > dn) || (mid < up && mid < dn)
          ? Math.abs(mid - up) < Math.abs(mid - dn)
            ? mid - up
            : mid - dn
          : 0; // stands out from both sides
      S[k] = (v[k + 1] + v[k + 2] + v[k + 3] - v[k - 1] - v[k - 2] - v[k - 3]) / 3;
    }
    const usual = (/** @type {Float64Array} */ d) =>
      Math.max(FOOT_STEP_MIN, FOOT_OVER_USUAL * median([...d.subarray(4, rows - 4)].map(Math.abs)));
    return { x, line: L, step: S, lineMin: usual(L), stepMin: usual(S) };
  });
  /** @type {WallFoot|null} */ let line = null;
  let step = null;
  const from = Math.ceil(heelY - nearPx);
  const to = Math.floor(heelY + nearPx);
  const nS = Math.round(FOOT_SLOPE_MAX / FOOT_SLOPE_STEP);
  for (const kind of /** @type {Array<"line"|"step">} */ (["line", "step"])) {
    for (let s = -nS; s <= nS; s++) {
      const slope = slope0 + s * FOOT_SLOPE_STEP;
      for (let y = from; y <= to; y++) {
        /** @type {number[]} */ const pos = [];
        const neg = [];
        let n = 0;
        for (const b of read) {
          const k = Math.round(y - y0 + slope * (b.x - xRef));
          if (k < 4 || k > rows - 5) continue;
          const d = b[kind][k];
          const min = kind === "line" ? b.lineMin : b.stepMin;
          n++;
          if (d >= min) pos.push(d);
          else if (d <= -min) neg.push(-d);
        }
        if (n < FOOT_BLOCKS_MIN || n < 0.8 * read.length) continue;
        const share = Math.abs(pos.length - neg.length) / n;
        if (share < FOOT_SHARE_MIN) continue;
        const strength = median(pos.length > neg.length ? pos : neg);
        const best = kind === "line" ? line : step;
        if (!best || share * strength > best.share * best.strength) {
          const f = { y, slope, share, strength, kind };
          if (kind === "line") line = f;
          else step = f;
        }
      }
    }
  }
  return line || step; // a thin line has a step on each side of it: the line itself is the place
}

/**
 * Follows the line over the pictures the page gives it. The strip is fixed when it starts; it starts again when
 * the heels are somewhere else.
 * @returns {{due: (nowMs: number) => boolean, band: (heelY: number, nearPx: number, H: number) => {y0: number,
 *   rows: number}, add: (grey: Float32Array, W: number, a: {heelY: number, xRef: number, skip: [number, number],
 *   nearPx: number, slope0: number}, nowMs: number) => void, now: (nowMs: number, xRef: number) => WallFoot|null,
 *   reset: () => void}}
 */
export function createWallFoot() {
  /** @type {{y0: number, rows: number, heelY: number}|null} */ let band = null;
  /** @type {Float32Array[]} */ let pics = [];
  /** @type {Array<WallFoot & {xRef: number}>} */ let seen = [];
  let at = -Infinity;
  let seenAt = -Infinity;
  const reset = () => {
    band = null;
    pics = [];
    seen = [];
    at = -Infinity;
    seenAt = -Infinity;
  };
  return {
    due: now => now - at >= (seen.length >= 3 ? FOOT_HELD_MS : FOOT_EVERY_MS),
    band(heelY, nearPx, H) {
      if (band && Math.abs(heelY - band.heelY) > nearPx) {
        pics = [];
        band = null;
      } // the heels are somewhere else: a new strip (a line already found is kept until another is)
      if (!band) {
        const half = Math.ceil(2 * nearPx + (0.035 * H) / 2 + FOOT_PAD);
        const y0 = Math.max(0, Math.round(heelY) - half);
        band = { y0, rows: Math.min(H, Math.round(heelY) + half) - y0, heelY };
      }
      return { y0: band.y0, rows: band.rows };
    },
    add(grey, W, a, now) {
      at = now;
      if (!band || grey.length !== W * band.rows) return;
      pics = [...pics, grey].slice(-FOOT_N);
      if (pics.length < FOOT_N) return;
      const m = new Float32Array(grey.length);
      for (const p of pics) for (let i = 0; i < m.length; i++) m[i] += p[i] / FOOT_N;
      const f = findWallFoot(m, W, band.rows, band.y0, a);
      if (!f) return;
      seen = [...seen, { ...f, xRef: a.xRef }].slice(-5);
      seenAt = now;
    },
    now(now, xRef) {
      if (!seen.length || now - seenAt > FOOT_KEEP_MS) return null;
      const f = seen[seen.length - 1];
      return { ...f, y: median(seen.map(q => q.y + q.slope * (xRef - q.xRef))) };
    },
    reset,
  };
}
