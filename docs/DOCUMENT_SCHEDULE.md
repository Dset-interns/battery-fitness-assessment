# Schedule of the mandatory documents

Dated so that they do not all land on 17 to 19 Dec. Fixed dates (the owner's): measurement freeze **Fri 11 Dec**, field validation **12 to 15 Dec**, code freeze **Wed 16 Dec**, package due **Sun 20 Dec 2026**. This file governs the dates of the documents; `SUBMISSION_PLAN.md` takes them from here and lists the few moves it proposes. "Draft" means complete enough to review; "Final" means reviewed and frozen except for corrections. Each document is filled as the block it describes finishes. Owner: **H** = Hemanth (writes it), **T** = the team (human task), **M** = Maushmi. Dates are my proposal for the owner to move.

| Document (FSR section 12 artifact) | Start | Draft | Final | Owner | Depends on | Status |
|---|---|---|---|---|---|---|
| **Known_Issues.md** (KI-001 style entries, source of the honest limits) | 2 Dec | 9 Dec | 16 Dec | H | every block: an entry is added the day a limit is found | started: KI-001 to KI-003 |
| **DEPENDENCIES.md** (every library and model, version, licence) | 3 Dec | 4 Dec | 10 Dec | H | none (npm tools do not ship; MediaPipe, models, Android libraries, Python libraries) | open |
| **HLD** (8 to 15 pages) | 2 Dec skeleton | 9 Dec | 15 Dec | H | block C and D designs; filled as each finishes | filled 2 Dec (10 sections, built and planned marked); review pending |
| **LLD** (10 to 20 pages: ER, API, model integration, video pipeline, sync queue, report generation, state machines, error cases, threat model) | 2 Dec skeleton | 12 Dec | 16 Dec (code freeze) | H | state machines now (code exists); video pipeline after block C1; sync queue after C6; ER and API after block D | rewritten 2 Dec (sections A to J, ER diagram checked against the models); review pending |
| **Model cards** (docs/MODEL_CARDS.md, models/ folder) | exists | 8 Dec (pilot results added) | 12 Dec | H | pilot 5 Dec and device runs | exists, to update |
| **API_Spec.yaml** (OpenAPI as YAML, with securitySchemes) | 7 Dec | 10 Dec | 14 Dec | H | block D endpoints | open |
| **DB_Schema.sql** (with Alembic migrations) | 7 Dec | 10 Dec | 14 Dec | H | block D | open |
| **Compliance folder**: data inventory | exists (DATA_PROTECTION.md) | 8 Dec | 12 Dec | H | consent version 2 (done) | exists, to update |
| Compliance: anonymised consent forms | 5 Dec (pilot) | 9 Dec | 12 Dec | T | pilot consent forms, data-protection sign-off of the wording | open |
| Compliance: **data-protection declaration signed by every team member** | 8 Dec | 12 Dec | 15 Dec | T | declaration text from H on 8 Dec | open |
| **Validation report** (ground truth, 50 Indian subjects, device matrix, four conditions, per-test mean error, SD, min, max, n, three failure cases, dataset disclosure, honest assessment) | 3 Dec skeleton | 12 Dec | 17 Dec | H with T | pilot 5 Dec; device runs 12 to 15 Dec (field validation, the owner's date) (measurement freeze 11 Dec); the report is written from the data the day it exists | open; sections and tables now |
| **User guide, English** (a diagram per test) | 4 Dec | 8 Dec | 12 Dec | H | none | open |
| **User guide, Hindi** | 8 Dec | 10 Dec | 14 Dec | H then native speaker | the English guide; native-speaker review 12 to 14 Dec | open |
| **BUILD.md** that reproduces the APK (ruling C57) and **install README** with permissions | 8 Dec | 12 Dec | 16 Dec | H with M | release keystore from the team; deterministic build (done) | open |
| **Test accounts** (coach, athlete) | 12 Dec | 14 Dec | 16 Dec | H | block D accounts | open |
| **Release APK** DSeT_BatteryTest_vX.Y.apk, signed with the approved key | n/a | 16 Dec build | 17 Dec rebuilt and byte-compared | M with T | code freeze 16 Dec; keystore | open |
| **Demo script** (8 to 12 min, real Android phone, 1080p, airplane-mode section, sync section) | 10 Dec | 12 Dec | 15 Dec | H | sync working by 16 Dec (block C6) | open |
| **Demo video** | n/a | 16 Dec rehearsal | 17 Dec recorded | T | code freeze; release APK | open |
| **Presentation** (12 to 20 slides, stated order) | 9 Dec outline | 13 Dec | 18 Dec | H | validation numbers | open |
| **README** of the package; **DSeT_Submission.zip** assembled and checked against the section 13 checklist | 14 Dec | 18 Dec | 19 Dec | H | everything above | open |
| **iOS build** (iPhone last) | after a Mac with Xcode exists | | | T | a Mac and an Apple account | Deferred |

Weekly check: the daily report lists any row whose draft date has passed.
