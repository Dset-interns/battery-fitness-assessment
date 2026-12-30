// The words over the picture of the vertical jump, and the checks on its result (src/tests/vertical-jump/overlay.js).
import { describe, it, expect } from "vitest";
import { overlayText, checksHtml, PHASE_ORDER } from "@src/tests/vertical-jump/overlay.js";

describe("overlayText", () => {
  it("has text in English and Hindi for every phase the guide can be in", () => {
    for (const p of ["scale", "side", "arm", "hold", "jump", "landed", "done"])
      for (const l of /** @type {const} */ (["en", "hi"])) {
        const o = overlayText(p, null, null, l);
        expect(o.title.length, `${p} ${l}`).toBeGreaterThan(2);
        expect(o.sub.length).toBeGreaterThan(2);
      }
    expect(PHASE_ORDER).toEqual(["side", "arm", "hold", "jump", "landed"]);
  });
  it("shows the timer only in the hold, counted 3, 2, 1", () => {
    expect(overlayText("hold", null, 2900, "en").timer).toBe("3");
    expect(overlayText("hold", null, 1234, "en").timer).toBe("2");
    expect(overlayText("hold", null, 0, "en").timer).toBe("1");
    expect(overlayText("arm", null, 900, "en").timer).toBe(null);
  });
  it("gives each step its own number of four, a countdown in the jump step, and the soft hint on its own line", () => {
    expect(overlayText("hold", null, 900, "en").step).toBe("Step 3 of 4");
    expect(overlayText("jump", null, null, "en", 4200).timer).toBe("5");
    expect(overlayText("arm", null, null, "en", null, "side").hint).toMatch(/side-on/);
    expect(overlayText("arm", null, null, "en").hint).toBe("");
    expect(overlayText("side", null, null, "hi").step).toBe("चरण 1 / 4");
  });
  it("puts the missing thing in place of the instruction and marks the screen as needing a fix, and marks the jump as go", () => {
    const o = overlayText("side", "side", null, "en");
    expect(o.sub).toMatch(/side-on/);
    expect(o.tone).toBe("fix");
    expect(overlayText("jump", null, null, "en").tone).toBe("go");
  });
});

describe("checksHtml: what was checked, on the result sheet", () => {
  const rules = [
    { id: "side", en: "Side-on", hi: "बगल में", ok: true, value: "90 %", need: "70 %", hint: "turn", hintHi: "मुड़ें" },
    {
      id: "arm",
      en: "Arm held",
      hi: "हाथ रुका",
      ok: false,
      value: "0 s",
      need: "1 s",
      hint: "Hold still for a second",
      hintHi: "एक सेकंड रुकें",
    },
    { id: "heels", en: "Heels", hi: "एड़ियाँ", ok: null, value: "not seen", need: "4 cm", hint: "h", hintHi: "ह" },
  ];
  it("lists every rule, counts the failed ones, and gives the hint only for a failed rule; it opens by itself when something was not met", () => {
    const h = checksHtml(rules, { codes: ["VJ_NO_JUMP"] }, "en");
    expect(h).toContain("1 not met");
    expect(h).toContain("Hold still for a second");
    expect(h).not.toContain("turn");
    expect(h).toContain("VJ_NO_JUMP");
    expect((h.match(/<li /g) || []).length).toBe(3);
    expect(h).toMatch(/<details[^>]* open>/);
  });
  it("is in Hindi when asked, and escapes what it prints", () => {
    const h = checksHtml(
      [{ ...rules[1], hi: "<b>x</b>", value: "<img>" }],
      { codes: ["<script>"], notes: ["<i>"] },
      "hi",
    );
    expect(h).toContain("1 पूरे नहीं हुए");
    expect(h).not.toContain("<script>");
    expect(h).not.toContain("<img>");
    expect(h).not.toContain("<b>x");
    expect(h).not.toContain("<i>");
  });
  it("says everything was met when nothing failed, and stays folded", () => {
    const h = checksHtml([rules[0]], { codes: [] }, "en");
    expect(h).toContain("all met");
    expect(h).not.toMatch(/<details[^>]* open>/);
  });
  it("says in words why the attempt is not green, and nothing when there is no reason", () => {
    expect(
      checksHtml(
        [],
        {
          codes: ["FRAME_RATE_LOW"],
          notes: ["Reduced accuracy: the frame rate of 6 fps is under the 30 fps this test needs for a green result"],
        },
        "en",
      ),
    ).toMatch(/ks-why[\s\S]*frame rate of 6 fps/);
    expect(checksHtml([], { codes: [] }, "en")).not.toContain("ks-why");
  });
});
