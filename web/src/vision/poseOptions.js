// What the pose model is asked for, per test. The body outline (the segmentation mask) is read by only three
// tests; it costs little (about 5 % of the frame time on a test phone). The number of people is what costs time:
// on the same phone and camera the full model on the GPU took 73 ms per frame for 2 people and 39 ms for 1
// (benchmark of 13 Dec, tools/dev/preview/bench.html), because looking for a second person means searching the
// whole picture on every frame. Only the tests with a partner need 2. Height: the top of the head and the A4
// marker (the athlete is masked out of the marker search). Sit and Reach: the fingertip. Sit-ups: the buttocks.

/** The tests that read the outline. @type {readonly string[]} */
export const MASK_TESTS = Object.freeze(["height", "sit_and_reach", "sit_ups"]);

/** @param {string} testKey @returns {boolean} true when this test reads the body outline */
export function needsBodyMask(testKey) {
  return MASK_TESTS.includes(testKey);
}

/**
 * The tests in which a second person is expected in the picture: the partner who holds the feet (sit-ups) and
 * the tester who may keep the knees straight (sit and reach).
 * @type {readonly string[]}
 */
export const PARTNER_TESTS = Object.freeze(["sit_ups", "sit_and_reach"]);

/** How many people the pose model looks for in this test. @param {string} testKey @returns {1|2} */
export function posesFor(testKey) {
  return PARTNER_TESTS.includes(testKey) ? 2 : 1;
}
