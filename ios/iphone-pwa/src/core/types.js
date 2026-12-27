// Shared JSDoc types for the modules under src/. Types only: nothing here runs. Import one with
//   /** @typedef {import("../core/types.js").Frame} Frame */   or   @param {import("../core/types.js").Frame[]} fr
// The shapes were read from the code that builds them (the capture loop in index.html and the functions in this folder).

/**
 * One pose landmark, normalised to the frame (0..1). MediaPipe also gives z; nothing here reads it.
 * @typedef {Object} Landmark
 * @property {number} x
 * @property {number} y
 * @property {number} [z]
 * @property {number} [visibility]  the model's own 0..1 score; absent on some landmarks
 */

/**
 * The pose landmarks of one person (33 for MediaPipe). A plain array of Landmark.
 * @typedef {Landmark[]} Landmarks
 */

/**
 * The landmark indices of the side of the body nearer the camera (see sideChain in core/geometry.js).
 * @typedef {Object} SideChain
 * @property {number} sh
 * @property {number} el
 * @property {number} wr
 * @property {number} idx
 * @property {number} hip
 * @property {number} kn
 * @property {number} an
 * @property {number} heel
 * @property {number} ft
 * @property {number} ear
 */

/** A point in pixels. @typedef {{x: number, y: number}} Point */

/**
 * A video frame as a small gray picture (measure/frameMotion.js). `_bands` and `G` are caches the analysers write on it.
 * @typedef {Object} GrayFrame
 * @property {Uint8Array} g  brightness, row by row
 * @property {number} w
 * @property {number} h
 * @property {{hz: Float32Array[], vt: Float32Array[]}} [_bands]  the row and column brightness profiles, filled by sprBands
 * @property {{x: number, y: number, okx?: boolean, oky?: boolean}} [G]  the shift against the reference frame, in analysis pixels
 */

/**
 * One record of the capture loop for the motion-timing tests (30 m, shuttle, 800 m, ball): what moved in the picture at one frame.
 * @typedef {Object} MotionFrame
 * @property {number} t   ms on the frame clock
 * @property {number} e   share of pixels that changed
 * @property {number} n   number of changed pixels
 * @property {number|null} cx  motion centre, 0..1 across the frame in the reference frame's coordinates, or null
 * @property {number} gm  mean change (global motion)
 * @property {number|null} [gx]  camera shift against the reference frame, share of the width
 * @property {number|null} [gy]  camera shift, share of the height
 * @property {number|null} [tx]  torso midpoint x (0..1) on the frames the pose was run on (measure/sprintFinish.js)
 * @property {boolean} [postureOk]  the posture gate's verdict, on the tests that have one
 */

/** The record the page keeps per frame; today the same shape as MotionFrame. @typedef {MotionFrame} Frame */

/**
 * The lines the assessor tapped, as fractions of the frame width. Any may be missing or null until tapped; the analysers check that.
 * @typedef {Object} TrackLines
 * @property {number|null} [startX]   start line (30 m, shuttle)
 * @property {number|null} [finishX]  finish line (30 m), far line (shuttle)
 * @property {number|null} [lineX]    the single line of the 800 m run
 * @property {number} [lapM]          lap length in metres (200 or 400) for the 800 m run
 */

/**
 * The lines of a 30 m or shuttle analysis once they are known to be there.
 * @typedef {{startX: number, finishX: number}} StartFinishLines
 */

/** @typedef {"GREEN"|"AMBER"|"RED"} Confidence */

/**
 * One line of the audit trail kept with a result: a code of core/reasons.js and its numbers, never display text (KI-007).
 * @typedef {Object} AuditLine
 * @property {string} code
 * @property {Record<string, unknown>} [params]
 * @property {boolean|null} valid
 * @property {string} [rule]  a sit-up foul's rule id ("2a", "2b", "2c")
 */

/**
 * A reason, or the method, in the stored shape: a code of core/reasons.js and its numbers.
 * @typedef {Object} ReasonItem
 * @property {string} code
 * @property {Record<string, unknown>} [params]
 */

/**
 * What a scorer gives back for one attempt (resultSchema 2). Every amber or red result carries at least one reason (KI-006); a green one none.
 * Scorers add fields of their own (for example `kneeDeg` and `fouls` for sit-ups), so the extras are optional here.
 * @typedef {Object} Result
 * @property {boolean} valid
 * @property {number|null} value
 * @property {string} unit
 * @property {Confidence} confidence
 * @property {ReasonItem[]} reasons  why the band is not green, or why the attempt was rejected
 * @property {ReasonItem|null} method  how a valid result was measured; null for a rejection
 * @property {AuditLine[]} audit
 * @property {import("../measure/confidenceMeter.js").Proof[]} [proof]  how much of each limit was used, for the confidence meter; not stored
 * @property {import("../measure/confidenceMeter.js").Meter} [meter]  the points of the confidence meter, stored with the attempt
 * @property {"foul"|"nothing"} [rejectKind]  on a rejection: "foul" is a rule break, "nothing" a technical failure; whether the attempt is used up is decided by the reason code (src/protocol/rejections.js), not by this field
 */

/**
 * What the per-frame posture gates return when the pose is not usable (core/result.js fail()).
 * @typedef {Object} PostureFail
 * @property {false} postureOk
 * @property {string} liveMetric  what to show the assessor now
 * @property {string} reason      why, and what to do
 * @property {boolean} [isWrongExercise]
 * @property {string} [gate]  the catalogue code (core/reasons.js) of this failure; the stored result carries it instead of the text
 * @property {Record<string, unknown>} [gateParams]
 */

export {};
