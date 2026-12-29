// @ts-nocheck
// The buttons that are on every page: back, language, colours, sheets, sign-in.
import { t } from "../../shared/i18n.js";
import { soften } from "../../ui/motion/leave.js";
import { goBack, nav, overlay } from "../navigation.js";
import { render, toast } from "../render.js";
import { state } from "../state.js";
import { VW, emptyForm } from "../view.js";

export const pageActions = {
  back: () => {
    goBack();
  },
  dark: () => {
    state.theme = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
    soften(document, render);
  },
  go: el => {
    if (el.dataset.s === "register" && VW.editId != null) {
      VW.editId = null;
      VW.reg = emptyForm();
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
  sheet: el => overlay("sheet", el.dataset.t),
  modal: el => overlay("modal", el.dataset.v),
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
};
