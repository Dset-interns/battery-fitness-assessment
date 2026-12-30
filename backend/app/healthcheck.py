"""The container's health probe (Dockerfile HEALTHCHECK): GET /healthz on this machine, over HTTPS when the service
itself serves HTTPS.

With BFA_TLS_CERT and BFA_TLS_KEY the process speaks HTTPS only (app/serve.py), so a plain-HTTP probe would report a
healthy service as unhealthy and an orchestrator could
restart it in a loop. The probe talks to the loopback address only and the certificate is made for the service's public
name, so the probe does not verify it
(an unverified context); it checks that the service answers, not who it is.
"""

from __future__ import annotations

import ssl
import sys
import urllib.request
from collections.abc import Mapping


def probe_url(env: Mapping[str, str]) -> str:
    """http or https (BFA_TLS_CERT set), on the port the service listens on (BFA_PORT, 8000 by default)."""
    scheme = "https" if env.get("BFA_TLS_CERT", "").strip() else "http"
    port = env.get("BFA_PORT", "").strip() or "8000"
    return f"{scheme}://127.0.0.1:{port}/healthz"


def probe(env: Mapping[str, str], timeout: float = 3.0) -> int:
    """0 when the service answers 200, 1 otherwise (an HTTP error, no connection, a TLS failure)."""
    url = probe_url(env)
    context = (
        ssl._create_unverified_context() if url.startswith("https") else None
    )  # noqa: S323 - loopback only, see the module text
    try:
        with urllib.request.urlopen(url, timeout=timeout, context=context) as r:  # noqa: S310 - a fixed loopback URL
            return 0 if r.status == 200 else 1
    except (OSError, ValueError) as e:
        print(f"health probe failed: {e}", file=sys.stderr)
        return 1


if __name__ == "__main__":
    import os

    sys.exit(probe(os.environ))
