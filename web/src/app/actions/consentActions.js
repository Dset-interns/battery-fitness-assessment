// @ts-nocheck
// The buttons of the consent form.
import { consentPage, printPage } from "../../report/printPages.js";
import { t } from "../../shared/i18n.js";
import { errText, logEvent } from "../../shared/log.js";
import { VDB } from "../../storage/videoStore.js";
import { ICON } from "../../ui/parts/kit.js";
import { CONSENT_V, discardUnsavedSignature, recordConsent } from "../../ui/screens/consent.js";
import { nav } from "../navigation.js";
import { render, toast } from "../render.js";
import { state } from "../state.js";
import { VW } from "../view.js";

export const consentActions = {
  consentath: el => {
    VW.consentReturn = state.route === "setup" ? "setup" : "athletes";
    VW.consent = null;
    nav("consent", { aid: Number(el.dataset.a) });
  },
  consentresign: () => {
    VW.consent = {
      aid: state.selectedAthleteId,
      assess: false,
      video: false,
      data: false,
      parentHeight: false,
      location: false,
      signer: "",
      rel: "self",
      drawn: false,
      resign: true,
    };
    const a = state.athletes.find(x => x.id === state.selectedAthleteId);
    if (a) {
      VW.consent.signer = a.age < 18 ? "" : a.name;
      VW.consent.rel = a.age < 18 ? "parent" : "self";
    }
    render();
  },
  consentsave: async () => {
    const C = VW.consent;
    const a = state.athletes.find(x => x.id === (C && C.aid));
    const cv = document.getElementById("sigpad");
    if (!C || !a || !cv) return;
    const minor = a.age < 18;
    if (!(
      C.assess &&
      C.video &&
      C.data &&
      C.signer.trim().length >= 2 &&
      C.drawn &&
      (!minor || C.rel === "parent" || C.rel === "guardian")
    ))
      return;
    const bin = atob(cv.toDataURL("image/png").split(",")[1]);
    const bytes = new Uint8Array(bin.length); // synchronous, unlike toBlob
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    const blob = new Blob([bytes], { type: "image/png" });
    const sigKey = `s:${a.id}:consent:${Date.now().toString(36)}`;
    try {
      await VDB.put(sigKey, { blob, mime: "image/png", sizeBytes: blob.size, athleteId: a.id, savedAt: Date.now() });
    } catch {
      return toast(t("Could not store the signature on this phone", "इस फ़ोन पर हस्ताक्षर सहेजा नहीं जा सका"));
    }
    const consent = {
      v: CONSENT_V,
      at: Date.now(),
      signer: C.signer.trim(),
      rel: minor ? C.rel : "self",
      minor,
      items: { assess: true, video: true, data: true, parentHeight: !!C.parentHeight, location: !!C.location },
      sigKey,
      sigBytes: blob.size,
      assessor: state.assessor.trim(),
    };
    if (!recordConsent(a, consent, !C.parentHeight)) {
      // not saved: no consent on the athlete, so no recording; the assessor was told; the form stays and the pad
      // is drawn again
      C.drawn = false;
      await discardUnsavedSignature(sigKey);
      return;
    }
    const back = VW.consentReturn || "setup";
    VW.consent = null;
    VW.picked = null;
    toast(`${ICON.tick} ${t("Consent recorded", "सहमति दर्ज")}`);
    nav(back);
  },
  consentpdf: async () => {
    const a = state.athletes.find(x => x.id === state.selectedAthleteId);
    if (!a || !a.consent) return;
    let url = "";
    try {
      const rec = await VDB.get(a.consent.sigKey);
      if (rec && rec.blob)
        url = await new Promise(r => {
          const fr = new FileReader();
          fr.onload = () => r(fr.result);
          fr.readAsDataURL(rec.blob);
        });
    } catch (e) {
      logEvent("error", "CONSENT_PDF_SIGNATURE_READ_FAILED", { message: errText(e) });
    }
    document.getElementById("print-root").innerHTML = consentPage(a, url);
    setTimeout(printPage, 80);
  },
};
