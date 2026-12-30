"""Per-device credentials, the verification of signed declarations at sync, and the resumable, hash-confirmed upload."""

from __future__ import annotations

import base64
import hashlib
import json
import os
from pathlib import Path
from typing import Any

import pytest
from cryptography.hazmat.primitives import hashes
from cryptography.hazmat.primitives.asymmetric import ec
from cryptography.hazmat.primitives.serialization import Encoding, PublicFormat

from conftest import ADM, DEV, athlete, attempt, batch, database
from fastapi.testclient import TestClient
from httpx import Response

DEVICE = "device-000001"
OTHER = "device-000002"


def b64(x: bytes) -> str:
    return base64.b64encode(x).decode()


class Phone:
    """A phone with a software key standing in for its Keystore key."""

    def __init__(self) -> None:
        self.key = ec.generate_private_key(ec.SECP256R1())
        self.pub = b64(self.key.public_key().public_bytes(Encoding.X962, PublicFormat.UncompressedPoint))

    def declaration(
        self,
        video: bytes,
        *,
        athlete_id: str = "1",
        test: str = "sit_ups",
        attempt_no: int = 1,
        size: int | None = None,
        sha: str | None = None,
        tamper: bool = False,
        signed: bool = True,
        reason: str = "",
    ) -> dict[str, Any]:
        if not signed:
            return {"signed": False, "reason": reason or "NO_BRIDGE"}
        doc = {
            "v": 1,
            "athlete": athlete_id,
            "test": test,
            "attempt": attempt_no,
            "recorded_at": "2026-12-05T09:00:00.000Z",
            "build": "0.2.0",
            "declared": {"athlete_or_guardian": True, "assessor": "A. Coach", "minor": False, "text": "t"},
            "video": {
                "sha256": sha or hashlib.sha256(video).hexdigest(),
                "bytes": size if size is not None else len(video),
                "mime": "video/webm",
                "duration_s": 12.0,
            },
            "gps": {"no_fix": "consent_not_given"},
        }
        canonical = json.dumps(doc, sort_keys=True, separators=(",", ":")).encode()
        sig = self.key.sign(canonical, ec.ECDSA(hashes.SHA256()))
        if tamper:
            canonical = canonical.replace(b'"attempt":1', b'"attempt":2')
        return {"signed": True, "canonical": canonical.decode(), "signature_der": b64(sig), "public_key_raw": self.pub}


def register(client: TestClient, phone: Phone, device: str = DEVICE, headers: dict[str, str] = DEV) -> Response:
    r: Response = client.put(
        f"/v1/devices/{device}/signing-key",
        json={"public_key_raw": phone.pub, "alias": "bfa_declaration_v1", "hardware_backed": True},
        headers=headers,
    )
    return r


def sync_with(
    client: TestClient, video: bytes, phone: Phone, headers: dict[str, str] = DEV, device: str = DEVICE, **decl_kw: Any
) -> str:
    at = attempt(1, 22, unit="reps", key="v:1:sit_ups:1:abc")
    at["video"] = {"key": "v:1:sit_ups:1:abc", "duration_s": 12.0, "size_bytes": len(video)}
    at["declaration"] = phone.declaration(video, **decl_kw)
    r = client.post(
        "/v1/sync",
        json=batch([athlete()], [{"athlete_local_id": "1", "test_key": "sit_ups", "attempts": [at]}], device=device),
        headers=headers,
    )
    assert r.status_code == 200, r.text
    uid: str = r.json()["athlete_uids"]["1"]
    return uid


def upload(
    client: TestClient,
    uid: str,
    video: bytes,
    headers: dict[str, str] = DEV,
    chunk: int = 1000,
    key: str = "v:1:sit_ups:1:abc",
) -> Response:
    st: Response = client.post(
        "/v1/uploads",
        json={
            "athlete_uid": uid,
            "test_key": "sit_ups",
            "kind": "video",
            "key": key,
            "attempt_id": "v:1:sit_ups:1:abc",
            "mime": "video/webm",
            "size_bytes": len(video),
            "sha256": hashlib.sha256(video).hexdigest(),
        },
        headers=headers,
    )
    return st


def send_chunks(
    client: TestClient,
    up_id: str,
    video: bytes,
    headers: dict[str, str] = DEV,
    chunk: int = 1000,
    start: int = 0,
    stop: int | None = None,
) -> Response | None:
    end = len(video) if stop is None else stop
    last: Response | None = None
    for a in range(start, end, chunk):
        b = min(a + chunk, len(video)) - 1
        last = client.put(
            f"/v1/uploads/{up_id}",
            content=video[a : b + 1],
            headers={**headers, "Content-Range": f"bytes {a}-{b}/{len(video)}"},
        )
        assert last.status_code == 200, last.text
    return last


VIDEO = bytes(range(256)) * 20  # 5120 bytes


class TestDeviceTokens:
    def test_the_admin_issues_a_token_that_works_only_for_its_device_and_is_stored_hashed(
        self, client: TestClient
    ) -> None:
        r = client.post("/v1/admin/devices", json={"device_id": DEVICE, "label": "Narzo"}, headers=ADM)
        tok = r.json()["token"]
        assert len(tok) >= 40
        h = {"X-API-Key": tok}
        assert client.post("/v1/sync", json=batch([athlete()], device=DEVICE), headers=h).status_code == 200
        assert client.post("/v1/sync", json=batch([athlete()], device=OTHER), headers=h).status_code == 403
        db = database(client).open()
        from app.models import DeviceToken

        stored = db.query(DeviceToken).one().token_sha256
        db.close()
        assert stored == hashlib.sha256(tok.encode()).hexdigest() and tok not in stored

    def test_a_revoked_token_stops_working(self, client: TestClient) -> None:
        tok = client.post("/v1/admin/devices", json={"device_id": DEVICE}, headers=ADM).json()["token"]
        assert client.delete(f"/v1/admin/devices/{DEVICE}/tokens", headers=ADM).json() == {"revoked": 1}
        assert client.post("/v1/sync", json=batch([athlete()]), headers={"X-API-Key": tok}).status_code == 401

    def test_a_device_token_cannot_reach_admin_or_export(self, client: TestClient) -> None:
        tok = client.post("/v1/admin/devices", json={"device_id": DEVICE}, headers=ADM).json()["token"]
        assert client.get("/v1/stats", headers={"X-API-Key": tok}).status_code == 403
        assert (
            client.post("/v1/admin/devices", json={"device_id": OTHER}, headers={"X-API-Key": tok}).status_code == 403
        )

    def test_only_the_admin_issues_tokens(self, client: TestClient) -> None:
        assert client.post("/v1/admin/devices", json={"device_id": DEVICE}, headers=DEV).status_code == 403
        assert client.post("/v1/admin/devices", json={"device_id": DEVICE}).status_code == 401

    def test_an_unknown_token_is_refused(self, client: TestClient) -> None:
        assert client.post("/v1/sync", json=batch([athlete()]), headers={"X-API-Key": "nope"}).status_code == 401


class TestSigningKey:
    def test_the_first_key_is_pinned_and_the_same_key_again_is_fine(self, client: TestClient) -> None:
        p = Phone()
        assert register(client, p).status_code == 200
        assert register(client, p).status_code == 200

    def test_a_different_key_is_refused_until_an_admin_replaces_it(self, client: TestClient) -> None:
        p, q = Phone(), Phone()
        register(client, p)
        r = register(client, q)
        assert r.status_code == 409 and "KEY_ROTATION_REQUIRES_ADMIN" in r.text
        assert (
            client.post(
                f"/v1/admin/devices/{DEVICE}/signing-key", json={"public_key_raw": q.pub}, headers=ADM
            ).status_code
            == 200
        )
        assert register(client, q).status_code == 200
        assert register(client, p).status_code == 409  # the old key is revoked, not simply allowed beside the new one

    @pytest.mark.parametrize(
        "bad",
        ["", "not base64!!", b64(b"\x04" + b"\x00" * 64), b64(b"\x02" + b"\x01" * 32), b64(b"\x04" + b"\x01" * 10)],
    )
    def test_a_key_that_is_not_a_p256_point_is_refused(self, client: TestClient, bad: str) -> None:
        assert (
            client.put(f"/v1/devices/{DEVICE}/signing-key", json={"public_key_raw": bad}, headers=DEV).status_code
            == 422
        )

    def test_a_token_registers_only_its_own_devices_key(self, client: TestClient) -> None:
        tok = client.post("/v1/admin/devices", json={"device_id": DEVICE}, headers=ADM).json()["token"]
        assert register(client, Phone(), device=OTHER, headers={"X-API-Key": tok}).status_code == 403


class TestDeclarationVerifiedAtSync:
    def verdict(self, client: TestClient, uid: str) -> tuple[bool | None, str, str | None]:
        db = database(client).open()
        from app.models import Attempt

        a = db.query(Attempt).filter(Attempt.athlete_uid == uid).one()
        out = (a.declaration_ok, a.declaration_reason, a.video_sha256)
        db.close()
        return out

    def test_a_declaration_signed_by_the_registered_key_and_naming_the_attempt_is_ok(self, client: TestClient) -> None:
        p = Phone()
        register(client, p)
        uid = sync_with(client, VIDEO, p)
        assert self.verdict(client, uid) == (True, "", hashlib.sha256(VIDEO).hexdigest())

    def test_a_key_the_device_never_registered_is_not_ok(self, client: TestClient) -> None:
        p = Phone()
        assert self.verdict(client, sync_with(client, VIDEO, p))[:2] == (False, "KEY_NOT_REGISTERED")

    def test_another_devices_key_is_not_ok_for_this_one(self, client: TestClient) -> None:
        mine, theirs = Phone(), Phone()
        register(client, mine)
        register(client, theirs, device=OTHER)
        assert self.verdict(client, sync_with(client, VIDEO, theirs))[:2] == (False, "KEY_NOT_REGISTERED")

    def test_a_declaration_altered_after_signing_is_not_ok(self, client: TestClient) -> None:
        p = Phone()
        register(client, p)
        assert self.verdict(client, sync_with(client, VIDEO, p, tamper=True))[:2] == (False, "SIGNATURE_BAD_SIGNATURE")

    def test_a_declaration_for_another_attempt_or_test_or_athlete_is_not_ok(self, client: TestClient) -> None:
        p = Phone()
        register(client, p)
        for kw in ({"attempt_no": 2}, {"test": "height"}, {"athlete_id": "9"}):
            c = client  # a fresh sync each time on the same app: the attempt row is updated
            uid = sync_with(c, VIDEO, p, **kw)
            assert self.verdict(c, uid)[:2] == (False, "DECLARATION_MISMATCH"), kw

    def test_a_declaration_whose_size_is_not_the_videos_is_not_ok(self, client: TestClient) -> None:
        p = Phone()
        register(client, p)
        assert self.verdict(client, sync_with(client, VIDEO, p, size=len(VIDEO) + 1))[:2] == (
            False,
            "DECLARATION_MISMATCH",
        )

    def test_an_unsigned_declaration_says_why(self, client: TestClient) -> None:
        p = Phone()
        assert self.verdict(client, sync_with(client, VIDEO, p, signed=False, reason="KEY_INVALIDATED"))[:2] == (
            False,
            "UNSIGNED_KEY_INVALIDATED",
        )

    def test_a_video_attempt_with_no_declaration_is_not_ok_and_an_attempt_with_no_video_needs_none(
        self, client: TestClient
    ) -> None:
        at = attempt(1, 22, unit="reps")
        at["video"] = {"key": "k", "size_bytes": 10}
        uid = client.post(
            "/v1/sync",
            json=batch([athlete()], [{"athlete_local_id": "1", "test_key": "sit_ups", "attempts": [at]}]),
            headers=DEV,
        ).json()["athlete_uids"]["1"]
        assert self.verdict(client, uid)[:2] == (False, "NO_DECLARATION")
        c2 = client
        at2 = attempt(2, 20, unit="reps", key="plain")
        uid2 = c2.post(
            "/v1/sync",
            json=batch([athlete(local_id="2")], [{"athlete_local_id": "2", "test_key": "sit_ups", "attempts": [at2]}]),
            headers=DEV,
        ).json()["athlete_uids"]["2"]
        assert self.verdict(c2, uid2)[:2] == (None, "")

    def test_structured_reasons_are_stored(self, client: TestClient) -> None:
        at = attempt(1, 22, unit="reps", conf="AMBER")
        at["reasons"] = [{"code": "FRAME_RATE_LOW", "params": {"fps": 28}}]
        uid = client.post(
            "/v1/sync",
            json=batch([athlete()], [{"athlete_local_id": "1", "test_key": "sit_ups", "attempts": [at]}]),
            headers=DEV,
        ).json()["athlete_uids"]["1"]
        db = database(client).open()
        from app.models import Attempt

        assert db.query(Attempt).filter(Attempt.athlete_uid == uid).one().reasons == [
            {"code": "FRAME_RATE_LOW", "params": {"fps": 28}}
        ]
        db.close()


class TestResumableUpload:
    def ready(self, client: TestClient, video: bytes = VIDEO) -> tuple[Phone, str]:
        p = Phone()
        register(client, p)
        return p, sync_with(client, video, p)

    def test_chunks_then_complete_confirms_the_hash_and_size_and_stores_the_file(
        self, client: TestClient, tmp_path: Path
    ) -> None:
        p, uid = self.ready(client)
        st = upload(client, uid, VIDEO).json()
        assert st["offset"] == 0 and st["status"] == "open"
        send_chunks(client, st["upload_id"], VIDEO)
        c = client.post(f"/v1/uploads/{st['upload_id']}/complete", headers=DEV)
        assert c.status_code == 200
        assert c.json() == {
            "key": "v:1:sit_ups:1:abc",
            "kind": "video",
            "size_bytes": len(VIDEO),
            "sha256": hashlib.sha256(VIDEO).hexdigest(),
            "confirmed": True,
        }
        db = database(client).open()
        from app.models import Media

        m = db.query(Media).one()
        path = m.path
        db.close()
        assert open(path, "rb").read() == VIDEO
        assert (
            client.post(f"/v1/uploads/{st['upload_id']}/complete", headers=DEV).json()["confirmed"] is True
        )  # asking again is harmless

    def test_resume_after_a_break_continues_from_the_offset(self, client: TestClient) -> None:
        p, uid = self.ready(client)
        up = upload(client, uid, VIDEO).json()["upload_id"]
        send_chunks(client, up, VIDEO, stop=2000)
        assert client.get(f"/v1/uploads/{up}", headers=DEV).json()["offset"] == 2000
        again = upload(client, uid, VIDEO).json()  # starting again with the same key finds the same upload
        assert again["upload_id"] == up and again["offset"] == 2000
        send_chunks(client, up, VIDEO, start=2000)
        assert client.post(f"/v1/uploads/{up}/complete", headers=DEV).json()["confirmed"] is True

    def test_a_chunk_sent_twice_is_harmless_and_one_out_of_order_is_refused_with_the_offset(
        self, client: TestClient
    ) -> None:
        p, uid = self.ready(client)
        up = upload(client, uid, VIDEO).json()["upload_id"]
        send_chunks(client, up, VIDEO, stop=2000)
        again = client.put(
            f"/v1/uploads/{up}", content=VIDEO[0:1000], headers={**DEV, "Content-Range": f"bytes 0-999/{len(VIDEO)}"}
        )
        assert again.status_code == 200 and again.json()["offset"] == 2000
        skip = client.put(
            f"/v1/uploads/{up}",
            content=VIDEO[3000:4000],
            headers={**DEV, "Content-Range": f"bytes 3000-3999/{len(VIDEO)}"},
        )
        assert skip.status_code == 409 and skip.headers["Upload-Offset"] == "2000"

    def test_one_flipped_byte_is_caught_at_the_end_and_nothing_is_kept(self, client: TestClient) -> None:
        p, uid = self.ready(client)
        up = upload(client, uid, VIDEO).json()["upload_id"]
        bad = bytearray(VIDEO)
        bad[2500] ^= 1
        send_chunks(client, up, bytes(bad))
        c = client.post(f"/v1/uploads/{up}/complete", headers=DEV)
        assert c.status_code == 422 and "HASH_MISMATCH" in c.text
        assert (
            client.get(f"/v1/uploads/{up}", headers=DEV).json()["offset"] == 0
        )  # the partial file is gone: start again
        db = database(client).open()
        from app.models import Media

        assert db.query(Media).count() == 0
        db.close()

    def test_complete_before_all_bytes_have_arrived_is_refused(self, client: TestClient) -> None:
        p, uid = self.ready(client)
        up = upload(client, uid, VIDEO).json()["upload_id"]
        send_chunks(client, up, VIDEO, stop=1000)
        c = client.post(f"/v1/uploads/{up}/complete", headers=DEV)
        assert c.status_code == 409 and "INCOMPLETE" in c.text

    def test_a_video_whose_hash_is_not_the_one_in_the_signed_declaration_is_refused_at_the_start(
        self, client: TestClient
    ) -> None:
        p, uid = self.ready(client)
        other = b"x" * 5120
        r = upload(client, uid, other)
        assert r.status_code == 422 and "DECLARATION_MISMATCH" in r.text

    def test_a_video_with_no_verified_declaration_is_refused(self, client: TestClient) -> None:
        p = Phone()  # the key was never registered
        uid = sync_with(client, VIDEO, p)
        r = upload(client, uid, VIDEO)
        assert r.status_code == 422 and "DECLARATION_NOT_VERIFIED" in r.text and "KEY_NOT_REGISTERED" in r.text

    def test_an_unsigned_video_is_refused(self, client: TestClient) -> None:
        p = Phone()
        uid = sync_with(client, VIDEO, p, signed=False)
        assert "UNSIGNED_NO_BRIDGE" in upload(client, uid, VIDEO).text

    def test_a_video_needs_its_attempt_and_the_attempt_must_exist(self, client: TestClient) -> None:
        p, uid = self.ready(client)
        r = client.post(
            "/v1/uploads",
            json={
                "athlete_uid": uid,
                "test_key": "sit_ups",
                "kind": "video",
                "key": "k",
                "size_bytes": 10,
                "sha256": "a" * 64,
            },
            headers=DEV,
        )
        assert r.status_code == 422
        r = client.post(
            "/v1/uploads",
            json={
                "athlete_uid": uid,
                "test_key": "sit_ups",
                "kind": "video",
                "key": "k",
                "attempt_id": "nope",
                "size_bytes": 10,
                "sha256": "a" * 64,
            },
            headers=DEV,
        )
        assert r.status_code == 404

    def test_an_unknown_athlete_a_bad_hash_and_a_too_large_file_are_refused(self, client: TestClient) -> None:
        p, uid = self.ready(client)
        base = {"test_key": "sit_ups", "kind": "photo", "key": "p", "size_bytes": 10, "sha256": "a" * 64}
        assert client.post("/v1/uploads", json={**base, "athlete_uid": "nope"}, headers=DEV).status_code == 404
        assert (
            client.post("/v1/uploads", json={**base, "athlete_uid": uid, "sha256": "ZZ"}, headers=DEV).status_code
            == 422
        )
        assert (
            client.post(
                "/v1/uploads", json={**base, "athlete_uid": uid, "size_bytes": 301 * 1048576}, headers=DEV
            ).status_code
            == 413
        )

    def test_a_malformed_range_or_a_body_of_the_wrong_length_is_refused(self, client: TestClient) -> None:
        p, uid = self.ready(client)
        up = upload(client, uid, VIDEO).json()["upload_id"]
        assert client.put(f"/v1/uploads/{up}", content=b"x", headers=DEV).status_code == 400
        assert (
            client.put(
                f"/v1/uploads/{up}", content=b"x" * 10, headers={**DEV, "Content-Range": f"bytes 0-99/{len(VIDEO)}"}
            ).status_code
            == 400
        )
        assert (
            client.put(
                f"/v1/uploads/{up}", content=b"x" * 10, headers={**DEV, "Content-Range": "bytes 0-9/999"}
            ).status_code
            == 400
        )

    def test_a_token_of_another_device_cannot_touch_the_upload(self, client: TestClient) -> None:
        p, uid = self.ready(client)
        up = upload(client, uid, VIDEO).json()["upload_id"]
        other = client.post("/v1/admin/devices", json={"device_id": OTHER}, headers=ADM).json()["token"]
        h = {"X-API-Key": other}
        assert client.get(f"/v1/uploads/{up}", headers=h).status_code == 403
        assert (
            client.put(
                f"/v1/uploads/{up}", content=VIDEO[:1000], headers={**h, "Content-Range": f"bytes 0-999/{len(VIDEO)}"}
            ).status_code
            == 403
        )
        assert client.post(f"/v1/uploads/{up}/complete", headers=h).status_code == 403
        assert upload(client, uid, VIDEO, headers=h).status_code == 403

    def test_a_photo_needs_no_declaration_but_is_still_hash_checked(self, client: TestClient) -> None:
        p, uid = self.ready(client)
        photo = b"\xff\xd8" + b"p" * 300
        st = client.post(
            "/v1/uploads",
            json={
                "athlete_uid": uid,
                "test_key": "height",
                "kind": "photo",
                "key": "p:1:weight",
                "mime": "image/jpeg",
                "size_bytes": len(photo),
                "sha256": hashlib.sha256(photo).hexdigest(),
            },
            headers=DEV,
        ).json()
        send_chunks(client, st["upload_id"], photo, chunk=200)
        assert client.post(f"/v1/uploads/{st['upload_id']}/complete", headers=DEV).json()["confirmed"] is True

    def test_the_same_file_again_after_it_is_stored_is_answered_already_stored(self, client: TestClient) -> None:
        p, uid = self.ready(client)
        up = upload(client, uid, VIDEO).json()["upload_id"]
        send_chunks(client, up, VIDEO)
        client.post(f"/v1/uploads/{up}/complete", headers=DEV)
        db = database(client).open()
        from app.models import Upload

        db.query(Upload).delete()
        db.commit()
        db.close()  # the session record is gone, the stored file is not
        r = upload(client, uid, VIDEO)
        assert r.status_code == 409 and "ALREADY_STORED" in r.text

    def test_the_partial_file_does_not_end_up_in_the_media_folder_under_its_final_name(
        self, client: TestClient, tmp_path: Path
    ) -> None:
        p, uid = self.ready(client)
        up = upload(client, uid, VIDEO).json()["upload_id"]
        send_chunks(client, up, VIDEO, stop=2000)
        files = os.listdir(os.path.join(str(tmp_path / "media"), uid))
        assert files == [up + ".part"]
