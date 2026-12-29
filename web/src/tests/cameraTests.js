// The camera tests that use the shared page and the shared set-up screen as they are: what each one gives to them.
// Height and the vertical jump have their own.
import { THROW_PAGE } from "./ball-throw/page.js";
import { BJUMP_PAGE } from "./broad-jump/page.js";
import { RUN800_PAGE } from "./run-800m/page.js";
import { RUN800_SETUP } from "./run-800m/setup.js";
import { SHUTTLE_PAGE } from "./shuttle/page.js";
import { SHUTTLE_SETUP } from "./shuttle/setup.js";
import { REACH_PAGE } from "./sit-reach/page.js";
import { SITUPS_PAGE } from "./sit-ups/page.js";
import { SPRINT_PAGE } from "./sprint-30m/page.js";
import { SPRINT_SETUP } from "./sprint-30m/setup.js";

/**
 * setup is null for a test with a set-up screen of its own (sit-ups, ball throw, broad jump, sit and reach).
 * @type {Readonly<Record<string, {page: import("./shared/attemptsPage.js").PageOf, setup:
 *   import("./shared/rowsSetup.js").RowsOf|null}>>}
 */
export const CAMERA_TESTS = Object.freeze({
  sprint_30m: { page: SPRINT_PAGE, setup: SPRINT_SETUP },
  shuttle_run: { page: SHUTTLE_PAGE, setup: SHUTTLE_SETUP },
  endurance_run: { page: RUN800_PAGE, setup: RUN800_SETUP },
  sit_ups: { page: SITUPS_PAGE, setup: null },
  medicine_ball_throw: { page: THROW_PAGE, setup: null },
  broad_jump: { page: BJUMP_PAGE, setup: null },
  sit_and_reach: { page: REACH_PAGE, setup: null },
});
