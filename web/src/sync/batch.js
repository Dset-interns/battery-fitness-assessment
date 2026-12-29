// @ts-nocheck
// What the phone sends for its athletes: consent, results, declarations.
import { BUILD_INFO } from "../app/buildInfo.js";
import { cellKey } from "../app/roster.js";
import { state } from "../app/state.js";
import { rules } from "../protocol/active.js";
import { permittedAttempts } from "../protocol/profiles.js";
import { todayISO } from "../shared/dates.js";
import { errText, logEvent } from "../shared/log.js";
import { VDB } from "../storage/videoStore.js";
import { BATTERY_TESTS } from "../tests/batteryTests.js";
import { storedHeightView } from "../vision/heightVertex.js";
import { syncAttempts } from "./attemptRows.js";
import { b64 } from "./signingKey.js";

const idTypeOut = x => (x === "Aadhaar" ? "AADHAAR" : ["APAAR", "AADHAAR", "NSRS"].includes(x) ? x : "LOCAL");

export async function buildSyncBatch(list) {
  const athletes = [];
  const results = [];
  for (const a of list) {
    const c = a.consent;
    let sig = null;
    try {
      const rec = await VDB.get(c.sigKey);
      if (rec && rec.blob) sig = await b64(rec.blob);
    } catch (e) {
      logEvent("error", "SYNC_SIGNATURE_READ_FAILED", { message: errText(e) });
    }
    athletes.push({
      local_id: String(a.id),
      name: a.name,
      age_years: a.age,
      gender: a.gender,
      school: a.school || "",
      id_type: idTypeOut(a.idType),
      id_number: a.externalId || "",
      assessment_date: a.date || todayISO(),
      mother_cm: a.motherCm || null,
      mother_source: a.motherCm ? a.motherSrc || "self" : "",
      father_cm: a.fatherCm || null,
      father_source: a.fatherCm ? a.fatherSrc || "self" : "",
      consent: {
        version: c.v || 1,
        signed_at: new Date(c.at).toISOString(),
        signer_name: c.signer,
        relationship: c.rel,
        minor: !!c.minor,
        items: {
          assess: !!c.items.assess,
          video: !!c.items.video,
          data: !!c.items.data,
          parent_height: !!c.items.parentHeight,
          location: !!c.items.location,
        },
        assessor: c.assessor || "",
        signature_png_base64: sig,
      },
    });
    for (const te of BATTERY_TESTS) {
      const r = state.results[cellKey(a.id, te.key)];
      if (!r) continue;
      // Every attempt goes, but one that does not count (set aside by a retake, or beyond the permitted number)
      // goes as not valid, with its reason, so the server's best-of rule cannot pick it (src/sync/attemptRows.js).
      // An old height stored as GREEN without a mask-measured head top is sent as AMBER (the stored copy is not
      // changed)
      const hist0 = r.attemptsHistory && r.attemptsHistory.length ? r.attemptsHistory : [r];
      const hist = te.key === "height" ? hist0.map(h => storedHeightView(h)) : hist0;
      results.push({
        athlete_local_id: String(a.id),
        test_key: te.key,
        attempts: syncAttempts(a.id, te.key, hist, permittedAttempts(rules(a), te.key).count, e =>
          logEvent("warn", e.code, e),
        ),
      });
    }
  }
  return {
    device_id: state.deviceId,
    assessor: state.assessor || "",
    app_version: BUILD_INFO.version,
    sent_at: new Date().toISOString(),
    athletes,
    results,
  };
}

export const testResultsOf = a =>
  Object.fromEntries(BATTERY_TESTS.map(te => [te.key, state.results[cellKey(a.id, te.key)]]).filter(([, r]) => r));
