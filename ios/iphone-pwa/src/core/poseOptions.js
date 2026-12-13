// Which tests read the pose model's body outline (its segmentation mask). The outline costs frame time on every frame (it was one reason the analysis ran at 7 to 11
// frames per second on a test phone), so the page switches it on only for the tests that use it and off for the others.
// Height: the top of the head and the A4 marker (the athlete is masked out of the marker search). Sit and Reach: the fingertip. Sit-ups: the buttocks.

/** The tests that read the outline. @type {readonly string[]} */
export const MASK_TESTS = Object.freeze(["height", "sit_and_reach", "sit_ups"]);

/** @param {string} testKey @returns {boolean} true when this test reads the body outline */
export function needsBodyMask(testKey) { return MASK_TESTS.includes(testKey); }
