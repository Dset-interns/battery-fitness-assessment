# LEGS-001: the four shuttle legs on the report card and in the PDF

**Date:** 2026-12-02 (work done in the 1 Dec session). **Method:** `npm run evidence:legs` (and `-- --hi`): headless Chrome, no camera. A shuttle result with four known legs (2.70, 2.71, 2.69, 2.73 s, total 10.83 s) and a 30 m result are stored in the page's state; the report screen is read, then the PDF's page (re-run 9 Dec 2026 after the PDF became a saved file: the report markup is read as the "Download PDF" button hands it to the page-image maker; the browser's print call is replaced, to show it is not used).

| Check | English | Hindi |
|---|---|---|
| Report card shows the box title, "Leg 1" to "Leg 4" with each time, the direction of each leg and the total | pass | pass |
| The PDF page shows the same | pass | pass |
| Only one such box appears (the 30 m result beside it has none) | pass | pass |
| The print screen is not used when the PDF is made (9 Dec: it used to be the way the PDF was made) | pass | pass |
| Page errors | none | none |

Also tested without a browser (`tests/screens/report/legs.test.js`): the leg formatting, the total, the CSV cell `legs_s` in the pilot results file, and the page wiring.

The PDF file itself, its page count, size, time and that the page image is not blank, with the legs box in the markup for each age: `e2e/tests/pages/report-pdf.spec.mjs` (9 Dec 2026). Not checked: the Hindi wording by a native speaker, and the file on a phone.
