// Side-on or not: how wide the shoulders may look when the athlete stands sideways to the phone.

/**
 * Side-on to the wall means the shoulders are one behind the other as the camera sees them. The horizontal
 * distance between the two shoulder points, as a share of the shoulder-to-hip distance, is about 0.8 for a
 * person squarely facing the camera and under 0.4 seen from the side. Above this the athlete is not side-on.
 * Own design value, to be tuned with the pilot footage.
 */
export const SIDE_ON_MAX_SHOULDER_RATIO = 0.55;
