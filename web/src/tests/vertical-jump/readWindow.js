// Vertical jump: which part of the recording is read again.

/**
 * The part of the recording that is read again after it: from this long before the hold begins to this long
 * after the landing. Invented; the standing reach and the jump both sit inside it.
 */
export const READ_BEFORE_HOLD_MS = 300;

export const READ_AFTER_LANDING_MS = 600;

/** The standing second is read from this long before its end (ms). */
export const READ_STAND_MS = 1100;

/**
 * The read starts at most this long (ms) before the hold, at the moment the athlete was standing ready with the
 * arm down: that stance is the baseline for the heel check. Provisional.
 */
export const READ_ARM_BEFORE_MAX_MS = 4000;

/**
 * Which part of the clip to read, from the times the guide noted (all in the same clock; the first sample of
 * the recording is time zero of the clip). The part before the jump step is read on every third frame; from the
 * start of the "jump" step to the landing, on every frame.
 * @param {{start: number|null, stand?: number|null, arm?: number|null, hold: number|null, jump: number|null,
 *   landed: number|null}} marks start: the first sample's time; arm: when the athlete stood ready with the arm
 *   down; hold, jump: when the last hold and the jump step began; landed: when the landing was seen
 * @param {number} clipMs the length of the clip (0 when not known)
 * @returns {{fromMs: number, strideUntilMs: number, toMs: number}|null} null: read the tail of the clip (the
 *   guide never saw a hold and a landing)
 */
export function readWindow(marks, clipMs) {
  if (marks.start === null || marks.hold === null || marks.landed === null || marks.landed <= marks.hold) return null;
  const early =
    marks.arm !== undefined && marks.arm !== null && marks.arm < marks.hold
      ? Math.max(marks.arm, marks.hold - READ_ARM_BEFORE_MAX_MS)
      : marks.hold;
  const stand =
    marks.stand !== undefined && marks.stand !== null && marks.stand < marks.hold
      ? marks.stand - READ_STAND_MS
      : Infinity; // the size is read from the athlete standing there
  const fromMs = Math.max(0, Math.min(early - READ_BEFORE_HOLD_MS, stand) - marks.start);
  const jumpMs = marks.jump !== null && marks.jump > marks.hold ? marks.jump - marks.start : marks.hold - marks.start;
  const toMs = marks.landed - marks.start + READ_AFTER_LANDING_MS;
  if (clipMs && fromMs >= clipMs) return null;
  return { fromMs, strideUntilMs: Math.max(fromMs, jumpMs), toMs: clipMs ? Math.min(clipMs, toMs) : toMs };
}
