# PRIVACY-001: consent wording, location item and About screen

**Date:** 2026-12-01. **Build:** 0.2.0 (built 2026-11-30). **Method:** `npm run evidence:privacy` (headless Chrome, 412×860 viewport, every remote request blocked, no camera and no footage).

## What was checked

For English and Hindi:

| Check | Result |
|---|---|
| The consent screen lists 5 items: assess, video, data, parental height (optional), location (optional) | pass |
| The video and data items say the video stays on the phone unless the assessor uploads it to SAI/NeGD servers, and is never sent to a commercial cloud | pass |
| The location item gives purpose, retention and that it is optional, and says the test goes on if it is not ticked | pass |
| The About screen shows version 0.2.0, build date, team, build ID, both pose models with size and SHA-256 prefix, the data statement and recent problems | pass |
| The home screen has one About button with the version, build date and team | pass |
| Page errors and console errors | none |
| Requests to anything but the app's own files | none |

Exit code 0 means every check passed; the full output is printed by the script.

## Related automated tests

- `tests/screens/pages/about.test.js` (the About model).
- `tests/project/offlineStatic.test.js`, block "privacy statements match behaviour" (no wording promises more than the code does; consent version 2).
- `backend/tests/test_api.py::test_location_consent_is_optional_and_stored_as_given`.

## Not covered here

The wording itself needs sign-off by the team's data-protection lead before submission (human task). Hindi text was written by us and needs a native-speaker review.
