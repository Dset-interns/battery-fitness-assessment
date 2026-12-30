#!/usr/bin/env python3
"""Regenerate the API and database contracts from the code, so the documents never drift from it.

    python backend/scripts/export_contract.py            # write the four files
    python backend/scripts/export_contract.py --check    # exit 1 if any is out of date (what CI and the tests run)

Writes: backend/openapi.json, docs/API_Spec.yaml (OpenAPI 3.1 with securitySchemes), backend/schema.sql (PostgreSQL,
from app/models.py)
and docs/DB_Schema.sql (a copy of schema.sql).
"""

from __future__ import annotations

import json
import os
import sys

os.environ["BFA_AUTOSTART"] = "0"
HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
DOCS = os.path.join(os.path.dirname(ROOT), "docs")
sys.path.insert(0, ROOT)

import yaml  # noqa: E402
from sqlalchemy import create_mock_engine  # noqa: E402
from sqlalchemy.schema import CreateIndex, CreateTable  # noqa: E402

from app.config import Settings  # noqa: E402
from app.main import create_app  # noqa: E402
from app.models import Base  # noqa: E402

YAML_HEADER = (
    "# OpenAPI 3.1 contract, generated from the code by backend/scripts/export_contract.py. Do not edit by hand.\n"
)


def schema_sql() -> str:
    d = create_mock_engine(
        "postgresql+psycopg://", lambda sql, *args, **kw: None
    ).dialect  # a dialect to compile for, no connection
    out = [
        "-- PostgreSQL schema, generated from app/models.py by scripts/export_contract.py. Do not edit by hand.",
        "-- Identified zone: devices, device_keys, device_tokens, athletes, uploads, consents, attempts, results, media, sync_log.",
        "-- De-identified zone: deid_subjects, deid_results. See README.md for giving each zone its own schema and role.",
        "-- Production applies the same schema with `alembic upgrade head` (backend/migrations); this file is the readable reference.",
        "",
    ]
    for table in Base.metadata.sorted_tables:
        out.append(str(CreateTable(table).compile(dialect=d)).strip() + ";")
        for ix in sorted(table.indexes, key=lambda i: i.name or ""):
            out.append(str(CreateIndex(ix).compile(dialect=d)).strip() + ";")
        out.append("")
    return "\n".join(out)


def render() -> dict[str, str]:
    """The content of every generated file, keyed by its path."""
    spec = create_app(Settings(database_url="sqlite:///:memory:", allow_plaintext_ids=True)).openapi()
    sql = schema_sql()
    return {
        os.path.join(ROOT, "openapi.json"): json.dumps(spec, indent=2, ensure_ascii=False) + "\n",
        os.path.join(DOCS, "API_Spec.yaml"): YAML_HEADER
        + yaml.safe_dump(spec, sort_keys=False, allow_unicode=True, width=120),
        os.path.join(ROOT, "schema.sql"): sql,
        os.path.join(DOCS, "DB_Schema.sql"): sql,
    }


def main(argv: list[str]) -> int:
    files = render()
    if "--check" in argv:
        stale = [p for p, text in files.items() if not os.path.exists(p) or open(p, encoding="utf-8").read() != text]
        for p in stale:
            print("out of date:", p, file=sys.stderr)
        return 1 if stale else 0
    for path, text in files.items():
        os.makedirs(os.path.dirname(path), exist_ok=True)
        with open(
            path, "w", encoding="utf-8", newline="\n"
        ) as f:  # LF on every system, so the files are the same bytes on Windows and on a Mac
            f.write(text)
    print("wrote " + ", ".join(os.path.relpath(p, os.path.dirname(ROOT)) for p in files))
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
