import os

os.environ["BFA_AUTOSTART"] = "0"  # do not build the module-level app on import
os.environ["BFA_ALLOW_PLAINTEXT_IDS"] = (
    "1"  # the tests build many apps with no data key; the one test of the refusal passes allow_plaintext_ids=False
)

import datetime as dt  # noqa: E402
from collections.abc import Callable  # noqa: E402
from pathlib import Path  # noqa: E402
from typing import Any, cast  # noqa: E402

import pytest  # noqa: E402
from fastapi import FastAPI  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402

from app.config import Settings  # noqa: E402
from app.db import Database  # noqa: E402
from app.main import create_app  # noqa: E402

MakeClient = Callable[..., TestClient]
Json = dict[str, Any]
KEYS = "dk:device,ek:export,ak:admin"
DEV, EXP, ADM = {"X-API-Key": "dk"}, {"X-API-Key": "ek"}, {"X-API-Key": "ak"}


@pytest.fixture
def make_client(tmp_path: Path) -> MakeClient:
    def build(**over: Any) -> TestClient:
        base: dict[str, Any] = dict(
            database_url="sqlite:///:memory:",
            api_keys=KEYS,
            pseudonym_secret="test-secret",
            media_dir=str(tmp_path / "media"),
            dev_open=False,
        )
        base.update(over)
        return TestClient(create_app(Settings(**base)))

    return build


def database(client: TestClient) -> Database:
    """The app's Database behind a test client (TestClient.app is typed as a bare ASGI callable)."""
    db: Database = cast(FastAPI, client.app).state.db
    return db


@pytest.fixture
def client(make_client: MakeClient) -> TestClient:
    return make_client()


def consent(
    minor: bool = False,
    rel: str = "self",
    parent_height: bool = False,
    signer: str = "Riya Aggarwal",
    at: str = "2026-11-09T10:00:00Z",
    **items: bool,
) -> Json:
    it = {"assess": True, "video": True, "data": True, "parent_height": parent_height}
    it.update(items)
    return {
        "version": 1,
        "signed_at": at,
        "signer_name": signer,
        "relationship": rel,
        "minor": minor,
        "items": it,
        "assessor": "P. Menon",
        "signature_png_base64": None,
    }


def athlete(
    local_id: str = "1",
    name: str = "Riya Aggarwal",
    age: int = 20,
    gender: str = "F",
    school: str = "DPS R.K. Puram",
    id_type: str = "LOCAL",
    id_number: str = "",
    cons: Json | None = None,
    **kw: Any,
) -> Json:
    a = {
        "local_id": local_id,
        "name": name,
        "age_years": age,
        "gender": gender,
        "school": school,
        "id_type": id_type,
        "id_number": id_number,
        "assessment_date": "2026-11-09",
        "consent": cons or consent(),
    }
    a.update(kw)
    return a


def attempt(
    n: int,
    value: float | None,
    valid: bool = True,
    conf: str = "GREEN",
    unit: str = "cm",
    key: str | None = None,
    **kw: Any,
) -> Json:
    a = {
        "attempt_id": key or f"v:1:t:{n}",
        "attempt_no": n,
        "valid": valid,
        "value": value if valid else None,
        "unit": unit,
        "confidence": conf,
        "method": "AI method text with Riya Aggarwal inside",
        "audit": [{"label": "x", "detail": "y", "valid": valid}],
    }
    a.update(kw)
    return a


def batch(athletes: Any, results: Any = (), device: str = "device-000001") -> Json:
    return {
        "device_id": device,
        "assessor": "P. Menon",
        "app_version": "test",
        "sent_at": "2026-11-09T10:05:00Z",
        "athletes": list(athletes),
        "results": list(results),
    }


def store_photo(
    client: TestClient,
    uid: str,
    data: bytes = bytes([0xFF, 0xD8]) + b"p" * 300,
    key: str = "p:1:weight",
    headers: dict[str, str] | None = None,
) -> Any:
    """Store one photo through the resumable route (a photo needs no declaration, only its hash). Returns the completion
    response.
    """
    import hashlib

    h = headers if headers is not None else DEV
    st = client.post(
        "/v1/uploads",
        json={
            "athlete_uid": uid,
            "test_key": "weight",
            "kind": "photo",
            "key": key,
            "mime": "image/jpeg",
            "size_bytes": len(data),
            "sha256": hashlib.sha256(data).hexdigest(),
        },
        headers=h,
    ).json()
    client.put(
        f"/v1/uploads/{st['upload_id']}",
        content=data,
        headers={**h, "Content-Range": f"bytes 0-{len(data) - 1}/{len(data)}"},
    )
    return client.post(f"/v1/uploads/{st['upload_id']}/complete", headers=h)
