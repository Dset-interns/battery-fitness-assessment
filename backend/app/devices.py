"""Per-device credentials: an API token for each phone, and the public half of the signing key held in its Android Keystore.

* A token is issued by an admin, shown once, and only its SHA-256 is kept. A request with a device token can only act for that device.
* The signing key is registered once by the phone (trust on first registration). A different key for the same device is refused unless an admin
  replaces it: a stolen token cannot swap the key that signatures are checked against. Revoking a key makes every declaration it signed unverifiable
  from then on (the declarations already stored keep the verdict they got when they arrived).
"""

from __future__ import annotations

import base64
import binascii
import secrets
from collections.abc import Iterator

from cryptography.hazmat.primitives.asymmetric import ec
from fastapi import APIRouter, Depends, HTTPException, Request
from sqlalchemy import select
from sqlalchemy.orm import Session

from . import schemas
from .models import Device, DeviceKey, DeviceToken, utcnow
from .security import bound_device, require, token_hash


def get_session(request: Request) -> Iterator[Session]:
    yield from request.app.state.db.session()


def parse_public_key(b64: str) -> bytes:
    """The 65-byte uncompressed P-256 point, or a 422 saying why not."""
    try:
        raw = base64.b64decode(b64, validate=True)
    except (binascii.Error, ValueError):
        raise HTTPException(422, "public_key_raw is not base64")
    if len(raw) != 65 or raw[0] != 4:
        raise HTTPException(422, "public_key_raw must be the 65-byte uncompressed P-256 point (0x04 || X || Y)")
    try:
        ec.EllipticCurvePublicKey.from_encoded_point(ec.SECP256R1(), raw)
    except ValueError:
        raise HTTPException(422, "public_key_raw is not a point on the P-256 curve")
    return raw


def active_keys(s: Session, device_id: str) -> list[DeviceKey]:
    return list(s.scalars(select(DeviceKey).where(DeviceKey.device_id == device_id, DeviceKey.revoked_at.is_(None))))


def ensure_device(s: Session, device_id: str) -> Device:
    dev = s.get(Device, device_id)
    if dev is None:
        dev = Device(id=device_id, first_seen=utcnow())
        s.add(dev)
        s.flush()
    return dev


def check_bound(request: Request, device_id: str) -> None:
    """A per-device token may only be used for its own device."""
    b = bound_device(request)
    if b is not None and b != device_id:
        raise HTTPException(403, "This token belongs to another device")


router = APIRouter(tags=["devices"])


@router.put(
    "/v1/devices/{device_id}/signing-key",
    response_model=schemas.SigningKeyOut,
    dependencies=[require("device")],
    summary="Register the public half of the phone's signing key",
)
def register_signing_key(
    device_id: str, body: schemas.SigningKeyIn, request: Request, s: Session = Depends(get_session)
) -> schemas.SigningKeyOut:
    """Trust on first registration: the first key is pinned; the same key again is a no-op; a different key is refused (409) until an admin replaces it."""
    check_bound(request, device_id)
    parse_public_key(body.public_key_raw)
    ensure_device(s, device_id)
    live = active_keys(s, device_id)
    same = next((k for k in live if k.public_key_raw == body.public_key_raw), None)
    if same is None and live:
        raise HTTPException(409, "KEY_ROTATION_REQUIRES_ADMIN: this device already has a registered signing key")
    if same is None:
        same = DeviceKey(
            device_id=device_id,
            public_key_raw=body.public_key_raw,
            alias=body.alias,
            hardware_backed=body.hardware_backed,
        )
        s.add(same)
        s.commit()
    return schemas.SigningKeyOut(
        device_id=device_id,
        public_key_raw=same.public_key_raw,
        alias=same.alias,
        hardware_backed=same.hardware_backed,
        registered_at=same.registered_at,
    )


@router.post(
    "/v1/admin/devices",
    response_model=schemas.DeviceTokenOut,
    dependencies=[require()],
    tags=["admin"],
    summary="Issue a per-device API token (shown once)",
)
def issue_token(body: schemas.DeviceIssue, s: Session = Depends(get_session)) -> schemas.DeviceTokenOut:
    ensure_device(s, body.device_id)
    token = secrets.token_urlsafe(32)
    s.add(DeviceToken(device_id=body.device_id, token_sha256=token_hash(token), label=body.label))
    s.commit()
    return schemas.DeviceTokenOut(device_id=body.device_id, token=token)


@router.delete(
    "/v1/admin/devices/{device_id}/tokens",
    dependencies=[require()],
    tags=["admin"],
    summary="Revoke every token of a device",
)
def revoke_tokens(device_id: str, s: Session = Depends(get_session)) -> dict[str, int]:
    n = 0
    for t in s.scalars(select(DeviceToken).where(DeviceToken.device_id == device_id, DeviceToken.revoked_at.is_(None))):
        t.revoked_at = utcnow()
        n += 1
    s.commit()
    return {"revoked": n}


@router.post(
    "/v1/admin/devices/{device_id}/signing-key",
    response_model=schemas.SigningKeyOut,
    dependencies=[require()],
    tags=["admin"],
    summary="Replace a device's signing key (revokes the old one)",
)
def replace_signing_key(
    device_id: str, body: schemas.SigningKeyIn, s: Session = Depends(get_session)
) -> schemas.SigningKeyOut:
    parse_public_key(body.public_key_raw)
    ensure_device(s, device_id)
    for k in active_keys(s, device_id):
        if k.public_key_raw != body.public_key_raw:
            k.revoked_at = utcnow()
    row = s.scalar(
        select(DeviceKey).where(DeviceKey.device_id == device_id, DeviceKey.public_key_raw == body.public_key_raw)
    )
    if row is None:
        row = DeviceKey(
            device_id=device_id,
            public_key_raw=body.public_key_raw,
            alias=body.alias,
            hardware_backed=body.hardware_backed,
        )
        s.add(row)
    else:
        row.revoked_at = None
    s.commit()
    return schemas.SigningKeyOut(
        device_id=device_id,
        public_key_raw=row.public_key_raw,
        alias=row.alias,
        hardware_backed=row.hardware_backed,
        registered_at=row.registered_at,
    )
