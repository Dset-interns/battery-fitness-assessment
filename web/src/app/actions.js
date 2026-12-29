// @ts-nocheck
// What every button of the pages does, by its data-act name.
import { exportPdf } from "../report/exportPdf.js";
import { REFERENCE_COLUMNS, RESULT_COLUMNS, referenceRows, resultRows } from "../report/pilotCsv.js";
import { toCsv } from "../report/csv.js";
import { consentPage, printPage } from "../report/printPages.js";
import { csvInput, saveTextFile } from "../report/saveFile.js";
import { assessedToday } from "../scoring/newSession.js";
import { todayISO } from "../shared/dates.js";
import { t } from "../shared/i18n.js";
import { errText, logEvent } from "../shared/log.js";
import { LEGACY_BACKUP_KEY } from "../storage/migrate.js";
import { dropLegacyBackup } from "../storage/stateSave.js";
import { VDB, downloadMedia } from "../storage/videoStore.js";
import { queueAfterRemoval, removalBlocked } from "../sync/removal.js";
import { setSyncMsg } from "../sync/syncCard.js";
import { scheduleSync, syncRun, syncUrl, syncUrlRefusal } from "../sync/syncNow.js";
import { TESTS, TKEY, canManual, dT } from "../tests/batteryTests.js";
import { soften } from "../ui/motion/leave.js";
import { esc } from "../ui/parts/html.js";
import { ICON } from "../ui/parts/kit.js";
import { CONSENT_V, discardUnsavedSignature, recordConsent } from "../ui/screens/consent.js";
import { saveManual } from "../ui/screens/manualEntry.js";
import { editAthleteSave, regOK, registerAthlete } from "../ui/screens/register.js";
import { applyRetake } from "../ui/screens/testAttempts.js";
import { beginSession, goBack, nav, openManual, openTest, overlay } from "./navigation.js";
import { render, toast } from "./render.js";
import { athletesToSync, eligibleAthletes, pickNeedsConsent, pickedMap, sessDate } from "./roster.js";
import { persist } from "./save.js";
import { state } from "./state.js";
import { ATH, VW, curA } from "./view.js";

// Removes an athlete and everything held for them on this phone: results, the signed consent (part of the athlete),
// the videos, the scale photo and the signature. A copy already sent to the server is not touched from here.
async function removeAthlete(id) {
  const a = state.athletes.find(x => x.id === id);
  if (!a) return;
  // a sync run may be sending this athlete this moment: wait for it (the run is safe against a late removal, but
  // the assessor is told why)
  const blocked = removalBlocked({ syncing: !!VW.syncing });
  if (blocked.blocked) {
    logEvent("info", blocked.code, { athleteId: id });
    return toast(t(blocked.en, blocked.hi));
  }
  // The copy of the old state (KI-009) holds every athlete of the first start of this version: it goes first, and
  // if it cannot be deleted nothing is removed.
  if (!dropLegacyBackup(localStorage, LEGACY_BACKUP_KEY, logEvent, "athlete_removed").ok)
    return toast(
      t(
        "Could not delete the saved copy of the old data, so the athlete was not removed",
        "पुराने डेटा की सहेजी प्रति हटाई नहीं जा सकी, इसलिए एथलीट को नहीं हटाया गया",
      ),
    );
  try {
    await VDB.removeFor(id);
  } catch {
    return toast(
      t(
        "Could not delete the recordings, so the athlete was not removed",
        "रिकॉर्डिंग हटाई नहीं जा सकी, इसलिए एथलीट को नहीं हटाया गया",
      ),
    );
  }
  // the server's id for this athlete, if it was ever sent
  const serverUid = state.sync && state.sync.uids ? state.sync.uids[id] : undefined;
  state.athletes = state.athletes.filter(x => x.id !== id);
  Object.keys(state.results).forEach(k => {
    if (k.startsWith(id + ":")) delete state.results[k];
  });
  if (state.session && state.session.athleteIds)
    state.session.athleteIds = state.session.athleteIds.filter(x => x !== id);
  if (state.sync && state.sync.uids) delete state.sync.uids[id];
  if (state.sync) {
    if (state.sync.sent) delete state.sync.sent[id];
    if (state.sync.refused) delete state.sync.refused[id];
    // nothing more of this athlete is sent, and the server's copy is erased as soon as the phone is online
    state.sync.queue = queueAfterRemoval(state.sync.queue || [], id, serverUid);
  }
  if (VW.picked) delete VW.picked[id];
  if (state.selectedAthleteId === id) state.selectedAthleteId = state.athletes.length ? state.athletes[0].id : null;
  if (!persist()) {
    // the athlete must not be reported as removed while the phone still holds the athlete's data
    logEvent("error", "ATHLETE_REMOVAL_NOT_SAVED", {});
    return toast(
      t(
        "Could not save the removal: the athlete may still be stored on this phone",
        "हटाना सहेजा नहीं जा सका: एथलीट अब भी इस फ़ोन पर हो सकता है",
      ),
    );
  }
  toast(
    a.name +
      " " +
      t("removed", "हटाया गया") +
      (serverUid
        ? ". " +
          t(
            "The server's copy will be erased when this phone is online.",
            "सर्वर की प्रति फ़ोन के ऑनलाइन होने पर हटाई जाएगी।",
          )
        : ""),
  );
  if (serverUid) scheduleSync(1_500);
}

export function removeModal() {
  const a = state.athletes.find(x => x.id === VW.rm);
  if (!a) return "";
  const sent = !!(state.sync && state.sync.uids && state.sync.uids[a.id]);
  return `<div class="scrim" data-act="rmcancel"></div><div class="k-sheet sheet" role="alertdialog" aria-modal="true" aria-label="${t("Remove", "हटाएँ")} ${esc(a.name)}"><div class="k-grab-line"></div><div class="shd"><h2 class="grow" style="font-size:var(--t-l);padding-top:10px;font-weight:700">${t("Remove", "हटाएँ")} ${esc(a.name)}?</h2></div><div class="sbody">
 <p class="sub">${t("This deletes the athlete's results, signed consent, videos and photos from this phone. It cannot be undone.", "इससे इस फ़ोन से एथलीट के परिणाम, हस्ताक्षरित सहमति, वीडियो और फ़ोटो हट जाएँगे। इसे वापस नहीं किया जा सकता।")}</p>
 ${sent ? `<div class="note am">${ICON.info}<span>${t("This athlete was already sent to the server. The server's copy is erased too, as soon as this phone is online and the server address and key are set under Server sync.", "यह एथलीट सर्वर पर भेजा जा चुका है। सर्वर की प्रति भी हटाई जाएगी, जैसे ही फ़ोन ऑनलाइन हो और सर्वर सिंक में सर्वर का पता और की भरी हो।")}</span></div>` : ""}
 <div class="row" style="gap:10px;margin-top:12px"><button class="k-btn k-link" data-act="rmcancel">${t("Cancel", "रद्द करें")}</button><button class="k-btn k-main" data-act="rmconfirm" style="background:var(--red);color:#fff">${t("Remove", "हटाएँ")}</button></div></div></div>`;
}

export const ACT = {
  back: () => {
    goBack();
  },
  dark: () => {
    state.theme = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
    soften(document, render);
  },
  attempt: el => nav("saved", { attempt: Number(el.dataset.n) }),
  retakeReason: el => {
    if (VW.retake) {
      VW.retake.code = el.dataset.c;
      render();
    }
  },
  retakeCancel: () => {
    VW.retake = null;
    render();
  },
  retakeConfirm: applyRetake,
  retakelast: el => nav("cell", { retake: Number(el.dataset.n) }),
  recountok: () => {
    VW.recount = 0;
    render();
  },
  go: el => {
    if (el.dataset.s === "register" && VW.editId != null) {
      VW.editId = null;
      VW.reg = {
        name: "",
        age: "",
        g: "",
        school: "",
        idType: "none",
        idNo: "",
        date: todayISO(),
        motherCm: "",
        motherSrc: "",
        fatherCm: "",
        fatherSrc: "",
      };
    }
    nav(el.dataset.s, el.dataset.a ? { aid: el.dataset.a } : {});
  },
  lang: () => {
    state.lang = state.lang === "en" ? "hi" : "en";
    render();
  },
  theme: () => {
    state.theme = { auto: "light", light: "dark", dark: "auto" }[state.theme] || "auto";
    soften(document, render);
  },
  reg: el => {
    VW.reg[el.dataset.k] = el.dataset.v;
    render();
  },
  rmath: el => {
    VW.rm = Number(el.dataset.a);
    render();
  },
  rmcancel: () => {
    VW.rm = null;
    render();
  },
  rmconfirm: async () => {
    const id = VW.rm;
    VW.rm = null;
    await removeAthlete(id);
    render();
  },
  editath: el => {
    const a = state.athletes.find(x => x.id === Number(el.dataset.a));
    if (!a) return;
    VW.editId = a.id;
    VW.athFrom = state.route === "athletes" ? "athletes" : "setup";
    VW.reg = {
      name: a.name,
      age: String(a.age),
      g: a.gender === "F" ? "Female" : a.gender === "M" ? "Male" : "Other",
      school: a.school || "",
      idType: a.idType === "LOCAL" || !a.idType ? "none" : a.idType,
      idNo: a.idType === "Aadhaar" ? "" : a.externalId || "",
      date: a.date || todayISO(),
      motherCm: "",
      motherSrc: "",
      fatherCm: "",
      fatherSrc: "",
    };
    nav("register");
  },
  saveath: () => {
    const R = VW.reg;
    if (!regOK()) return;
    // the athlete was removed meanwhile: this is a new registration
    if (VW.editId != null && !state.athletes.some(x => x.id === VW.editId)) VW.editId = null;
    if (VW.editId != null) {
      // editing a registered athlete: the details only, with the audit trail
      const a = state.athletes.find(x => x.id === VW.editId);
      if (a && !editAthleteSave(a, R)) return; // not saved: the form stays with what was typed
      VW.editId = null;
      VW.reg = {
        name: "",
        age: "",
        g: "",
        school: "",
        idType: "none",
        idNo: "",
        date: todayISO(),
        motherCm: "",
        motherSrc: "",
        fatherCm: "",
        fatherSrc: "",
      };
      toast(t("Changes saved.", "बदलाव सहेजे गए।"));
      return nav(VW.athFrom === "athletes" ? "athletes" : "setup");
    }
    const athlete = registerAthlete(R);
    // not saved: the athlete is not registered, the form keeps what was typed and the assessor was told
    if (!athlete) return;
    VW.reg = {
      name: "",
      age: "",
      g: "",
      school: "",
      idType: "none",
      idNo: "",
      date: todayISO(),
      motherCm: "",
      motherSrc: "",
      fatherCm: "",
      fatherSrc: "",
    };
    VW.consentReturn = VW.athFrom === "athletes" ? "athletes" : "setup";
    VW.consent = null;
    nav("consent");
  },
  consentath: el => {
    VW.consentReturn = state.route === "setup" ? "setup" : "athletes";
    VW.consent = null;
    nav("consent", { aid: Number(el.dataset.a) });
  },
  addath: () => {
    VW.athFrom = state.route === "athletes" ? "athletes" : "setup";
    VW.editId = null;
    VW.reg = {
      name: "",
      age: "",
      g: "",
      school: "",
      idType: "none",
      idNo: "",
      date: todayISO(),
      motherCm: "",
      motherSrc: "",
      fatherCm: "",
      fatherSrc: "",
    };
    nav("register");
  },
  mode: el => {
    VW.mode = el.dataset.v;
    if (VW.mode === "indiv") {
      const P = pickedMap();
      const f = state.athletes.find(a => P[a.id]);
      VW.picked = {};
      if (f) VW.picked[f.id] = true;
      state.sequencing = "ATHLETE_WISE";
    }
    render();
  },
  order: el => {
    state.sequencing = el.dataset.v;
    VW.list = state.sequencing === "ATHLETE_WISE" ? "athletes" : "stations";
    render();
  },
  pick: el => {
    const P = pickedMap();
    const id = Number(el.dataset.a);
    if (pickNeedsConsent(state.athletes, id)) {
      VW.consentReturn = "setup";
      VW.consent = null;
      return nav("consent", { aid: id });
    }
    if (VW.mode === "indiv") {
      VW.picked = {};
      VW.picked[id] = true;
    } else P[id] = !P[id];
    render();
  },
  continuesession: () => beginSession(VW.askIds || [], false),
  freshsession: () => beginSession(VW.askIds || [], true),
  startsession: () => {
    const ids = eligibleAthletes(state.athletes, pickedMap()).map(a => a.id);
    if (!ids.length) return;
    if (assessedToday(state, ids, todayISO()).length) {
      VW.askIds = ids;
      return overlay("modal", "again");
    } // results from today: go on with them, or really start again
    beginSession(ids, true);
  },
  list: el => {
    VW.list = el.dataset.v;
    if (state.session?.mode !== "INDIVIDUAL") state.sequencing = VW.list === "athletes" ? "ATHLETE_WISE" : "TEST_WISE";
    render();
  },
  liststations: () => {
    VW.list = "stations";
    render();
  },
  open: el => {
    const a = ATH.find(x => x.id === Number(el.dataset.a));
    const te = TESTS.find(x => x.key === el.dataset.t);
    if (a && te) openTest(a, te);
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
  csvresults: () => {
    const rows = resultRows(csvInput());
    if (!rows.length) return toast(t("No attempts recorded yet", "अभी कोई प्रयास दर्ज नहीं"));
    saveTextFile(`bfa_pilot_results_${sessDate()}.csv`, "text/csv", toCsv(RESULT_COLUMNS, rows));
  },
  csvreference: () => {
    const rows = referenceRows(csvInput(), Object.fromEntries(TESTS.map(x => [x.key, x.b.unit])));
    if (!rows.length) return toast(t("No attempts recorded yet", "अभी कोई प्रयास दर्ज नहीं"));
    saveTextFile(`bfa_reference_template_${sessDate()}.csv`, "text/csv", toCsv(REFERENCE_COLUMNS, rows));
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
  synctest: async () => {
    const refused = syncUrlRefusal();
    if (refused) {
      logEvent("warn", refused.code, {});
      return setSyncMsg(t(refused.en, refused.hi), true);
    }
    const url = syncUrl();
    if (!url) return setSyncMsg(t("Enter the server address first", "पहले सर्वर का पता लिखें"), true);
    setSyncMsg(t("Connecting…", "जुड़ रहा है…"));
    try {
      const h = await fetch(url + "/healthz");
      if (!h.ok) throw new Error(`HTTP ${h.status}`);
      const c = await (await fetch(url + "/v1/config")).json();
      setSyncMsg(`${t("Connected", "जुड़ गया")} · ${t("server", "सर्वर")} ${c.version}`);
    } catch (e) {
      setSyncMsg(
        `${t("Could not reach the server", "सर्वर तक नहीं पहुँचा")}: ${e.message}. ${t("An http:// address cannot be used from an https:// page.", "https:// पेज से http:// पता उपयोग नहीं हो सकता।")}`,
        true,
      );
    }
  },
  syncnow: async () => {
    if (VW.syncing) return;
    const refused = syncUrlRefusal();
    if (refused) {
      logEvent("warn", refused.code, {});
      return setSyncMsg(t(refused.en, refused.hi), true);
    }
    const url = syncUrl();
    if (!url || !state.sync.key.trim())
      return setSyncMsg(
        t("Enter the server address and the device key first", "पहले सर्वर का पता और डिवाइस की लिखें"),
        true,
      );
    const list = athletesToSync(state.athletes);
    if (!list.length && !state.sync.queue.length)
      return setSyncMsg(t("No athlete with a signed consent to send", "भेजने के लिए सहमति वाला कोई एथलीट नहीं"), true);
    await syncRun(true);
  },
  dlmedia: el => downloadMedia(el.dataset.k, el.dataset.n),
  manualfromcell: () => {
    if (canManual(dT(TKEY[state.selectedTestKey]))) openManual(state.selectedAthleteId, state.selectedTestKey, "cell");
  },
  savemanual: saveManual,
  sheet: el => overlay("sheet", el.dataset.t),
  modal: el => overlay("modal", el.dataset.v),
  retest: el => {
    const te = TESTS.find(x => x.key === el.dataset.t);
    VW.sheet = null;
    if (te.m === "manual") openManual(state.selectedAthleteId, te.key, "report");
    else nav("cell", { aid: state.selectedAthleteId, key: te.key });
  },
  startflow: () => {
    if (state.session) return nav("session");
    if (!state.athletes.length) {
      VW.athFrom = "home";
      return nav("register");
    }
    VW.picked = null;
    nav("setup");
  },
  newone: () => {
    VW.mode = "indiv";
    VW.picked = null;
    nav("setup");
  },
  newgroup: () => {
    VW.mode = "coach";
    VW.picked = null;
    nav("setup");
  },
  startone: el => {
    VW.picked = { [Number(el.dataset.a)]: true };
    ACT.startsession();
  },
  newsession: () => {
    VW.picked = null;
    nav("setup");
  },
  viewreport: () => {
    if (state.route === "session" && ATH.length === 1) nav("report", { aid: ATH[0].id });
    else nav("reports");
  },
  dologin: () => {
    if (!state.assessor.trim()) return;
    state.assessor = state.assessor.trim();
    state.centre = (state.centre || "").trim();
    goBack();
    toast(`${t("Signed in as", "साइन इन")} ${state.assessor}`);
  },
  logout: () => {
    state.assessor = "";
    state.centre = "";
    goBack();
  },
  ath: el => {
    const i = ATH.indexOf(curA()) + +el.dataset.d;
    if (ATH[i]) nav("report", { aid: ATH[i].id });
  },
  jump: el => {
    const c = document.getElementById("tc-" + el.dataset.t);
    if (c) {
      window.scrollTo({ top: c.getBoundingClientRect().top + scrollY - 90, behavior: "smooth" });
      c.focus({ preventScroll: true });
    }
  },
  print: el => {
    if (VW.modal) {
      VW.modal = null;
      render();
    }
    exportPdf(el.dataset.k);
  },
};
