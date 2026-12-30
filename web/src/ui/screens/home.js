// @ts-nocheck
// The home page: collects what homePage.js shows, and gives it its living background.
import { pendingList } from "../../app/roster.js";
import { state } from "../../app/state.js";
import { ATH, VW } from "../../app/view.js";
import { logOnce } from "../../shared/log.js";
import { TESTS } from "../../tests/batteryTests.js";
import { createHomeLight } from "../motion/homeLight.js";
import { bandOf } from "../parts/values.js";
import { homeHtml } from "./homePage.js";

/** Whose turn it is and how far they are; done means the same as on the session page. */
function turn() {
  if (!state.session || !ATH.length) return null;
  const next = pendingList()[0];
  const a = next ? next.a : ATH[0];
  const own = TESTS.filter(te => te.m !== "planned");
  const done = own.filter(te => bandOf(a, te.id) !== "P").length;
  return { done, total: own.length, name: next || ATH.length === 1 ? a.name : "", more: ATH.length };
}

export function homeScreen() {
  // src/ui/screens/homePage.js
  return homeHtml({
    lang: state.lang,
    dark: document.documentElement.dataset.theme === "dark",
    session: turn(),
    choosing: VW.modal === "new",
    offlineReady: !!VW.offlineReady,
  });
}

let light = null;

/** After a page has been drawn: only the home page has the living light behind it. */
export function bindLight() {
  const host = document.querySelector("#app .hm-bg");
  if (!host) return;
  light ||= createHomeLight(document, "home-light.png", message => logOnce("info", "HOME_LIGHT_PLAIN", { message }));
  light(host);
}
