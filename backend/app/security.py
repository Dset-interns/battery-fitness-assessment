"""Scoped API keys. No login for the assessor (ruling C18): the phone holds a key, the server holds the scopes."""

from __future__ import annotations

import hashlib
import hmac
from typing import Any

from fastapi import HTTPException, Request, Security
from fastapi.security import APIKeyHeader
from sqlalchemy import select

from .config import Settings
from .models import DeviceToken

SCOPES = ("device", "export", "admin")


SCHEME = "ApiKeyAuth"
SCHEME_DESCRIPTION = (
    "Send the key in the `X-API-Key` header. Two kinds of key are accepted.\n\n"
    "* **Shared scoped keys**, configured on the server (`BFA_KEYS=key:scope,...`). Scopes: `device` (the assessor's app: sync, media, resumable "
    "uploads, registering the phone's signing key), `export` (read the de-identified zone only) and `admin` (everything, including identified data, "
    "withdrawal of consent, retention purge, issuing and revoking device tokens and replacing a signing key). `admin` passes every scope check.\n"
    "* **Per-device tokens**, issued once by an admin (`POST /v1/admin/devices`, shown once, stored only as a SHA-256). A token has scope `device` and is "
    "bound to one device: using it for another device's id is refused with 403. Revoking a device's tokens (`DELETE /v1/admin/devices/{device_id}/tokens`) "
    "stops them at once.\n\n"
    "Responses: 401 key missing or not valid; 403 the key's scope does not allow this operation, or a device token was used for another device; "
    "503 the server has no keys configured."
)


# The one security scheme of the API; FastAPI turns it into components.securitySchemes.ApiKeyAuth.
API_KEY = APIKeyHeader(name="X-API-Key", scheme_name=SCHEME, description=SCHEME_DESCRIPTION, auto_error=False)


def parse_keys(raw: str) -> dict[str, str]:
    out: dict[str, str] = {}
    for part in raw.split(","):
        part = part.strip()
        if ":" in part:
            key, scope = part.rsplit(":", 1)
            if key and scope in SCOPES:
                out[key] = scope
    return out


def token_hash(token: str) -> str:
    return hashlib.sha256(token.encode("utf-8")).hexdigest()


def _device_for_token(request: Request, token: str) -> str | None:
    """The device a per-device token belongs to, if it is a live token. Only the SHA-256 of a token is stored."""
    db = request.app.state.db.open()
    try:
        row = db.scalar(
            select(DeviceToken).where(DeviceToken.token_sha256 == token_hash(token), DeviceToken.revoked_at.is_(None))
        )
        return row.device_id if row else None
    finally:
        db.close()


def bound_device(request: Request) -> str | None:
    """The device a per-device token ties this request to, or None for a shared key. A request for another device is
    refused by the caller.
    """
    return getattr(request.state, "device_id", None)


def require(
    *allowed: str,
) -> Any:  # Any: FastAPI's Depends() is typed as returning Any, so it can sit in a route's dependencies=[...]
    """Dependency: the key must carry one of the allowed scopes. admin always passes."""

    def check(request: Request, x_api_key: str | None = Security(API_KEY)) -> str:
        settings: Settings = request.app.state.settings
        keys = parse_keys(settings.api_keys)
        request.state.device_id = None
        scope: str | None = None
        if x_api_key:
            for k, s in keys.items():
                if hmac.compare_digest(k, x_api_key):
                    scope = s
            if scope is None:  # not a shared key: a per-device token?
                dev = _device_for_token(request, x_api_key)
                if dev is not None:
                    scope, request.state.device_id = "device", dev
        if not keys and scope is None:
            if settings.dev_open:
                return "admin"
            raise HTTPException(503, "Server has no API keys configured (set BFA_KEYS)")
        if scope is None:
            raise HTTPException(401, "Missing or invalid API key", headers={"WWW-Authenticate": "ApiKey"})
        if scope != "admin" and scope not in allowed:
            raise HTTPException(403, f"This key cannot use this endpoint (scope {scope})")
        return scope

    # Security(...) rather than Depends(...) so that FastAPI itself writes the ApiKeyAuth scheme and each operation's
    # required scope into the OpenAPI document.
    return Security(check, scopes=list(allowed) or ["admin"])
