"""Initial schema: both zones, per-device credentials, resumable uploads, signed-declaration verdicts.

Written by hand from app/models.py (tests/test_migrations.py fails if the two ever disagree).
Identified zone:   devices, device_keys, device_tokens, athletes, uploads, consents, attempts, results, media, sync_log.
De-identified zone: deid_subjects, deid_results.

Revision ID: 0001
Revises:
Create Date: 2026-12-01
"""

from __future__ import annotations

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0001"
down_revision: str | None = None
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    # ------------------------------------------------------------------------------------------ identified zone
    op.create_table(
        "devices",
        sa.Column("id", sa.String(64), nullable=False),
        sa.Column("assessor", sa.String(120), nullable=False),
        sa.Column("app_version", sa.String(32), nullable=False),
        sa.Column("first_seen", sa.DateTime(timezone=True), nullable=False),
        sa.Column("last_seen", sa.DateTime(timezone=True), nullable=False),
        sa.PrimaryKeyConstraint("id"),
    )

    op.create_table(
        "device_keys",
        sa.Column("id", sa.Integer(), autoincrement=True, nullable=False),
        sa.Column("device_id", sa.String(64), nullable=False),
        sa.Column("public_key_raw", sa.String(100), nullable=False),
        sa.Column("alias", sa.String(60), nullable=False),
        sa.Column("hardware_backed", sa.Boolean(), nullable=False),
        sa.Column("registered_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("revoked_at", sa.DateTime(timezone=True), nullable=True),
        sa.ForeignKeyConstraint(["device_id"], ["devices.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("device_id", "public_key_raw", name="uq_device_key"),
    )
    op.create_index("ix_device_keys_device_id", "device_keys", ["device_id"])

    op.create_table(
        "device_tokens",
        sa.Column("id", sa.Integer(), autoincrement=True, nullable=False),
        sa.Column("device_id", sa.String(64), nullable=False),
        sa.Column("token_sha256", sa.String(64), nullable=False),
        sa.Column("label", sa.String(80), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("revoked_at", sa.DateTime(timezone=True), nullable=True),
        sa.ForeignKeyConstraint(["device_id"], ["devices.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("token_sha256"),
    )
    op.create_index("ix_device_tokens_device_id", "device_tokens", ["device_id"])

    op.create_table(
        "athletes",
        sa.Column("uid", sa.String(36), nullable=False),
        sa.Column("device_id", sa.String(64), nullable=False),
        sa.Column("local_id", sa.String(40), nullable=False),
        sa.Column("pseudonym", sa.String(32), nullable=False),
        sa.Column("name", sa.String(160), nullable=False),
        sa.Column("age_years", sa.Integer(), nullable=False),
        sa.Column("gender", sa.String(1), nullable=False),
        sa.Column("school", sa.String(200), nullable=False),
        sa.Column("id_type", sa.String(10), nullable=False),
        sa.Column("id_number", sa.String(40), nullable=False),
        sa.Column("assessment_date", sa.Date(), nullable=False),
        sa.Column("mother_cm", sa.Integer(), nullable=True),
        sa.Column("mother_source", sa.String(16), nullable=False),
        sa.Column("father_cm", sa.Integer(), nullable=True),
        sa.Column("father_source", sa.String(16), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["device_id"], ["devices.id"]),
        sa.PrimaryKeyConstraint("uid"),
        sa.UniqueConstraint("device_id", "local_id", name="uq_athlete_device_local"),
    )
    op.create_index("ix_athletes_device_id", "athletes", ["device_id"])
    op.create_index("ix_athletes_pseudonym", "athletes", ["pseudonym"])

    op.create_table(
        "uploads",
        sa.Column("id", sa.String(36), nullable=False),
        sa.Column("device_id", sa.String(64), nullable=False),
        sa.Column("athlete_uid", sa.String(36), nullable=False),
        sa.Column("test_key", sa.String(32), nullable=False),
        sa.Column("attempt_id", sa.String(120), nullable=True),
        sa.Column("key", sa.String(120), nullable=False),
        sa.Column("kind", sa.String(10), nullable=False),
        sa.Column("mime", sa.String(60), nullable=False),
        sa.Column("size_bytes", sa.Integer(), nullable=False),
        sa.Column("sha256", sa.String(64), nullable=False),
        sa.Column("offset", sa.Integer(), nullable=False),
        sa.Column("status", sa.String(10), nullable=False),
        sa.Column("part_path", sa.Text(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["athlete_uid"], ["athletes.uid"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("athlete_uid", "key", name="uq_upload_key"),
    )
    op.create_index("ix_uploads_device_id", "uploads", ["device_id"])
    op.create_index("ix_uploads_athlete_uid", "uploads", ["athlete_uid"])

    op.create_table(
        "consents",
        sa.Column("id", sa.Integer(), autoincrement=True, nullable=False),
        sa.Column("athlete_uid", sa.String(36), nullable=False),
        sa.Column("version", sa.Integer(), nullable=False),
        sa.Column("signed_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("signer_name", sa.String(160), nullable=False),
        sa.Column("relationship", sa.String(10), nullable=False),
        sa.Column("minor", sa.Boolean(), nullable=False),
        sa.Column("item_assess", sa.Boolean(), nullable=False),
        sa.Column("item_video", sa.Boolean(), nullable=False),
        sa.Column("item_data", sa.Boolean(), nullable=False),
        sa.Column("item_parent_height", sa.Boolean(), nullable=False),
        sa.Column("item_location", sa.Boolean(), nullable=False),
        sa.Column("assessor", sa.String(120), nullable=False),
        sa.Column("signature_png", sa.LargeBinary(), nullable=True),
        sa.Column("received_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["athlete_uid"], ["athletes.uid"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("athlete_uid", "signed_at", name="uq_consent_athlete_time"),
    )
    op.create_index("ix_consents_athlete_uid", "consents", ["athlete_uid"])

    op.create_table(
        "attempts",
        sa.Column("id", sa.Integer(), autoincrement=True, nullable=False),
        sa.Column("athlete_uid", sa.String(36), nullable=False),
        sa.Column("test_key", sa.String(32), nullable=False),
        sa.Column("attempt_id", sa.String(120), nullable=False),
        sa.Column("attempt_no", sa.Integer(), nullable=False),
        sa.Column("valid", sa.Boolean(), nullable=False),
        sa.Column("value", sa.Float(), nullable=True),
        sa.Column("unit", sa.String(10), nullable=False),
        sa.Column("confidence", sa.String(5), nullable=False),
        sa.Column("method", sa.Text(), nullable=False),
        sa.Column("audit", sa.JSON(), nullable=False),
        sa.Column("video_key", sa.String(120), nullable=True),
        sa.Column("video_duration_s", sa.Float(), nullable=True),
        sa.Column("video_size_bytes", sa.Integer(), nullable=True),
        sa.Column("declaration", sa.JSON(), nullable=True),
        sa.Column("declaration_ok", sa.Boolean(), nullable=True),
        sa.Column("declaration_reason", sa.String(60), nullable=False),
        sa.Column("video_sha256", sa.String(64), nullable=True),
        sa.Column("reasons", sa.JSON(), nullable=False),
        sa.Column("received_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["athlete_uid"], ["athletes.uid"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("athlete_uid", "test_key", "attempt_id", name="uq_attempt"),
    )
    op.create_index("ix_attempts_athlete_uid", "attempts", ["athlete_uid"])
    op.create_index("ix_attempt_athlete_test", "attempts", ["athlete_uid", "test_key"])

    op.create_table(
        "results",
        sa.Column("id", sa.Integer(), autoincrement=True, nullable=False),
        sa.Column("athlete_uid", sa.String(36), nullable=False),
        sa.Column("test_key", sa.String(32), nullable=False),
        sa.Column("status", sa.String(10), nullable=False),
        sa.Column("best_value", sa.Float(), nullable=True),
        sa.Column("unit", sa.String(10), nullable=False),
        sa.Column("confidence", sa.String(5), nullable=False),
        sa.Column("attempts_count", sa.Integer(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["athlete_uid"], ["athletes.uid"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("athlete_uid", "test_key", name="uq_result"),
    )
    op.create_index("ix_results_athlete_uid", "results", ["athlete_uid"])

    op.create_table(
        "media",
        sa.Column("id", sa.Integer(), autoincrement=True, nullable=False),
        sa.Column("athlete_uid", sa.String(36), nullable=False),
        sa.Column("test_key", sa.String(32), nullable=False),
        sa.Column("attempt_id", sa.String(120), nullable=True),
        sa.Column("kind", sa.String(10), nullable=False),
        sa.Column("key", sa.String(120), nullable=False),
        sa.Column("mime", sa.String(60), nullable=False),
        sa.Column("size_bytes", sa.Integer(), nullable=False),
        sa.Column("sha256", sa.String(64), nullable=False),
        sa.Column("path", sa.Text(), nullable=False),
        sa.Column("uploaded_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("retain_until", sa.DateTime(timezone=True), nullable=True),
        sa.ForeignKeyConstraint(["athlete_uid"], ["athletes.uid"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("athlete_uid", "key", name="uq_media"),
    )
    op.create_index("ix_media_athlete_uid", "media", ["athlete_uid"])

    op.create_table(
        "sync_log",
        sa.Column("id", sa.Integer(), autoincrement=True, nullable=False),
        sa.Column("device_id", sa.String(64), nullable=False),
        sa.Column("received_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("athletes_accepted", sa.Integer(), nullable=False),
        sa.Column("athletes_rejected", sa.Integer(), nullable=False),
        sa.Column("attempts_upserted", sa.Integer(), nullable=False),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_sync_log_device_id", "sync_log", ["device_id"])

    # -------------------------------------------------------------------------------------- de-identified zone
    op.create_table(
        "deid_subjects",
        sa.Column("pseudonym", sa.String(32), nullable=False),
        sa.Column("age_years", sa.Integer(), nullable=False),
        sa.Column("age_band", sa.String(8), nullable=False),
        sa.Column("gender", sa.String(1), nullable=False),
        sa.Column("assessment_month", sa.String(7), nullable=False),
        sa.Column("mother_cm", sa.Integer(), nullable=True),
        sa.Column("father_cm", sa.Integer(), nullable=True),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.PrimaryKeyConstraint("pseudonym"),
    )

    op.create_table(
        "deid_results",
        sa.Column("id", sa.Integer(), autoincrement=True, nullable=False),
        sa.Column("pseudonym", sa.String(32), nullable=False),
        sa.Column("test_key", sa.String(32), nullable=False),
        sa.Column("status", sa.String(10), nullable=False),
        sa.Column("best_value", sa.Float(), nullable=True),
        sa.Column("unit", sa.String(10), nullable=False),
        sa.Column("confidence", sa.String(5), nullable=False),
        sa.Column("attempts_count", sa.Integer(), nullable=False),
        sa.ForeignKeyConstraint(["pseudonym"], ["deid_subjects.pseudonym"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("pseudonym", "test_key", name="uq_deid_result"),
    )
    op.create_index("ix_deid_results_pseudonym", "deid_results", ["pseudonym"])


def downgrade() -> None:
    # Reverse dependency order: children before the tables they reference.
    op.drop_index("ix_deid_results_pseudonym", table_name="deid_results")
    op.drop_table("deid_results")
    op.drop_table("deid_subjects")

    op.drop_index("ix_sync_log_device_id", table_name="sync_log")
    op.drop_table("sync_log")

    op.drop_index("ix_media_athlete_uid", table_name="media")
    op.drop_table("media")

    op.drop_index("ix_results_athlete_uid", table_name="results")
    op.drop_table("results")

    op.drop_index("ix_attempt_athlete_test", table_name="attempts")
    op.drop_index("ix_attempts_athlete_uid", table_name="attempts")
    op.drop_table("attempts")

    op.drop_index("ix_consents_athlete_uid", table_name="consents")
    op.drop_table("consents")

    op.drop_index("ix_uploads_athlete_uid", table_name="uploads")
    op.drop_index("ix_uploads_device_id", table_name="uploads")
    op.drop_table("uploads")

    op.drop_index("ix_athletes_pseudonym", table_name="athletes")
    op.drop_index("ix_athletes_device_id", table_name="athletes")
    op.drop_table("athletes")

    op.drop_index("ix_device_tokens_device_id", table_name="device_tokens")
    op.drop_table("device_tokens")

    op.drop_index("ix_device_keys_device_id", table_name="device_keys")
    op.drop_table("device_keys")

    op.drop_table("devices")
