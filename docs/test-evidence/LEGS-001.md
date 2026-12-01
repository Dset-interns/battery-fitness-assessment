# LEGS-001: the four shuttle legs on the report card and in the PDF

**Date:** 2026-12-02 (work done in the 1 Dec session). **Method:** `npm run evidence:legs` (and `-- --hi`): headless Chrome, no camera. A shuttle result with four known legs (2.70, 2.71, 2.69, 2.73 s, total 10.83 s) and a 30 m result are stored in the page's state; the report screen is read, then the PDF's page (the print area, filled by the same code as the "Download PDF" button; the browser's print call is replaced so no dialog opens).

| Check | English | Hindi |
|---|---|---|
| Report card shows the box title, "Leg 1" to "Leg 4" with each time, the direction of each leg and the total | pass | pass |
| The PDF page shows the same | pass | pass |
| Only one such box appears (the 30 m result beside it has none) | pass | pass |
| The print call was made | pass | pass |
| Page errors | none | none |

Also tested without a browser (`tests/legs.test.js`): the leg formatting, the total, the CSV cell `legs_s` in the pilot results file, and the page wiring.

Not checked: the printed PDF file itself (it is made by the phone's print service), and the Hindi wording by a native speaker.
