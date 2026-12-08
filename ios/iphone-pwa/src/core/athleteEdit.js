// Editing the details of a registered athlete, with an audit trail (owner decision 8 Dec: "athlete details editable after saving, with each change in
// an audit trail (who, when, old to new). Never for recorded results"). Pure: no DOM, no clock, no storage. The page passes the time and the assessor.

/** The fields of an athlete record that may be edited. Results, consent and the id are never changed here. */
export const EDITABLE_FIELDS = Object.freeze(["name", "age", "gender", "school", "idType", "externalId", "date"]);

/**
 * @typedef {{at: number, by: string, field: string, from: string|number|null, to: string|number|null}} AthleteEdit
 */

/**
 * The changes from `before` to `after`, one entry per field that differs, in the order of EDITABLE_FIELDS. Only EDITABLE_FIELDS are looked at.
 * @param {Record<string, any>} before @param {Record<string, any>} after @param {number} at @param {string} by
 * @returns {AthleteEdit[]}
 */
export function athleteChanges(before, after, at, by) {
  /** @type {AthleteEdit[]} */
  const out = [];
  for (const field of EDITABLE_FIELDS) {
    const a = before[field] ?? null, b = after[field] ?? null;
    if (a !== b) out.push({ at, by: String(by || ""), field, from: a, to: b });
  }
  return out;
}

/**
 * The athlete with the edit applied: the new values of EDITABLE_FIELDS and the changes added to `edits` (never removed). Returns null when nothing changed.
 * Everything else on the record (results, consent, parents' heights, id) is carried over untouched.
 * @param {Record<string, any>} athlete @param {Record<string, any>} values @param {number} at @param {string} by
 * @returns {Record<string, any>|null}
 */
export function applyAthleteEdit(athlete, values, at, by) {
  const next = { ...athlete };
  for (const f of EDITABLE_FIELDS) if (f in values) next[f] = values[f];
  const changes = athleteChanges(athlete, next, at, by);
  if (!changes.length) return null;
  next.edits = [...(Array.isArray(athlete.edits) ? athlete.edits : []), ...changes];
  return next;
}
