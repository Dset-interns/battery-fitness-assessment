// @ts-nocheck
// The buttons of the reports and the files that are saved.
import { toCsv } from "../../report/csv.js";
import { exportPdf } from "../../report/exportPdf.js";
import { REFERENCE_COLUMNS, RESULT_COLUMNS, referenceRows, resultRows } from "../../report/pilotCsv.js";
import { csvInput, saveTextFile } from "../../report/saveFile.js";
import { t } from "../../shared/i18n.js";
import { TESTS } from "../../tests/batteryTests.js";
import { nav } from "../navigation.js";
import { render, toast } from "../render.js";
import { sessDate } from "../roster.js";
import { state } from "../state.js";
import { ATH, VW, curA } from "../view.js";

export const reportActions = {
  viewreport: () => {
    if (state.route === "session" && ATH.length === 1) nav("report", { aid: ATH[0].id });
    else nav("reports");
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
};
