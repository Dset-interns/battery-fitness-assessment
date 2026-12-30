"""The identity number column is 300 wide: a 40 character number in any script fits once encrypted (senior review
MINOR-3, round 2 R2-3).

Revision 0002 widened it to 120, which a number of 40 four-byte characters overflows. An encrypted value is `enc1:` +
base64 of a 12-byte nonce, the number (at most 40
characters, up to 4 bytes each in UTF-8, so 160 bytes) and a 16-byte tag: 5 + 4 * ceil((12 + 160 + 16) / 3) = 257
characters at most. This is a new revision, not an edit of
0002, because a database that already ran 0002 must still move forward (a changed revision is never run again).

Revision ID: 0003
Revises: 0002
Create Date: 2026-12-11
"""

from __future__ import annotations

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0003"
down_revision: str | None = "0002"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    with op.batch_alter_table(
        "athletes"
    ) as batch:  # a batch so that SQLite, which cannot alter a column in place, works too
        batch.alter_column("id_number", existing_type=sa.String(120), type_=sa.String(300), existing_nullable=False)


def downgrade() -> None:
    # Narrowing the column would cut an encrypted value in two and lose it for good, so it is refused while any value
    # is longer than the old column.
    longest = op.get_bind().execute(sa.text("SELECT COALESCE(MAX(LENGTH(id_number)), 0) FROM athletes")).scalar()
    if longest is not None and int(longest) > 120:
        raise RuntimeError(
            "Some identity numbers are stored encrypted and do not fit in 120 characters: decrypt them first (the downgrade would lose them)."
        )
    with op.batch_alter_table("athletes") as batch:
        batch.alter_column("id_number", existing_type=sa.String(300), type_=sa.String(120), existing_nullable=False)
