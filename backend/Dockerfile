FROM python:3.11-slim

ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1
WORKDIR /srv

# The exact versions (requirements.lock), not the readable list (requirements.txt): the same dependencies on every build. See BUILD.md.
COPY requirements.lock .
RUN pip install --no-cache-dir -r requirements.lock

COPY app ./app
# Migrations: run `alembic upgrade head` as a release step, e.g. `docker compose run --rm api alembic upgrade head`.
COPY alembic.ini ./
COPY migrations ./migrations

# Run as an unprivileged user; the media folder is a volume.
RUN useradd --system --create-home bfa && mkdir -p /data/media && chown -R bfa /data
USER bfa
ENV BFA_MEDIA_DIR=/data/media

EXPOSE 8000
HEALTHCHECK --interval=30s --timeout=5s CMD python -c "import urllib.request;urllib.request.urlopen('http://127.0.0.1:8000/healthz')" || exit 1

# One process per container; scale by running more replicas behind a load balancer.
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000", "--workers", "2", "--proxy-headers"]
