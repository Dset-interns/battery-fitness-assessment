"""Starts the service, with TLS when a certificate is given: `python -m app.serve`.

The phone sends the athletes' data and videos, so the connection must be encrypted. There are two ways to get that:

* put a TLS-terminating proxy or load balancer in front of the service (the usual production layout; docker-compose.yml
publishes the port on the loopback only), or
* give the service its own certificate: BFA_TLS_CERT and BFA_TLS_KEY (paths to the certificate chain and the private
key, in PEM). It then speaks HTTPS itself.

Giving only one of the two, or a path that does not exist, stops the start with a message: the service never falls back
to plain HTTP by itself.
Settings: BFA_HOST (default 0.0.0.0), BFA_PORT (8000), BFA_WORKERS (2).
"""

from __future__ import annotations

import os
import sys
from collections.abc import Mapping
from typing import Any


class ServeError(Exception):
    """The settings cannot start the service."""


def _int(env: Mapping[str, str], name: str, default: int, low: int, high: int) -> int:
    raw = env.get(name, "").strip()
    if not raw:
        return default
    try:
        n = int(raw)
    except ValueError:
        raise ServeError(f"{name} must be a whole number, not {raw!r}") from None
    if not low <= n <= high:
        raise ServeError(f"{name} must be from {low} to {high}, not {n}")
    return n


def build_run_args(env: Mapping[str, str]) -> dict[str, Any]:
    """The arguments for uvicorn from the environment. Raises ServeError for anything that would start the service in a
    way nobody asked for.
    """
    cert, key = env.get("BFA_TLS_CERT", "").strip(), env.get("BFA_TLS_KEY", "").strip()
    if bool(cert) != bool(key):
        raise ServeError(
            "Give both BFA_TLS_CERT and BFA_TLS_KEY, or neither: one alone would silently serve plain HTTP."
        )
    args: dict[str, Any] = {
        "host": env.get("BFA_HOST", "").strip()
        or "0.0.0.0",  # noqa: S104 - the container's own address; the compose file publishes it on the loopback only
        "port": _int(env, "BFA_PORT", 8000, 1, 65535),
        "workers": _int(env, "BFA_WORKERS", 2, 1, 64),
        "proxy_headers": True,
    }
    if cert:
        for name, path in (("BFA_TLS_CERT", cert), ("BFA_TLS_KEY", key)):
            if not os.path.isfile(path):
                raise ServeError(f"{name} names a file that does not exist: {path}")
        args["ssl_certfile"], args["ssl_keyfile"] = cert, key
    return args


def main(env: Mapping[str, str] | None = None) -> int:
    try:
        args = build_run_args(os.environ if env is None else env)
    except ServeError as e:
        print(f"app.serve: {e}", file=sys.stderr)
        return 2
    import uvicorn

    uvicorn.run("app.main:app", **args)
    return 0


if __name__ == "__main__":
    sys.exit(main())
