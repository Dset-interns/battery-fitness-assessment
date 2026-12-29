// @ts-nocheck
// What every button of the pages does, by its data-act name. The actions are in the folder actions/, by subject.
import { athleteActions } from "./actions/athleteActions.js";
import { consentActions } from "./actions/consentActions.js";
import { pageActions } from "./actions/pageActions.js";
import { reportActions } from "./actions/reportActions.js";
import { resultActions } from "./actions/resultActions.js";
import { sessionActions } from "./actions/sessionActions.js";
import { syncActions } from "./actions/syncActions.js";

export const ACT = {
  ...pageActions,
  ...athleteActions,
  ...consentActions,
  ...sessionActions,
  ...resultActions,
  ...reportActions,
  ...syncActions,
};
