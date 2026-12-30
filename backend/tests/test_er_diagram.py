"""The ER diagram in docs/LLD.md must match backend/app/models.py (tables, columns, key markers, foreign keys and
cascades).

The diagram is generated from the models; this test fails if a model changes and the document is not updated, or the
other way round.
"""

from __future__ import annotations

import re
from pathlib import Path

from sqlalchemy import UniqueConstraint

from app.models import Base
from conftest import MakeClient

LLD = Path(__file__).resolve().parent.parent.parent / "docs" / "LLD.md"
TYPES = {
    "varchar": "string",
    "datetime": "datetime",
    "integer": "int",
    "boolean": "bool",
    "text": "text",
    "float": "float",
    "json": "json",
    "date": "date",
    "blob": "blob",
}


def diagram() -> str:
    m = re.search(r"```mermaid\n(erDiagram\n.*?)\n```", LLD.read_text(), re.S)
    assert m, "docs/LLD.md has no erDiagram block"
    return m.group(1)


def from_models() -> tuple[dict[str, list[str]], set[str]]:
    tables: dict[str, list[str]] = {}
    rels: set[str] = set()
    for name, t in Base.metadata.tables.items():
        uniq = {c.name for uc in t.constraints if isinstance(uc, UniqueConstraint) for c in uc.columns}
        rows = []
        for c in t.columns:
            keys = [
                k
                for k, on in (
                    ("PK", c.primary_key),
                    ("FK", bool(c.foreign_keys)),
                    ("UK", bool(c.unique) or c.name in uniq),
                )
                if on
            ]
            row = (
                f"{TYPES[str(c.type).split('(')[0].lower()]} {c.name}"
                + (" " + ",".join(keys) if keys else "")
                + (' "nullable"' if c.nullable and not c.primary_key else "")
            )
            rows.append(row)
        tables[name] = rows
        for c in t.columns:
            for fk in c.foreign_keys:
                rels.add(
                    f'{fk.column.table.name} ||--o{{ {name} : "{c.name}{" (cascade)" if fk.ondelete == "CASCADE" else ""}"'
                )
    return tables, rels


def from_document(text: str) -> tuple[dict[str, list[str]], set[str]]:
    tables: dict[str, list[str]] = {}
    rels: set[str] = set()
    cur: str | None = None
    for raw in text.splitlines()[1:]:
        line = raw.strip()
        if re.match(r"^\w+ \{$", line):
            cur = line.split()[0]
            tables[cur] = []
        elif line == "}":
            cur = None
        elif cur is not None:
            tables[cur].append(line)
        elif line:
            rels.add(line)
    return tables, rels


def test_er_diagram_matches_the_models() -> None:
    doc_tables, doc_rels = from_document(diagram())
    model_tables, model_rels = from_models()
    assert set(doc_tables) == set(model_tables), "tables differ"
    for name in model_tables:
        assert doc_tables[name] == model_tables[name], f"columns of {name} differ"
    assert doc_rels == model_rels, "relationships differ"


def test_the_comparison_catches_a_change() -> None:
    text = diagram().replace("string pseudonym PK", "string pseudonym_x PK", 1)
    doc_tables, _ = from_document(text)
    model_tables, _ = from_models()
    assert doc_tables["deid_subjects"] != model_tables["deid_subjects"]


def test_lld_names_every_route_of_the_api(make_client: MakeClient) -> None:
    """docs/LLD.md section H must mention every path of the real API (parameter names aside), so a new route cannot be
    left out of the document.
    """
    spec = make_client().get("/openapi.json").json()
    text = re.sub(r"\{[^}]*\}", "{}", LLD.read_text())
    missing = [p for p in spec["paths"] if re.sub(r"\{[^}]*\}", "{}", p) not in text]
    assert missing == []
    assert len(spec["paths"]) >= 15  # the loop above must have something to check
