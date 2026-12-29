// @ts-nocheck
// The athletes page: collects what athletesPage.js shows.
import { pickedMap } from "../../app/roster.js";
import { state } from "../../app/state.js";
import { VW } from "../../app/view.js";
import { participantCode } from "../../report/pilotCsv.js";
import { t } from "../../shared/i18n.js";
import { barH } from "../parts/html.js";
import { ICON } from "../parts/kit.js";
import { athletesHtml } from "./athletesPage.js";

export function athletesScreen() {
  // one page, src/ui/screens/athletesPage.js: "One person" and "Group" open it too
  const P = pickedMap();
  return `<div class="scr pg sn">${barH(t("Athletes", "एथलीट"), "", `<button class="sn-b" data-act="addath">${ICON.plus}${t("Add", "जोड़ें")}</button>`)}${athletesHtml(
    {
      lang: state.lang,
      one: VW.mode === "indiv",
      byTest: state.sequencing === "TEST_WISE",
      trash: ICON.trash,
      athletes: state.athletes.map(a => ({
        id: a.id,
        name: a.name,
        consent: !!a.consent,
        picked: !!P[a.id],
        line: participantCode(a.id),
      })),
    },
  )}</div>`;
}
