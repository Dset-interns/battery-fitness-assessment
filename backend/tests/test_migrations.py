"""The Alembic migration and app/models.py must describe the same schema.

If someone changes models.py without writing a revision, test_the_models_and_the_migration_agree fails (and so does
`alembic check`).
The migrations are run here on SQLite; they have not been run against PostgreSQL in this environment (see README.md).
"""

from __future__ import annotations

import os
from pathlib import Path
from typing import Any

import pytest
from alembic import command
from alembic.autogenerate import compare_metadata
from alembic.config import Config
from alembic.migration import MigrationContext
from alembic.script import ScriptDirectory
from sqlalchemy import Engine, ForeignKeyConstraint, Table, UniqueConstraint, create_engine, inspect, text
from sqlalchemy.dialects import sqlite

from app.models import Base

BACKEND = Path(__file__).resolve().parent.parent
Schema = dict[str, dict[str, Any]]


def config() -> Config:
    cfg = Config(str(BACKEND / "alembic.ini"))
    cfg.attributes["configure_logger"] = False  # leave pytest's logging handlers alone
    return cfg


@pytest.fixture
def url(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> str:
    """A fresh SQLite file, handed to Alembic the way production does it: through DATABASE_URL (the BFA settings)."""
    u = f"sqlite:///{tmp_path / 'migrated.db'}"
    monkeypatch.setenv("DATABASE_URL", u)
    return u


def reflected(engine: Engine) -> Schema:
    insp = inspect(engine)
    out: Schema = {}
    for name in insp.get_table_names():
        if name == "alembic_version":
            continue
        out[name] = {
            "columns": {
                c["name"]: (c["type"].compile(dialect=sqlite.dialect()), bool(c["nullable"]))
                for c in insp.get_columns(name)
            },
            "pk": tuple(insp.get_pk_constraint(name)["constrained_columns"]),
            "indexes": {(i["name"], tuple(i["column_names"]), bool(i["unique"])) for i in insp.get_indexes(name)},
            "uniques": {(u["name"], tuple(u["column_names"])) for u in insp.get_unique_constraints(name)},
            "fks": {
                (
                    tuple(f["constrained_columns"]),
                    f["referred_table"],
                    tuple(f["referred_columns"]),
                    (f["options"] or {}).get("ondelete"),
                )
                for f in insp.get_foreign_keys(name)
            },
        }
    return out


def declared() -> Schema:
    out: Schema = {}
    for t in Base.metadata.sorted_tables:
        out[t.name] = describe(t)
    return out


def describe(t: Table) -> dict[str, Any]:
    return {
        "columns": {c.name: (c.type.compile(dialect=sqlite.dialect()), bool(c.nullable)) for c in t.columns},
        "pk": tuple(c.name for c in t.primary_key.columns),
        "indexes": {(i.name, tuple(c.name for c in i.columns), bool(i.unique)) for i in t.indexes},
        "uniques": {
            (u.name, tuple(c.name for c in u.columns)) for u in t.constraints if isinstance(u, UniqueConstraint)
        },
        "fks": {
            (
                tuple(c.parent.name for c in f.elements),
                f.elements[0].column.table.name,
                tuple(c.column.name for c in f.elements),
                f.ondelete,
            )
            for f in t.constraints
            if isinstance(f, ForeignKeyConstraint)
        },
    }


def differences(have: Schema, want: Schema) -> list[str]:
    """Human-readable differences between what the database has and what the models declare."""
    out = [f"table {t}: in the models, not in the database" for t in sorted(set(want) - set(have))]
    out += [f"table {t}: in the database, not in the models" for t in sorted(set(have) - set(want))]
    for t in sorted(set(have) & set(want)):
        for part in ("columns", "pk", "indexes", "uniques", "fks"):
            if have[t][part] != want[t][part]:
                out.append(f"table {t}: {part} differ: database {have[t][part]!r} vs models {want[t][part]!r}")
    return out


def tables(engine: Engine) -> set[str]:
    return set(inspect(engine).get_table_names())


# ------------------------------------------------------------------------------------------------------ tests
def test_the_revisions_form_one_line_ending_at_the_head() -> None:
    script = ScriptDirectory.from_config(config())
    assert script.get_heads() == ["0003"]
    assert [r.revision for r in script.walk_revisions()] == ["0003", "0002", "0001"]  # newest first: no branch, no gap


def test_upgrade_head_creates_every_table_and_column_the_models_declare(url: str) -> None:
    command.upgrade(config(), "head")
    engine = create_engine(url)
    try:
        assert tables(engine) == set(Base.metadata.tables) | {"alembic_version"}
        insp = inspect(engine)
        for t in Base.metadata.sorted_tables:
            assert {c["name"] for c in insp.get_columns(t.name)} == {c.name for c in t.columns}, t.name
        for needed in ("device_keys", "device_tokens", "uploads"):
            assert needed in tables(engine)
        attempt_cols = {c["name"] for c in insp.get_columns("attempts")}
        assert {"declaration", "declaration_ok", "declaration_reason", "video_sha256", "reasons"} <= attempt_cols
    finally:
        engine.dispose()


def test_the_models_and_the_migration_agree(url: str) -> None:
    """Columns, types, nullability, primary keys, indexes, unique constraints and foreign keys: reflected from the
    migrated database against Base.metadata.
    """
    command.upgrade(config(), "head")
    engine = create_engine(url)
    try:
        assert differences(reflected(engine), declared()) == []
        # The same check done by Alembic's own comparator (what `alembic check` runs): nothing left to autogenerate.
        with engine.connect() as conn:
            ctx = MigrationContext.configure(conn, opts={"compare_type": True})
            assert compare_metadata(ctx, Base.metadata) == []
    finally:
        engine.dispose()


def test_the_comparison_notices_a_model_change_that_has_no_migration(url: str) -> None:
    """Prove the guard bites: a column that exists in the database but not in the models (or the reverse) is reported."""
    command.upgrade(config(), "head")
    engine = create_engine(url)
    try:
        with engine.begin() as conn:
            conn.execute(text("ALTER TABLE athletes ADD COLUMN shoe_size INTEGER"))
            conn.execute(text("CREATE INDEX ix_stray ON sync_log (received_at)"))
        diff = differences(reflected(engine), declared())
        assert any("athletes: columns differ" in d for d in diff)
        assert any("sync_log: indexes differ" in d for d in diff)
        with engine.connect() as conn:
            ctx = MigrationContext.configure(conn, opts={"compare_type": True})
            assert compare_metadata(ctx, Base.metadata) != []
    finally:
        engine.dispose()


def test_downgrade_base_leaves_only_the_version_table(url: str) -> None:
    command.upgrade(config(), "head")
    command.downgrade(config(), "base")
    engine = create_engine(url)
    try:
        assert tables(engine) <= {"alembic_version"}
        assert inspect(engine).get_indexes("alembic_version") == []
    finally:
        engine.dispose()


def test_upgrade_downgrade_upgrade_works_and_ends_with_the_same_schema(url: str) -> None:
    command.upgrade(config(), "head")
    engine = create_engine(url)
    try:
        first = reflected(engine)
    finally:
        engine.dispose()
    command.downgrade(config(), "base")
    command.upgrade(config(), "head")
    engine = create_engine(url)
    try:
        assert reflected(engine) == first
        assert differences(reflected(engine), declared()) == []
    finally:
        engine.dispose()


def test_the_downgrade_works_on_a_database_that_holds_rows(url: str) -> None:
    """Dropping in reverse dependency order must not trip over foreign keys when there is data."""
    command.upgrade(config(), "head")
    engine = create_engine(url)
    try:
        with engine.begin() as conn:
            conn.execute(text("PRAGMA foreign_keys=ON"))
            conn.execute(
                text(
                    "INSERT INTO devices (id, assessor, app_version, first_seen, last_seen) VALUES ('d', '', '', '2026-01-01', '2026-01-01')"
                )
            )
            conn.execute(
                text(
                    "INSERT INTO deid_subjects (pseudonym, age_years, age_band, gender, assessment_month, updated_at) "
                    "VALUES ('S-1', 9, '9-11', 'F', '2026-11', '2026-01-01')"
                )
            )
        engine.dispose()
        command.downgrade(config(), "base")
        assert tables(engine) <= {"alembic_version"}
    finally:
        engine.dispose()


def test_a_migrated_database_is_usable_by_the_service(url: str, tmp_path: Path) -> None:
    """The service (which also runs create_all on start-up) comes up against a migrated database and answers /healthz
    and a sync.
    """
    from fastapi.testclient import TestClient

    from app.config import Settings
    from app.main import create_app

    command.upgrade(config(), "head")
    c = TestClient(
        create_app(
            Settings(
                database_url=url,
                api_keys="dk:device,ek:export,ak:admin",
                pseudonym_secret="s",
                media_dir=str(tmp_path / "media"),
                dev_open=False,
            )
        )
    )
    assert c.get("/healthz").json()["database"] == "up"
    assert c.get("/v1/stats", headers={"X-API-Key": "ek"}).json()["athletes"] == 0


def test_env_reads_the_url_from_the_bfa_settings_not_from_alembic_ini(url: str) -> None:
    live = [
        ln
        for ln in (BACKEND / "alembic.ini").read_text().splitlines()
        if ln.strip() and not ln.lstrip().startswith("#")
    ]
    assert not any(ln.startswith("sqlalchemy.url") for ln in live)
    cfg = config()
    assert cfg.get_main_option("sqlalchemy.url") is None
    assert os.environ["DATABASE_URL"] == url
    command.upgrade(cfg, "head")
    assert (Path(url.removeprefix("sqlite:///"))).exists()
