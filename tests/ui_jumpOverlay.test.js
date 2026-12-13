import { describe, it, expect } from "vitest";
import { overlayText, reportHtml, PHASE_ORDER } from "@src/ui/jumpOverlay.js";

describe("overlayText", () => {
  it("has text in English and Hindi for every phase the guide can be in", () => {
    for (const p of ["scale", "side", "arm", "hold", "jump", "landed", "done"]) for (const l of /** @type {const} */ (["en", "hi"])) {
      const o = overlayText(p, null, null, l); expect(o.title.length, `${p} ${l}`).toBeGreaterThan(2); expect(o.sub.length).toBeGreaterThan(2);
    }
    expect(PHASE_ORDER).toEqual(["side", "arm", "hold", "jump", "landed"]);
  });
  it("shows the timer only in the hold, in tenths of a second counting down", () => {
    expect(overlayText("hold", null, 1234, "en").timer).toBe("1.3");
    expect(overlayText("hold", null, 0, "en").timer).toBe("0.0");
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
    const o = overlayText("side", "side", null, "en"); expect(o.sub).toMatch(/side-on/); expect(o.tone).toBe("fix");
    expect(overlayText("jump", null, null, "en").tone).toBe("go");
  });
});

describe("reportHtml", () => {
  const rules = [
    { id: "side", en: "Side-on", hi: "बगल में", ok: true, value: "90 %", need: "70 %", hint: "turn", hintHi: "मुड़ें" },
    { id: "arm", en: "Arm held", hi: "हाथ रुका", ok: false, value: "0 s", need: "1 s", hint: "Hold still for a second", hintHi: "एक सेकंड रुकें" },
    { id: "heels", en: "Heels", hi: "एड़ियाँ", ok: null, value: "not seen", need: "4 cm", hint: "h", hintHi: "ह" },
  ];
  it("lists every rule, counts the failed ones, and gives the hint only for a failed rule", () => {
    const h = reportHtml(rules, { headline: "No jump counted", codes: ["VJ_NO_JUMP"] }, "en");
    expect(h).toContain("1 rule not met"); expect(h).toContain("Hold still for a second"); expect(h).not.toContain("turn");
    expect(h).toContain("VJ_NO_JUMP"); expect((h.match(/<li /g) || []).length).toBe(3);
  });
  it("is in Hindi when asked, and escapes what it prints", () => {
    const h = reportHtml([{ ...rules[1], en: "<b>x</b>", value: "<img>" }], { headline: "<script>", codes: [] }, "hi");
    expect(h).toContain("1 नियम पूरे नहीं हुए"); expect(h).not.toContain("<script>"); expect(h).not.toContain("<img>");
  });
  it("says everything passed when nothing failed", () => {
    expect(reportHtml([rules[0]], { headline: "OK", codes: [] }, "en")).toContain("All checks passed");
  });
  it("the report says in words why a result is not green, and says nothing when there is no reason", () => {
    const html = reportHtml([], { headline: "31.5 cm · AMBER", codes: ["FRAME_RATE_LOW"], notes: ["Reduced accuracy: the frame rate of 6 fps is under the 30 fps this test needs for a green result"] }, "en");
    expect(html).toMatch(/Why it is not green[\s\S]*frame rate of 6 fps/);
    expect(reportHtml([], { headline: "x", codes: [] }, "en")).not.toMatch(/Why it is not green/);
  });
});
