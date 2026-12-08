# The sync service image. Build from backend/:  docker build -t bfa-api .
# The base image is pinned to an exact Python version on a named Debian release; update it on purpose, not by accident.
FROM python:3.11.9-slim-bookworm

ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1
WORKDIR /srv

# The exact versions (requirements.lock), not the readable list (requirements.txt): the same dependencies on every build. See BUILD.md.
COPY requirements.lock .
RUN pip install --no-cache-dir -r requirements.lock

COPY app ./app
# Migrations ship in the image; the schema is created by `alembic upgrade head` as its own step (the "migrate" service in
# docker-compose.yml), never by the service itself on PostgreSQL.
COPY alembic.ini ./
COPY migrations ./migrations

# Run as an unprivileged user (fixed numeric id, so an orchestrator can check it); the media folder is a volume.
# No key, password, database file or media is baked into the image: every secret arrives as an environment variable at run time.
RUN useradd --system --uid 10001 --create-home bfa && mkdir -p /data/media && chown -R bfa /data
USER bfa
ENV BFA_MEDIA_DIR=/data/media
VOLUME ["/data/media"]

EXPOSE 8000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 CMD ["python", "-c", "import urllib.request; urllib.request.urlopen('http://127.0.0.1:8000/healthz', timeout=3)"]

# One container, two worker processes; scale out by running more replicas behind a load balancer.
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000", "--workers", "2", "--proxy-headers"]
