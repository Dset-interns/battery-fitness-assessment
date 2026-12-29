// @ts-nocheck
// The first page: who is testing, and where.
import { state } from "../../app/state.js";
import { t } from "../../shared/i18n.js";
import { syncCardH } from "../../sync/syncCard.js";
import { barH, esc } from "../parts/html.js";

export function loginScreen() {
  const signed = !!state.assessor.trim();
  return `<div class="scr pg sn">${barH(t("Assessor", "मूल्यांकनकर्ता"))}
<main class="main">
 <div class="field"><label for="f-an">${t("Assessor name", "मूल्यांकनकर्ता का नाम")}</label><input id="f-an" data-f3="assessor" value="${esc(state.assessor)}" autocomplete="name" placeholder="${t("Printed on every report", "हर रिपोर्ट पर छपेगा")}"></div>
 <div class="field"><label for="f-ac">${t("School or centre", "स्कूल या केंद्र")}</label><input id="f-ac" data-f3="centre" value="${esc(state.centre)}"><span class="hint">${t("Optional", "वैकल्पिक")}</span></div>
 ${syncCardH()}
 ${signed ? `<button class="k-btn k-link" data-act="logout" style="color:var(--red)">${t("Sign out", "साइन आउट")}</button>` : ""}
</main>
<div class="k-bar k-fix k-duo"><button class="k-btn k-main" id="btnLogin" data-act="dologin" ${signed ? "" : "disabled"}>${t("Login", "लॉगिन")}</button></div></div>`;
}
