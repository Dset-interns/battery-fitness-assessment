// The ONE place that chooses which document governs evaluation. Change this line, and nothing else, if the organisers answer
// that the Concept Note prevails (ruling C24) instead of the revised KHOJ handbook.
import { rulesFor } from "./profiles.js";

export const ACTIVE_PROFILE = "KHOJ_2026";

/**
 * The rules for one athlete under the active profile.
 * @param {import("./profiles.js").AthleteLike} athlete
 */
export const rules = athlete => rulesFor(ACTIVE_PROFILE, athlete);
