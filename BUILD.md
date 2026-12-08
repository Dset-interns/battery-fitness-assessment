# Building and running

This file is the entry point for building the project. It is extended before submission (the Android app is in `app/BUILD.md`).

## Backend: the lock files

The backend (`backend/`) is Python. The versions we test and ship are pinned:

| File | What it is | Used by |
|---|---|---|
| `backend/requirements.txt` | the readable list of what we depend on, with ranges | humans; start here to see what the backend needs |
| `backend/requirements.lock` | exact versions of those dependencies and everything they pull in (runtime only), from the working `backend/.venv` on Python 3.10.13 | `backend/Dockerfile` |
| `backend/requirements-dev.txt` | the readable list of the test and type-check tools (it includes `requirements.txt`) | humans |
| `backend/requirements-dev.lock` | exact versions of everything in the working `.venv` (runtime plus test tools) | `npm run backend:setup`, therefore `npm run verify` |

```bash
npm run backend:setup          # creates backend/.venv from requirements-dev.lock (Python 3.10 or newer)
npm run verify                 # includes the backend tests, mypy and the contract check
pip install -r backend/requirements.lock      # what the container image installs
```

- `uvloop` is marked non-Windows (`sys_platform != "win32"`), `exceptiongroup` and `tomli` are needed only before Python 3.11, and `colorama` (needed by `click` on Windows) is added by pip on Windows by itself.
- The lock files were made on Python 3.10.13. A fresh Python 3.10.13 environment built from `requirements-dev.lock` gives the same `pip freeze` as the working one and `pip check` is clean (checked 7 Dec 2026). The container image uses Python 3.11 and has **not** been built here (no Docker on this machine).
- To change a version on purpose: edit `requirements.txt` if the range changes, install into a fresh `backend/.venv`, run `npm run verify`, then regenerate both lock files from that environment (`pip freeze` for the dev lock; the runtime closure for the other) and commit them with the reason.
