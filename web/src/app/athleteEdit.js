// Editing the details of a registered athlete, with an audit trail (owner decision 8 Dec: "athlete details
// editable after saving, with each change in an audit trail (who, when, old to new). Never for recorded results").
// Pure: no DOM, no clock, no storage. The page passes the time and the assessor.

/** The fields of an athlete record that may be edited. Results, consent and the id are never changed here. */
export const EDITABLE_FIELDS = Object.freeze(["name", "age", "gender", "school", "idType", "externalId", "date"]);

/**
 * @typedef {{at: number, by: string, field: string, from: string|number|null, to: string|number|null}} AthleteEdit
 */

/**
 * The changes from `before` to `after`, one entry per field that differs, in the order of EDITABLE_FIELDS. Only
 * EDITABLE_FIELDS are looked at.
 * @param {Record<string, any>} before @param {Record<string, any>} after @param {number} at @param {string} by
 * @returns {AthleteEdit[]}
 */
export function athleteChanges(before, after, at, by) {
  /** @type {AthleteEdit[]} */
  const out = [];
  for (const field of EDITABLE_FIELDS) {
    const a = before[field] ?? null;
    const b = after[field] ?? null;
    if (a !== b) out.push({ at, by: String(by || ""), field, from: a, to: b });
  }
  return out;
}

/**
 * The athlete with the edit applied: the new values of EDITABLE_FIELDS and the changes added to `edits` (never
 * removed). Returns null when nothing changed. Everything else on the record (results, consent, parents'
 * heights, id) is carried over untouched.
 * @param {Record<string, any>} athlete @param {Record<string, any>} values @param {number} at @param {string}
 *   by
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

/**
 * The legal age of consent in the form: under 18 a parent or guardian signs (the page's own rule, `minor = age
 * < 18`).
 */
export const ADULT_AGE = 18;

/**
 * An age edit that moves the athlete across 18 would leave a consent signed by the wrong person (a self-signed
 * consent for a child, or a guardian's for an adult). Such an edit is not allowed: the athlete has to be
 * registered again so that the right person signs (owner decision pending; fails closed).
 * @param {{consent?: {minor?: boolean}|null}} athlete @param {number} newAge
 * @returns {boolean}
 */
export function ageChangeNeedsNewConsent(athlete, newAge) {
  if (!athlete || !athlete.consent) return false;
  return !!athlete.consent.minor !== newAge < ADULT_AGE;
}

/**
 * The stored ID number for the form. Aadhaar is stored masked ("XXXX XXXX 1234"), so an empty or short box on
 * an Aadhaar athlete keeps the stored one.
 * @param {{idType: string, idNo: string}} form @param {{idType?: string, externalId?: string}} [previous]
 * @returns {string}
 */
export function externalIdFromForm(form, previous) {
  if (form.idType === "none") return "";
  if (form.idType === "Aadhaar") {
    const digits = String(form.idNo || "").replace(/\D/g, "");
    if (digits.length < 4 && previous && previous.idType === "Aadhaar") return previous.externalId || "";
    return "XXXX XXXX " + digits.slice(-4);
  }
  return String(form.idNo || "").trim();
}
