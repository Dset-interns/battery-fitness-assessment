// @ts-nocheck
// Which function draws which page.
import { aboutScreen } from "../ui/screens/about.js";
import { athletesScreen } from "../ui/screens/athletes.js";
import { consentScreen } from "../ui/screens/consent.js";
import { homeScreen } from "../ui/screens/home.js";
import { loginScreen } from "../ui/screens/login.js";
import { manualScreen } from "../ui/screens/manualEntry.js";
import { registerScreen } from "../ui/screens/register.js";
import { reportScreen } from "../ui/screens/report.js";
import { reportsScreen } from "../ui/screens/reports.js";
import { rosterScreen } from "../ui/screens/roster.js";
import { savedScreen } from "../ui/screens/saved.js";
import { sessionScreen } from "../ui/screens/session.js";
import { settingsScreen } from "../ui/screens/settings.js";
import { cellScreen } from "../ui/screens/testAttempts.js";

// ---- Screens ---------------------------------------------------------------
export const SCR = {
  home: homeScreen,
  settings: settingsScreen,
  login: loginScreen,
  register: registerScreen,
  setup: athletesScreen,
  athletes: athletesScreen,
  session: sessionScreen,
  cell: cellScreen,
  manual: manualScreen,
  saved: savedScreen,
  reports: reportsScreen,
  report: reportScreen,
  about: aboutScreen,
  roster: rosterScreen,
  consent: consentScreen,
};
