"""docs/API_Spec.yaml and docs/DB_Schema.sql: well formed, secured, and exactly what the code generates today."""

from __future__ import annotations

import importlib.util
import json
import os
import re
from pathlib import Path
from types import ModuleType
from typing import Any

import pytest
import yaml
from conftest import ADM, DEV, EXP
from fastapi.testclient import TestClient

BACKEND = Path(__file__).resolve().parent.parent
DOCS = BACKEND.parent / "docs"
SPEC_PATH = DOCS / "API_Spec.yaml"
METHODS = ("get", "put", "post", "delete", "patch", "options", "head")


def load_exporter() -> ModuleType:
    spec = importlib.util.spec_from_file_location("export_contract", BACKEND / "scripts" / "export_contract.py")
    assert spec is not None and spec.loader is not None
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


@pytest.fixture(scope="module")
def spec() -> dict[str, Any]:
    loaded = yaml.safe_load(SPEC_PATH.read_text(encoding="utf-8"))
    assert isinstance(loaded, dict)
    return loaded


def operations(spec: dict[str, Any]) -> list[tuple[str, str, dict[str, Any]]]:
    return [(path, m, item[m]) for path, item in spec["paths"].items() for m in METHODS if m in item]


# ------------------------------------------------------------------------------------------------ the document
def test_the_yaml_parses_as_openapi_3_1(spec: dict[str, Any]) -> None:
    assert spec["openapi"].startswith("3.1")
    assert spec["info"]["title"] and spec["info"]["version"]
    assert len(operations(spec)) >= 18


def test_the_api_key_scheme_is_declared_and_is_the_default(spec: dict[str, Any]) -> None:
    scheme = spec["components"]["securitySchemes"]["ApiKeyAuth"]
    assert (scheme["type"], scheme["in"], scheme["name"]) == ("apiKey", "header", "X-API-Key")
    assert spec["security"] == [{"ApiKeyAuth": []}]
    for word in ("device", "export", "admin", "Per-device tokens", "POST /v1/admin/devices"):
        assert word in scheme["description"], word


def test_every_operation_outside_ops_has_a_security_requirement(spec: dict[str, Any]) -> None:
    for path, method, op in operations(spec):
        label = f"{method.upper()} {path}"
        if "ops" in op.get("tags", []):
            assert op["security"] == [], f"{label}: health and configuration need no key"
            continue
        assert op["security"], f"{label}: no security requirement"
        for requirement in op["security"]:
            assert list(requirement) == ["ApiKeyAuth"], label
            assert requirement["ApiKeyAuth"][0] in ("device", "export", "admin"), label
        assert "admin" in {r["ApiKeyAuth"][0] for r in op["security"]}, f"{label}: admin passes every scope check"
        assert "**Access:**" in op["description"], label
        assert {"401", "403"} <= set(op["responses"]), label
        assert not [
            p for p in op.get("parameters", []) if p["name"].lower() == "x-api-key"
        ], f"{label}: the key belongs to the scheme"


def test_the_scopes_in_the_document_are_the_ones_the_server_enforces(client: TestClient, spec: dict[str, Any]) -> None:
    """Call every secured operation with each kind of key: a key outside the documented scopes gets 401/403, never a
    pass.
    """
    keys = {"device": DEV, "export": EXP, "admin": ADM}
    for path, method, op in operations(spec):
        if "ops" in op.get("tags", []):
            continue
        allowed = {r["ApiKeyAuth"][0] for r in op["security"]}
        url = re.sub(r"\{[^}]+\}", "x", path)
        assert client.request(method.upper(), url).status_code == 401, f"{method.upper()} {path} without a key"
        for scope, headers in keys.items():
            if scope not in allowed:
                assert (
                    client.request(method.upper(), url, headers=headers).status_code == 403
                ), f"{method.upper()} {path} with scope {scope}"


def test_the_yaml_says_the_same_as_the_json(spec: dict[str, Any]) -> None:
    assert spec == json.loads((BACKEND / "openapi.json").read_text(encoding="utf-8"))


def test_the_live_openapi_endpoint_carries_the_security_too(client: TestClient, spec: dict[str, Any]) -> None:
    live = client.get("/openapi.json").json()
    assert live == spec


# ----------------------------------------------------------------------------------------------- up to date
def test_the_generated_files_are_up_to_date_with_the_code() -> None:
    """Regenerating gives the same bytes. If this fails, run: python backend/scripts/export_contract.py"""
    exporter = load_exporter()
    for path, text in exporter.render().items():
        assert os.path.exists(path), path
        assert (
            Path(path).read_text(encoding="utf-8") == text
        ), f"{path} is out of date: run python backend/scripts/export_contract.py"


def test_the_check_flag_agrees() -> None:
    assert load_exporter().main(["--check"]) == 0


def test_the_database_schema_in_docs_is_a_copy_of_the_backend_one() -> None:
    assert (DOCS / "DB_Schema.sql").read_text(encoding="utf-8") == (BACKEND / "schema.sql").read_text(encoding="utf-8")


def test_the_schema_file_names_every_table_the_models_declare() -> None:
    from app.models import Base

    sql = (DOCS / "DB_Schema.sql").read_text(encoding="utf-8")
    for name in Base.metadata.tables:
        assert f"CREATE TABLE {name} (" in sql, name
