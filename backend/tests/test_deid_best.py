"""Which attempt counts for a test on the server (app/deid.py best_attempt): Height and Weight take the LATEST valid
reading.
"""

from __future__ import annotations

from app.deid import best_attempt


def _a(no: int, value: float | None, valid: bool = True) -> dict:
    return {"attempt_no": no, "value": value, "valid": valid, "unit": "kg", "confidence": "GREEN"}


def test_weight_takes_the_latest_valid_reading_not_the_highest() -> None:
    # owner decision of 8 Dec 2026: the latest value stands. The phone sends earlier readings as not valid, but a
    # stale valid row must not win either.
    assert best_attempt("weight", [_a(1, 52.0), _a(2, 50.0)])["value"] == 50.0


def test_height_takes_the_latest_valid_reading() -> None:
    assert best_attempt("height", [_a(1, 171.2), _a(2, 170.4)])["value"] == 170.4


def test_a_later_invalid_reading_does_not_remove_the_earlier_valid_one() -> None:
    assert best_attempt("weight", [_a(1, 50.0), _a(2, None, valid=False)])["value"] == 50.0


def test_other_tests_keep_their_rule() -> None:
    assert best_attempt("vertical_jump", [_a(1, 30.0), _a(2, 41.0)])["value"] == 41.0
    assert best_attempt("sprint_30m", [_a(1, 5.4), _a(2, 5.1)])["value"] == 5.1
