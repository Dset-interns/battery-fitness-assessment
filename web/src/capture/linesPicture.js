// @ts-nocheck
// Keeps the picture with the measured lines beside the video. Without it the result still counts.
import { errText, logEvent } from "../shared/log.js";
import { VDB } from "../storage/videoStore.js";

async function keep(cap, attempt, blob, sum) {
  await VDB.put(cap.recKey + ":lines", {
    blob,
    mime: "image/jpeg",
    sizeBytes: blob.size,
    athleteId: cap.athlete.id,
    testKey: cap.test.key,
    savedAt: Date.now(),
    sum,
  });
  attempt.meta = { ...(attempt.meta || {}), lines: cap.recKey + ":lines" };
}

/** Height: of the pictures taken while measuring, the one nearest to the result. */
async function keepHeightPicture(cap, attempt) {
  const shot = await cap.shots.nearest(attempt.valid ? attempt.value : null);
  if (shot) await keep(cap, attempt, shot.blob, { ...shot.s });
}

/** The picture made while the clip was read again. */
function rereadPicture(cap) {
  if (cap.test.key === "vertical_jump") return cap.jgShot;
  return cap.isBroad || cap.isBall || cap.test.key === "sit_ups" ? cap.bjShot : null;
}

export async function keepLinesPicture(cap, attempt) {
  if (!attempt) return;
  const shot = rereadPicture(cap);
  try {
    if (cap.test.key === "height") await keepHeightPicture(cap, attempt);
    else if (shot && (attempt.valid || cap.test.key === "sit_ups")) await keep(cap, attempt, shot.blob, shot.sum);
  } catch (e) {
    logEvent("warn", "LINES_PICTURE_NOT_SAVED", { message: errText(e) });
  }
  if (cap.test.key === "height") cap.shots.reset();
}
