#!/usr/bin/env python3
"""A throw-away server for the cross-language tests (tests/data/sync/uploaderBackend.test.js): in-memory database, fixed
keys, a temporary media folder.

    python backend/scripts/serve_test.py PORT MEDIA_DIR

Never for production: the keys are fixed and public. Prints "ready" on stdout once it is listening.
"""
import os
import sys

os.environ["BFA_AUTOSTART"] = "0"
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(HERE))

import uvicorn  # noqa: E402

from app.config import Settings  # noqa: E402
from app.main import create_app  # noqa: E402


def main() -> None:
    port, media = int(sys.argv[1]), sys.argv[2]
    app = create_app(
        Settings(
            database_url="sqlite:///:memory:",
            api_keys="dk:device,ek:export,ak:admin",
            pseudonym_secret="test-secret",
            media_dir=media,
            dev_open=False,
            allow_plaintext_ids=True,
        )
    )
    print("ready", flush=True)
    uvicorn.run(app, host="127.0.0.1", port=port, log_level="warning")


if __name__ == "__main__":
    main()
