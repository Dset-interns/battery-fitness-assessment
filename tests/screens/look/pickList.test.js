// The app's own drop-down list (src/ui/parts/pickList.js).
import { describe, it, expect } from "vitest";
import { pickListHtml } from "@src/ui/parts/pickList.js";

describe("the app's own drop-down list", () => {
  it("has a row for each choice, marks the chosen one only, and escapes words", () => {
    const h = pickListHtml(
      [
        { value: "5", text: "5 m" },
        { value: "10", text: "<b>10" },
      ],
      "5",
      "Distance",
    );
    expect(h.match(/role="option"/g)).toHaveLength(2);
    expect(h.match(/aria-selected="true"/g)).toHaveLength(1);
    expect(h).toContain('aria-selected="true" data-pk-v="5"');
    expect(h).toContain("&lt;b&gt;10");
  });
});
