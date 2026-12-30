"""Encryption at rest of the athlete's identity number (app/crypto.py, BFA_DATA_KEY)."""

from __future__ import annotations

import base64
from collections.abc import Iterator
from pathlib import Path
from typing import Any

import pytest
from sqlalchemy import text

from app import crypto
from app.config import Settings
from app.crypto import DataKeyError, decrypt, encrypt, new_data_key, parse_data_key, set_data_key
from app.main import create_app
from tests.conftest import ADM, DEV, MakeClient, athlete, batch, database

KEY_HEX = "00112233445566778899aabbccddeeff00112233445566778899aabbccddeeff"
KEY = bytes.fromhex(KEY_HEX)
OTHER = bytes(range(32))
NUMBER = "APAAR-123456789012"


@pytest.fixture(autouse=True)
def no_key_left_behind() -> Iterator[None]:
    yield
    set_data_key(None)  # the key is process-wide; a test must not leave one for the next


# ------------------------------------------------------------------------------------------------ the key
def test_the_key_is_read_from_hex_or_base64_and_nothing_else() -> None:
    assert parse_data_key(KEY_HEX) == KEY
    assert parse_data_key(KEY_HEX.upper()) == KEY
    assert parse_data_key(base64.b64encode(KEY).decode()) == KEY
    assert parse_data_key(base64.urlsafe_b64encode(OTHER).decode()) == OTHER
    assert parse_data_key(base64.urlsafe_b64encode(OTHER).decode().rstrip("=")) == OTHER  # the padding may be left off
    assert parse_data_key(f"  {KEY_HEX}\n") == KEY


def test_no_key_is_none_and_a_wrong_key_is_refused_never_guessed() -> None:
    assert parse_data_key("") is None and parse_data_key("   ") is None
    for bad in (
        "tooshort",
        "z" * 64,
        base64.b64encode(b"x" * 16).decode(),
        base64.b64encode(b"x" * 33).decode(),
        "!!!!" * 11,
        KEY_HEX[:-1],
    ):
        with pytest.raises(DataKeyError):
            parse_data_key(bad)


def test_a_new_key_is_random_and_has_the_form_the_setting_takes() -> None:
    a, b = new_data_key(), new_data_key()
    assert a != b and len(a) == 64 and parse_data_key(a) is not None


# ------------------------------------------------------------------------------------------------ the value
def test_a_value_round_trips_and_is_not_readable_in_storage() -> None:
    stored = encrypt(NUMBER, "athletes.id_number", KEY)
    assert stored.startswith("enc1:") and NUMBER not in stored and "APAAR" not in stored
    assert decrypt(stored, "athletes.id_number", KEY) == NUMBER


def test_every_value_gets_its_own_nonce_so_the_same_number_is_stored_differently() -> None:
    a, b = encrypt(NUMBER, "c", KEY), encrypt(NUMBER, "c", KEY)
    assert a != b
    assert decrypt(a, "c", KEY) == decrypt(b, "c", KEY) == NUMBER


def test_text_in_other_scripts_and_the_longest_number_fit_the_column() -> None:
    assert decrypt(encrypt("आधार-९९८८७७", "c", KEY), "c", KEY) == "आधार-९९८८७७"
    longest = "9" * 40
    assert (
        len(encrypt(longest, "athletes.id_number", KEY)) <= 300
    )  # the width of the column (migration 0003); the worst case is in the test below


def test_the_longest_number_in_any_script_fits_the_column_40_four_byte_characters_included() -> None:
    from app.models import Athlete

    width = Athlete.__table__.c.id_number.type.length
    for longest in (
        "9" * 40,
        "\u0967" * 40,
        "\U0001d7d8" * 40,
    ):  # ASCII, Devanagari (3 bytes each), mathematical digits (4 bytes each)
        assert len(longest) == 40
        assert len(encrypt(longest, "athletes.id_number", KEY)) <= width, repr(longest[0])
    assert width >= 257  # 5 + 4 * ceil((12 + 160 + 16) / 3): the worst case of a 40 character field


def test_a_value_does_not_open_with_another_key_another_column_or_after_a_change() -> None:
    stored = encrypt(NUMBER, "athletes.id_number", KEY)
    with pytest.raises(DataKeyError):
        decrypt(stored, "athletes.id_number", OTHER)
    with pytest.raises(DataKeyError):
        decrypt(stored, "athletes.name", KEY)  # moved to another column
    raw = bytearray(base64.urlsafe_b64decode(stored[5:] + "=" * (-len(stored[5:]) % 4)))
    raw[20] ^= 1
    with pytest.raises(DataKeyError):
        decrypt("enc1:" + base64.urlsafe_b64encode(bytes(raw)).decode(), "athletes.id_number", KEY)  # one bit changed
    for short in ("enc1:", "enc1:AAAA", "enc1:" + base64.urlsafe_b64encode(b"x" * 12).decode(), "enc1:!!!"):
        with pytest.raises(DataKeyError):
            decrypt(short, "athletes.id_number", KEY)


def test_plain_text_from_before_the_key_was_set_is_read_as_it_is() -> None:
    assert decrypt("OLD-PLAIN-123", "athletes.id_number", KEY) == "OLD-PLAIN-123"
    assert decrypt("OLD-PLAIN-123", "athletes.id_number") == "OLD-PLAIN-123"  # even with no key at all


def test_an_encrypted_value_with_no_key_is_an_error_not_garbage() -> None:
    stored = encrypt(NUMBER, "athletes.id_number", KEY)
    set_data_key(None)
    with pytest.raises(DataKeyError):
        decrypt(stored, "athletes.id_number")
    with pytest.raises(DataKeyError):
        encrypt(NUMBER, "athletes.id_number")


# ------------------------------------------------------------------------------------------------ in the service
def stored_numbers(c: Any) -> list[str]:
    with database(c).open() as s:
        return list(s.execute(text("SELECT id_number FROM athletes ORDER BY local_id")).scalars())


def sync(c: Any, *athletes: dict[str, Any]) -> Any:
    r = c.post("/v1/sync", json=batch(athletes), headers=DEV)
    assert r.status_code == 200, r.text
    return r


def test_with_a_key_the_number_is_encrypted_in_the_database_and_read_back_in_the_clear(make_client: MakeClient) -> None:
    c = make_client(data_key=KEY_HEX)
    sync(
        c,
        athlete("1", id_type="APAAR", id_number=NUMBER),
        athlete("2", name="Second Person", id_type="LOCAL", id_number=""),
    )
    first, second = stored_numbers(c)
    assert first.startswith("enc1:") and NUMBER not in first
    assert second == ""  # no number: nothing to protect, nothing stored
    with database(c).open() as s:
        from app.models import Athlete

        assert [a.id_number for a in s.query(Athlete).order_by(Athlete.local_id)] == [
            NUMBER,
            "",
        ]  # the model gives the clear text back


def test_without_a_key_the_number_is_stored_as_plain_text_and_the_service_warns(
    make_client: MakeClient, caplog: pytest.LogCaptureFixture
) -> None:
    with caplog.at_level("WARNING", logger="bfa"):
        c = make_client()
    assert "BFA_DATA_KEY is not set" in caplog.text
    sync(c, athlete("1", id_type="APAAR", id_number=NUMBER))
    assert stored_numbers(c) == [NUMBER]


def test_a_service_with_no_keys_at_all_does_not_warn_about_the_data_key(
    make_client: MakeClient, caplog: pytest.LogCaptureFixture
) -> None:
    with caplog.at_level("WARNING", logger="bfa"):
        make_client(api_keys="", dev_open=True)
    assert "BFA_DATA_KEY" not in caplog.text


def test_the_service_refuses_to_start_without_a_data_key_unless_plain_text_is_explicitly_allowed(
    tmp_path: Path, caplog: pytest.LogCaptureFixture
) -> None:
    base: dict[str, Any] = dict(
        database_url="sqlite:///:memory:",
        api_keys="dk:device",
        pseudonym_secret="s",
        media_dir=str(tmp_path / "m"),
        data_key="",
    )
    with pytest.raises(DataKeyError, match="BFA_ALLOW_PLAINTEXT_IDS"):
        create_app(Settings(**base, allow_plaintext_ids=False))
    with caplog.at_level("WARNING", logger="bfa"):
        create_app(
            Settings(**base, allow_plaintext_ids=True)
        )  # an explicit choice (tests, a throw-away demo): it starts, and says so
    assert "BFA_DATA_KEY is not set" in caplog.text
    create_app(
        Settings(**{**base, "data_key": KEY_HEX}, allow_plaintext_ids=False)
    )  # with a key there is nothing to allow


def test_the_environment_variable_that_allows_plain_text_is_read_as_one_and_nothing_else(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    for value, expected in (("1", True), ("0", False), ("true", False), ("", False)):
        monkeypatch.setenv("BFA_ALLOW_PLAINTEXT_IDS", value)
        assert Settings().allow_plaintext_ids is expected, value
    monkeypatch.delenv("BFA_ALLOW_PLAINTEXT_IDS")
    assert Settings().allow_plaintext_ids is False


def test_a_malformed_key_stops_the_service_from_starting() -> None:
    for bad in ("not a key", "ab" * 31, "zz" * 32):
        with pytest.raises(DataKeyError):
            create_app(
                Settings(database_url="sqlite:///:memory:", api_keys="dk:device", pseudonym_secret="s", data_key=bad)
            )


def test_a_row_written_before_the_key_was_set_is_still_read_and_the_next_sync_encrypts_it(
    make_client: MakeClient,
) -> None:
    c = make_client()
    sync(c, athlete("1", id_type="APAAR", id_number=NUMBER))
    assert stored_numbers(c) == [NUMBER]  # plain, written with no key
    set_data_key(KEY)  # the key arrives later (the same process, the same database)
    with database(c).open() as s:
        from app.models import Athlete

        assert s.query(Athlete).one().id_number == NUMBER  # still readable
    sync(c, athlete("1", id_type="APAAR", id_number=NUMBER))
    assert stored_numbers(c)[0].startswith("enc1:")  # the sync wrote it again, now encrypted


def test_the_pseudonym_does_not_depend_on_the_key(make_client: MakeClient) -> None:
    a = make_client(data_key=KEY_HEX)
    ra = sync(a, athlete("1", id_type="APAAR", id_number=NUMBER)).json()
    b = make_client()
    rb = sync(b, athlete("1", id_type="APAAR", id_number=NUMBER)).json()
    assert ra["athlete_uids"] == rb["athlete_uids"]
    assert (
        a.get("/v1/deidentified/subjects", headers={"X-API-Key": "ek"}).json()
        == b.get("/v1/deidentified/subjects", headers={"X-API-Key": "ek"}).json()
    )


def test_the_identified_read_for_an_admin_never_shows_the_ciphertext_or_the_number(make_client: MakeClient) -> None:
    c = make_client(data_key=KEY_HEX)
    uid = sync(c, athlete("1", id_type="APAAR", id_number=NUMBER)).json()["athlete_uids"]["1"]
    body = c.get(f"/v1/athletes/{uid}", headers=ADM).text
    assert NUMBER not in body and "enc1:" not in body


def test_the_module_keeps_no_key_when_none_is_set() -> None:
    assert not crypto.has_data_key()
