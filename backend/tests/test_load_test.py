"""The reporting and exit-code logic of scripts/load_test.py.

Everything here runs in-process against SQLite or against a fake client. A latency measured here is "SQLite floor, not a
production figure": it only shows
the script works. The figure for the programme is the one measured on PostgreSQL (backend/LOAD_TEST.md), which no test
in this repository can produce.
"""

from __future__ import annotations

import importlib.util
import sys
import time
from pathlib import Path
from types import ModuleType
from typing import Any

import pytest
from fastapi.testclient import TestClient

from conftest import DEV, EXP, MakeClient

SCRIPT = Path(__file__).resolve().parent.parent / "scripts" / "load_test.py"


def load_module() -> ModuleType:
    spec = importlib.util.spec_from_file_location("load_test_script", SCRIPT)
    assert spec is not None and spec.loader is not None
    mod = importlib.util.module_from_spec(spec)
    sys.modules["load_test_script"] = mod  # dataclasses look their module up by name
    spec.loader.exec_module(mod)
    return mod


lt = load_module()


class FakeResponse:
    def __init__(self, status: int, body: dict[str, Any] | None = None) -> None:
        self.status_code = status
        self._body = body or {}

    def json(self) -> dict[str, Any]:
        return self._body


class FakeClient:
    """A server that answers after `delay_s`, with a status chosen per call; accepts every athlete it is sent unless
    told to fail.
    """

    def __init__(self, delay_s: float = 0.0, fail_every: int = 0, sync_status: int = 200) -> None:
        self.delay_s, self.fail_every, self.sync_status, self.calls, self.posts = delay_s, fail_every, sync_status, 0, 0

    def _tick(self) -> None:
        self.calls += 1
        time.sleep(self.delay_s)

    def post(self, url: str, **kw: Any) -> FakeResponse:
        time.sleep(self.delay_s)
        self.posts += 1
        ok = not (self.fail_every and self.posts % self.fail_every == 0)  # every nth SYNC fails, reads are always fine
        n = len(kw["json"]["athletes"])
        return FakeResponse(self.sync_status if ok else 500, {"accepted_athletes": n})

    def get(self, url: str, **kw: Any) -> FakeResponse:
        self._tick()
        return FakeResponse(200)


def stat(endpoint: str, requests: int, errors: int, p95: float) -> Any:
    return lt.EndpointStats(endpoint, requests, errors, p95 / 2, p95, p95, p95)


# ---------------------------------------------------------------------------------------------------------- arithmetic
def test_percentile_is_nearest_rank() -> None:
    v = [float(i) for i in range(1, 101)]  # 1..100
    assert (lt.percentile(v, 50), lt.percentile(v, 95), lt.percentile(v, 99), lt.percentile(v, 100)) == (
        50.0,
        95.0,
        99.0,
        100.0,
    )
    assert lt.percentile([7.0], 99) == 7.0
    assert lt.percentile([1.0, 2.0, 3.0], 95) == 3.0  # with fewer than 100 samples p99 is the maximum
    with pytest.raises(ValueError):
        lt.percentile([], 50)


def test_summarize_reports_each_endpoint_in_milliseconds() -> None:
    samples = [lt.Sample("POST /v1/sync", s / 1000, True) for s in range(1, 101)] + [
        lt.Sample("POST /v1/sync", 0.5, False),
        lt.Sample("GET /healthz", 0.002, True),
    ]
    by = {s.endpoint: s for s in lt.summarize(samples)}
    sync = by["POST /v1/sync"]
    assert (sync.requests, sync.errors) == (101, 1)
    assert (
        round(sync.p50_ms) == 51
        and round(sync.p95_ms) == 96
        and round(sync.p99_ms) == 100
        and round(sync.max_ms) == 500
    )
    assert (by["GET /healthz"].requests, by["GET /healthz"].p95_ms) == (1, pytest.approx(2.0))


# ------------------------------------------------------------------------------------------------------------ verdict
def test_pass_when_sync_p95_and_error_rate_are_within_limits() -> None:
    v = lt.evaluate([stat(lt.SYNC, 1000, 1, 499.0)])  # 0.1 percent exactly is allowed; so is p95 under the budget
    assert v.ok and v.exit_code == 0 and v.reasons == []


def test_p95_equal_to_the_budget_passes_and_over_it_fails() -> None:
    assert lt.evaluate([stat(lt.SYNC, 100, 0, 500.0)]).exit_code == 0
    v = lt.evaluate([stat(lt.SYNC, 100, 0, 500.1)])
    assert v.exit_code == 1 and "over the budget of 500 ms" in v.reasons[0]


def test_budget_is_a_parameter() -> None:
    assert lt.evaluate([stat(lt.SYNC, 100, 0, 300.0)], budget_ms=200).exit_code == 1
    assert lt.evaluate([stat(lt.SYNC, 100, 0, 300.0)], budget_ms=400).exit_code == 0


def test_error_rate_over_a_tenth_of_a_percent_fails_even_when_fast() -> None:
    v = lt.evaluate([stat(lt.SYNC, 1000, 2, 10.0)])  # 0.2 percent
    assert v.exit_code == 1 and "sync error rate" in v.reasons[0]
    assert lt.evaluate([stat(lt.SYNC, 1000, 1, 10.0)]).exit_code == 0  # 0.1 percent


def test_the_error_limit_is_judged_on_sync_not_diluted_by_clean_reads() -> None:
    """Reads are two thirds of the requests in scenario B: 1 failed sync in 100 (1 percent) must fail even though the
    overall rate is 0.33 percent.
    """
    v = lt.evaluate(
        [stat(lt.SYNC, 100, 1, 10.0), stat("GET /healthz", 100, 0, 1.0), stat("GET /v1/config", 100, 0, 1.0)]
    )
    assert v.exit_code == 1 and "sync error rate 1.000 percent" in v.reasons[0]
    assert v.sync_error_rate_pct == pytest.approx(1.0) and v.overall_error_rate_pct == pytest.approx(1 / 3)


def test_failures_on_a_read_endpoint_are_reported_but_do_not_fail_the_sync_verdict() -> None:
    v = lt.evaluate([stat(lt.SYNC, 900, 0, 10.0), stat("GET /healthz", 100, 5, 1.0)])
    assert v.exit_code == 0 and v.overall_error_rate_pct == pytest.approx(0.5) and v.sync_error_rate_pct == 0.0
    text = lt.format_report(
        [stat(lt.SYNC, 900, 0, 10.0), stat("GET /healthz", 100, 5, 1.0)],
        v,
        duration_s=1.0,
        athletes=1,
        budget_ms=500,
        max_error_pct=0.1,
        label="x",
    )
    assert "overall error rate 0.500 percent" in text and "sync error rate 0.000 percent" in text


def test_both_limits_exceeded_gives_both_reasons() -> None:
    v = lt.evaluate([stat(lt.SYNC, 100, 50, 900.0)])
    assert v.exit_code == 1 and len(v.reasons) == 2


def test_nothing_measured_is_exit_2_not_a_pass() -> None:
    assert lt.evaluate([]).exit_code == 2
    v = lt.evaluate([stat("GET /healthz", 10, 0, 1.0)])  # no sync request: the budget cannot be judged
    assert v.exit_code == 2 and not v.ok


def test_report_has_every_endpoint_and_percentile_and_the_verdict() -> None:
    stats = [stat(lt.SYNC, 10, 0, 120.0), stat("GET /healthz", 4, 0, 3.0)]
    text = lt.format_report(
        stats,
        lt.evaluate(stats),
        duration_s=2.0,
        athletes=100,
        budget_ms=500,
        max_error_pct=0.1,
        label="SQLite floor, not a production figure",
    )
    for needle in (
        "SQLite floor, not a production figure",
        "p50 ms",
        "p95 ms",
        "p99 ms",
        "max ms",
        lt.SYNC,
        "GET /healthz",
        "PASS",
        "100 athletes",
    ):
        assert needle in text
    bad = [stat(lt.SYNC, 10, 0, 900.0)]
    assert "FAIL: sync p95 900.0 ms is over the budget of 500 ms" in lt.format_report(
        bad, lt.evaluate(bad), duration_s=1.0, athletes=1, budget_ms=500, max_error_pct=0.1, label="x"
    )


def test_defaults_are_the_documented_limits() -> None:
    """500 ms at p95 and 0.1 percent are the team's engineering choices (docs/development/TUNABLES.md), not figures
    given by the programme.
    """
    a = lt.build_parser().parse_args(["--key", "k"])
    assert (a.budget_ms, a.max_error_pct) == (500.0, 0.1)


# ------------------------------------------------------------------------------------------------------------ the data
def test_batches_of_one_phone_have_distinct_athletes_and_one_device() -> None:
    first, second = lt.make_batch(1, 3, 0, "dev-x"), lt.make_batch(1, 3, 3, "dev-x")
    ids = [a["local_id"] for a in first["athletes"]] + [a["local_id"] for a in second["athletes"]]
    assert len(set(ids)) == 6 and first["device_id"] == second["device_id"] == "dev-x"
    assert len(first["results"]) == 3 * 10 and all(len(r["attempts"]) == 2 for r in first["results"])


# --------------------------------------------------------------------------------------------- the exit code, end to
# end
def argv(*extra: str) -> list[str]:
    return ["--key", "dk", "--phones", "3", "--athletes", "4", "--batch-size", "2", "--workers", "2", *extra]


def test_main_exits_0_within_budget_and_1_over_it_with_a_fake_server(capsys: pytest.CaptureFixture[str]) -> None:
    assert lt.main(argv("--budget-ms", "2000"), client=FakeClient(delay_s=0.003)) == 0
    out = capsys.readouterr().out
    assert "PASS" in out and lt.SYNC in out
    assert lt.main(argv("--budget-ms", "1"), client=FakeClient(delay_s=0.02)) == 1
    assert "FAIL: sync p95" in capsys.readouterr().out


def test_main_exits_1_when_the_server_fails_requests(capsys: pytest.CaptureFixture[str]) -> None:
    assert lt.main(argv("--budget-ms", "5000"), client=FakeClient(fail_every=3)) == 1
    assert "sync error rate" in capsys.readouterr().out
    assert lt.main(argv("--budget-ms", "5000"), client=FakeClient(sync_status=503)) == 1


def test_a_sync_that_accepts_fewer_athletes_is_an_error(capsys: pytest.CaptureFixture[str]) -> None:
    class Short(FakeClient):
        def post(self, url: str, **kw: Any) -> FakeResponse:
            return FakeResponse(200, {"accepted_athletes": 0})

    assert lt.main(argv("--budget-ms", "5000"), client=Short()) == 1


def test_a_client_that_raises_counts_as_errors_not_a_crash() -> None:
    class Down(FakeClient):
        def post(self, url: str, **kw: Any) -> FakeResponse:
            raise ConnectionError("refused")

        def get(self, url: str, **kw: Any) -> FakeResponse:
            raise ConnectionError("refused")

    assert lt.main(argv(), client=Down()) == 1


def test_no_phones_is_exit_2(capsys: pytest.CaptureFixture[str]) -> None:
    assert lt.main(["--key", "dk", "--phones", "0"], client=FakeClient()) == 2
    assert "FAIL" in capsys.readouterr().out


def test_in_process_app_on_sqlite_label_sqlite_floor_not_a_production_figure(
    make_client: MakeClient, capsys: pytest.CaptureFixture[str]
) -> None:
    """The real app, in this process, on SQLite. One worker: the in-memory database is shared by one connection. SQLite
    floor, not a production figure.
    """
    c: TestClient = make_client()
    code = lt.main(
        argv(
            "--url",
            "http://testserver",
            "--export-key",
            "ek",
            "--workers",
            "1",
            "--budget-ms",
            "30000",
            "--label",
            "SQLite floor, not a production figure",
        ),
        client=c,
    )
    out = capsys.readouterr().out
    assert code == 0, out
    assert "SQLite floor, not a production figure" in out and "GET /v1/stats" in out
    # 3 phones x 4 athletes in batches of 2 = 6 sync requests, all of them stored:
    assert c.get("/v1/stats", headers=EXP).json()["athletes"] == 12
    assert c.post("/v1/sync", json=lt.make_batch(9, 1), headers=DEV).status_code == 200


def test_in_process_app_with_a_wrong_key_fails_the_error_rate(
    make_client: MakeClient, capsys: pytest.CaptureFixture[str]
) -> None:
    c: TestClient = make_client()
    assert (
        lt.main(
            ["--key", "wrong", "--phones", "2", "--athletes", "2", "--workers", "1", "--url", "http://testserver"],
            client=c,
        )
        == 1
    )
    assert "error rate" in capsys.readouterr().out
