// @ts-nocheck
// Registering an athlete and changing their details.
import { ageChangeNeedsNewConsent, applyAthleteEdit, externalIdFromForm } from "../../app/athleteEdit.js";
import { toast } from "../../app/render.js";
import { persist } from "../../app/save.js";
import { state } from "../../app/state.js";
import { VW } from "../../app/view.js";
import { todayISO } from "../../shared/dates.js";
import { t } from "../../shared/i18n.js";
import { logEvent } from "../../shared/log.js";
import { barH, esc } from "../parts/html.js";
import { ICON } from "../parts/kit.js";

export function ageRule(age) {
  return "";
}

export const regOK = () => {
  const R = VW.reg;
  const n = parseInt(R.age, 10);
  return R.name.trim() && n >= 5 && n <= 25 && R.g;
};

export function registerScreen() {
  const R = VW.reg;
  const editing = VW.editId != null && state.athletes.some(x => x.id === VW.editId);
  const edited = editing ? state.athletes.find(x => x.id === VW.editId).edits || [] : [];
  return `<div class="scr pg sn">${editing ? barH(t("Edit athlete", "एथलीट बदलें"), t("Details only; results are not changed", "केवल विवरण; परिणाम नहीं बदलते")) : barH(t("Add athlete", "एथलीट जोड़ें"))}
<main class="main">
 <div class="field"><label for="f-name">${t("Full name", "पूरा नाम")}</label><input id="f-name" data-f="name" value="${esc(R.name)}" autocomplete="name" placeholder="${t("As on school records", "स्कूल रिकॉर्ड के अनुसार")}"></div>
 <div class="row" style="gap:12px;align-items:flex-start"><div class="field" style="width:120px"><label for="f-age">${t("Age", "आयु")}</label><input id="f-age" data-f="age" value="${esc(R.age)}" inputmode="numeric" pattern="[0-9]*" placeholder="${t("Years (5–25)", "वर्ष (5–25)")}"></div>
</div>
 <div class="field"><span class="lab">${t("Gender", "लिंग")}</span><div class="seg">${[
   ["Female", t("Female", "महिला")],
   ["Male", t("Male", "पुरुष")],
   ["Other", t("Other", "अन्य")],
 ]
   .map(([g, l]) => `<button aria-pressed="${R.g === g}" data-act="reg" data-k="g" data-v="${g}">${l}</button>`)
   .join("")}</div></div>

 <div class="field"><label for="f-sch">${t("School or club", "स्कूल या क्लब")}</label><input id="f-sch" data-f="school" value="${esc(R.school)}"></div>
 <details class="k-fold" id="regMore" ${VW.regMore ? "open" : ""}><summary>${t("More details (optional)", "और विवरण (वैकल्पिक)")}<span class="k-chev">${ICON.chevDown}</span></summary><div class="k-fold-in stack" style="gap:18px">
 <div class="field grow"><label for="f-date">${t("Assessment date", "मूल्यांकन तिथि")}</label><input id="f-date" type="date" data-f="date" value="${esc(R.date)}"></div>
 <div id="agerule">${ageRule(R.age)}</div>
 ${
   editing
     ? ""
     : ` <div class="field"><span class="lab">${t("Parental height (optional)", "माता-पिता की ऊँचाई (वैकल्पिक)")}</span>
  ${[
    ["mother", t("Mother", "माँ")],
    ["father", t("Father", "पिता")],
  ]
    .map(
      ([k, l]) =>
        `<div class="row" style="gap:10px;align-items:flex-end;margin-top:6px"><div class="field" style="width:120px"><label for="f-${k}">${l} (cm)</label><input id="f-${k}" data-f="${k}Cm" value="${esc(R[k + "Cm"])}" inputmode="numeric" pattern="[0-9]*" placeholder="cm"></div><div class="seg grow">${[
          ["measured", t("Measured", "मापी")],
          ["self", t("Self-reported", "स्वयं बताई")],
        ]
          .map(
            ([v, lb]) =>
              `<button aria-pressed="${R[k + "Src"] === v}" data-act="reg" data-k="${k}Src" data-v="${v}">${lb}</button>`,
          )
          .join("")}</div></div>`,
    )
    .join("")}</div>`
 }
 <div class="field"><span class="lab">${t("Programme ID", "कार्यक्रम ID")}</span><div class="seg">${["APAAR", "Aadhaar", "NSRS", "none"].map(g => `<button aria-pressed="${R.idType === g}" data-act="reg" data-k="idType" data-v="${g}">${g === "none" ? t("None", "कोई नहीं") : g}</button>`).join("")}</div>
  ${R.idType === "none" ? `` : `<input aria-label="${t("ID number", "ID संख्या")}" placeholder="${R.idType} ${t("number", "संख्या")}" data-f="idNo" value="${esc(R.idNo)}" inputmode="numeric" style="width:100%;min-height:54px;border:0;box-shadow:var(--sh-line);border-radius:var(--r-2);padding:0 14px;font-size:var(--t-m);background:var(--k-card);color:var(--k-ink)">${R.idType === "Aadhaar" ? `<span class="hint">${t("Only the last 4 digits are saved and printed.", "केवल अंतिम 4 अंक सहेजे और छापे जाते हैं।")}</span>` : ""}`}</div>
 </div></details>
${
  editing
    ? `${
        edited.length
          ? `<div class="hint">${t("Earlier changes", "पहले के बदलाव")}: ${edited
              .slice(-5)
              .map(
                e =>
                  `${esc(String(e.field))} ${esc(String(e.from ?? "-"))} → ${esc(String(e.to ?? "-"))} (${esc(String(e.by || "-"))}, ${new Date(e.at).toISOString().slice(0, 16).replace("T", " ")})`,
              )
              .join("; ")}</div>`
          : ""
      }`
    : ""
}
</main>
<div class="k-bar k-fix k-duo"><button class="k-btn k-main" id="btnSaveAth" data-act="saveath" ${regOK() ? "" : "disabled"}>${editing ? t("Save changes", "बदलाव सहेजें") : t("Save and continue", "सहेजें और आगे बढ़ें")}</button></div></div>`;
}

export function registerAthlete(R) {
  const id = Date.now();
  const prevSelected = state.selectedAthleteId;
  const athlete = {
    id,
    name: R.name.trim(),
    age: parseInt(R.age, 10),
    gender: R.g === "Female" ? "F" : R.g === "Male" ? "M" : "O",
    school: R.school.trim(),
    motherCm: parseInt(R.motherCm, 10) || null,
    motherSrc: R.motherCm ? R.motherSrc || "self" : "",
    fatherCm: parseInt(R.fatherCm, 10) || null,
    fatherSrc: R.fatherCm ? R.fatherSrc || "self" : "",
    idType: R.idType === "none" ? "LOCAL" : R.idType,
    externalId:
      R.idType === "none"
        ? ""
        : R.idType === "Aadhaar"
          ? "XXXX XXXX " + R.idNo.replace(/\D/g, "").slice(-4)
          : R.idNo.trim(),
    date: R.date || todayISO(),
  };
  state.athletes.push(athlete);
  // not picked: it has no consent yet; the consent-return path rebuilds the pick list once the consent is saved
  state.selectedAthleteId = id;
  if (persist()) return athlete;
  const i = state.athletes.indexOf(athlete);
  if (i >= 0) state.athletes.splice(i, 1);
  state.selectedAthleteId = prevSelected;
  // no name, age or school in the log
  logEvent("error", "ATHLETE_NOT_SAVED", { message: "the state could not be saved" });
  toast(
    t(
      "The athlete could not be saved on this phone (storage is full). Nothing was registered; free some space and press Save again.",
      "एथलीट इस फ़ोन पर सहेजा नहीं जा सका (स्टोरेज भरा है)। कुछ भी दर्ज नहीं हुआ; जगह खाली करें और फिर सहेजें दबाएँ।",
    ),
  );
  return null;
}

// Edits the details of a registered athlete (src/app/athleteEdit.js) and saves them with the audit trail (who,
// when, old to new). Recorded results and the consent are not touched. When the save fails the athlete is put back
// as it was and the assessor is told. Returns true when saved or when nothing changed.
export function editAthleteSave(a, R) {
  const id = R.idType === "none" ? "LOCAL" : R.idType;
  const ext = externalIdFromForm(R, a);
  // An age edit across 18 would leave a consent signed by the wrong person (self for a child, guardian for an
  // adult): not allowed, the athlete is registered again.
  if (ageChangeNeedsNewConsent(a, parseInt(R.age, 10))) {
    toast(
      t(
        "This age changes whether a parent or guardian must sign (under 18). The saved consent would be wrong, so the age cannot be changed here. Remove the athlete and register again.",
        "यह आयु बदलने से माता-पिता/अभिभावक के हस्ताक्षर की ज़रूरत (18 से कम) बदल जाती है। सहेजी सहमति गलत हो जाएगी, इसलिए आयु यहाँ नहीं बदली जा सकती। एथलीट हटाकर फिर से पंजीकरण करें।",
      ),
    );
    return false;
  }
  const next = applyAthleteEdit(
    a,
    {
      name: R.name.trim(),
      age: parseInt(R.age, 10),
      gender: R.g === "Female" ? "F" : R.g === "Male" ? "M" : "O",
      school: R.school.trim(),
      idType: id,
      externalId: ext,
      date: R.date || a.date,
    },
    Date.now(),
    state.assessor,
  );
  if (!next) return true;
  const before = { ...a };
  Object.assign(a, next);
  if (persist()) return true;
  for (const k of Object.keys(a)) if (!(k in before)) delete a[k];
  Object.assign(a, before);
  // no name or details in the log
  logEvent("error", "ATHLETE_EDIT_NOT_SAVED", { message: "the state could not be saved" });
  toast(
    t(
      "The change could not be saved on this phone (storage is full). Nothing was changed; free some space and press Save again.",
      "बदलाव इस फ़ोन पर सहेजा नहीं जा सका (स्टोरेज भरा है)। कुछ नहीं बदला; जगह खाली करें और फिर सहेजें दबाएँ।",
    ),
  );
  return false;
}
