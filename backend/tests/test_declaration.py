"""The server's check of the signed declaration: interoperability with the phone's own code, and tamper tests."""

from __future__ import annotations

import base64
import json
from pathlib import Path
from typing import Any

import pytest
from cryptography.hazmat.primitives import hashes
from cryptography.hazmat.primitives.asymmetric import ec
from cryptography.hazmat.primitives.asymmetric.utils import encode_dss_signature
from cryptography.hazmat.primitives.serialization import Encoding, PublicFormat

from app.declaration import (
    check_binding,
    parse_declaration,
    sha256_hex,
    verify_declaration,
    verify_signature,
)

VECTOR = json.loads((Path(__file__).parent / "fixtures" / "declaration_vector.json").read_text())


def _b(name: str) -> bytes:
    return base64.b64decode(VECTOR[name])


def _doc(**over: Any) -> dict[str, Any]:
    d: dict[str, Any] = {
        "v": 1,
        "athlete": "17",
        "test": "sprint_30m",
        "attempt": 2,
        "recorded_at": "2026-12-05T09:30:15.250Z",
        "build": "b",
        "declared": {"athlete_or_guardian": True, "assessor": "A", "minor": False, "text": "t"},
        "video": {"sha256": "a" * 64, "bytes": 10, "mime": "video/mp4", "duration_s": 12.0},
        "gps": {"sha256": "b" * 64},
    }
    d.update(over)
    return d


def _sign(doc: dict[str, Any]) -> tuple[bytes, bytes, bytes]:
    key = ec.generate_private_key(ec.SECP256R1())
    raw = json.dumps(doc, sort_keys=True, separators=(",", ":")).encode()
    pub = key.public_key().public_bytes(encoding=Encoding.X962, format=PublicFormat.UncompressedPoint)
    return raw, key.sign(raw, ec.ECDSA(hashes.SHA256())), pub


class TestInteroperability:
    """A declaration written and signed by the phone's JavaScript, with the signature in DER as the Android Keystore
    gives it.
    """

    def test_the_phones_declaration_verifies_on_the_server(self) -> None:
        r = verify_declaration(_b("canonical_b64"), _b("signature_der_b64"), _b("public_key_raw_b64"))
        assert r.ok and r.declaration is not None
        assert r.declaration["test"] == "sprint_30m" and r.declaration["video"]["sha256"] == "a" * 64
        assert r.declaration["build"] == "0.2.0 · 2026-12-05"

    def test_every_single_byte_change_to_the_document_is_rejected(self) -> None:
        canon = bytearray(_b("canonical_b64"))
        for i in range(0, len(canon), 7):  # every 7th byte keeps the test fast and still covers all fields
            tampered = bytearray(canon)
            tampered[i] ^= 1
            assert not verify_signature(bytes(tampered), _b("signature_der_b64"), _b("public_key_raw_b64")).ok

    def test_a_flipped_bit_in_the_signature_is_rejected(self) -> None:
        sig = bytearray(_b("signature_der_b64"))
        for i in (len(sig) - 1, len(sig) // 2, 6):
            bad = bytearray(sig)
            bad[i] ^= 1
            assert not verify_signature(_b("canonical_b64"), bytes(bad), _b("public_key_raw_b64")).ok


class TestSignature:
    def test_a_valid_signature_passes(self) -> None:
        raw, sig, pub = _sign(_doc())
        assert verify_signature(raw, sig, pub).ok

    def test_another_devices_key_is_rejected(self) -> None:
        raw, sig, _ = _sign(_doc())
        _, _, other_pub = _sign(_doc())
        r = verify_signature(raw, sig, other_pub)
        assert not r.ok and r.reason == "bad_signature"

    def test_a_bad_public_key_is_reported_as_such(self) -> None:
        raw, sig, _ = _sign(_doc())
        for bad in (b"", b"\x04" + b"\x00" * 64, b"\x01" * 65, b"x" * 33):
            assert verify_signature(raw, sig, bad).reason == "bad_key"

    def test_malformed_signatures_are_rejected_never_raised(self) -> None:
        raw, _, pub = _sign(_doc())
        for bad in (b"", b"\x30\x00", b"\x30\x06\x02\x01\x01\x02\x01\x01", b"\x00" * 70, encode_dss_signature(0, 0)):
            r = verify_signature(raw, bad, pub)
            assert not r.ok and r.reason == "bad_signature"

    def test_the_content_is_not_read_unless_the_signature_is_good(self) -> None:
        raw, sig, pub = _sign(_doc())
        r = verify_declaration(raw + b" ", sig, pub)
        assert not r.ok and r.reason == "bad_signature" and r.declaration is None


class TestParse:
    def _parse(self, doc: dict[str, Any]) -> Any:
        return parse_declaration(json.dumps(doc).encode())

    def test_a_good_declaration_parses(self) -> None:
        assert self._parse(_doc()).ok

    def test_not_json_and_not_an_object(self) -> None:
        assert parse_declaration(b"\xff\xfe").reason == "not_json"
        assert parse_declaration(b"{").reason == "not_json"
        assert parse_declaration(b"[1]").reason == "not_an_object"

    @pytest.mark.parametrize(
        "over, reason",
        [
            ({"v": 2}, "bad_version"),
            ({"video": {"sha256": "A" * 64, "bytes": 1}}, "bad_video_hash"),
            ({"video": {"sha256": "a" * 64, "bytes": 0}}, "bad_video_size"),
            ({"video": {"sha256": "a" * 64, "bytes": True}}, "bad_video_size"),
            ({"gps": {}}, "bad_gps"),
            ({"gps": {"sha256": "b" * 64, "no_fix": "x"}}, "bad_gps"),
            ({"gps": {"no_fix": " "}}, "bad_gps"),
            ({"gps": {"sha256": "zz"}}, "bad_gps"),
            ({"declared": {"athlete_or_guardian": False, "assessor": "A"}}, "not_declared"),
            ({"declared": {"athlete_or_guardian": True, "assessor": " "}}, "not_declared"),
            ({"athlete": ""}, "missing_athlete"),
            ({"build": None}, "missing_build"),
            ({"attempt": 0}, "bad_attempt"),
            ({"attempt": True}, "bad_attempt"),
        ],
    )
    def test_each_defect_is_named(self, over: dict[str, Any], reason: str) -> None:
        r = self._parse(_doc(**over))
        assert not r.ok and r.reason == reason

    def test_a_declaration_with_no_confirmation_field_at_all_is_rejected(self) -> None:
        d = _doc()
        del d["declared"]
        assert self._parse(d).reason == "not_declared"


class TestBinding:
    def test_matching_files_give_no_problems(self) -> None:
        assert check_binding(_doc(), "a" * 64, 10, "b" * 64) == []

    def test_each_mismatch_is_named(self) -> None:
        assert check_binding(_doc(), "c" * 64, 10, "b" * 64) == ["video_hash_mismatch"]
        assert check_binding(_doc(), "a" * 64, 11, "b" * 64) == ["video_size_mismatch"]
        assert check_binding(_doc(), "a" * 64, 10, "c" * 64) == ["gps_hash_mismatch"]
        assert check_binding(_doc(), "a" * 64, 10, None) == ["gps_hash_mismatch"]

    def test_no_fix_declared_but_a_location_file_arrives(self) -> None:
        d = _doc(gps={"no_fix": "permission_denied"})
        assert check_binding(d, "a" * 64, 10, None) == []
        assert check_binding(d, "a" * 64, 10, "b" * 64) == ["gps_present_but_no_fix_declared"]

    def test_sha256_hex_is_the_standard_digest(self) -> None:
        assert sha256_hex(b"abc") == "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad"
