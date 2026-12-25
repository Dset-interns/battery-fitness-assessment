// The camera tests that use the shared page and the shared set-up screen as they are: what each one gives to them. Height and the vertical jump have their own.

import { SPRINT_PAGE } from "./sprint/sprintPage.js";
import { SPRINT_SETUP } from "./sprint/sprintSetup.js";
import { SHUTTLE_PAGE } from "./shuttle/shuttlePage.js";
import { SHUTTLE_SETUP } from "./shuttle/shuttleSetup.js";
import { RUN800_PAGE } from "./run800/runPage.js";
import { RUN800_SETUP } from "./run800/runSetup.js";
import { SITUPS_PAGE } from "./situps/situpsPage.js";

/** setup is null for a test with nothing to mark in the picture: it has its own set-up words. @type {Readonly<Record<string, {page: import("./shared/attemptsPage.js").PageOf, setup: import("./shared/rowsSetup.js").RowsOf|null}>>} */
export const CAMERA_TESTS = Object.freeze({
  sprint_30m: { page: SPRINT_PAGE, setup: SPRINT_SETUP },
  shuttle_run: { page: SHUTTLE_PAGE, setup: SHUTTLE_SETUP },
  endurance_run: { page: RUN800_PAGE, setup: RUN800_SETUP },
  sit_ups: { page: SITUPS_PAGE, setup: null },
});
