// @ts-nocheck
// The buttons that choose athletes and start a session.
import { assessedToday } from "../../scoring/newSession.js";
import { todayISO } from "../../shared/dates.js";
import { TESTS } from "../../tests/batteryTests.js";
import { beginSession, nav, openTest, overlay } from "../navigation.js";
import { render } from "../render.js";
import { eligibleAthletes, pickNeedsConsent, pickedMap } from "../roster.js";
import { state } from "../state.js";
import { ATH, VW } from "../view.js";

export const sessionActions = {
  mode: el => {
    VW.mode = el.dataset.v;
    if (VW.mode === "indiv") {
      const P = pickedMap();
      const f = state.athletes.find(a => P[a.id]);
      VW.picked = {};
      if (f) VW.picked[f.id] = true;
      state.sequencing = "ATHLETE_WISE";
    }
    render();
  },
  order: el => {
    state.sequencing = el.dataset.v;
    VW.list = state.sequencing === "ATHLETE_WISE" ? "athletes" : "stations";
    render();
  },
  pick: el => {
    const P = pickedMap();
    const id = Number(el.dataset.a);
    if (pickNeedsConsent(state.athletes, id)) {
      VW.consentReturn = "setup";
      VW.consent = null;
      return nav("consent", { aid: id });
    }
    if (VW.mode === "indiv") {
      VW.picked = {};
      VW.picked[id] = true;
    } else P[id] = !P[id];
    render();
  },
  continuesession: () => beginSession(VW.askIds || [], false),
  freshsession: () => beginSession(VW.askIds || [], true),
  startsession: () => {
    const ids = eligibleAthletes(state.athletes, pickedMap()).map(a => a.id);
    if (!ids.length) return;
    if (assessedToday(state, ids, todayISO()).length) {
      VW.askIds = ids;
      return overlay("modal", "again");
    } // results from today: go on with them, or really start again
    beginSession(ids, true);
  },
  list: el => {
    VW.list = el.dataset.v;
    if (state.session?.mode !== "INDIVIDUAL") state.sequencing = VW.list === "athletes" ? "ATHLETE_WISE" : "TEST_WISE";
    render();
  },
  liststations: () => {
    VW.list = "stations";
    render();
  },
  open: el => {
    const a = ATH.find(x => x.id === Number(el.dataset.a));
    const te = TESTS.find(x => x.key === el.dataset.t);
    if (a && te) openTest(a, te);
  },
  startflow: () => {
    if (state.session) return nav("session");
    if (!state.athletes.length) {
      VW.athFrom = "home";
      return nav("register");
    }
    VW.picked = null;
    nav("setup");
  },
  newone: () => {
    VW.mode = "indiv";
    VW.picked = null;
    nav("setup");
  },
  newgroup: () => {
    VW.mode = "coach";
    VW.picked = null;
    nav("setup");
  },
  startone: el => {
    VW.picked = { [Number(el.dataset.a)]: true };
    sessionActions.startsession();
  },
  newsession: () => {
    VW.picked = null;
    nav("setup");
  },
};
