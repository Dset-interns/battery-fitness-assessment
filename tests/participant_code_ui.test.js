// The participant code (P + six digits, as written in the results and reference CSV files) is shown on the athlete rows of the set-up screen,
// on the session screen's athlete list and on the consent screen's athlete card, so the field team can write it in the daily log (owner decision 9 Dec).
// UI only. The page is read as text; the code itself is the tested function of src/export/pilotCsv.js.
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { participantCode } from "@src/export/pilotCsv.js";

const page = fs.readFileSync(path.resolve(import.meta.dirname, "../ios/iphone-pwa/index.html"), "utf8");

describe("the code shown is the code the CSV files carry", () => {
  it("is the same function, imported by the page", () => {
    expect(page).toMatch(/import \{[^}]*participantCode[^}]*\} from "\.\/src\/export\/pilotCsv\.js"/);
    expect(participantCode(1_800_000_482_913)).toBe("P482913");
  });
  it("shows it on the set-up rows, the session athlete list and the consent card, through one helper", () => {
    expect(page).toMatch(/line: `\$\{participantCode\(a\.id\)\} · /);      // src/ui/athletesPage.js shows it
    expect(page).toMatch(/title: a\.name, sub: participantCode\(a\.id\)/);      // src/ui/sessionPage.js shows it
    expect(page.match(/barH\(t\("Consent", "सहमति"\), `\$\{esc\(a\.name\)\} · \$\{participantCode\(a\.id\)\}`\)/g)).toHaveLength(2);      // both consent screens
  });
  it("shows nothing but the code and the athlete's own fields (no new personal data on screen)", () => {
    expect(page).not.toMatch(/participantCode\(a\.id\)[^`]{0,80}externalId/);
  });
});
