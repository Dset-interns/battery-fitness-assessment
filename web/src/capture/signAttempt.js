// @ts-nocheck
// The signed declaration of an attempt: the stored video's hash and the location, signed by the phone.
import { BUILD_ID } from "../app/buildId.js";
import { state } from "../app/state.js";
import { rig } from "../camera/rig.js";
import { buildSidecar, declarationGps } from "../integrity/gps.js";
import { sha256Blob } from "../integrity/sha256.js";
import { signDeclaration } from "../integrity/signer.js";
import { t } from "../shared/i18n.js";
import { errText, logEvent } from "../shared/log.js";
import { VDB } from "../storage/videoStore.js";
import { capHint } from "./screen.js";

/**
 * The location of this attempt, if the athlete agreed to it. Its text is kept next to the video (same athlete, so a
 * withdrawal removes it too); its hash goes into the signed declaration.
 */
async function locationSidecar(cap) {
  const locOk = !!(cap.athlete.consent && cap.athlete.consent.items && cap.athlete.consent.items.location);
  const pos = locOk && cap.positionAsked ? await cap.positionAsked : { fix: null, failure: null };
  const side = buildSidecar({
    consent: locOk,
    fix: pos.fix,
    failure: pos.failure,
    recordedAtMs: cap.recMeta.startedAt,
  });
  if (side.ok)
    await VDB.put(cap.recKey + ":gps", {
      text: side.text,
      sha256: side.sha256,
      athleteId: cap.athlete.id,
      testKey: cap.test.key,
      savedAt: Date.now(),
    });
  return side;
}

/** Everything the declaration says about this attempt. */
function declarationInput(cap, attempt, videoMeta, sha, side) {
  return {
    athleteLocalId: String(cap.athlete.id),
    testKey: cap.test.key,
    attemptNo: cap.recMeta.attemptNo,
    recordedAtMs: cap.recMeta.startedAt,
    athleteConfirmed: !!(cap.curDecl && cap.dst.ath),
    coachConfirmed: !!(cap.curDecl && cap.dst.coach),
    minor: cap.athlete.age < 18,
    assessor: state.assessor,
    video: { sha256: sha, bytes: videoMeta.sizeBytes, mime: videoMeta.mime, durationSec: rig.captureElapsed },
    gps: declarationGps(side),
    build: BUILD_ID,
    result: attempt.valid ? { value: attempt.value, unit: attempt.unit, confidence: attempt.confidence } : undefined,
  };
}

/**
 * Concept Note 6.3, ruling C43: the SHA-256 of the stored video and the location sidecar's hash (or the reason there
 * is no fix) are inside the document the Keystore signs. If it cannot be signed the attempt is still counted on the
 * phone, but it is marked UNSIGNED with the reason and is never sent to the server as if it were signed
 * (src/integrity/signer.js).
 */
export async function signAttempt(cap, attempt, videoMeta) {
  try {
    capHint(cap, t("Saving the recording and signing it…", "रिकॉर्डिंग सहेजी और हस्ताक्षरित की जा रही है…"));
    const sha = await sha256Blob(/** @type {Blob} */ (await VDB.get(cap.recKey).then(r => r && r.blob)));
    const side = await locationSidecar(cap);
    const r = await signDeclaration({
      bridge: window.AndroidBridge || window.NativeBridge,
      subtle: crypto.subtle,
      input: declarationInput(cap, attempt, videoMeta, sha, side),
    });
    if (r.signed) {
      const { canonical, signatureDer, publicKeyRaw } = r;
      return { signed: true, canonical, signatureDer, publicKeyRaw, videoSha256: sha };
    }
    logEvent("warn", "DECLARATION_UNSIGNED", { reason: r.reason, detail: r.detail });
    return { signed: false, reason: r.reason, detail: r.detail, videoSha256: sha };
  } catch (e) {
    logEvent("error", "DECLARATION_FAILED", { message: errText(e) });
    return { signed: false, reason: "SIGN_FAILED", detail: errText(e) };
  }
}
