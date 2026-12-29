// @ts-nocheck
// Reads the outline of the body from the pose model.
import { errText, logOnce } from "../shared/log.js";

export function mid(a, b) {
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
}

// -------------------------------------------------------------------------
// Segmentation Mask Readers (Supports both Float32 and Uint8 MediaPipe Masks)
// -------------------------------------------------------------------------
export function maskReader(segMask) {
  if (!segMask) return null;
  try {
    if (typeof segMask.getAsFloat32Array === "function") {
      return { data: segMask.getAsFloat32Array(), w: segMask.width, h: segMask.height, thr: 0.5 };
    }
  } catch (err) {
    logOnce("warn", "MASK_FLOAT32_UNAVAILABLE", { message: errText(err) });
  }
  try {
    if (typeof segMask.getAsUint8Array === "function") {
      return { data: segMask.getAsUint8Array(), w: segMask.width, h: segMask.height, thr: 128 };
    }
  } catch (err) {
    logOnce("warn", "MASK_UINT8_UNAVAILABLE", { message: errText(err) });
  }
  return null;
}

// The lowest row of the person mask between two columns, searched upward from yTo to yFrom (picture px): where the
// feet really end on the floor. A row counts when 2 or more of its pixels are person. Returns null with no mask or
// no such row. (The heel landmark of the pose model sits above the sole, which made the height too short.)
export function maskFeetBottomY(mask, W, H, x0, x1, yFrom, yTo) {
  if (!mask) return null;
  const sx = mask.w / W;
  const sy = mask.h / H;
  const c0 = Math.max(0, Math.floor(x0 * sx));
  const c1 = Math.min(mask.w - 1, Math.ceil(x1 * sx));
  const r0 = Math.max(0, Math.floor(yFrom * sy));
  const r1 = Math.min(mask.h - 1, Math.ceil(yTo * sy));
  for (let r = r1; r >= r0; r--) {
    let n = 0;
    for (let c = c0; c <= c1; c++) if (mask.data[r * mask.w + c] >= mask.thr && ++n >= 2) return (r + 1) / sy;
  }
  return null;
}
