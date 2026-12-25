"""add unique company_code prefix to companies

Revision ID: f1a2b3c4d5e6
Revises: ce6c7f4c8f2d
Create Date: 2026-12-25 19:44:00.000000
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "f1a2b3c4d5e6"
down_revision: Union[str, None] = "ce6c7f4c8f2d"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    with op.batch_alter_table("companies") as batch_op:
        batch_op.add_column(sa.Column("company_code", sa.String(length=16), nullable=True))
        batch_op.create_index("ix_companies_company_code", ["company_code"], unique=True)


def downgrade() -> None:
    with op.batch_alter_table("companies") as batch_op:
        batch_op.drop_index("ix_companies_company_code")
        batch_op.drop_column("company_code")
