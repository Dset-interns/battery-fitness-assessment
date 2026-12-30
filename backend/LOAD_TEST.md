# Load test on PostgreSQL

**Status: not run.** Docker and PostgreSQL are not installed on the development machine, so the compose stack (`docker-compose.yml`) has never been
started and no latency figure for PostgreSQL exists. This file is the procedure for a machine that has Docker, and an empty table for the results.
Nothing below is a measurement. The only runs so far were on SQLite and are labelled "SQLite floor, not a production figure".

The question the run answers: **does `POST /v1/sync` answer within 500 ms at the 95th percentile, with at most 0.1 percent of sync requests failing, when 50 phones
sync at the same time and 500 athletes arrive in batches?** The 500 ms is the target of requirement U-SYNC.11; taking it at the 95th percentile, and the 0.1 percent, are the team's
own engineering choices (see `docs/development/TUNABLES.md`, "Load test"), not figures given by the programme. (Requirement U-SYNC.11, U-SYNC.13; the plan for 10,000 sessions is U-SYNC.10 and is not
answered by this run: see "What this run does not show".)

## What you need

- A machine with Docker Engine and Docker Compose v2 (`docker compose version`), 4 or more CPU cores and 8 GB or more of memory. Write the exact machine down.
- Python 3.10 or newer with `httpx` (`pip install -r requirements-dev.txt`, run from `backend/`).
- Where the load generator runs. The compose file publishes the API on `127.0.0.1:8000` only (the service speaks plain HTTP, so it must not be reachable from the
  network without a TLS proxy). So either run the generator **on the same machine** (the default: it then competes with the database for CPU, which the result
  must say), or from another machine through an SSH tunnel, `ssh -L 8000:127.0.0.1:8000 <host>`, and keep `URL=http://localhost:8000`. Do not change the binding to make
  a second machine work; if you must, use a compose override that binds the port on purpose behind a TLS proxy. Write which of the three you used in the "Generator machine" column.
- Ports: 8000 (API) free. The database port is not published.

## 1. Start the stack

```bash
cd backend
export POSTGRES_PASSWORD=$(openssl rand -hex 16)
export BFA_DEVICE_KEY=$(openssl rand -hex 24) BFA_EXPORT_KEY=$(openssl rand -hex 24) BFA_ADMIN_KEY=$(openssl rand -hex 24)
export BFA_PSEUDONYM_SECRET=$(openssl rand -hex 32)
docker compose up -d --build
```

Compose has no default for any of these: it refuses to start when one is missing. Check, in this order. `/healthz` is a **readiness** check (it answers 503 until the database has its schema), not a liveness probe: an orchestrator that restarts a container on a failed `/healthz` would restart the API in a loop while a migration is pending. Use `GET /v1/config` for liveness.

```bash
docker compose ps                              # db: healthy, migrate: exited (0), api: healthy
docker compose logs migrate                    # the log of `alembic upgrade head`; it must end without an error
docker compose exec api alembic current        # expected: 0001 (head)
curl -s http://localhost:8000/healthz          # {"status":"ok", ... "database":"up"}; HTTP 503 "The database has no schema: run `alembic upgrade head`" if the migration did not run
curl -s http://localhost:8000/v1/config        # the liveness check: answers without touching the database
docker compose exec db psql -U bfa -d bfa -c '\dt'      # twelve tables plus alembic_version
```

If `migrate` failed or `api` does not become healthy, **stop and record that**: it is the first real finding of this run (the files have only been checked
statically, by `backend/tests/test_deploy_files.py`). Do not go on to the load test.

Record: `docker --version`, `docker compose version`, `docker compose exec db postgres --version`, the output of `git rev-parse HEAD`, and the CPU and memory of
the machine. The PostgreSQL server runs with its default settings; do not tune it before the first run, or the result is not the default stack.

## 2. Run the scenarios

The script prints, per endpoint, the requests, errors and the latency p50, p95, p99 and max, then PASS or FAIL. It exits 0 only when the p95 of
`POST /v1/sync` is within `--budget-ms` (default 500) **and** the error rate of the sync requests is at most 0.1 percent (the rate over all requests, the three reads included, is printed too but does not decide); 1 when a limit is exceeded; 2 when
nothing was measured. Every run creates new devices, so runs add data; start each scenario group from a clean database with
`docker compose down -v && docker compose up -d --build` when you want counts you can check.

```bash
export URL=http://localhost:8000 KEY=$BFA_DEVICE_KEY EXPORT=$BFA_EXPORT_KEY
```

**A. 500 athletes from one phone, in batches** (the effect of batch size; one request at a time, so this is latency without contention). Each run sends the same
500 athletes (20 attempts each) and takes 500 / batch-size sync requests.

```bash
for B in 25 50 100 500; do
  python scripts/load_test.py --url $URL --key $KEY --export-key $EXPORT \
    --phones 1 --athletes 500 --batch-size $B --workers 1 --budget-ms 500 \
    --label "PostgreSQL <version>, compose, A: 1 phone, 500 athletes, batch $B"
done
```

**B. 50 concurrent phones, 500 athletes in all** (the case the requirement names): 50 phones at the same moment, each syncing 10 athletes in 2 batches of 5.

```bash
python scripts/load_test.py --url $URL --key $KEY --export-key $EXPORT \
  --phones 50 --athletes 10 --batch-size 5 --workers 50 --budget-ms 500 \
  --label "PostgreSQL <version>, compose, B: 50 concurrent phones x 10 athletes"
```

**C. 50 concurrent phones, sustained** (5,000 athletes; enough requests for the p95 and p99 to mean something): each phone syncs 100 athletes in batches of 25.

```bash
python scripts/load_test.py --url $URL --key $KEY --export-key $EXPORT \
  --phones 50 --athletes 100 --batch-size 25 --workers 50 --budget-ms 500 \
  --label "PostgreSQL <version>, compose, C: 50 concurrent phones x 100 athletes"
```

**D. Repeat B and C twice more** (three runs each) and record all three: a single run on a shared machine is not a result. With few requests the p95 is
the largest or next-largest latency, and the p99 equals the maximum (the script uses the nearest-rank percentile): scenario B makes 100 sync requests,
scenario A with batch 500 makes one. Say so in the notes column rather than reading more into them.

While a scenario runs, in another terminal, note the load on the machine:

```bash
docker stats --no-stream            # CPU and memory of api and db, sampled during the run
```

## 3. Check what arrived

After a scenario that started from an empty database, the counts must match what was sent. If they do not, that is a failure whatever the latency was.

```bash
curl -s -H "X-API-Key: $EXPORT" $URL/v1/stats                # athletes and attempts counted by the server
docker compose exec db psql -U bfa -d bfa -c "select count(*) from athletes; select count(*) from attempts; select count(*) from deid_subjects;"
```

For scenario B alone: 500 athletes and 10,000 attempts (500 athletes, ten tests, two attempts each). For C alone: 5,000 athletes and 100,000 attempts.
`deid_subjects` equals the number of distinct pseudonyms, which here is the number of athletes (no two load-test athletes share an identity).

## 4. What to record

For every run, one row in the table below, and keep the full text the script printed (paste it under the table):

| Field | Where it comes from |
|---|---|
| Date, git commit | `date`, `git rev-parse HEAD` |
| Machine for the stack, machine for the load generator | CPU model and cores, memory, OS; same machine or not |
| Docker, Compose and PostgreSQL versions | the commands in section 1 |
| Scenario, batch size, phones, workers | the command line |
| Sync requests, errors | the script's table |
| Sync p50, p95, p99, max in ms | the script's table |
| Error rate in percent, and the exit code | the script's last lines, `echo $?` |
| API and database CPU and memory while running | `docker stats --no-stream` |
| Counts after the run | section 3 |
| Anything unusual | a restart, a 503, a slow first request, another program running |

## 5. Results

**Empty on purpose: no run has been made.** Fill one row per run. Do not round a failure into a pass: a p95 over 500 ms is a FAIL and is recorded as it is.

| Date | Commit | Stack machine | Generator machine | PostgreSQL | Scenario | Batch | Phones / workers | Sync requests | Errors | Sync p50 ms | Sync p95 ms | Sync p99 ms | Sync max ms | Sync error rate % | Overall error rate % | Exit code | API CPU / mem | DB CPU / mem | Counts correct | Notes |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
|  |  |  |  |  | A |  |  |  |  |  |  |  |  |  |  |  |  |  |  |  |
|  |  |  |  |  | B |  |  |  |  |  |  |  |  |  |  |  |  |  |  |  |
|  |  |  |  |  | C |  |  |  |  |  |  |  |  |  |  |  |  |  |  |  |

**Verdict (write after the runs, from the table):** _not yet measured._

## What this run does not show

- **10,000 concurrent sessions** (U-SYNC.10). Fifty concurrent phones is a long way below it. The design for more (stateless API, a connection pool of 10 plus 20
  overflow per worker, two workers per container, replicas behind a load balancer, PgBouncer in front of PostgreSQL) is described in `docs/HLD.md` section 7 and
  is **planned, not tested**. Do not quote a capacity figure from this table.
- **Media uploads.** The script measures sync and three light reads, not `POST /v1/uploads` or the chunk uploads, which are bounded by the network and the disk.
- **Production settings.** TLS, a reverse proxy, a tuned PostgreSQL, object storage for media and the separate database roles for the two data zones are not in the
  compose stack.
- **A real phone.** The synthetic batches have empty rule audits and no signed declarations; real batches are larger. Re-run with real batch sizes from a pilot.

## SQLite floor

`backend/tests/test_load_test.py` runs the script in-process against the app on SQLite. It checks the report and the exit codes (a limit exceeded gives a non-zero
exit); the latency it sees is a "SQLite floor, not a production figure". A run of the script against `uvicorn` on SQLite on the development machine is likewise
only a check that the script works.
