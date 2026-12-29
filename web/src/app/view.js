// @ts-nocheck
// What the pages remember while the app is open (not saved), and the list of athletes.
import { adaptResult } from "../ui/parts/resultView.js";
import { todayISO } from "../shared/dates.js";
import { t } from "../shared/i18n.js";
import { TESTS } from "../tests/batteryTests.js";
import { rosterAthletes } from "./roster.js";
import { recountChanged, state } from "./state.js";

// The Android and iPhone apps show this page in a WebView and hand it a bridge for printing and saving files.
export const NB = window.NativeBridge || window.AndroidBridge;

/** The registration form with nothing in it. */
export function emptyForm() {
  return {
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

export const VW = {
  offlineReady: !!NB, // the apps carry everything inside them
  sheet: null,
  modal: null,
  toast: null,
  genstep: 0,
  list: state.sequencing === "ATHLETE_WISE" ? "athletes" : "stations",
  mode: state.session?.mode === "INDIVIDUAL" ? "indiv" : "coach",
  picked: null,
  reg: emptyForm(),
  entry: { m: "", s: "", val: "" },
  manualFrom: "session",
  capFail: null,
  retake: null,
  /** the attempt whose result page was opened from the list; null: the one just recorded */ attempt: null,
  recount: recountChanged,
};

export let ATH = [];

/** For the report file: other athletes than the ones of the running session. */
export function setAth(list) {
  ATH = list;
}

export function buildAth() {
  // (athlete records already carry motherCm/fatherCm and their sources)
  ATH = (["reports", "report"].includes(state.route) ? state.athletes : rosterAthletes()).map(a => {
    // the reports are of every student on this phone
    const o = {
      id: a.id,
      raw: a,
      name: a.name,
      age: a.age,
      g: a.gender === "F" ? t("Female", "महिला") : a.gender === "M" ? t("Male", "पुरुष") : t("Other", "अन्य"),
      school: a.school || "",
      consent: a.consent || null,
      motherCm: a.motherCm || null,
      motherSrc: a.motherSrc || "",
      fatherCm: a.fatherCm || null,
      fatherSrc: a.fatherSrc || "",
      idType: a.idType && a.idType !== "LOCAL" ? a.idType : "none",
      idNo: a.externalId || "",
      date: a.date || todayISO(),
      r: {},
    };
    TESTS.forEach(te => {
      o.r[te.id] = adaptResult(a, te);
    });
    return o;
  });
}

export const curA = () => ATH.find(a => a.id === state.selectedAthleteId) || ATH[0];
