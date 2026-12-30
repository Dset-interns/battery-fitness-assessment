import base64
import json
from pathlib import Path
from typing import Any

from conftest import ADM, DEV, EXP, KEYS, MakeClient, athlete, attempt, batch, consent, database, store_photo
from fastapi.testclient import TestClient

PNG = base64.b64encode(b"\x89PNG\r\n\x1a\n" + b"0" * 50).decode()


def test_health_and_config(client: TestClient) -> None:
    assert client.get("/healthz").json()["status"] == "ok"
    c = client.get("/v1/config").json()
    assert c["max_batch_athletes"] == 500 and c["consent_version"] == 1


# ---------------------------------------------------------------------------------------------- sync
def test_sync_stores_athlete_consent_and_results(client: TestClient) -> None:
    cons = consent(parent_height=True)
    cons["signature_png_base64"] = PNG
    r = client.post(
        "/v1/sync",
        headers=DEV,
        json=batch(
            [athlete(cons=cons, mother_cm=158, mother_source="measured")],
            [
                {
                    "athlete_local_id": "1",
                    "test_key": "vertical_jump",
                    "attempts": [attempt(1, 34), attempt(2, 41), attempt(3, 0, valid=False, conf="RED")],
                }
            ],
        ),
    )
    assert r.status_code == 200, r.text
    body = r.json()
    assert (
        body["accepted_athletes"] == 1
        and body["attempts_upserted"] == 3
        and body["results_upserted"] == 1
        and body["rejected"] == []
    )
    uid = body["athlete_uids"]["1"]
    d = client.get(f"/v1/athletes/{uid}", headers=ADM).json()
    assert (
        d["name"] == "Riya Aggarwal"
        and d["consents"][0]["has_signature"] is True
        and d["consents"][0]["signer_name"] == "Riya Aggarwal"
    )


def test_sync_is_idempotent(client: TestClient) -> None:
    payload = batch(
        [athlete()],
        [
            {
                "athlete_local_id": "1",
                "test_key": "sit_ups",
                "attempts": [attempt(1, 28, unit="reps", key="v:1:sit_ups:1")],
            }
        ],
    )
    a = client.post("/v1/sync", headers=DEV, json=payload).json()
    b = client.post("/v1/sync", headers=DEV, json=payload).json()
    assert a["athlete_uids"] == b["athlete_uids"]
    s = client.get("/v1/stats", headers=EXP).json()
    assert s["athletes"] == 1 and s["attempts"] == 1 and s["deidentified_subjects"] == 1


def test_results_arrive_in_a_later_batch(client: TestClient) -> None:
    client.post("/v1/sync", headers=DEV, json=batch([athlete()]))
    r = client.post(
        "/v1/sync",
        headers=DEV,
        json=batch([], [{"athlete_local_id": "1", "test_key": "sit_ups", "attempts": [attempt(1, 30, unit="reps")]}]),
    )
    assert r.json()["results_upserted"] == 1 and r.json()["rejected"] == []


def test_results_for_unknown_athlete_are_reported(client: TestClient) -> None:
    r = client.post(
        "/v1/sync",
        headers=DEV,
        json=batch([], [{"athlete_local_id": "99", "test_key": "sit_ups", "attempts": [attempt(1, 30, unit="reps")]}]),
    )
    assert r.json()["results_upserted"] == 0 and "not synced" in r.json()["rejected"][0]["reason"]


def test_incomplete_consent_is_rejected_and_nothing_is_stored(client: TestClient) -> None:
    r = client.post("/v1/sync", headers=DEV, json=batch([athlete(cons=consent(video=False))]))
    assert r.json()["accepted_athletes"] == 0 and "Consent incomplete" in r.json()["rejected"][0]["reason"]
    assert client.get("/v1/stats", headers=EXP).json()["athletes"] == 0


def test_minor_needs_a_guardian(client: TestClient) -> None:
    bad = athlete(local_id="2", name="Meera Nair", age=11, cons=consent(minor=True, rel="self", signer="Meera Nair"))
    mismatch = athlete(local_id="3", name="Old Enough", age=20, cons=consent(minor=True, rel="parent"))
    ok = athlete(
        local_id="4",
        name="Aarav Sharma",
        age=14,
        gender="M",
        cons=consent(minor=True, rel="parent", signer="Sunita Sharma", at="2026-11-09T11:00:00Z"),
    )
    r = client.post("/v1/sync", headers=DEV, json=batch([bad, mismatch, ok])).json()
    assert r["accepted_athletes"] == 1 and {x["local_id"] for x in r["rejected"]} == {"2", "3"}


def test_bad_signature_is_rejected(client: TestClient) -> None:
    c = consent()
    c["signature_png_base64"] = base64.b64encode(b"not a png").decode()
    assert "PNG" in client.post("/v1/sync", headers=DEV, json=batch([athlete(cons=c)])).json()["rejected"][0]["reason"]


def test_validation_errors_are_422(client: TestClient) -> None:
    assert client.post("/v1/sync", headers=DEV, json=batch([athlete(age=3)])).status_code == 422
    assert client.post("/v1/sync", headers=DEV, json={"device_id": "short"}).status_code == 422


def test_batch_size_limit(make_client: MakeClient) -> None:
    c = make_client(max_batch_athletes=2)
    r = c.post("/v1/sync", headers=DEV, json=batch([athlete(local_id=str(i), name=f"A{i}") for i in range(3)]))
    assert r.status_code == 413


# ------------------------------------------------------------------------------------------- result rules
def _result_for(client: TestClient, test_key: str, attempts: list[dict[str, Any]], unit: str) -> dict[str, Any]:
    client.post(
        "/v1/sync",
        headers=DEV,
        json=batch([athlete()], [{"athlete_local_id": "1", "test_key": test_key, "attempts": attempts}]),
    )
    page = client.get("/v1/deidentified/subjects", headers=EXP).json()
    return next(r for r in page["subjects"][0]["results"] if r["test_key"] == test_key)


def test_best_result_rules(make_client: MakeClient) -> None:
    assert (
        _result_for(make_client(), "vertical_jump", [attempt(1, 34), attempt(2, 41), attempt(3, 38)], "cm")[
            "best_value"
        ]
        == 41
    )
    assert (
        _result_for(make_client(), "sprint_30m", [attempt(1, 5.2, unit="s"), attempt(2, 4.8, unit="s")], "s")[
            "best_value"
        ]
        == 4.8
    )
    assert (
        _result_for(make_client(), "height", [attempt(1, 158.9, conf="AMBER"), attempt(2, 159.3, conf="AMBER")], "cm")[
            "best_value"
        ]
        == 159.3
    )
    rej = _result_for(
        make_client(),
        "sit_and_reach",
        [attempt(1, 0, valid=False, conf="RED"), attempt(2, 0, valid=False, conf="RED")],
        "cm",
    )
    assert rej["status"] == "rejected" and rej["best_value"] is None and rej["attempts_count"] == 2


# --------------------------------------------------------------------------------------- de-identification
def test_deidentified_export_has_no_personal_data(client: TestClient) -> None:
    a = athlete(
        name="Riya Aggarwal",
        school="DPS R.K. Puram",
        id_type="AADHAAR",
        id_number="XXXX XXXX 4821",
        cons=consent(signer="Riya Aggarwal"),
    )
    client.post(
        "/v1/sync",
        headers=DEV,
        json=batch(
            [a],
            [
                {
                    "athlete_local_id": "1",
                    "test_key": "sit_ups",
                    "attempts": [
                        attempt(
                            1,
                            28,
                            unit="reps",
                            key="v:1:sit_ups:1",
                            video={
                                "key": "v:1:sit_ups:1",
                                "duration_s": 12,
                                "size_bytes": 1000,
                                "declaration": {"assessor": "P. Menon"},
                            },
                        )
                    ],
                }
            ],
        ),
    )
    text = (
        client.get("/v1/deidentified/subjects", headers=EXP).text
        + client.get("/v1/deidentified/results.csv", headers=EXP).text
    )
    for secret in [
        "Riya",
        "Aggarwal",
        "DPS",
        "Puram",
        "4821",
        "AADHAAR",
        "Menon",
        "v:1:sit_ups",
        "AI method text",
        "2026-11-09",
        "device-000001",
    ]:
        assert secret not in text, secret
    s = json.loads(client.get("/v1/deidentified/subjects", headers=EXP).text)["subjects"][0]
    assert s["pseudonym"].startswith("S-") and s["age_band"] == "18+" and s["assessment_month"] == "2026-11"
    assert s["mother_cm"] is None and s["results"][0]["best_value"] == 28


def test_parental_height_only_with_its_consent(client: TestClient) -> None:
    yes = athlete(
        local_id="1",
        name="A One",
        cons=consent(parent_height=True, signer="A One"),
        mother_cm=158,
        father_cm=172,
        mother_source="measured",
        father_source="self",
    )
    no = athlete(
        local_id="2",
        name="B Two",
        cons=consent(parent_height=False, signer="B Two", at="2026-11-09T10:01:00Z"),
        mother_cm=160,
        father_cm=175,
    )
    client.post("/v1/sync", headers=DEV, json=batch([yes, no]))
    subs = {s["age_years"]: s for s in client.get("/v1/deidentified/subjects", headers=EXP).json()["subjects"]}
    rows = client.get("/v1/deidentified/subjects", headers=EXP).json()["subjects"]
    heights = sorted([(s["mother_cm"], s["father_cm"]) for s in rows], key=str)
    assert (158, 172) in heights and (None, None) in heights and len(rows) == 2


def test_pseudonym_follows_the_programme_id_across_phones(client: TestClient) -> None:
    a1 = athlete(local_id="1", id_type="APAAR", id_number="APAAR-7781")
    a2 = athlete(local_id="55", id_type="APAAR", id_number="apaar 7781")
    client.post("/v1/sync", headers=DEV, json=batch([a1], device="phone-aaaaaaa1"))
    client.post("/v1/sync", headers=DEV, json=batch([a2], device="phone-bbbbbbb2"))
    assert client.get("/v1/stats", headers=EXP).json()["deidentified_subjects"] == 1
    l1 = athlete(local_id="1", id_type="LOCAL")
    l2 = athlete(local_id="1", id_type="LOCAL", name="Other Person")
    client.post("/v1/sync", headers=DEV, json=batch([l1], device="phone-aaaaaaa1"))
    client.post("/v1/sync", headers=DEV, json=batch([l2], device="phone-bbbbbbb2"))
    assert client.get("/v1/stats", headers=EXP).json()["deidentified_subjects"] == 3


def test_csv_export(client: TestClient) -> None:
    client.post(
        "/v1/sync",
        headers=DEV,
        json=batch(
            [athlete()], [{"athlete_local_id": "1", "test_key": "sit_ups", "attempts": [attempt(1, 28, unit="reps")]}]
        ),
    )
    r = client.get("/v1/deidentified/results.csv", headers=EXP)
    lines = r.text.strip().splitlines()
    assert (
        r.headers["content-type"].startswith("text/csv")
        and lines[0].startswith("pseudonym,age_years")
        and len(lines) == 2
        and ",sit_ups,recorded,28.0,reps,GREEN,1" in lines[1]
    )


# --------------------------------------------------------------------------------------------------- auth
def test_authentication_and_scopes(client: TestClient) -> None:
    p = batch([athlete()])
    assert client.post("/v1/sync", json=p).status_code == 401
    assert client.post("/v1/sync", headers={"X-API-Key": "wrong"}, json=p).status_code == 401
    assert client.post("/v1/sync", headers=EXP, json=p).status_code == 403
    assert client.get("/v1/deidentified/subjects", headers=DEV).status_code == 403
    assert client.get("/v1/stats", headers=DEV).status_code == 403
    assert client.get("/v1/athletes/x", headers=EXP).status_code == 403
    assert client.get("/v1/athletes/x", headers=ADM).status_code == 404
    assert client.post("/v1/sync", headers=ADM, json=p).status_code == 200


def test_unconfigured_server_refuses_and_dev_mode_allows(make_client: MakeClient) -> None:
    assert make_client(api_keys="").post("/v1/sync", json=batch([athlete()])).status_code == 503
    assert (
        make_client(api_keys="", dev_open=True, pseudonym_secret="")
        .post("/v1/sync", json=batch([athlete()]))
        .status_code
        == 200
    )
    assert make_client(pseudonym_secret="").post("/v1/sync", headers=DEV, json=batch([athlete()])).status_code == 503


# -------------------------------------------------------------------------------------------------- media
def _uid(client: TestClient) -> str:
    uid: str = client.post("/v1/sync", headers=DEV, json=batch([athlete()])).json()["athlete_uids"]["1"]
    return uid


def test_media_upload_retention_withdrawal_and_purge(make_client: MakeClient, tmp_path: Path) -> None:
    c = make_client(retention_days=30, max_media_mb=1)
    uid = _uid(c)
    ok = store_photo(c, uid, b"x" * 5000)
    assert ok.status_code == 200 and ok.json()["confirmed"] is True
    from app.models import Media

    with database(c)._sessions() as db:
        assert db.query(Media).one().retain_until is not None  # kept 30 days, then purged
    assert c.post("/v1/media", headers=DEV, data={"athlete_uid": uid}).status_code in (
        404,
        405,
    )  # the old whole-file route is gone
    assert (
        c.post(
            "/v1/uploads",
            headers=DEV,
            json={
                "athlete_uid": uid,
                "test_key": "weight",
                "kind": "photo",
                "key": "big",
                "mime": "image/jpeg",
                "size_bytes": 1048576 + 10,
                "sha256": "a" * 64,
            },
        ).status_code
        == 413
    )
    assert (
        c.post(
            "/v1/uploads",
            headers=DEV,
            json={
                "athlete_uid": "nope",
                "test_key": "weight",
                "kind": "photo",
                "key": "k",
                "mime": "image/jpeg",
                "size_bytes": 10,
                "sha256": "a" * 64,
            },
        ).status_code
        == 404
    )
    assert len([p for p in (tmp_path / "media" / uid).iterdir() if not p.name.endswith(".part")]) == 1
    assert c.get("/v1/stats", headers=EXP).json()["media_files"] == 1
    w = c.delete(f"/v1/athletes/{uid}", headers=ADM).json()
    assert w == {"erased": True, "media_files_removed": 1}
    s = c.get("/v1/stats", headers=EXP).json()
    assert s["athletes"] == 0 and s["media_files"] == 0 and s["deidentified_subjects"] == 0
    assert c.delete(f"/v1/athletes/{uid}", headers=ADM).status_code == 404


def test_purge_expired(make_client: MakeClient) -> None:
    c = make_client(retention_days=1)
    uid = _uid(c)
    assert store_photo(c, uid, b"jpg" * 20).status_code == 200
    assert c.post("/v1/admin/purge-expired", headers=ADM).json() == {"purged": 0}
    import datetime as dt
    from sqlalchemy import update
    from app.models import Media

    with database(c)._sessions() as s:
        s.execute(update(Media).values(retain_until=dt.datetime.now(dt.timezone.utc) - dt.timedelta(days=1)))
        s.commit()
    assert c.post("/v1/admin/purge-expired", headers=ADM).json() == {"purged": 1}
    assert c.get("/v1/stats", headers=EXP).json()["media_files"] == 0


def test_same_person_on_two_phones_combines_attempts_in_the_export(client: TestClient) -> None:
    a1, a2 = athlete(local_id="1", id_type="APAAR", id_number="APAAR-9"), athlete(
        local_id="7", id_type="APAAR", id_number="APAAR-9"
    )
    client.post(
        "/v1/sync",
        headers=DEV,
        json=batch(
            [a1],
            [{"athlete_local_id": "1", "test_key": "vertical_jump", "attempts": [attempt(1, 34, key="a1")]}],
            device="phone-aaaaaaa1",
        ),
    )
    client.post(
        "/v1/sync",
        headers=DEV,
        json=batch(
            [a2],
            [{"athlete_local_id": "7", "test_key": "vertical_jump", "attempts": [attempt(1, 44, key="b1")]}],
            device="phone-bbbbbbb2",
        ),
    )
    subs = client.get("/v1/deidentified/subjects", headers=EXP).json()["subjects"]
    assert len(subs) == 1 and subs[0]["results"][0]["best_value"] == 44 and subs[0]["results"][0]["attempts_count"] == 2
    uids = [
        client.post("/v1/sync", headers=DEV, json=batch([a1], device="phone-aaaaaaa1")).json()["athlete_uids"]["1"],
        client.post("/v1/sync", headers=DEV, json=batch([a2], device="phone-bbbbbbb2")).json()["athlete_uids"]["7"],
    ]
    client.delete(f"/v1/athletes/{uids[0]}", headers=ADM)
    assert client.get("/v1/stats", headers=EXP).json()["deidentified_subjects"] == 1  # still held under the other phone
    client.delete(f"/v1/athletes/{uids[1]}", headers=ADM)
    assert client.get("/v1/stats", headers=EXP).json()["deidentified_subjects"] == 0


def test_location_consent_is_optional_and_stored_as_given(client: TestClient) -> None:
    """Consent wording v2: the location item is optional. Without it the athlete is still accepted, and what was ticked
    is what is stored.
    """
    yes = athlete(local_id="1", name="A One", cons=consent(location=True, signer="A One"))
    no = athlete(local_id="2", name="B Two", cons=consent(signer="B Two", at="2026-11-09T10:01:00Z"))
    body = client.post("/v1/sync", headers=DEV, json=batch([yes, no])).json()
    assert body["accepted_athletes"] == 2 and body["rejected"] == []
    stored = {
        k: client.get(f"/v1/athletes/{uid}", headers=ADM).json()["consents"][0]["location"]
        for k, uid in body["athlete_uids"].items()
    }
    assert stored == {"1": True, "2": False}
