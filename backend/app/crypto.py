"""Encryption at rest for the identity number of an athlete (APAAR, Aadhaar-linked or NSRS number).

The number is the most sensitive value the service stores: it identifies a child. It is encrypted before it is written
to the database and decrypted
only when an identified read asks for it, so a copy of the database, a backup or a stolen disk does not hold it in the
clear. The key lives in the
environment (BFA_DATA_KEY), never in the database or the image.

* AES-256-GCM, a fresh random nonce for every value, and the column's own name as the associated data: a value cannot be
moved to another column, and
  a value that was altered is refused (the tag does not match). Nothing is ever "repaired" or guessed.
* The stored form is `enc1:` and the URL-safe base64 of nonce + ciphertext + tag. The prefix names the scheme, so a
later one can be told apart.
* An empty value stays empty: "no number" is not a secret, and an empty string needs no key.
* A row written before the key was set still holds plain text and is read as it is. Nothing here rewrites old rows: the
next sync of that athlete does, because the
  sync writes the number again and the column encrypts on the way in. An athlete whose phone never syncs again keeps the
  plain value until then.
* With no key configured, new values are stored as plain text and the service says so when it starts. Production sets
the key: docker-compose.yml refuses to start without it.
"""

from __future__ import annotations

import base64
import binascii
import os

from cryptography.exceptions import InvalidTag
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from sqlalchemy.engine import Dialect
from sqlalchemy.types import String, TypeDecorator

PREFIX = "enc1:"
NONCE_BYTES = 12
KEY_BYTES = 32


class DataKeyError(Exception):
    """The key is missing, malformed, or does not open a stored value."""


_key: bytes | None = None


def parse_data_key(raw: str) -> bytes | None:
    """The 32-byte key from its text form: 64 hexadecimal characters, or base64 (standard or URL-safe) of 32 bytes.
    Empty means no key. Anything else is refused.
    """
    text = (raw or "").strip()
    if not text:
        return None
    if len(text) == 2 * KEY_BYTES:
        try:
            return bytes.fromhex(text)
        except ValueError:
            pass
    try:
        key = base64.urlsafe_b64decode(text + "=" * (-len(text) % 4))
    except (binascii.Error, ValueError):
        raise DataKeyError("BFA_DATA_KEY is not 64 hexadecimal characters or base64 of 32 bytes") from None
    if len(key) != KEY_BYTES:
        raise DataKeyError(f"BFA_DATA_KEY must be 32 bytes, this one is {len(key)}")
    return key


def new_data_key() -> str:
    """A fresh random key in the form BFA_DATA_KEY takes (64 hexadecimal characters)."""
    return os.urandom(KEY_BYTES).hex()


def set_data_key(key: bytes | None) -> None:
    """The key every encrypted column uses from now on (the app sets it once when it is built)."""
    global _key
    _key = key


def has_data_key() -> bool:
    return _key is not None


def encrypt(value: str, context: str, key: bytes | None = None) -> str:
    k = key if key is not None else _key
    if k is None:
        raise DataKeyError("no data key is configured")
    nonce = os.urandom(NONCE_BYTES)
    sealed = AESGCM(k).encrypt(nonce, value.encode("utf-8"), context.encode("utf-8"))
    return PREFIX + base64.urlsafe_b64encode(nonce + sealed).decode("ascii")


def decrypt(stored: str, context: str, key: bytes | None = None) -> str:
    if not stored.startswith(PREFIX):
        return stored  # written before the key was set: plain text
    k = key if key is not None else _key
    if k is None:
        raise DataKeyError("a stored value is encrypted and no data key is configured")
    try:
        raw = base64.urlsafe_b64decode(stored[len(PREFIX) :] + "=" * (-len(stored[len(PREFIX) :]) % 4))
        if len(raw) <= NONCE_BYTES:
            raise DataKeyError("a stored value is too short to be encrypted data")
        return AESGCM(k).decrypt(raw[:NONCE_BYTES], raw[NONCE_BYTES:], context.encode("utf-8")).decode("utf-8")
    except (InvalidTag, binascii.Error, ValueError):
        raise DataKeyError(
            "a stored value does not open with this key (wrong key, a different column, or the value was altered)"
        ) from None


class EncryptedString(TypeDecorator[str]):
    """A text column whose value is encrypted on the way in and decrypted on the way out. `context` names the column and
    is bound into every value.
    """

    impl = String
    cache_ok = True

    def __init__(self, length: int, context: str) -> None:
        super().__init__(length)
        self.context = context

    def process_bind_param(self, value: str | None, dialect: Dialect) -> str | None:
        if value is None or value == "" or _key is None:
            return value
        return encrypt(value, self.context)

    def process_result_value(self, value: str | None, dialect: Dialect) -> str | None:
        if value is None or value == "":
            return value
        return decrypt(value, self.context)
