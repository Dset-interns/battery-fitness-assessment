# Job report-card: the report card as a PDF file on the device (ruling C44, owner order of 9 Dec 2026)

Branch `job/report-card` from `dev-hemanth` 937fe13. Developer hand-over. The senior review has not been started.

## Task, requirement IDs, acceptance tests

Save the report card (Hindi and English) as a real PDF file on the device, with the shuttle legs and the BMI scale for all ages, in a pure-JS PDF (no library, no native change). Rows: **R-C44** (now Done), **CN-6.1.RC-1** (10 s, Partly), **CN-6.1.RC-2** (PDF offline, Partly), **CN-6.1.RC-3** (Hindi and English, evidence updated), **CN-5.8-SPLITS** (legs, evidence and a test added). Acceptance tests as ordered: `tests/export/pdf.test.js`, `tests/core/bmiScale.test.js`, `tests/pages/report_card_page.test.js` (markup for ages 5, 17, 18, 25), `e2e/tests/report-pdf.spec.mjs` (timing, not blank).

## What changed

| File | What |
|---|---|
| `ios/iphone-pwa/src/export/pdf.js` (new) | `buildPdf(pages, {title})` pure: PDF 1.4, A4 595.28 x 841.89 pt, one `/DCTDecode` JPEG per page, exact `/Length`, xref with 20-byte entries, Info = `/Title` only (ASCII literal, or UTF-16BE hex for Hindi). `jpegInfo` reads size, precision and components from the SOF marker. `PdfError` with codes `PDF_NO_PAGES`, `PDF_JPEG_INVALID`, `PDF_TITLE_INVALID`. Deterministic (no clock, no random id). |
| `src/export/pageSvg.js` (new) | `pageSvg(xhtml, css, scale)`: the SVG `foreignObject` document for one page; `rasterSize(150)` = 1240 x 1754; `REPORT_DPI` 150, `REPORT_JPEG_QUALITY` 0.85 (owner order); `pageFitScale`, `MIN_FIT_SCALE` 0.75 (see "Found on the way"). |
| `src/core/bmiScale.js` (new) | `bmiBand`, `bmiScale(v, age)`: universal bands 18.5 / 25 / 30 (edge belongs to the band above), marker fraction, `indicative: true`, `ageSpecificApplied: false`, `ageReferenceNotApplied` (true under 18 or age unknown). |
| `ios/iphone-pwa/index.html` | `bmiH` now draws the scale for every age with "indicative" and, under 18, the bilingual note (replaces "adult bands from 18 only"). New `dataUrlOf`, `xhtmlOf`, `fitScaleOf`, `rasterPage`, `saveBinaryFile`, `exportPdf` (before `shareModal`); the `print` action calls `exportPdf`; share dialog text changed (where the file goes, print screen only on failure). Imports added. |
| `ios/iphone-pwa/sw.js` | the three modules in `MODULES`, `CACHE` bfa-shell-v25 to v26. |
| `e2e/helpers/fixtures.mjs`, `app.mjs`, `tests/pose-situps.spec.mjs` | The two existing tests that read the print area now read the markup handed to the PDF maker (`window.__markup`, kept by the fixture) and wait for the download; `downloadPdfText` also checks the file name and that the print screen was not used. |
| `tools/evidence/report_legs_check.mjs`, `docs/test-evidence/LEGS-001.md` | the manual legs check reads the markup the same way (re-run, passes in en and hi). |
| Docs | `docs/matrix/requirements.json` (+ rendered matrix), `Known_Issues.md` KI-020 to KI-023, `USER_GUIDE.md` step 7, `TUNABLES.md` (new section), `LLD.md` section G. |

How it works: `exportPdf(k)` builds the page markup (`pdfAthlete` / `pdfRoster`, the same `recordBody` as the card), turns it into well-formed XHTML with the logos as data URLs, measures whether it fits A4, draws the SVG on a 1240 x 1754 canvas, JPEG 0.85, `buildPdf`, then `NB.saveFile` (Android, Downloads) or a blob download. File name `report_<participantCode>_<date>.pdf` (all athletes: `report_all_<date>.pdf`, roster: `roster_<date>.pdf`); no name anywhere. Failure at any stage: bilingual toast, `logEvent("error", "PDF_REPORT_FAILED", {stage, reason, ms})` (no personal data), then the old print screen. Success: `PDF_REPORT_SAVED {pages, bytes, ms, lang, scales}` (what the field team reads on the phones). No empty catch. Nothing under `src/measure` or `src/protocol` was touched; the tag was not touched.

## Test results

`npm run verify`: **green** (91 test files, 1621 tests, coverage gate, hygiene, matrix 622 rows with 128 Done, backend 160 passed). Full Playwright set on private port 47420: **66 passed** (9.7 min), including the existing sit-up and main-path tests after I changed how they read the PDF content. The new e2e spec is not part of `verify`.

New tests: `tests/export/pdf.test.js` (23: header, A4 box, xref offsets parsed back by an independent parser, one Page object per page, `/Count`, Kids, JPEG stream lengths and bytes unchanged, Info has only the title and no name even if one is passed, Hindi title as UTF-16BE, refusals with reason codes, page count property test 1 to 12, determinism), `tests/export/pageSvg.test.js` (15, incl. `pageFitScale` property test), `tests/core/bmiScale.test.js` (15: boundaries 18.5, 25, 30, ages 5, 17, 18, 25, properties), `tests/pages/report_card_page.test.js` (33: `bmiH` and `shuttleLegsBox` taken from the real page, en and hi, ages 5, 17, 18, 25; the wiring), `e2e/tests/report-pdf.spec.mjs` (10).

Also checked by hand: `pdfinfo` (poppler) reads the file: 1 page, A4, title only, PDF 1.4; `pdftoppm` renders it; I looked at the rendered synthetic pages (English age 18, English age 5, Hindi age 5): Devanagari is drawn, the legs box, rule audit, signature lines and footer are all on the page.

## Timing (laptop only; no phone claim)

Method: `e2e/tests/report-pdf.spec.mjs`, the system Chrome driven by Playwright (headless), on this MacBook (Darwin 23.6), SYNTHETIC athlete (age 16, height 170, weight 66, shuttle with four legs), one athlete per PDF. Per language 3 runs: the first on a fresh page, two more on the same page. n = 3 per language, 6 PDFs. "Tap to download" is the wall time from the tap on Download to Playwright's download event (it includes Playwright's own overhead); "in page" is the app's own `PDF_REPORT_SAVED.ms`. The test fails above 10 000 ms; it printed these on the last run:

| Language | Run | Tap to download (ms) | In page (ms) |
|---|---|---|---|
| English | 1 (fresh page) | 493 | 111 |
| English | 2 | 424 | 42 |
| English | 3 | 423 | 42 |
| Hindi | 1 (fresh page) | 465 | 81 |
| Hindi | 2 | 425 | 44 |
| Hindi | 3 | 433 | 49 |

(An earlier run: 505/429/430 and 447/430/429 tap to download; 115/46/43 and 65/47/46 in page.) Worst case seen 505 ms against the 10 000 ms limit. **These are laptop figures. Nothing is claimed about a phone**: the field team times it on the phones (KI-021): the `PDF_REPORT_SAVED` entry gives `ms`, or use a stopwatch from the tap to "PDF saved".

Not blank (synthetic Hindi and English page images decoded in the browser): not-white pixels (any channel <= 235) 232 349 of 2 174 960 (10.7 %) in English and 233 780 (10.7 %) in Hindi; the stated threshold is 2 %. The Hindi page differs from the English page in 378 683 pixels (17.4 %); threshold 0.5 %. File size 264 383 bytes (English) and 259 795 (Hindi), one page.

## Found on the way (needs your eye)

**The report page is taller than A4 on this laptop's Chrome**, and was before this job (I rendered commit 937fe13 through the old print path to confirm): content 1284 to 1394 px in a 1123 px box, so the rule-audit box, the re-test box, the signature lines and the footer were cut off (the page hides overflow). It may come from the fallback font (Roboto Flex is not installed here); the phones' fonts may avoid it, which I could not test. Since a PDF with the signature lines missing is a silent failure, the PDF path measures the page in the live DOM and shrinks it (`pageFitScale`, transform scale with a larger box so the text re-flows) so everything is on the page: scale 0.80 to 0.81 (English) and 0.86 to 0.87 (Hindi) here. Below `MIN_FIT_SCALE` 0.75 the PDF is refused and the print screen opens. 0.75 is my judgement (no source; in `docs/TUNABLES.md`, "tune from pilot"). KI-023. The old print path still cuts the page, as before. Decision for you: tighten the `.page` layout so phones need no shrink, once the `scales` are read on the phones.

## Decisions I made that you should know

1. **BMI band for under 18 is now shown** (the owner order says the scale with the score for every age); before, only the number was shown. The note says the age- and sex-specific reference is not applied. R-C44 is now Done (the Concept Note conflict is organiser question c, KI-022).
2. The consent PDF (`consentpdf`) is unchanged and still uses the print path. Cheap to move over if you want it.
3. The roster button and "All athletes" use the same PDF path (one JPEG per page).

## Known limits

- Not run on any phone. The Android bridge (`NB.saveFile`) is the existing one (64 KB chunks to base64, same as `saveTextFile`); the e2e runs the browser branch (blob download). The iPhone WebView may refuse to draw an SVG `foreignObject` to a canvas; then the print screen opens with `PDF_REPORT_FAILED` (stage `draw`).
- Raster PDF: text not selectable (KI-020). About 260 KB a page.
- The SVG image depends on system fonts (Hindi on the phone's Devanagari font).
- `HANDBOOK_AUDIT.md` row C44 and the LLD/HLD wording were not changed except `LLD.md` section G; the audit row still says PARTLY and should be updated by the audit owner.
- The Playwright spec is run by `npm run e2e`, not by `npm run verify`.

## Unsure about

- Whether `MIN_FIT_SCALE` 0.75 is the right floor. A page with retakes and long re-test notes might need less than 0.75 on a phone and would then fall back to the print screen.
- Whether marking R-C44 Done is too generous given question c.
