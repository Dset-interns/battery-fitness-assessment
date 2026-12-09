// pageSvg: the SVG document the page draws on the canvas to make one A4 page image of the report (foreignObject, so the engine's own fonts draw Hindi).
// Pure string work; the drawing itself is covered by the Playwright test (e2e/tests/report-pdf.spec.mjs).
import { describe, it, expect } from "vitest";
import fc from "fast-check";
import { pageSvg, rasterSize, REPORT_DPI, REPORT_JPEG_QUALITY, A4_CSS_PX, MIN_FIT_SCALE, pageFitScale } from "@src/export/pageSvg.js";

describe("raster size", () => {
  it("is A4 at 150 dpi: 1240 x 1754 pixels", () => {
    expect(REPORT_DPI).toBe(150);
    expect(rasterSize(150)).toEqual({ width: 1240, height: 1754 });
  });
  it("scales with the dpi and keeps the A4 ratio (within a pixel)", () => {
    for (const dpi of [72, 100, 150, 200, 300]) {
      const r = rasterSize(dpi);
      expect(Math.abs(r.height / r.width - 297 / 210) * r.width).toBeLessThan(1.5);
    }
  });
  it("the JPEG quality is 0.85 (owner order of 9 Dec: about 0.85)", () => { expect(REPORT_JPEG_QUALITY).toBe(0.85); });
  it("the layout box is A4 in CSS pixels: 794 x 1123", () => { expect(A4_CSS_PX).toEqual({ width: 794, height: 1123 }); });
});

describe("pageSvg", () => {
  const svg = pageSvg('<section class="page"><p>x</p></section>', ".page{width:210mm}");
  it("is an SVG with the page's layout size and a foreignObject holding XHTML", () => {
    expect(svg.startsWith('<svg xmlns="http://www.w3.org/2000/svg" width="794" height="1123" viewBox="0 0 794 1123">')).toBe(true);
    expect(svg).toContain('<foreignObject x="0" y="0" width="794" height="1123">');
    expect(svg).toContain('<div xmlns="http://www.w3.org/1999/xhtml"');
    expect(svg.endsWith("</svg>")).toBe(true);
  });
  it("carries the CSS in a CDATA section and the markup after it, on a white ground", () => {
    expect(svg).toContain("<style><![CDATA[.page{width:210mm}]]></style>");
    expect(svg.indexOf("<style>")).toBeLessThan(svg.indexOf('<section class="page">'));
    expect(svg).toContain("background:#fff");
  });
  it("a CSS text that holds the end of a CDATA section cannot break out of it", () => {
    const s = pageSvg("<p/>", "a{}/* ]]> */b{}");
    expect(s).not.toContain("]]> */");
    expect(s).toContain("]]]]><![CDATA[>");
  });
  it("makes no request: no external reference in the document it builds", () => {
    expect(svg).not.toMatch(/(?:href|src)=["'](?!data:)/);
  });
});

describe("pageFitScale: a page whose content is taller than A4 is shrunk to fit, never cut off", () => {
  it("is 1 when the content fits (or is exactly the page height)", () => {
    expect(pageFitScale(1000, 1123)).toBe(1); expect(pageFitScale(1123, 1123)).toBe(1);
  });
  it("is the page height over the content height, rounded down to two decimals, when it does not fit", () => {
    expect(pageFitScale(1284, 1123)).toBe(0.87);          // 0.8746...
    expect(pageFitScale(1400, 1123)).toBe(0.8);           // 0.8021...
  });
  it("is null (the PDF is refused, the print screen opens) when it would need to shrink below the smallest legible scale", () => {
    expect(MIN_FIT_SCALE).toBe(0.75);
    expect(pageFitScale(1123 / 0.75 + 5, 1123)).toBeNull();
    expect(pageFitScale(5000, 1123)).toBeNull();
  });
  it("is null for sizes that are not usable", () => {
    for (const [c, p] of [[NaN, 1123], [1000, 0], [0, 1123], [-1, 1123], [1000, NaN]]) expect(pageFitScale(c, p)).toBeNull();
  });
  it("the scaled content always fits: scale x content <= page, and scale is within the allowed range (property)", () => {
    fc.assert(fc.property(fc.integer({ min: 1, max: 3000 }), content => {
      const s = pageFitScale(content, 1123);
      return s === null ? content * MIN_FIT_SCALE > 1123 : s >= MIN_FIT_SCALE && s <= 1 && s * content <= 1123 + 1e-9;
    }), { numRuns: 300 });
  });
});

describe("pageSvg with a scale", () => {
  it("adds nothing at scale 1", () => { expect(pageSvg("<p/>", "a{}")).not.toContain("transform"); expect(pageSvg("<p/>", "a{}", 1)).not.toContain("transform"); });
  it("below 1 it scales the .page from its top left and gives it the room that makes it fill the A4 box again", () => {
    const s = pageSvg("<p/>", "a{}", 0.8);
    expect(s).toContain(".page{transform:scale(0.8);transform-origin:0 0;width:calc(210mm / 0.8);height:calc(297mm / 0.8)}");
    expect(s.indexOf("a{}")).toBeLessThan(s.indexOf("transform:scale"));       // after the page's own rules, so it wins
  });
});
