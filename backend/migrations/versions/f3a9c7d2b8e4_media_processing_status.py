"""media processing status

Revision ID: f3a9c7d2b8e4
Revises: d2e8f4a6c9b1
Create Date: 2027-01-01 10:00:00.000000
"""
from alembic import op
import sqlalchemy as sa


revision = 'f3a9c7d2b8e4'
down_revision = 'd2e8f4a6c9b1'
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column(
        'media',
        sa.Column('processing_status', sa.String(length=20), server_default='processed', nullable=False),
    )
    op.add_column('media', sa.Column('processing_error', sa.String(length=500), nullable=True))
    op.create_index(op.f('ix_media_processing_status'), 'media', ['processing_status'], unique=False)


def downgrade() -> None:
    op.drop_index(op.f('ix_media_processing_status'), table_name='media')
    op.drop_column('media', 'processing_error')
    op.drop_column('media', 'processing_status')
