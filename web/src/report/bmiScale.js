// The BMI scale shown with the score on the report card and in its PDF. Pure: no DOM, no clock, no text (the page
// words it, in both languages).
//
// Ruling C44: "Scale used is the universal scale. In the final report, we can display the BMI scale along with the
// score." So the same four bands are drawn for every athlete, whatever the age, and always as indicative (not a
// diagnosis). For an athlete under 18 an age-and-sex-specific reference would be the clinical norm; it is NOT
// applied, and the result says so (`ageReferenceNotApplied`). Whether the organisers want a specific reference for
// under-18s is open: docs/requirements/ORGANISER_QUESTIONS.md question (c), docs/Known_Issues.md KI-022.

/**
 * The edges between the bands, in kg/m². Source: the owner's order of 9 Dec 2026 (under 18.5, 18.5 to 25, 25 to
 * 30, over 30), which is the standard adult cut-off set the universal scale of ruling C44 refers to. A score on
 * an edge belongs to the band above it.
 */
export const BMI_EDGES = Object.freeze([18.5, 25, 30]);

/**
 * The drawn axis, in kg/m²: a score outside it is pinned to the end. Display only (the existing scale of the
 * report card ran 14 to 36).
 */
export const BMI_AXIS = Object.freeze({ min: 14, max: 36 });

/**
 * From this age the scale is the standard one for the athlete; under it the age-and-sex-specific reference
 * would apply (and is not applied here).
 */
export const BMI_ADULT_AGE = 18;

/** @typedef {"UNDER"|"NORMAL"|"OVER"|"OBESE"} BmiBandKey */
/** @type {readonly BmiBandKey[]} */
const KEYS = Object.freeze(/** @type {BmiBandKey[]} */ (["UNDER", "NORMAL", "OVER", "OBESE"]));

/**
 * The band of a score on the universal scale.
 * @param {unknown} v  BMI in kg/m²
 * @returns {BmiBandKey | null}  null when the score is not a positive finite number
 */
export function bmiBand(v) {
  if (typeof v !== "number" || !Number.isFinite(v) || v <= 0) return null;
  let i = 0;
  while (i < BMI_EDGES.length && v >= BMI_EDGES[i]) i++;
  return KEYS[i];
}

/**
 * @typedef {object} BmiScale
 * @property {number} value the score
 * @property {BmiBandKey} current the band the score is in
 * @property {Array<{key: BmiBandKey, from: number|null, to: number|null, current: boolean}>} bands all four,
 *   lowest first; from or to is null at the open ends
 * @property {number} markerFraction where to draw the marker along the axis: 0 (left end) to 1 (right end)
 * @property {true} indicative always: the scale is a guide, not a diagnosis
 * @property {false} ageSpecificApplied always: no age-and-sex-specific reference is applied at any age
 * @property {boolean} ageReferenceNotApplied true under 18, or when the age is not known: the page adds its
 *   note
 */

/**
 * The scale to show with a BMI score, for any age.
 * @param {unknown} v  BMI in kg/m²
 * @param {unknown} age  years; a missing or non-numeric age counts as under 18 (the note is shown)
 * @returns {BmiScale | null}  null when the score cannot be shown
 */
export function bmiScale(v, age) {
  const current = bmiBand(v);
  if (!current || typeof v !== "number") return null;
  const edges = [null, ...BMI_EDGES, null];
  const bands = KEYS.map((key, i) => ({ key, from: edges[i], to: edges[i + 1], current: key === current }));
  const f = (v - BMI_AXIS.min) / (BMI_AXIS.max - BMI_AXIS.min);
  return {
    value: v,
    current,
    bands,
    markerFraction: Math.min(1, Math.max(0, f)),
    indicative: true,
    ageSpecificApplied: false,
    ageReferenceNotApplied: !(typeof age === "number" && Number.isFinite(age) && age >= BMI_ADULT_AGE),
  };
}
