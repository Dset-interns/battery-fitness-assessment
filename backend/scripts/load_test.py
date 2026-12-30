#!/usr/bin/env python3
"""
Load test for the sync service: many phones, each sending athletes with all ten tests in batches, plus the light read
endpoints.

    python backend/scripts/load_test.py --url http://localhost:8000 --key DEVICE_KEY \
        --phones 50 --athletes 10 --batch-size 5 --workers 50 --budget-ms 500

Prints, for every endpoint, the number of requests, errors, and the latency p50, p95, p99 and max in milliseconds, then
a verdict.
The exit status is 0 only when BOTH hold:
  * the p95 latency of the sync endpoint (POST /v1/sync) is within --budget-ms (default 500);
  * the error rate of the sync endpoint is within --max-error-pct (default 0.1 percent).
It is 1 when a limit is exceeded and 2 when nothing could be measured. A request counts as an error when it raises (no
connection, timeout), answers
with a status other than 200, or (sync) accepts fewer athletes than were sent. The error rate over all requests (the
reads included) is reported too,
but the limit is judged on sync alone, so clean reads cannot dilute it.

Where the two limits come from: "API response under 500 ms" is the target of requirement U-SYNC.11 (owner checklist,
from the Concept Note); it does not
say "at the 95th percentile". Taking p95, and the limit of 0.1 percent errors, are the team's own engineering choices,
not figures given by the
programme: see docs/development/TUNABLES.md ("Load test").

What the number means depends on where it is run. Against SQLite (the in-process test, or `BFA_DEV_OPEN=1 uvicorn`) it
is the SQLite floor, not a
production figure. The figure that answers the programme's question is the one measured against the PostgreSQL stack of
docker-compose.yml on a machine
with Docker; see backend/LOAD_TEST.md for the commands and the table to fill in. This script invents no numbers.
"""

from __future__ import annotations

import argparse
import concurrent.futures as cf
import math
import sys
import threading
import time
import uuid
from dataclasses import dataclass
from functools import partial
from typing import Any, Callable, Protocol

import httpx

TESTS = [
    ("height", "cm"),
    ("weight", "kg"),
    ("sit_and_reach", "cm"),
    ("vertical_jump", "cm"),
    ("broad_jump", "cm"),
    ("medicine_ball_throw", "cm"),
    ("sprint_30m", "s"),
    ("shuttle_run", "s"),
    ("sit_ups", "reps"),
    ("endurance_run", "s"),
]

SYNC = "POST /v1/sync"
DEFAULT_BUDGET_MS = 500.0  # U-SYNC.11 gives 500 ms; p95 is the team's choice, docs/development/TUNABLES.md
DEFAULT_MAX_ERROR_PCT = 0.1  # the team's choice, docs/development/TUNABLES.md


class Client(Protocol):
    """The part of an HTTP client the test uses: httpx.Client and fastapi's TestClient both fit."""

    def post(self, url: str, **kw: Any) -> Any: ...
    def get(self, url: str, **kw: Any) -> Any: ...


@dataclass(frozen=True)
class Sample:
    endpoint: str
    seconds: float
    ok: bool


@dataclass(frozen=True)
class EndpointStats:
    endpoint: str
    requests: int
    errors: int
    p50_ms: float
    p95_ms: float
    p99_ms: float
    max_ms: float


@dataclass(frozen=True)
class Verdict:
    ok: bool
    exit_code: int
    sync_p95_ms: float | None
    sync_error_rate_pct: float
    overall_error_rate_pct: float
    reasons: list[str]


# ------------------------------------------------------------------------------------------------ the data
def make_batch(phone: int, athletes: int, offset: int = 0, device: str | None = None) -> dict[str, Any]:
    """One sync body: `athletes` athletes (local ids from `offset`), each with two attempts of every one of the ten
    tests.
    """
    dev = device or f"load-{phone:06d}-{uuid.uuid4().hex[:6]}"
    ath, res = [], []
    for i in range(offset, offset + athletes):
        lid = str(1700000000000 + i)
        age = 9 + (i % 12)
        ath.append(
            {
                "local_id": lid,
                "name": f"Load Test {phone}-{i}",
                "age_years": age,
                "gender": "FMO"[i % 3],
                "school": "Load School",
                "id_type": "LOCAL",
                "id_number": "",
                "assessment_date": "2026-11-09",
                "consent": {
                    "version": 1,
                    "signed_at": "2026-11-09T10:00:00Z",
                    "signer_name": "Load Signer",
                    "relationship": "parent" if age < 18 else "self",
                    "minor": age < 18,
                    "items": {"assess": True, "video": True, "data": True, "parent_height": False},
                    "assessor": "Load",
                    "signature_png_base64": None,
                },
            }
        )
        for k, (t, u) in enumerate(TESTS):
            res.append(
                {
                    "athlete_local_id": lid,
                    "test_key": t,
                    "attempts": [
                        {
                            "attempt_id": f"{lid}:{t}:{n}",
                            "attempt_no": n,
                            "valid": True,
                            "value": 10.0 + k + n,
                            "unit": u,
                            "confidence": "GREEN",
                            "method": "load",
                            "audit": [],
                        }
                        for n in (1, 2)
                    ],
                }
            )
    return {
        "device_id": dev,
        "assessor": "Load",
        "app_version": "load",
        "sent_at": "2026-11-09T10:05:00Z",
        "athletes": ath,
        "results": res,
    }


# ------------------------------------------------------------------------------------------------ the arithmetic
def percentile(sorted_values: list[float], p: float) -> float:
    """Nearest-rank percentile (the smallest value with at least p percent of the values at or below it). With fewer
    than 100 samples p99 is the maximum.
    """
    if not sorted_values:
        raise ValueError("no values")
    rank = max(1, math.ceil(p / 100 * len(sorted_values)))
    return sorted_values[rank - 1]


def summarize(samples: list[Sample]) -> list[EndpointStats]:
    """Per endpoint: requests, errors and the latency percentiles in milliseconds. Latency is that of every request,
    failed ones included.
    """
    by: dict[str, list[Sample]] = {}
    for s in samples:
        by.setdefault(s.endpoint, []).append(s)
    out = []
    for name in sorted(by):
        ms = sorted(s.seconds * 1000 for s in by[name])
        out.append(
            EndpointStats(
                name,
                len(ms),
                sum(1 for s in by[name] if not s.ok),
                percentile(ms, 50),
                percentile(ms, 95),
                percentile(ms, 99),
                ms[-1],
            )
        )
    return out


def evaluate(
    stats: list[EndpointStats], budget_ms: float = DEFAULT_BUDGET_MS, max_error_pct: float = DEFAULT_MAX_ERROR_PCT
) -> Verdict:
    """The pass or fail of a run: p95 of the sync endpoint within the budget, and the error rate of the sync endpoint
    within the limit.
    """
    total = sum(s.requests for s in stats)
    if total == 0:
        return Verdict(False, 2, None, 0.0, 0.0, ["no request was made, so nothing was measured"])
    overall = 100.0 * sum(s.errors for s in stats) / total
    sync = next((s for s in stats if s.endpoint == SYNC), None)
    if sync is None:
        return Verdict(False, 2, None, 0.0, overall, [f"{SYNC} was not measured, so the budget cannot be judged"])
    sync_rate = 100.0 * sync.errors / sync.requests
    reasons = []
    if sync.p95_ms > budget_ms:
        reasons.append(f"sync p95 {sync.p95_ms:.1f} ms is over the budget of {budget_ms:g} ms")
    if sync_rate > max_error_pct:
        reasons.append(
            f"sync error rate {sync_rate:.3f} percent ({sync.errors} of {sync.requests}) is over the limit of {max_error_pct:g} percent"
        )
    return Verdict(not reasons, 0 if not reasons else 1, sync.p95_ms, sync_rate, overall, reasons)


def format_report(
    stats: list[EndpointStats],
    verdict: Verdict,
    *,
    duration_s: float,
    athletes: int,
    budget_ms: float,
    max_error_pct: float,
    label: str,
) -> str:
    rate = athletes / duration_s if duration_s else 0
    lines = [
        f"Load test ({label}): {athletes} athletes ({athletes * 20} attempts) in {duration_s:.1f} s = {rate:.0f} athletes/s",
        f"{'endpoint':<28}{'requests':>9}{'errors':>8}{'p50 ms':>10}{'p95 ms':>10}{'p99 ms':>10}{'max ms':>10}",
    ]
    for s in stats:
        lines.append(
            f"{s.endpoint:<28}{s.requests:>9}{s.errors:>8}{s.p50_ms:>10.1f}{s.p95_ms:>10.1f}{s.p99_ms:>10.1f}{s.max_ms:>10.1f}"
        )
    sync_p95 = "n/a" if verdict.sync_p95_ms is None else f"{verdict.sync_p95_ms:.1f} ms"
    lines.append(
        f"sync p95 {sync_p95} against a budget of {budget_ms:g} ms; sync error rate {verdict.sync_error_rate_pct:.3f} percent against {max_error_pct:g} percent; "
        f"overall error rate {verdict.overall_error_rate_pct:.3f} percent (reads included, reported only)"
    )
    lines.append("PASS" if verdict.ok else "FAIL: " + "; ".join(verdict.reasons))
    return "\n".join(lines)


# ------------------------------------------------------------------------------------------------ the run
def status_200(r: Any) -> bool:
    return bool(r.status_code == 200)


def accepted_all(n: int) -> Callable[[Any], bool]:
    """A sync answer is good when it is a 200 that accepted all `n` athletes that were sent."""
    return lambda r: bool(r.status_code == 200 and r.json()["accepted_athletes"] == n)


def _timed(
    samples: list[Sample], lock: threading.Lock, endpoint: str, call: Callable[[], Any], judge: Callable[[Any], bool]
) -> None:
    t0 = time.perf_counter()
    try:
        ok = bool(judge(call()))
    except Exception:  # no connection, a timeout or a body that is not JSON all count as an error of this request
        ok = False
    dt = time.perf_counter() - t0
    with lock:
        samples.append(Sample(endpoint, dt, ok))


def run(
    client: Client,
    *,
    base: str,
    key: str,
    export_key: str | None,
    phones: int,
    athletes: int,
    batch_size: int,
    workers: int,
    reads_per_phone: int = 2,
) -> tuple[list[Sample], float]:
    """Each phone sends its athletes in batches of `batch_size` (one sync request each, in order), then makes
    `reads_per_phone` read requests.
    """
    samples: list[Sample] = []
    lock = threading.Lock()
    step = max(1, min(batch_size, athletes))

    def one(phone: int) -> None:
        dev = f"load-{phone:06d}-{uuid.uuid4().hex[:6]}"
        for offset in range(0, athletes, step):
            n = min(step, athletes - offset)
            body = make_batch(phone, n, offset, dev)
            _timed(
                samples,
                lock,
                SYNC,
                partial(client.post, f"{base}/v1/sync", json=body, headers={"X-API-Key": key}, timeout=120),
                accepted_all(n),
            )
        for _ in range(reads_per_phone):
            _timed(samples, lock, "GET /healthz", partial(client.get, f"{base}/healthz", timeout=30), status_200)
            _timed(samples, lock, "GET /v1/config", partial(client.get, f"{base}/v1/config", timeout=30), status_200)
            if export_key:
                _timed(
                    samples,
                    lock,
                    "GET /v1/stats",
                    partial(client.get, f"{base}/v1/stats", headers={"X-API-Key": export_key}, timeout=30),
                    status_200,
                )

    t0 = time.perf_counter()
    with cf.ThreadPoolExecutor(max(1, workers)) as ex:
        list(ex.map(one, range(phones)))
    return samples, time.perf_counter() - t0


def build_parser() -> argparse.ArgumentParser:
    p = argparse.ArgumentParser(
        description="Load test of the sync service; exits non-zero when the sync p95 or the error rate is over its limit."
    )
    p.add_argument("--url", default="http://localhost:8000")
    p.add_argument("--key", required=True, help="a key with the device scope")
    p.add_argument(
        "--export-key", default=None, help="a key with the export scope; when given, GET /v1/stats is measured too"
    )
    p.add_argument("--phones", type=int, default=100, help="how many phones (devices) send")
    p.add_argument("--athletes", type=int, default=20, help="athletes each phone sends in all")
    p.add_argument(
        "--batch-size",
        type=int,
        default=0,
        help="athletes per sync request (0 = all of a phone's athletes in one request)",
    )
    p.add_argument("--workers", type=int, default=8, help="phones sending at the same time")
    p.add_argument(
        "--budget-ms",
        type=float,
        default=DEFAULT_BUDGET_MS,
        help="limit for the p95 latency of POST /v1/sync (default 500)",
    )
    p.add_argument(
        "--max-error-pct",
        type=float,
        default=DEFAULT_MAX_ERROR_PCT,
        help="limit for the sync endpoint's error rate in percent (default 0.1)",
    )
    p.add_argument(
        "--label",
        default="not labelled",
        help="what this run is, for the report: e.g. 'PostgreSQL 16.4, compose stack, 4 vCPU'",
    )
    return p


def main(argv: list[str] | None = None, client: Client | None = None) -> int:
    a = build_parser().parse_args(argv)
    own = client is None
    http: Any = client if client is not None else httpx.Client()
    try:
        samples, dur = run(
            http,
            base=a.url.rstrip("/"),
            key=a.key,
            export_key=a.export_key,
            phones=a.phones,
            athletes=a.athletes,
            batch_size=a.batch_size or a.athletes,
            workers=a.workers,
        )
    finally:
        if own and isinstance(http, httpx.Client):
            http.close()
    stats = summarize(samples) if samples else []
    verdict = evaluate(stats, a.budget_ms, a.max_error_pct)
    if stats:
        print(
            format_report(
                stats,
                verdict,
                duration_s=dur,
                athletes=a.phones * a.athletes,
                budget_ms=a.budget_ms,
                max_error_pct=a.max_error_pct,
                label=a.label,
            )
        )
    else:
        print("FAIL: " + "; ".join(verdict.reasons))
    return verdict.exit_code


if __name__ == "__main__":
    sys.exit(main())
