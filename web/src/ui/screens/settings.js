// @ts-nocheck
// The settings page: collects what settingsPage.js shows.
import { BUILD_INFO } from "../../app/buildInfo.js";
import { state } from "../../app/state.js";
import { VW } from "../../app/view.js";
import { t } from "../../shared/i18n.js";
import { TESTS, tN } from "../../tests/batteryTests.js";
import { barH } from "../parts/html.js";
import { settingsHtml } from "./settingsPage.js";

export function settingsScreen() {
  return `<div class="scr pg sn lit">${barH(t("Settings", "सेटिंग"))}${settingsHtml({
    // src/ui/screens/settingsPage.js
    lang: state.lang,
    themeLabel: { auto: t("Auto", "ऑटो"), light: t("Light", "लाइट"), dark: t("Dark", "डार्क") }[state.theme],
    assessor: state.assessor.trim(),
    offlineReady: !!VW.offlineReady,
    version: BUILD_INFO.version,
    tests: TESTS.map(te => ({
      no: te.n,
      name: tN(te),
      how: te.m === "ai" ? "camera" : te.m === "manual" ? "hand" : "planned",
    })),
  })}</div>`;
}
