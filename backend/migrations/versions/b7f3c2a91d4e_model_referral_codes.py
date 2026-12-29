"""model referral codes

Revision ID: b7f3c2a91d4e
Revises: ef68a2d4712b
Create Date: 2026-12-29 16:20:00.000000
"""
from alembic import op
import sqlalchemy as sa


revision = 'b7f3c2a91d4e'
down_revision = 'ef68a2d4712b'
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column('models', sa.Column('referral_code', sa.String(length=16), nullable=True))
    op.add_column('models', sa.Column('referred_by_model_id', sa.UUID(), nullable=True))
    op.execute(
        "UPDATE models SET referral_code = upper(substr(md5(id::text), 1, 8)) "
        "WHERE referral_code IS NULL"
    )
    op.alter_column('models', 'referral_code', existing_type=sa.String(length=16), nullable=False)
    op.create_index(op.f('ix_models_referral_code'), 'models', ['referral_code'], unique=True)
    op.create_index(op.f('ix_models_referred_by_model_id'), 'models', ['referred_by_model_id'], unique=False)
    op.create_foreign_key(
        'fk_models_referred_by_model_id_models',
        'models',
        'models',
        ['referred_by_model_id'],
        ['id'],
    )


def downgrade() -> None:
    op.drop_constraint('fk_models_referred_by_model_id_models', 'models', type_='foreignkey')
    op.drop_index(op.f('ix_models_referred_by_model_id'), table_name='models')
    op.drop_index(op.f('ix_models_referral_code'), table_name='models')
    op.drop_column('models', 'referred_by_model_id')
    op.drop_column('models', 'referral_code')
