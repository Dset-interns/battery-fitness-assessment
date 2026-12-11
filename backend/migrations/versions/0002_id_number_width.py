"""The identity number column is wider: it holds the encrypted form (app/crypto.py).

An encrypted value is `enc1:` + base64 of a 12-byte nonce, the number (at most 40 characters, up to 4 bytes each in UTF-8, so 160 bytes) and a 16-byte tag:
5 + 4 * ceil((12 + 160 + 16) / 3) = 257 characters at most, so the column goes from 40 to 300 (it was 120, which a 40 character number in another script overflowed;
senior review MINOR-3; this revision was not yet deployed anywhere, so it is changed in place). Existing rows are not touched: a plain value is read as it is, and the next sync of that athlete writes it encrypted (app/crypto.py).

Revision ID: 0002
Revises: 0001
Create Date: 2026-12-09
"""
from __future__ import annotations

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0002"
down_revision: str | None = "0001"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    with op.batch_alter_table("athletes") as batch:       # a batch so that SQLite, which cannot alter a column in place, works too
        batch.alter_column("id_number", existing_type=sa.String(40), type_=sa.String(300), existing_nullable=False)


def downgrade() -> None:
    # Narrowing the column would cut an encrypted value in two and lose it for good, so it is refused while any value is longer than the old column.
    longest = op.get_bind().execute(sa.text("SELECT COALESCE(MAX(LENGTH(id_number)), 0) FROM athletes")).scalar()
    if longest is not None and int(longest) > 40:
        raise RuntimeError("Some identity numbers are stored encrypted and do not fit in 40 characters: decrypt them first (the downgrade would lose them).")
    with op.batch_alter_table("athletes") as batch:
        batch.alter_column("id_number", existing_type=sa.String(300), type_=sa.String(40), existing_nullable=False)
