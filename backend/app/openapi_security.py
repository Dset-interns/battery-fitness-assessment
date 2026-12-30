"""The authentication story in the OpenAPI document: one apiKey scheme (declared by FastAPI from security.API_KEY), and for each operation the scopes it accepts.

FastAPI writes `components.securitySchemes.ApiKeyAuth` and each operation's required scope from the `Security(...)` dependencies in security.py, so the
document cannot say something the code does not do. What it adds here: the top-level default `security`, the long description of the scheme (the two kinds
of key, the scopes, the per-device tokens), an explicit empty `security` on the operations that need no key, the alternative that `admin` passes every
scope check, the 401 and 403 responses, and an "Access" line in each operation's description. OpenAPI 3.1 lets an apiKey requirement list role names,
which is how a scope is stated; two requirements in the list mean "either".
"""

from __future__ import annotations

from typing import Any

from fastapi import FastAPI

from .security import SCHEME


_WHO = {
    "device": "scope `device` (or `admin`). A per-device token works here only for its own device.",
    "export": "scope `export` (or `admin`). Reads the de-identified zone only.",
    "admin": "scope `admin` only.",
}
_METHODS = ("get", "put", "post", "delete", "options", "head", "patch", "trace")


def add_security(schema: dict[str, Any]) -> dict[str, Any]:
    schema["security"] = [{SCHEME: []}]  # the default: every operation needs a key unless it says otherwise
    for item in schema["paths"].values():
        for method in _METHODS:
            op = item.get(method)
            if op is None:
                continue
            required = op.get("security")
            if not required:
                op["security"] = []  # explicitly public (health and configuration)
                continue
            scope = required[0][SCHEME][0]
            if scope != "admin":
                required.append({SCHEME: ["admin"]})  # admin passes every scope check
            who = _WHO[scope]
            op["description"] = (
                f"{op['description'].rstrip()}\n\n**Access:** {who}" if op.get("description") else f"**Access:** {who}"
            )
            op["responses"].setdefault("401", {"description": "Missing or invalid API key"})
            op["responses"].setdefault(
                "403",
                {
                    "description": "The key's scope does not allow this operation, or a device token was used for another device"
                },
            )
    return schema


class BfaApi(FastAPI):
    """FastAPI with the security description added once to the generated OpenAPI document (served at /openapi.json too)."""

    def openapi(self) -> dict[str, Any]:
        first = self.openapi_schema is None
        schema = super().openapi()
        if first:
            add_security(schema)
        return schema
