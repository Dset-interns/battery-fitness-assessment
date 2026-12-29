// @ts-nocheck
// The buttons at a result: attempts, retakes, typed values, videos.
import { downloadMedia } from "../../storage/videoStore.js";
import { TESTS, TKEY, canManual, dT } from "../../tests/batteryTests.js";
import { saveManual } from "../../ui/screens/manualEntry.js";
import { applyRetake } from "../../ui/screens/testAttempts.js";
import { nav, openManual } from "../navigation.js";
import { render } from "../render.js";
import { state } from "../state.js";
import { VW } from "../view.js";

export const resultActions = {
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
  dlmedia: el => downloadMedia(el.dataset.k, el.dataset.n),
  manualfromcell: () => {
    if (canManual(dT(TKEY[state.selectedTestKey]))) openManual(state.selectedAthleteId, state.selectedTestKey, "cell");
  },
  savemanual: saveManual,
  retest: el => {
    const te = TESTS.find(x => x.key === el.dataset.t);
    VW.sheet = null;
    if (te.m === "manual") openManual(state.selectedAthleteId, te.key, "report");
    else nav("cell", { aid: state.selectedAthleteId, key: te.key });
  },
};
