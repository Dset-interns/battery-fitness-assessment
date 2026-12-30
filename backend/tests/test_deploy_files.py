"""Static checks of the deployment files (Dockerfile, docker-compose.yml, .dockerignore).

Docker and PostgreSQL are NOT available in the development environment, so nothing here builds an image or starts a
container. These tests parse the
files and assert the rules a reviewer would check by eye: base images pinned to an exact tag, a non-root user, a health
check, no secret baked in, the
migration step before the service, volumes for the data. They prove the files say the right things; they do not prove
the stack runs (see
backend/LOAD_TEST.md for the first run on a machine with Docker).
"""

from __future__ import annotations

import re
from pathlib import Path
from typing import Any

import pytest
import yaml
from sqlalchemy import inspect

from app.config import Settings
from app.db import Database

BACKEND = Path(__file__).resolve().parent.parent
SECRET_WORDS = re.compile(r"(PASSWORD|SECRET|TOKEN|API_?KEY|PRIVATE|KEYS?)$", re.I)
# An exact version in the tag: a three-part version (3.11.9-slim-bookworm), or a two-part one plus a pinned
# distribution release (16.4-alpine3.20).
PINNED = re.compile(r"^:(\d+\.\d+\.\d+[-\w.]*|\d+\.\d+-[a-z]*\d+\.\d+[-\w.]*)$")
UNPINNED_TAGS = {"latest", "slim", "alpine", "stable"}


# ----------------------------------------------------------------------------------------------------------- the checks
def docker_lines(text: str) -> list[str]:
    """Dockerfile instructions, with line continuations joined and comments dropped."""
    out: list[str] = []
    cur = ""
    for raw in text.splitlines():
        line = raw.strip()
        if not line or line.startswith("#"):
            continue
        if line.endswith("\\"):
            cur += line[:-1] + " "
            continue
        out.append((cur + line).strip())
        cur = ""
    return out


def image_problems(image: str) -> list[str]:
    """An image must carry an exact version tag (not latest, not a bare floating tag, not untagged)."""
    if "@sha256:" in image:
        return []
    if ":" not in image.rsplit("/", 1)[-1]:
        return [f"{image}: no tag"]
    tag = image.rsplit(":", 1)[1]
    if tag in UNPINNED_TAGS or not PINNED.search(":" + tag):
        return [f"{image}: tag {tag!r} is not an exact version"]
    return []


def dockerfile_problems(text: str) -> list[str]:
    problems: list[str] = []
    lines = docker_lines(text)
    froms = [ln.split()[1] for ln in lines if ln.upper().startswith("FROM ")]
    if not froms:
        problems.append("no FROM")
    for f in froms:
        problems += image_problems(f)
    users = [ln.split(None, 1)[1].strip() for ln in lines if ln.upper().startswith("USER ")]
    if not users:
        problems.append("no USER: the container would run as root")
    elif users[-1].split(":")[0] in ("root", "0"):
        problems.append("the last USER is root")
    if not any(ln.upper().startswith("HEALTHCHECK ") and "NONE" not in ln.upper().split()[1:2] for ln in lines):
        problems.append("no HEALTHCHECK")
    for ln in lines:
        head, _, rest = ln.partition(" ")
        if head.upper() in ("ENV", "ARG"):
            for pair in re.findall(r"([A-Za-z_][A-Za-z0-9_]*)=(\S+)", rest) or (
                [tuple(rest.split(None, 1))] if len(rest.split(None, 1)) == 2 else []
            ):
                name, value = pair
                if SECRET_WORDS.search(name) and value.strip("\"'") not in ("",):
                    problems.append(f"{head} {name} has a value baked into the image")
        if head.upper() in ("COPY", "ADD") and re.search(r"(\.env|\.pem|\.key|\.jks|\.keystore|\.db)\b", rest):
            problems.append(f"copies a secret or data file: {ln}")
        if head.upper() == "RUN" and "pip install" in rest and "--no-cache-dir" not in rest:
            problems.append("pip install without --no-cache-dir")
    if not any(ln.upper().startswith("COPY ") and "migrations" in ln for ln in lines):
        problems.append("the migrations are not copied into the image")
    return problems


def secret_value_problems(env: dict[str, Any], where: str) -> list[str]:
    """A secret-like variable may only be read from the caller's environment, as ${NAME} or ${NAME:?message}; never a
    literal and never a default.
    """
    problems = []
    for name, value in env.items():
        if not SECRET_WORDS.search(name) and name != "DATABASE_URL":
            continue
        v = str(value)
        for ref in re.findall(r"\$\{([^}]*)\}", v):
            if re.search(r"(:-|-)", ref.split(":?")[0]) or (":-" in ref):
                problems.append(f"{where}: {name} has a default value ({ref})")
        if "${" not in v:
            problems.append(f"{where}: {name} is a literal, not read from the environment")
    return problems


def compose_problems(doc: dict[str, Any], image_has_healthcheck: bool = False) -> list[str]:
    problems: list[str] = []
    services: dict[str, Any] = doc.get("services", {})
    for need in ("db", "migrate", "api"):
        if need not in services:
            problems.append(f"no {need} service")
    if problems:
        return problems
    db, mig, api = services["db"], services["migrate"], services["api"]
    problems += image_problems(db.get("image", ""))
    if not db.get("healthcheck"):
        problems.append("db has no healthcheck")
    if not api.get("healthcheck") and not image_has_healthcheck:
        problems.append("api has no healthcheck (neither in compose nor in the image)")
    for port in api.get("ports", []):
        if not str(port).startswith("127.0.0.1:"):
            problems.append(
                f"the api port {port} is published on every interface with no TLS: bind it to 127.0.0.1 and put a TLS proxy in front"
            )
    if "ports" in db:
        problems.append("the database port is published")
    if not any(str(v).startswith("dbdata:") for v in db.get("volumes", [])) or "dbdata" not in doc.get("volumes", {}):
        problems.append("the database has no named volume")
    if not any(str(v).startswith("media:/data/media") for v in api.get("volumes", [])) or "media" not in doc.get(
        "volumes", {}
    ):
        problems.append("the media folder is not a named volume")
    cmd = mig.get("command")
    cmd_text = " ".join(cmd) if isinstance(cmd, list) else str(cmd)
    if "alembic upgrade head" not in cmd_text:
        problems.append("the migrate service does not run `alembic upgrade head`")
    if str(mig.get("restart", "no")) not in ("no", "False", "false"):
        problems.append("the migrate service restarts (it must run once and exit)")
    if mig.get("depends_on", {}).get("db", {}).get("condition") != "service_healthy":
        problems.append("migrate does not wait for a healthy db")
    dep = api.get("depends_on", {})
    if dep.get("migrate", {}).get("condition") != "service_completed_successfully":
        problems.append("api does not wait for migrate to finish successfully")
    if dep.get("db", {}).get("condition") != "service_healthy":
        problems.append("api does not wait for a healthy db")
    for name, svc in (("db", db), ("migrate", mig), ("api", api)):
        env = svc.get("environment", {})
        problems += secret_value_problems(env if isinstance(env, dict) else dict(e.split("=", 1) for e in env), name)
    if not str(api.get("environment", {}).get("DATABASE_URL", "")).startswith("postgresql"):
        problems.append("the api does not use PostgreSQL")
    return problems


# ------------------------------------------------------------------------------------------- the real files must pass
def test_dockerfile_follows_the_rules() -> None:
    assert dockerfile_problems((BACKEND / "Dockerfile").read_text()) == []


def test_dockerfile_runs_as_the_numeric_non_root_user_and_owns_the_media_folder() -> None:
    text = (BACKEND / "Dockerfile").read_text()
    assert re.search(r"useradd [^\n]*--uid 10001", text), "the user has a fixed numeric id"
    assert "chown -R bfa /data" in text
    assert re.search(r"^USER bfa$", text, re.M)
    assert re.search(r"^VOLUME \[\"/data/media\"\]$", text, re.M)
    assert re.search(r"^ENV BFA_MEDIA_DIR=/data/media$", text, re.M)


def test_dockerfile_health_check_targets_the_health_endpoint() -> None:
    text = (BACKEND / "Dockerfile").read_text()
    hc = [ln for ln in docker_lines(text) if ln.startswith("HEALTHCHECK")]
    assert (
        len(hc) == 1 and "app.healthcheck" in hc[0] and "--interval" in hc[0] and "--retries" in hc[0]
    )  # the probe (app/healthcheck.py) asks /healthz, see the tests below


def test_the_health_probe_follows_the_scheme_and_the_port_of_the_service() -> None:
    from app.healthcheck import probe_url

    assert probe_url({}) == "http://127.0.0.1:8000/healthz"
    assert (
        probe_url({"BFA_TLS_CERT": "/certs/c.pem", "BFA_TLS_KEY": "/certs/k.pem"}) == "https://127.0.0.1:8000/healthz"
    )  # TLS on: the probe speaks HTTPS
    assert probe_url({"BFA_PORT": "9443", "BFA_TLS_CERT": "/c"}) == "https://127.0.0.1:9443/healthz"
    assert probe_url({"BFA_TLS_CERT": "  "}) == "http://127.0.0.1:8000/healthz"


def test_the_health_probe_is_healthy_against_a_real_https_service_with_a_self_signed_certificate_and_fails_when_nothing_listens(
    tmp_path: Path,
) -> None:
    import socket
    import ssl
    import threading
    from http.server import BaseHTTPRequestHandler, HTTPServer

    from app.healthcheck import probe
    from tests.test_serve import make_certificate

    class Ok(BaseHTTPRequestHandler):
        def do_GET(self) -> None:
            self.send_response(200 if self.path == "/healthz" else 404)
            self.end_headers()
            self.wfile.write(b"ok")

        def log_message(self, *a: Any) -> None:
            pass

    cert, key = make_certificate(tmp_path)
    server = HTTPServer(("127.0.0.1", 0), Ok)
    ctx = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
    ctx.load_cert_chain(str(cert), str(key))
    server.socket = ctx.wrap_socket(server.socket, server_side=True)
    port = server.server_address[1]
    t = threading.Thread(target=server.serve_forever, daemon=True)
    t.start()
    try:
        assert probe({"BFA_TLS_CERT": str(cert), "BFA_PORT": str(port)}) == 0
        assert (
            probe({"BFA_PORT": str(port)}) == 1
        )  # a plain-HTTP probe against an HTTPS service: the old behaviour, unhealthy
    finally:
        server.shutdown()
        server.server_close()
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        free = s.getsockname()[1]
    assert probe({"BFA_PORT": str(free)}) == 1  # nothing listens


def has_image_healthcheck() -> bool:
    return any(ln.startswith("HEALTHCHECK ") for ln in docker_lines((BACKEND / "Dockerfile").read_text()))


def test_compose_follows_the_rules() -> None:
    doc = yaml.safe_load((BACKEND / "docker-compose.yml").read_text())
    assert compose_problems(doc, has_image_healthcheck()) == []


def test_the_api_port_is_published_on_the_loopback_only_by_default() -> None:
    doc = yaml.safe_load((BACKEND / "docker-compose.yml").read_text())
    assert doc["services"]["api"]["ports"] == ["127.0.0.1:8000:8000"]


def test_the_health_check_is_defined_once_in_the_image_and_the_one_off_migrate_has_none() -> None:
    doc = yaml.safe_load((BACKEND / "docker-compose.yml").read_text())
    assert "healthcheck" not in doc["services"]["api"], "defined in the Dockerfile only"
    assert has_image_healthcheck()
    assert doc["services"]["migrate"]["healthcheck"] == {"disable": True}


def test_the_password_in_the_database_url_is_documented_as_url_safe() -> None:
    text = (BACKEND / "docker-compose.yml").read_text()
    assert "URL-safe" in text and "openssl rand -hex 16" in text


def test_compose_secrets_have_no_default_and_the_variables_are_required() -> None:
    doc = yaml.safe_load((BACKEND / "docker-compose.yml").read_text())
    api_env = doc["services"]["api"]["environment"]
    for name in ("BFA_KEYS", "BFA_PSEUDONYM_SECRET", "DATABASE_URL"):
        assert ":?" in api_env[name], f"{name} must fail the start when the variable is missing"
    assert ":?" in doc["services"]["db"]["environment"]["POSTGRES_PASSWORD"]
    assert "change-me" not in (BACKEND / "docker-compose.yml").read_text()


def test_compose_media_mount_is_the_dockerfile_media_dir() -> None:
    doc = yaml.safe_load((BACKEND / "docker-compose.yml").read_text())
    target = [v for v in doc["services"]["api"]["volumes"] if v.startswith("media:")][0].split(":")[1]
    assert f"ENV BFA_MEDIA_DIR={target}" in (BACKEND / "Dockerfile").read_text()


def test_dockerignore_keeps_secrets_and_data_out_of_the_build_context() -> None:
    lines = {ln.strip() for ln in (BACKEND / ".dockerignore").read_text().splitlines()}
    for must in ("*.db", "media", ".venv", ".env", "*.pem", "*.key", "*.keystore"):
        assert must in lines, f".dockerignore must list {must}"


def test_every_service_env_variable_the_compose_file_sets_is_a_setting_the_app_reads() -> None:
    """A typo in a variable name would silently run the service with its default. Each BFA_ name must be one the code
    reads.
    """
    config_text = (BACKEND / "app" / "config.py").read_text()
    doc = yaml.safe_load((BACKEND / "docker-compose.yml").read_text())
    for name in doc["services"]["api"]["environment"]:
        if name.startswith("BFA_") or name == "DATABASE_URL":
            assert f'"{name}"' in config_text, f"{name} is not read by app/config.py"


# ------------------------------------------------------ the checker itself must catch each violation (not vacuous)
GOOD = """FROM python:3.11.9-slim-bookworm
RUN pip install --no-cache-dir -r requirements.txt
COPY migrations ./migrations
USER bfa
HEALTHCHECK CMD true
"""


@pytest.mark.parametrize(
    "bad,expect",
    [
        (GOOD.replace("python:3.11.9-slim-bookworm", "python:latest"), "not an exact version"),
        (GOOD.replace("python:3.11.9-slim-bookworm", "python"), "no tag"),
        (GOOD.replace("python:3.11.9-slim-bookworm", "python:3.11-slim"), "not an exact version"),
        (GOOD.replace("USER bfa\n", ""), "no USER"),
        (GOOD.replace("USER bfa", "USER root"), "root"),
        (GOOD.replace("HEALTHCHECK CMD true\n", ""), "no HEALTHCHECK"),
        (GOOD + "ENV BFA_PSEUDONYM_SECRET=hunter2hunter2\n", "baked into the image"),
        (GOOD + "ARG DB_PASSWORD=abc\n", "baked into the image"),
        (GOOD + "COPY .env /srv/.env\n", "copies a secret"),
        (GOOD.replace("--no-cache-dir ", ""), "--no-cache-dir"),
        (GOOD.replace("COPY migrations ./migrations\n", ""), "migrations"),
    ],
)
def test_dockerfile_checker_catches_each_violation(bad: str, expect: str) -> None:
    assert dockerfile_problems(GOOD) == []
    found = dockerfile_problems(bad)
    assert any(expect in p for p in found), found


def test_compose_checker_catches_each_violation() -> None:
    good = yaml.safe_load((BACKEND / "docker-compose.yml").read_text())
    assert compose_problems(good, True) == []

    def mutate(fn: Any) -> list[str]:
        d = yaml.safe_load((BACKEND / "docker-compose.yml").read_text())
        fn(d)
        return compose_problems(d, False)

    def has(problems: list[str], text: str) -> bool:
        return any(text in p for p in problems)

    assert has(mutate(lambda d: d["services"]["db"].update(image="postgres:latest")), "not an exact version")
    assert has(mutate(lambda d: d["services"]["db"].update(image="postgres:16-alpine")), "not an exact version")
    assert has(mutate(lambda d: d["services"]["db"].pop("healthcheck")), "db has no healthcheck")
    assert has(mutate(lambda d: d["services"]["api"].update(healthcheck=None)), "api has no healthcheck")
    assert has(mutate(lambda d: d["services"]["api"].update(ports=["8000:8000"])), "every interface")
    assert has(mutate(lambda d: d["services"]["api"].update(ports=["0.0.0.0:8000:8000"])), "every interface")
    assert has(mutate(lambda d: d["services"]["db"].update(ports=["5432:5432"])), "database port is published")
    assert has(mutate(lambda d: d["services"]["migrate"].update(command=["true"])), "alembic upgrade head")
    assert has(mutate(lambda d: d["services"]["api"]["depends_on"].pop("migrate")), "wait for migrate")
    assert has(mutate(lambda d: d["services"]["migrate"].update(restart="always")), "restarts")
    assert has(mutate(lambda d: d["services"]["api"].update(volumes=[])), "media folder")
    assert has(mutate(lambda d: d["services"]["db"]["environment"].update(POSTGRES_PASSWORD="change-me")), "literal")
    assert has(
        mutate(
            lambda d: d["services"]["db"]["environment"].update(POSTGRES_PASSWORD="${POSTGRES_PASSWORD:-change-me}")
        ),
        "default value",
    )
    assert has(mutate(lambda d: d["services"]["api"]["environment"].update(BFA_PSEUDONYM_SECRET="abc")), "literal")
    assert has(mutate(lambda d: d["services"].pop("migrate")), "no migrate service")


# ----------------------------------------------------------- the service does not create tables on PostgreSQL
# (regression)
def test_service_creates_tables_on_sqlite_only(tmp_path: Path) -> None:
    """On PostgreSQL the schema is Alembic's job: starting the service must not touch the database (here: it must not
    even connect).
    """
    lite = Database(Settings(database_url=f"sqlite:///{tmp_path / 'x.db'}"))
    assert "athletes" in inspect(lite.engine).get_table_names()
    # No server is listening at this address: if the constructor tried create_all, it would raise OperationalError.
    pg = Database(Settings(database_url="postgresql+psycopg://bfa:x@127.0.0.1:1/bfa"))
    assert pg.engine.dialect.name == "postgresql"


# ------------------------------------------------------------------ /healthz must notice a database with no schema
# (PostgreSQL never migrated)
def test_healthz_answers_503_when_the_schema_is_missing_and_ok_when_it_is_there(make_client: Any) -> None:
    from sqlalchemy import select

    from app.models import Base

    c = make_client()
    ok = c.get("/healthz")
    assert ok.status_code == 200 and ok.json()["database"] == "up"
    from conftest import database

    db = database(c)
    Base.metadata.drop_all(db.engine)  # what an un-migrated PostgreSQL looks like: reachable, but no tables
    bad = c.get("/healthz")
    assert bad.status_code == 503 and "alembic upgrade head" in bad.json()["detail"]
    with db.open() as s:  # the select(1) alone would have said "up"
        assert s.execute(select(1)).scalar() == 1


def test_healthz_503_is_declared_in_the_contract_and_documented_as_a_readiness_check(make_client: Any) -> None:
    spec = make_client().get("/openapi.json").json()
    resp = spec["paths"]["/healthz"]["get"]["responses"]
    assert "200" in resp and "503" in resp and "alembic upgrade head" in resp["503"]["description"]
    assert "readiness" in spec["paths"]["/healthz"]["get"]["summary"].lower()
    for doc in (BACKEND / "README.md", BACKEND / "LOAD_TEST.md", BACKEND.parent / "docs" / "LLD.md"):
        text = doc.read_text()
        assert (
            "readiness" in text and "/v1/config" in text
        ), f"{doc.name} must say /healthz is a readiness check and name the liveness alternative"
    assert "not a version check" in (BACKEND / "app" / "main.py").read_text()


def test_load_test_runbook_matches_the_loopback_binding() -> None:
    text = (BACKEND / "LOAD_TEST.md").read_text()
    assert "ssh -L 8000:127.0.0.1:8000" in text and "same machine" in text
    assert "second** machine on the same network" not in text
    assert "(`pip install -r requirements-dev.txt`, run from `backend/`)" in text
