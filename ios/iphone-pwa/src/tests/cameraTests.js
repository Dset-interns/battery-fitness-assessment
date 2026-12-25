// The camera tests that use the shared page and the shared set-up screen as they are: what each one gives to them. Height and the vertical jump have their own.

import { SPRINT_PAGE } from "./sprint/sprintPage.js";
import { SPRINT_SETUP } from "./sprint/sprintSetup.js";
import { SHUTTLE_PAGE } from "./shuttle/shuttlePage.js";
import { SHUTTLE_SETUP } from "./shuttle/shuttleSetup.js";

/** @type {Readonly<Record<string, {page: import("./shared/attemptsPage.js").PageOf, setup: import("./shared/rowsSetup.js").RowsOf}>>} */
export const CAMERA_TESTS = Object.freeze({
  sprint_30m: { page: SPRINT_PAGE, setup: SPRINT_SETUP },
  shuttle_run: { page: SHUTTLE_PAGE, setup: SHUTTLE_SETUP },
});
