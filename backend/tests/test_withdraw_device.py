"""The phone withdraws an athlete's consent: POST /v1/athletes/{uid}/withdraw (the administrator's DELETE does the same
from the other side).
"""

from __future__ import annotations

import hashlib
from pathlib import Path
from typing import Any

from tests.conftest import ADM, DEV, EXP, MakeClient, athlete, batch, database, store_photo

DEVICE = "device-000001"
BODY = {"device_id": DEVICE}


def sync(c: Any, *athletes: dict[str, Any], device: str = DEVICE) -> dict[str, str]:
    r = c.post("/v1/sync", json=batch(athletes, device=device), headers=DEV)
    assert r.status_code == 200, r.text
    uids: dict[str, str] = r.json()["athlete_uids"]
    return uids


def counts(c: Any) -> dict[str, int]:
    out: dict[str, int] = c.get("/v1/stats", headers=EXP).json()
    return out


def test_the_phone_that_sent_the_athlete_can_erase_it_and_everything_that_came_with_it(
    make_client: MakeClient, tmp_path: Path
) -> None:
    c = make_client()
    uid = sync(c, athlete("1"))["1"]
    assert store_photo(c, uid, b"p" * 2000).status_code == 200
    assert counts(c)["athletes"] == 1 and counts(c)["media_files"] == 1 and counts(c)["deidentified_subjects"] == 1
    r = c.post(f"/v1/athletes/{uid}/withdraw", json=BODY, headers=DEV)
    assert r.status_code == 200 and r.json() == {"erased": True, "media_files_removed": 1}
    assert counts(c)["athletes"] == 0 and counts(c)["media_files"] == 0 and counts(c)["deidentified_subjects"] == 0
    assert c.get(f"/v1/athletes/{uid}", headers=ADM).status_code == 404
    assert not any((tmp_path / "media" / uid).glob("*")) if (tmp_path / "media" / uid).exists() else True


def test_asking_again_is_a_404_the_phone_can_treat_as_done(make_client: MakeClient) -> None:
    c = make_client()
    uid = sync(c, athlete("1"))["1"]
    assert c.post(f"/v1/athletes/{uid}/withdraw", json=BODY, headers=DEV).status_code == 200
    assert c.post(f"/v1/athletes/{uid}/withdraw", json=BODY, headers=DEV).status_code == 404
    assert c.post("/v1/athletes/not-a-real-uid/withdraw", json=BODY, headers=DEV).status_code == 404


def test_another_device_cannot_erase_the_athlete_even_with_the_shared_device_key(make_client: MakeClient) -> None:
    c = make_client()
    uid = sync(c, athlete("1"))["1"]
    r = c.post(f"/v1/athletes/{uid}/withdraw", json={"device_id": "device-000002"}, headers=DEV)
    assert r.status_code == 403 and "not sent by this device" in r.text
    assert counts(c)["athletes"] == 1  # nothing was erased


def test_the_same_local_id_on_another_phone_is_another_athlete(make_client: MakeClient) -> None:
    c = make_client()
    a = sync(c, athlete("1"), device="device-000001")["1"]
    b = sync(c, athlete("1"), device="device-000002")["1"]
    assert a != b and counts(c)["athletes"] == 2
    assert c.post(f"/v1/athletes/{a}/withdraw", json={"device_id": "device-000001"}, headers=DEV).status_code == 200
    assert counts(c)["athletes"] == 1
    assert c.get(f"/v1/athletes/{b}", headers=ADM).status_code == 200


def test_a_device_token_works_only_for_its_own_device(make_client: MakeClient) -> None:
    c = make_client()
    mine, other = sync(c, athlete("1"), device="device-000001")["1"], sync(c, athlete("1"), device="device-000002")["1"]
    token = c.post("/v1/admin/devices", json={"device_id": "device-000001", "label": "phone one"}, headers=ADM).json()[
        "token"
    ]
    mine_key = {"X-API-Key": token}
    assert (
        c.post(f"/v1/athletes/{other}/withdraw", json={"device_id": "device-000002"}, headers=mine_key).status_code
        == 403
    )  # a token of another device
    assert (
        c.post(f"/v1/athletes/{other}/withdraw", json={"device_id": "device-000001"}, headers=mine_key).status_code
        == 403
    )  # claiming to be its device is not enough
    assert counts(c)["athletes"] == 2
    assert (
        c.post(f"/v1/athletes/{mine}/withdraw", json={"device_id": "device-000001"}, headers=mine_key).status_code
        == 200
    )
    assert counts(c)["athletes"] == 1
    c.delete("/v1/admin/devices/device-000001/tokens", headers=ADM)
    assert (
        c.post(f"/v1/athletes/{other}/withdraw", json={"device_id": "device-000002"}, headers=mine_key).status_code
        == 401
    )  # a revoked token no longer opens anything


def test_the_scope_is_the_apps_not_the_programmes(make_client: MakeClient) -> None:
    c = make_client()
    uid = sync(c, athlete("1"))["1"]
    assert (
        c.post(f"/v1/athletes/{uid}/withdraw", json=BODY, headers=EXP).status_code == 403
    )  # the export key reads de-identified data only
    assert c.post(f"/v1/athletes/{uid}/withdraw", json=BODY).status_code == 401  # no key
    assert c.post(f"/v1/athletes/{uid}/withdraw", json=BODY, headers={"X-API-Key": "wrong"}).status_code == 401
    assert (
        c.post(f"/v1/athletes/{uid}/withdraw", json=BODY, headers=ADM).status_code == 200
    )  # the administrator may, as with DELETE
    assert counts(c)["athletes"] == 0


def test_a_body_without_a_sensible_device_id_is_refused(make_client: MakeClient) -> None:
    c = make_client()
    uid = sync(c, athlete("1"))["1"]
    for body in ({}, {"device_id": ""}, {"device_id": "short"}, {"device_id": "x" * 65}, {"device": DEVICE}):
        assert c.post(f"/v1/athletes/{uid}/withdraw", json=body, headers=DEV).status_code == 422, body
    assert counts(c)["athletes"] == 1


def test_a_person_held_under_two_phones_stays_in_the_de_identified_zone_until_the_last_record_goes(
    make_client: MakeClient,
) -> None:
    c = make_client()
    a = sync(c, athlete("1", id_type="APAAR", id_number="APAAR-111122223333"), device="device-000001")["1"]
    b = sync(c, athlete("9", id_type="APAAR", id_number="APAAR-111122223333"), device="device-000002")["9"]
    assert (
        counts(c)["athletes"] == 2 and counts(c)["deidentified_subjects"] == 1
    )  # one person, two phones, one pseudonym
    c.post(f"/v1/athletes/{a}/withdraw", json={"device_id": "device-000001"}, headers=DEV)
    assert counts(c)["deidentified_subjects"] == 1
    c.post(f"/v1/athletes/{b}/withdraw", json={"device_id": "device-000002"}, headers=DEV)
    assert counts(c)["deidentified_subjects"] == 0


def test_a_half_received_upload_goes_with_the_athlete_and_its_file_is_removed(
    make_client: MakeClient, tmp_path: Path
) -> None:
    c = make_client()
    uid = sync(c, athlete("1"))["1"]
    data = b"q" * 3000
    started = c.post(
        "/v1/uploads",
        headers=DEV,
        json={
            "athlete_uid": uid,
            "test_key": "weight",
            "kind": "photo",
            "key": "p:1:weight",
            "mime": "image/jpeg",
            "size_bytes": len(data),
            "sha256": hashlib.sha256(data).hexdigest(),
        },
    )
    assert started.status_code == 200, started.text
    put = c.put(
        f"/v1/uploads/{started.json()['upload_id']}",
        headers={**DEV, "Content-Range": "bytes 0-999/3000"},
        content=data[:1000],
    )
    assert put.status_code == 200
    parts = list((tmp_path / "media" / uid).glob("*.part"))
    assert len(parts) == 1
    assert c.post(f"/v1/athletes/{uid}/withdraw", json=BODY, headers=DEV).status_code == 200
    assert not list((tmp_path / "media" / uid).glob("*.part")) if (tmp_path / "media" / uid).exists() else True
    with database(c).open() as s:
        from sqlalchemy import text

        assert s.execute(text("SELECT COUNT(*) FROM uploads")).scalar() == 0


def test_the_administrators_delete_still_erases_a_half_received_upload_too(
    make_client: MakeClient, tmp_path: Path
) -> None:
    c = make_client()
    uid = sync(c, athlete("1"))["1"]
    data = b"r" * 500
    started = c.post(
        "/v1/uploads",
        headers=DEV,
        json={
            "athlete_uid": uid,
            "test_key": "weight",
            "kind": "photo",
            "key": "p:1:weight",
            "mime": "image/jpeg",
            "size_bytes": len(data),
            "sha256": hashlib.sha256(data).hexdigest(),
        },
    ).json()
    c.put(
        f"/v1/uploads/{started['upload_id']}", headers={**DEV, "Content-Range": "bytes 0-249/500"}, content=data[:250]
    )
    assert c.delete(f"/v1/athletes/{uid}", headers=ADM).json() == {"erased": True, "media_files_removed": 0}
    assert not list((tmp_path / "media" / uid).glob("*.part")) if (tmp_path / "media" / uid).exists() else True
