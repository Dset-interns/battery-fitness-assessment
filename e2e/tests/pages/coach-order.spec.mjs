// A coach session with two athletes: what is "Next up" in both orders, also after a reload.
import { test, expect } from "../../helpers/fixtures.mjs";
import { openApp, registerAthlete, signConsent, startCoachSession, enterTyped, readState } from "../../helpers/app.mjs";

/** @typedef {import("../../helpers/app.mjs").Order} Order */

// Two athletes in one coach session (an adult who signs as self, a minor whose parent signs). The two orders differ
// in what is "Next up"
// once the first athlete's Height is saved: by athlete, that athlete's next test; by test, the next athlete at the
// same station.
for (const order of /** @type {Order[]} */ (["ATHLETE_WISE", "TEST_WISE"])) {
  test(`coach session with two athletes, ${order}: the next-up follows the order, also after a reload`, async ({
    page,
  }) => {
    await openApp(page);
    await registerAthlete(page, { name: "Asha Verma", age: 21, gender: "Female" }, "home");
    await signConsent(page);
    await registerAthlete(page, { name: "Kabir Rao", age: 14, gender: "Male" }, "setup");
    await signConsent(page, { minor: true, signer: "Meena Rao" });

    let s = await readState(page);
    const first = s.athletes.find((/** @type {any} */ a) => a.name === "Asha Verma");
    const second = s.athletes.find((/** @type {any} */ a) => a.name === "Kabir Rao");
    expect(second.consent).toMatchObject({ signer: "Meena Rao", rel: "parent", minor: true });
    await expect(page.locator('.k-lines [role="checkbox"][aria-checked="true"]')).toHaveCount(2); // both are on the roster

    await startCoachSession(page, order);
    s = await readState(page);
    expect(s.session.athleteIds).toEqual([first.id, second.id]);

    const next = page.locator('.sn-new [data-act="open"]');
    await expect(next).toHaveAttribute("data-a", String(first.id));
    await expect(next).toHaveAttribute("data-t", "height");

    // the "Next up" button opens the first athlete's Height in both orders
    await enterTyped(page, "height", "162", { athleteId: first.id, via: "next" });
    const expected = order === "ATHLETE_WISE" ? { a: first.id, t: "weight" } : { a: second.id, t: "height" };
    await expect(next).toHaveAttribute("data-a", String(expected.a));
    await expect(next).toHaveAttribute("data-t", expected.t);

    await page.reload();
    await expect(page.locator('[role="progressbar"]')).toBeVisible();
    s = await readState(page);
    expect(s.sequencing).toBe(order);
    await expect(next).toHaveAttribute("data-a", String(expected.a));
    await expect(next).toHaveAttribute("data-t", expected.t);
    // the order buttons of the setup screen are not on the session screen; the list tab follows the order
    await expect(page.locator(`.seg [data-act="list"][aria-pressed="true"]`)).toHaveAttribute(
      "data-v",
      order === "ATHLETE_WISE" ? "athletes" : "stations",
    );
  });
}
