# Sync service and de-identification gateway

Receives results from the assessor's phone **after** the video has been processed on the phone (ruling C29). The video
itself stays on the phone unless it is uploaded for audit (rulings C23, C36, C42). Built with FastAPI and SQLAlchemy;
PostgreSQL in production, SQLite for development.

| File | What it is |
|---|---|
| [`openapi.json`](openapi.json), [`../docs/API_Spec.yaml`](../docs/API_Spec.yaml) | The API contract (OpenAPI 3.1, with the `ApiKeyAuth` security scheme and each operation's scope), generated from the code. Interactive docs at `/docs` when the service runs. |
| [`schema.sql`](schema.sql), [`../docs/DB_Schema.sql`](../docs/DB_Schema.sql) | The PostgreSQL schema, generated from `app/models.py` (the second is a copy). |
| `app/` | The service. `deid.py` is the de-identification gateway. |
| `migrations/`, `alembic.ini` | The Alembic migration that creates the schema in production. |
| `tests/` | Sync, consent rules, result rules, de-identification, auth, media, withdrawal, per-device credentials, resumable uploads, migrations and the generated contract. |
| `mypy.ini` | Strict type checking of `app`, `scripts`, `tests` and `migrations`: `python -m mypy`. |
| `Dockerfile`, `docker-compose.yml`, `.dockerignore` | The service, and the stack of PostgreSQL, a migration step and the service (not yet started: no Docker on the development machine). |
| `LOAD_TEST.md`, `scripts/load_test.py` | The load test procedure for PostgreSQL, with an empty results table. |

Regenerate the contract after changing the code: `python backend/scripts/export_contract.py` (writes `openapi.json`, `docs/API_Spec.yaml`, `schema.sql` and `docs/DB_Schema.sql`; `--check` only reports whether they are out of date, and a test fails when they are).

## Two zones

| Zone | Tables | Contents | Scope |
|---|---|---|---|
| Identified | `devices`, `athletes`, `consents`, `attempts`, `results`, `media`, `sync_log` | Name, school, ID, signed consent with signature, every attempt, the rule audit, the media index | `admin` |
| De-identified | `deid_subjects`, `deid_results` | A pseudonym, age and age band, gender, assessment month, best result and confidence per test | `export` |

The gateway (`app/deid.py`) writes the de-identified zone on every sync. A pseudonym is HMAC-SHA256 under
`BFA_PSEUDONYM_SECRET`; if the athlete has an APAAR, Aadhaar or NSRS number it is derived from that, so one athlete on two
phones is one subject, and their attempts from both phones count toward one result. Name, school, ID number, signer,
assessor, video keys, free-text methods and the exact date are never copied. Parental height is copied only when its
optional consent was given. A test asserts that none of those strings appears in any export.

For a hardened deployment give each zone its own PostgreSQL schema and role: the `export` role may read only
`deid_*`, so a leak of that role cannot reach an identity. Keep the pseudonym secret out of the analytics environment and
never change it once data exists, because that re-keys every pseudonym.

## Endpoints

Authenticate with `X-API-Key`. A key has one scope: `device` (the app), `export`, or `admin` (which can do everything).

| Method and path | Scope | Purpose |
|---|---|---|
| `POST /v1/sync` | device | Athletes, signed consent and attempts. Idempotent. An athlete without complete consent is rejected with a reason and none of their data is stored. Under-18s need a parent or guardian signer. |
| `POST /v1/uploads`, `GET`/`PUT /v1/uploads/{id}`, `POST /v1/uploads/{id}/complete` | device | One video or the scale photo for an athlete, in resumable chunks: the device binding and (for a video) the signed declaration are checked at the start, the SHA-256 and size are recomputed from the received bytes at the end, size limit, retention date. The old whole-file `POST /v1/media` was removed on 9 Dec. |
| `GET /v1/deidentified/subjects` | export | De-identified subjects with results, paged, filterable by age band and gender. |
| `GET /v1/deidentified/results.csv` | export | Every de-identified result as CSV. |
| `GET /v1/stats` | export | Counts. |
| `GET /v1/athletes/{uid}` | admin | Identity, consent history and media of one athlete. |
| `DELETE /v1/athletes/{uid}` | admin | Withdrawal of consent: erases the identified record, consent, attempts, media files and the de-identified subject. |
| `POST /v1/admin/purge-expired` | admin | Deletes videos and photos past their retention date. |
| `GET /healthz`, `GET /v1/config` | none | `/healthz` is a **readiness** check: 200 when the database answers and has its schema, 503 (`alembic upgrade head` not run, or the database down) otherwise; it checks that the `devices` table exists, not the schema version. For **liveness** use `/v1/config`, which does not touch the database. The Dockerfile's `HEALTHCHECK` uses `/healthz` (it marks the container unhealthy, it does not restart it). `/v1/config` also gives the limits the app should respect. |

The best result per test follows the handbook: the highest value for jumps, throws and sit-ups, the lowest time for the
30 m run, shuttle and endurance, and the latest valid reading for height. It is computed on the server from the attempts.

## Run it

Development, with nothing to install except Python:

```bash
pip install -r backend/requirements-dev.lock      # exact versions; requirements.txt is the readable list, see BUILD.md
cd backend
BFA_DEV_OPEN=1 uvicorn app.main:app --reload          # no keys, a development secret: never in production
pytest
```

With PostgreSQL:

```bash
cd backend
cp .env.example .env             # .env is ignored by git; fill every value in it, never in a tracked file
#   BFA_DEVICE_KEY, BFA_EXPORT_KEY, BFA_ADMIN_KEY = openssl rand -hex 24      BFA_PSEUDONYM_SECRET, BFA_DATA_KEY = openssl rand -hex 32      POSTGRES_PASSWORD = openssl rand -hex 16
docker compose up --build        # db -> migrate (alembic upgrade head, exits) -> api; none of the variables has a default
```

**The compose stack has not been started** on the development machine (no Docker there). `tests/test_deploy_files.py` checks the files statically (pinned
image tags, non-root user, health checks, no secret in the image or in a default, the migration step before the service, volumes for the database and the media).
The first start, and the load test on it, are described in [`LOAD_TEST.md`](LOAD_TEST.md).

**The image tags are unconfirmed.** `python:3.11.9-slim-bookworm` and `postgres:16.4-alpine3.20` were written from memory of published tags and could not be pulled here; both are old patch releases and no digest is recorded. On the first machine with Docker run `docker compose config` and a build, move to the current patch release of each, and record the digests (KI-019 in `docs/Known_Issues.md`). `POSTGRES_PASSWORD` goes into the database URL, so it must be URL-safe (`openssl rand -hex 16` is). The API is published on `127.0.0.1:8000` only; put a TLS proxy in front before exposing it.

Keep those values somewhere safe (`BFA_DATA_KEY` above all: without it the stored identity numbers cannot be read). Put the service behind HTTPS (a reverse proxy or load balancer): the phone app
refuses to send to a plain `http://` server from an `https://` page.

### Encryption in transit and at rest

* **In transit (TLS).** Either terminate TLS in front of the service, or give the service its own certificate: `BFA_TLS_CERT` and `BFA_TLS_KEY` (PEM paths, mounted at run time, never in the
  image). `python -m app.serve` (the image's command) then speaks HTTPS. Giving only one of the two, or a path that does not exist, stops the start with a message; it never falls back
  to plain HTTP. `tests/test_serve.py` starts the service with a throw-away certificate and checks a real HTTPS request (and that plain HTTP is refused).
* **At rest.** The identity number (APAAR, Aadhaar-linked or NSRS number) is encrypted with AES-256-GCM before it is stored; `BFA_DATA_KEY` is the key (64 hexadecimal characters, or
  base64 of 32 bytes). Videos and photos are files in `BFA_MEDIA_DIR`: use an encrypted volume for them. With no key the number is stored as plain text and the service warns when it starts.
  A malformed key stops the start. See `app/crypto.py` for the format and `migrations/versions/0002_id_number_width.py` and `0003_id_number_width_300.py` for the wider column.

| Setting | Default | Meaning |
|---|---|---|
| `DATABASE_URL` | `sqlite:///./bfa.db` | `postgresql+psycopg://user:pass@host:5432/bfa` in production |
| `BFA_KEYS` | none | `key:scope,key:scope`. With none set the service refuses requests (503) unless `BFA_DEV_OPEN=1` |
| `BFA_PSEUDONYM_SECRET` | none | Required to sync (503 without it) |
| `BFA_MEDIA_DIR` | `./media` | Where videos and photos are written; use a volume or object storage in production |
| `BFA_MAX_MEDIA_MB` | 300 | Per file |
| `BFA_RETENTION_DAYS` | 0 | Audit retention for media; the real period is SAI's SLA (rulings C14, C36). 0 keeps until purged |
| `BFA_CORS_ORIGINS` | `*` | Restrict to the app's origin in production |
| `BFA_MAX_BATCH_ATHLETES` | 500 | Per sync request |
| `BFA_DATA_KEY` | none | Encrypts the identity number at rest (AES-256-GCM). 64 hexadecimal characters or base64 of 32 bytes |
| `BFA_ALLOW_PLAINTEXT_IDS` | none | Set to `1` to start WITHOUT `BFA_DATA_KEY` (identity numbers stored as plain text). Without the key and without this the service refuses to start. For tests and throw-away demos only |
| `BFA_TLS_CERT`, `BFA_TLS_KEY` | none | Serve HTTPS directly (both or neither) |
| `BFA_HOST`, `BFA_PORT`, `BFA_WORKERS` | `0.0.0.0`, 8000, 2 | Read by `python -m app.serve` |

## Database migrations

On SQLite (tests and development) the service creates missing tables itself on start-up (`Base.metadata.create_all`).
**On PostgreSQL it does not: the schema is created and changed only by Alembic**, so a schema change is a reviewed, versioned
step and never a side effect of a deployment (and the service cannot create tables that the migration then fails to create).
The compose stack runs the `migrate` service (`alembic upgrade head`) to completion before the `api` service starts:

```bash
cd backend
export DATABASE_URL=postgresql+psycopg://user:pass@db:5432/bfa     # the same setting the service reads
alembic upgrade head                                               # create or bring the schema up to date
alembic current                                                    # which revision the database is at
alembic upgrade head --sql > schema_upgrade.sql                    # or: write the SQL for a DBA to review and run
alembic downgrade base                                             # drops every table (destroys data): rehearsal only
```

`migrations/env.py` reads the URL from the same settings as the service (`DATABASE_URL`), never from `alembic.ini`. There
is one revision so far, `0001`, written by hand from `app/models.py`: all twelve tables (identified zone: `devices`,
`device_keys`, `device_tokens`, `athletes`, `uploads`, `consents`, `attempts`, `results`, `media`, `sync_log`;
de-identified zone: `deid_subjects`, `deid_results`), their indexes, unique constraints and foreign keys. Its
`downgrade()` drops them children first.

When you change `app/models.py`, add a revision (`alembic revision -m "what changed"`, then write the `op.` calls; `alembic revision
--autogenerate` is a good first draft to check by hand) and regenerate the contract. `tests/test_migrations.py` fails if
the models and the migration disagree (columns, types, nullability, indexes, unique constraints, foreign keys), and
`alembic check` reports the same.

**Not verified on PostgreSQL.** There is no PostgreSQL in the development environment, so the migration has been run and
tested on SQLite only. The PostgreSQL SQL it emits (`alembic upgrade head --sql`) was compared with `schema.sql` and has the same
columns, indexes and constraints, but run it against a scratch PostgreSQL database (`alembic upgrade head`, then `alembic
downgrade base`, then `alembic upgrade head` again) before the first real deployment. The foreign keys and unique constraints are
unnamed, as in the models, so PostgreSQL names them itself; name them (a `naming_convention` on `Base.metadata`) in the
first revision that has to drop one.

## Type checking

`python -m mypy` (from `backend/`, configuration in `mypy.ini`) runs `--strict` over `app`, `scripts`, `tests` and `migrations`
and must report no errors. The same check from the command line is
`python -m mypy app scripts --strict --ignore-missing-imports`.

## Scale, and what has and has not been measured

The service is stateless, so it scales by running more replicas behind a load balancer. All state is in PostgreSQL and the
media store. A sync is one idempotent batch per phone, so a retry after a dropped connection is harmless, and two requests
from one phone that collide on a first insert are retried by the server.

`scripts/load_test.py` (procedure and an empty results table: [`LOAD_TEST.md`](LOAD_TEST.md)) reports p50, p95, p99 and max latency per endpoint and
exits non-zero when the sync p95 is over `--budget-ms` (500) or more than 0.1 percent of requests fail. It sends many phones' batches (each athlete with all ten tests and two attempts). On a laptop with
**SQLite**, which allows one writer at a time, it stored 15,000 athletes (300,000 attempts) with no failures at about 60 to
70 athletes per second. A second run on 17 Nov (10,000 athletes, 200,000 attempts, 200 phones, 16 at a time, one
server process) took 146 s, 68 athletes per second, with a median batch latency of 3 s and a 95th percentile of 47 s.
Two of the 200 batches (1%) were answered `503 Database busy, try again` with `Retry-After: 2`, because the single SQLite
writer stayed locked past three attempts; a repeat run gave 3 of 200. Nothing was stored for a refused batch, and sending it again is
safe because a sync is idempotent, but **the app does not retry by itself**. That is the floor, not a result for
production: it has **not** been run against PostgreSQL, behind a load balancer, or with 10,000 phones at once. Do that
before relying on it. For many replicas put PgBouncer in front of PostgreSQL.

Not built: rate limiting and TLS (do both at the proxy), per-assessor accounts (the rulings ask for no live login, so a
phone holds a scoped key), and object storage for media (files go to `BFA_MEDIA_DIR`).
