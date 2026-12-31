"""remove public contact email

Revision ID: d2e8f4a6c9b1
Revises: b7f3c2a91d4e
Create Date: 2026-12-30 20:00:00.000000
"""

from alembic import op
import sqlalchemy as sa


revision = 'd2e8f4a6c9b1'
down_revision = 'b7f3c2a91d4e'
branch_labels = None
depends_on = None


def upgrade() -> None:
    # Public contact is now phone/WhatsApp only. The private login email stays in models.email.
    op.drop_column('models', 'contact_email')


def downgrade() -> None:
    op.add_column('models', sa.Column('contact_email', sa.String(length=320), nullable=True))
