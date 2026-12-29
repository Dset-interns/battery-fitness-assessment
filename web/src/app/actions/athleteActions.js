// @ts-nocheck
// The buttons that register, change and remove athletes.
import { todayISO } from "../../shared/dates.js";
import { t } from "../../shared/i18n.js";
import { editAthleteSave, regOK, registerAthlete } from "../../ui/screens/register.js";
import { nav } from "../navigation.js";
import { removeAthlete } from "../removeAthlete.js";
import { render, toast } from "../render.js";
import { state } from "../state.js";
import { VW, emptyForm } from "../view.js";

export const athleteActions = {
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
      VW.reg = emptyForm();
      toast(t("Changes saved.", "बदलाव सहेजे गए।"));
      return nav(VW.athFrom === "athletes" ? "athletes" : "setup");
    }
    const athlete = registerAthlete(R);
    // not saved: the athlete is not registered, the form keeps what was typed and the assessor was told
    if (!athlete) return;
    VW.reg = emptyForm();
    VW.consentReturn = VW.athFrom === "athletes" ? "athletes" : "setup";
    VW.consent = null;
    nav("consent");
  },
  addath: () => {
    VW.athFrom = state.route === "athletes" ? "athletes" : "setup";
    VW.editId = null;
    VW.reg = emptyForm();
    nav("register");
  },
};
