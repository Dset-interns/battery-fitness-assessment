"""app/serve.py: the service starts with TLS when it is given a certificate, and never falls back to plain HTTP by
itself.
"""

from __future__ import annotations

import datetime as dt
import ipaddress
import os
import socket
import subprocess
import sys
import time
from pathlib import Path

import httpx
import pytest
from cryptography import x509
from cryptography.hazmat.primitives import hashes, serialization
from cryptography.hazmat.primitives.asymmetric import ec
from cryptography.x509.oid import NameOID

from app.serve import ServeError, build_run_args, main

BACKEND = Path(__file__).resolve().parent.parent


def make_certificate(folder: Path) -> tuple[Path, Path]:
    """A throw-away self-signed certificate for 127.0.0.1, only for these tests."""
    key = ec.generate_private_key(ec.SECP256R1())
    name = x509.Name([x509.NameAttribute(NameOID.COMMON_NAME, "bfa-test")])
    now = dt.datetime.now(dt.timezone.utc)
    cert = (
        x509.CertificateBuilder()
        .subject_name(name)
        .issuer_name(name)
        .public_key(key.public_key())
        .serial_number(x509.random_serial_number())
        .not_valid_before(now - dt.timedelta(minutes=1))
        .not_valid_after(now + dt.timedelta(days=1))
        .add_extension(
            x509.SubjectAlternativeName([x509.IPAddress(ipaddress.ip_address("127.0.0.1")), x509.DNSName("localhost")]),
            critical=False,
        )
        .sign(key, hashes.SHA256())
    )
    cert_path, key_path = folder / "cert.pem", folder / "key.pem"
    cert_path.write_bytes(cert.public_bytes(serialization.Encoding.PEM))
    key_path.write_bytes(
        key.private_bytes(
            serialization.Encoding.PEM, serialization.PrivateFormat.TraditionalOpenSSL, serialization.NoEncryption()
        )
    )
    return cert_path, key_path


def free_port() -> int:
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        return int(s.getsockname()[1])


# ------------------------------------------------------------------------------------------------ the settings
def test_the_defaults_are_the_ones_the_dockerfile_always_had() -> None:
    assert build_run_args({}) == {"host": "0.0.0.0", "port": 8000, "workers": 2, "proxy_headers": True}


def test_host_port_and_workers_can_be_set() -> None:
    a = build_run_args({"BFA_HOST": "127.0.0.1", "BFA_PORT": "9443", "BFA_WORKERS": "4"})
    assert (a["host"], a["port"], a["workers"]) == ("127.0.0.1", 9443, 4)


def test_a_certificate_and_a_key_turn_tls_on(tmp_path: Path) -> None:
    cert, key = make_certificate(tmp_path)
    a = build_run_args({"BFA_TLS_CERT": str(cert), "BFA_TLS_KEY": str(key)})
    assert a["ssl_certfile"] == str(cert) and a["ssl_keyfile"] == str(key)
    assert "ssl_certfile" not in build_run_args({})  # and without them, nothing about TLS is passed


def test_only_one_of_the_two_is_refused_because_it_would_silently_serve_plain_http(tmp_path: Path) -> None:
    cert, key = make_certificate(tmp_path)
    for env in (
        {"BFA_TLS_CERT": str(cert)},
        {"BFA_TLS_KEY": str(key)},
        {"BFA_TLS_CERT": str(cert), "BFA_TLS_KEY": "  "},
    ):
        with pytest.raises(ServeError, match="both BFA_TLS_CERT and BFA_TLS_KEY"):
            build_run_args(env)


def test_a_path_that_does_not_exist_is_refused_and_named(tmp_path: Path) -> None:
    cert, _ = make_certificate(tmp_path)
    with pytest.raises(ServeError, match="BFA_TLS_KEY names a file that does not exist"):
        build_run_args({"BFA_TLS_CERT": str(cert), "BFA_TLS_KEY": str(tmp_path / "missing.pem")})
    with pytest.raises(ServeError, match="BFA_TLS_CERT names a file that does not exist"):
        build_run_args({"BFA_TLS_CERT": str(tmp_path), "BFA_TLS_KEY": str(cert)})  # a folder is not a certificate


@pytest.mark.parametrize(
    "env",
    [
        {"BFA_PORT": "abc"},
        {"BFA_PORT": "0"},
        {"BFA_PORT": "70000"},
        {"BFA_WORKERS": "0"},
        {"BFA_WORKERS": "-1"},
        {"BFA_WORKERS": "x"},
        {"BFA_WORKERS": "65"},
    ],
)
def test_a_port_or_a_worker_count_that_makes_no_sense_is_refused(env: dict[str, str]) -> None:
    with pytest.raises(ServeError):
        build_run_args(env)


def test_the_command_exits_with_2_and_a_message_instead_of_starting(
    capsys: pytest.CaptureFixture[str], tmp_path: Path
) -> None:
    cert, _ = make_certificate(tmp_path)
    assert main({"BFA_TLS_CERT": str(cert)}) == 2
    err = capsys.readouterr().err
    assert "app.serve:" in err and "both BFA_TLS_CERT and BFA_TLS_KEY" in err


# ------------------------------------------------------------------------------------------------ a real start
def test_the_service_answers_https_with_the_certificate_and_refuses_plain_http(tmp_path: Path) -> None:
    cert, key = make_certificate(tmp_path)
    port = free_port()
    env = {
        **os.environ,
        "BFA_AUTOSTART": "1",
        "DATABASE_URL": f"sqlite:///{(tmp_path / 'tls.db').as_posix()}",
        "BFA_KEYS": "dk:device,ek:export,ak:admin",
        "BFA_PSEUDONYM_SECRET": "test-secret",
        "BFA_MEDIA_DIR": str(tmp_path / "media"),
        "BFA_HOST": "127.0.0.1",
        "BFA_PORT": str(port),
        "BFA_WORKERS": "1",
        "BFA_TLS_CERT": str(cert),
        "BFA_TLS_KEY": str(key),
    }
    proc = subprocess.Popen(
        [sys.executable, "-m", "app.serve"], cwd=BACKEND, env=env, stdout=subprocess.PIPE, stderr=subprocess.STDOUT
    )
    try:
        answer = None
        for _ in range(100):  # up to 20 s for the start
            if proc.poll() is not None:
                pytest.fail(
                    "the service stopped: " + (proc.stdout.read().decode(errors="replace") if proc.stdout else "")
                )
            try:
                answer = httpx.get(f"https://127.0.0.1:{port}/healthz", verify=str(cert), timeout=2)
                break
            except httpx.TransportError:
                time.sleep(0.2)
        assert answer is not None, "the service did not answer in 20 s"
        assert answer.status_code == 200 and answer.json()["status"] == "ok"
        with pytest.raises(httpx.TransportError):  # plain HTTP to the same port is not served
            httpx.get(f"http://127.0.0.1:{port}/healthz", timeout=2)
        with pytest.raises(httpx.TransportError):  # and a client that does not trust the certificate is refused too
            httpx.get(f"https://127.0.0.1:{port}/healthz", timeout=2)
    finally:
        proc.terminate()
        try:
            proc.wait(timeout=10)
        except subprocess.TimeoutExpired:
            proc.kill()
