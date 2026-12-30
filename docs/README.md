# Documentation

Written from what is built, as of the commit that added it. Where something is not built, not measured or not verified, the
document says so. The test protocol follows the revised handbook (Talent Hunt – KHOJ, October 2026) and the NeGD and SAI rulings.

The papers of the submission are directly in this folder. The rest is in folders:

| Folder | What it holds |
|---|---|
| `requirements/` | What is asked and how far it is met: audit, checklist, matrix, submission plan, questions to the organisers. |
| `development/` | For those who change the code: how to run it, every limit and its reason (`TUNABLES.md`), signing. |
| `field/` | For test days: runbook, sheets to print, pilot, builds given out. |
| `test-evidence/` | Records of checks done by hand. |
| `history/` | Daily notes and reviews of finished work. Old paths in them are left as they were. |

| Document | For |
|---|---|
| [HANDBOOK_AUDIT.md](requirements/HANDBOOK_AUDIT.md) | Every sentence of KHOJ Tests 1 to 10 and the parental-height section, every ruling and every FSR section 13 item against what the code does, read from the code. Start here. |
| [SUBMISSION_PLAN.md](requirements/SUBMISSION_PLAN.md) | Every FSR section 13 item, mandatory ruling and Concept Note rule with owner, date, status and evidence, to the submission on Sun 20 Dec. |
| [HLD.md](HLD.md) | High-level design: components, data flow, the two data zones, offline, security. |
| [LLD.md](LLD.md) | Low-level design: the state and method for each test, thresholds, data model, API. |
| [TECHNICAL.md](TECHNICAL.md) | Toolchain, dependencies and licences, how to run, build, deploy and test. |
| [USER_GUIDE.md](USER_GUIDE.md) | For the assessor: setting up and running each test, the report, and what to do when a test is rejected. |
| [MODEL_CARDS.md](MODEL_CARDS.md) | The pose model and the video-measurement methods: what they do, what they were and were not tested on. |
| [VALIDATION.md](VALIDATION.md) | The plan to measure accuracy on Indian footage with at least 50 subjects. Not yet done. |
| [DATA_PROTECTION.md](DATA_PROTECTION.md) | Data inventory, consent, retention, withdrawal, and the draft consent wording for review. |

Related: [`../backend/README.md`](../backend/README.md) (sync service, `openapi.json`, `schema.sql`; copies here: `API_Spec.yaml`, `DB_Schema.sql`),
[`../app/BUILD.md`](../app/BUILD.md) (Android build and reproduction), [`../ios/README.md`](../ios/README.md) (web app, offline, sync).
