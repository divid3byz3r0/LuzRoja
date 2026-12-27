"""media belongs to model

Revision ID: 7925876c3326
Revises: 289c83db7c00
Create Date: 2026-12-27 09:07:01.933448
"""
from alembic import op
import sqlalchemy as sa


revision = '7925876c3326'
down_revision = '289c83db7c00'
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column('media', sa.Column('model_id', sa.UUID(), nullable=True))

    # Backfill model ownership from existing ad ownership.
    op.execute(
        "UPDATE media SET model_id = ads.model_id FROM ads WHERE media.ad_id = ads.id"
    )
    # Drop any orphan media that could not be attributed to a model.
    op.execute("DELETE FROM media WHERE model_id IS NULL")

    op.alter_column('media', 'model_id', nullable=False)
    op.drop_index(op.f('ix_media_ad_id'), table_name='media')
    op.drop_constraint('media_ad_id_fkey', 'media', type_='foreignkey')
    op.drop_column('media', 'ad_id')
    op.create_foreign_key('fk_media_model_id_models', 'media', 'models', ['model_id'], ['id'])
    op.create_index(op.f('ix_media_model_id'), 'media', ['model_id'], unique=False)


def downgrade() -> None:
    op.add_column('media', sa.Column('ad_id', sa.UUID(), nullable=True))

    # Reattach each media item to the model's earliest ad (best-effort downgrade).
    op.execute(
        """
        UPDATE media
        SET ad_id = (
            SELECT ads.id FROM ads
            WHERE ads.model_id = media.model_id
            ORDER BY ads.created_at ASC
            LIMIT 1
        )
        """
    )
    op.execute("DELETE FROM media WHERE ad_id IS NULL")
    op.alter_column('media', 'ad_id', nullable=False)
    op.drop_index(op.f('ix_media_model_id'), table_name='media')
    op.drop_constraint('fk_media_model_id_models', 'media', type_='foreignkey')
    op.drop_column('media', 'model_id')
    op.create_foreign_key('media_ad_id_fkey', 'media', 'ads', ['ad_id'], ['id'])
    op.create_index(op.f('ix_media_ad_id'), 'media', ['ad_id'], unique=False)
