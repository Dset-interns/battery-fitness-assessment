# Tools

Helper programs. Most are started with an `npm run` command from `package.json`.

| Folder | What it does |
|---|---|
| `android/` | Checks a connected Android phone: quick test of the installed app, device probe. |
| `backend/` | Finds or sets up the server's Python and runs it. |
| `dev/` | Shows the app in a browser on this computer; the quick check (`npm run check`) and the full check (`npm run verify`). |
| `evidence/` | Runs the app and checks one promise at a time (offline, privacy, CSV and so on). |
| `fixtures/` | Makes the drawn camera pictures for the browser tests. No person is in them. |
| `generate/` | Writes files that are made from others: file map, version, model list, signing example, the moving athlete and the phone stand of the vertical jump page. |
| `iphone/` | Opens the app on an iPhone over Wi-Fi, and makes the certificate for it. |
| `release/` | Checks before a release: no secrets, no test code in the app. |
| `requirements/` | Checks the requirement rows and writes the matrix. |
| `validation/` | Compares app results with hand-measured ones; simulated athletes in `virtual/`. |
