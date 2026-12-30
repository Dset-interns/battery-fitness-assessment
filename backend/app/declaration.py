"""Server-side check of the signed declaration that comes with each recording.

The phone signs the exact canonical bytes of a small JSON document (who declared what about which video, with the
video's SHA-256 inside)
with an ECDSA P-256 key held in its Android Keystore. The server holds the matching public key for each device and
verifies those same bytes,
then reads them. It never rebuilds the canonical form, so the two languages cannot disagree about it. Verification fails
closed: anything that is
not a valid signature by the registered key over bytes that parse into a well-formed declaration is rejected with a
reason.
"""

from __future__ import annotations

import base64
import binascii
import hashlib
import json
import re
from dataclasses import dataclass
from typing import Any, Optional

from cryptography.exceptions import InvalidSignature
from cryptography.hazmat.primitives import hashes
from cryptography.hazmat.primitives.asymmetric import ec

DECLARATION_VERSION = 1
_HEX64 = re.compile(r"^[0-9a-f]{64}$")


@dataclass(frozen=True)
class Verified:
    """The outcome of a check: ok, and when not ok the reason (a stable code), and the parsed declaration when ok."""

    ok: bool
    reason: Optional[str] = None
    declaration: Optional[dict[str, Any]] = None


def _reject(reason: str) -> Verified:
    return Verified(ok=False, reason=reason)


def verify_signature(canonical: bytes, signature_der: bytes, public_key_raw: bytes) -> Verified:
    """Is `signature_der` (ASN.1 DER, as the Keystore gives it) a valid ECDSA P-256 / SHA-256 signature of `canonical`?"""
    try:
        key = ec.EllipticCurvePublicKey.from_encoded_point(ec.SECP256R1(), public_key_raw)
    except (ValueError, TypeError):
        return _reject("bad_key")
    try:
        key.verify(signature_der, canonical, ec.ECDSA(hashes.SHA256()))
    except InvalidSignature:
        return _reject("bad_signature")
    except Exception:  # a malformed DER signature raises other errors; none of them may pass
        return _reject("bad_signature")
    return Verified(ok=True)


def parse_declaration(canonical: bytes) -> Verified:
    """Read the signed bytes and check that they are a well-formed declaration of the version this server understands."""
    try:
        doc = json.loads(canonical.decode("utf-8"))
    except (UnicodeDecodeError, ValueError):
        return _reject("not_json")
    if not isinstance(doc, dict):
        return _reject("not_an_object")
    if doc.get("v") != DECLARATION_VERSION:
        return _reject("bad_version")
    video, gps, declared = doc.get("video"), doc.get("gps"), doc.get("declared")
    if not isinstance(video, dict) or not isinstance(video.get("sha256"), str) or not _HEX64.match(video["sha256"]):
        return _reject("bad_video_hash")
    if not isinstance(video.get("bytes"), int) or isinstance(video.get("bytes"), bool) or video["bytes"] <= 0:
        return _reject("bad_video_size")
    if not isinstance(gps, dict) or (("sha256" in gps) == ("no_fix" in gps)):
        return _reject("bad_gps")
    if "sha256" in gps and not (isinstance(gps["sha256"], str) and _HEX64.match(gps["sha256"])):
        return _reject("bad_gps")
    if "no_fix" in gps and not (isinstance(gps["no_fix"], str) and gps["no_fix"].strip()):
        return _reject("bad_gps")
    if (
        not isinstance(declared, dict)
        or declared.get("athlete_or_guardian") is not True
        or not str(declared.get("assessor", "")).strip()
    ):
        return _reject("not_declared")
    for k in ("athlete", "test", "recorded_at", "build"):
        if not isinstance(doc.get(k), str) or not doc[k]:
            return _reject("missing_" + k)
    if not isinstance(doc.get("attempt"), int) or isinstance(doc.get("attempt"), bool) or doc["attempt"] < 1:
        return _reject("bad_attempt")
    return Verified(ok=True, declaration=doc)


def verify_declaration(canonical: bytes, signature_der: bytes, public_key_raw: bytes) -> Verified:
    """Signature first, then the content: an unsigned document is never parsed for meaning."""
    sig = verify_signature(canonical, signature_der, public_key_raw)
    if not sig.ok:
        return sig
    return parse_declaration(canonical)


def check_binding(doc: dict[str, Any], video_sha256: str, video_bytes: int, gps_sha256: Optional[str]) -> list[str]:
    """The declaration against the files actually received. An empty list means they match."""
    problems: list[str] = []
    video = doc["video"]
    if video["sha256"] != video_sha256:
        problems.append("video_hash_mismatch")
    if video["bytes"] != video_bytes:
        problems.append("video_size_mismatch")
    gps = doc["gps"]
    if "sha256" in gps:
        if gps["sha256"] != gps_sha256:
            problems.append("gps_hash_mismatch")
    elif gps_sha256 is not None:
        problems.append("gps_present_but_no_fix_declared")
    return problems


def sha256_hex(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def check_attempt_declaration(
    declaration: dict[str, Any] | None,
    *,
    local_id: str,
    test_key: str,
    attempt_no: int,
    video_bytes: Optional[int],
    registered_keys: list[str],
) -> tuple[Optional[bool], str, Optional[dict[str, Any]]]:
    """The verdict on the declaration that came with one attempt: (ok, reason, parsed document).

    ok is None when there is nothing to check (an attempt with no video and no declaration); False with a stable reason
    when the declaration is
    missing, unsigned, signed by a key the device did not register, does not verify, or describes a different athlete,
    test, attempt or video size.
    """
    if not declaration:
        return (None, "", None) if video_bytes is None else (False, "NO_DECLARATION", None)
    if not declaration.get("signed"):
        return False, ("UNSIGNED_" + str(declaration.get("reason") or "UNKNOWN"))[:60], None
    try:
        canonical = str(declaration["canonical"]).encode("utf-8")
        sig = base64.b64decode(str(declaration["signature_der"]), validate=True)
        pub_b64 = str(declaration["public_key_raw"])
        pub = base64.b64decode(pub_b64, validate=True)
    except (KeyError, binascii.Error, ValueError):
        return False, "MALFORMED_DECLARATION", None
    if pub_b64 not in registered_keys:
        return False, "KEY_NOT_REGISTERED", None
    v = verify_declaration(canonical, sig, pub)
    if not v.ok or v.declaration is None:
        return False, ("SIGNATURE_" + str(v.reason or "INVALID")).upper()[:60], None
    d = v.declaration
    if d.get("athlete") != local_id or d.get("test") != test_key or d.get("attempt") != attempt_no:
        return False, "DECLARATION_MISMATCH", None
    if video_bytes is not None and d["video"]["bytes"] != video_bytes:
        return False, "DECLARATION_MISMATCH", None
    return True, "", d
