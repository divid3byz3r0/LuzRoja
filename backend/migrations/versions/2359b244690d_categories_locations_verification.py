"""categories locations verification

Revision ID: 2359b244690d
Revises: 9022c0d4462b
Create Date: 2026-12-27 05:15:29.739197
"""
from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql
import uuid
from datetime import datetime, timezone

revision = '2359b244690d'
down_revision = '9022c0d4462b'
branch_labels = None
depends_on = None


COUNTRIES = [
    ("MX", "Mexico", "México"),
    ("GT", "Guatemala", "Guatemala"),
    ("BZ", "Belize", "Belice"),
    ("SV", "El Salvador", "El Salvador"),
    ("HN", "Honduras", "Honduras"),
    ("NI", "Nicaragua", "Nicaragua"),
    ("CR", "Costa Rica", "Costa Rica"),
    ("PA", "Panama", "Panamá"),
]

CITIES = {
    "MX": [
        ("mexico-city", "Mexico City", "Ciudad de México"),
        ("guadalajara", "Guadalajara", "Guadalajara"),
        ("monterrey", "Monterrey", "Monterrey"),
        ("cancun", "Cancun", "Cancún"),
        ("tijuana", "Tijuana", "Tijuana"),
        ("puebla", "Puebla", "Puebla"),
        ("queretaro", "Queretaro", "Querétaro"),
        ("merida", "Merida", "Mérida"),
        ("puerto-vallarta", "Puerto Vallarta", "Puerto Vallarta"),
        ("los-cabos", "Los Cabos", "Los Cabos"),
    ],
    "GT": [
        ("guatemala-city", "Guatemala City", "Ciudad de Guatemala"),
        ("quetzaltenango", "Quetzaltenango", "Quetzaltenango"),
        ("antigua-guatemala", "Antigua Guatemala", "Antigua Guatemala"),
        ("escuintla", "Escuintla", "Escuintla"),
        ("coban", "Coban", "Cobán"),
        ("puerto-barrios", "Puerto Barrios", "Puerto Barrios"),
        ("huehuetenango", "Huehuetenango", "Huehuetenango"),
        ("chimaltenango", "Chimaltenango", "Chimaltenango"),
        ("mazatenango", "Mazatenango", "Mazatenango"),
        ("flores", "Flores", "Flores"),
    ],
    "BZ": [
        ("belize-city", "Belize City", "Ciudad de Belice"),
        ("belmopan", "Belmopan", "Belmopán"),
        ("san-ignacio", "San Ignacio", "San Ignacio"),
        ("orange-walk", "Orange Walk", "Orange Walk"),
        ("dangriga", "Dangriga", "Dangriga"),
        ("corozal", "Corozal", "Corozal"),
        ("san-pedro", "San Pedro", "San Pedro"),
        ("placencia", "Placencia", "Placencia"),
        ("punta-gorda", "Punta Gorda", "Punta Gorda"),
    ],
    "SV": [
        ("san-salvador", "San Salvador", "San Salvador"),
        ("santa-ana", "Santa Ana", "Santa Ana"),
        ("san-miguel", "San Miguel", "San Miguel"),
        ("soyapango", "Soyapango", "Soyapango"),
        ("santa-tecla", "Santa Tecla", "Santa Tecla"),
        ("apopa", "Apopa", "Apopa"),
        ("delgado", "Delgado", "Delgado"),
        ("sonsonate", "Sonsonate", "Sonsonate"),
        ("usulutan", "Usulutan", "Usulután"),
        ("ahuachapan", "Ahuachapan", "Ahuachapán"),
    ],
    "HN": [
        ("tegucigalpa", "Tegucigalpa", "Tegucigalpa"),
        ("san-pedro-sula", "San Pedro Sula", "San Pedro Sula"),
        ("la-ceiba", "La Ceiba", "La Ceiba"),
        ("choloma", "Choloma", "Choloma"),
        ("el-progreso", "El Progreso", "El Progreso"),
        ("comayagua", "Comayagua", "Comayagua"),
        ("choluteca", "Choluteca", "Choluteca"),
        ("danli", "Danli", "Danlí"),
        ("juticalpa", "Juticalpa", "Juticalpa"),
        ("siguatepeque", "Siguatepeque", "Siguatepeque"),
    ],
    "NI": [
        ("managua", "Managua", "Managua"),
        ("leon", "Leon", "León"),
        ("granada", "Granada", "Granada"),
        ("masaya", "Masaya", "Masaya"),
        ("chinandega", "Chinandega", "Chinandega"),
        ("matagalpa", "Matagalpa", "Matagalpa"),
        ("esteli", "Esteli", "Estelí"),
        ("rivas", "Rivas", "Rivas"),
        ("bluefields", "Bluefields", "Bluefields"),
        ("juigalpa", "Juigalpa", "Juigalpa"),
    ],
    "CR": [
        ("san-jose", "San Jose", "San José"),
        ("alajuela", "Alajuela", "Alajuela"),
        ("heredia", "Heredia", "Heredia"),
        ("cartago", "Cartago", "Cartago"),
        ("liberia", "Liberia", "Liberia"),
        ("puntarenas", "Puntarenas", "Puntarenas"),
        ("limon", "Limon", "Limón"),
        ("jaco", "Jaco", "Jacó"),
        ("la-fortuna", "La Fortuna", "La Fortuna"),
        ("tamarindo", "Tamarindo", "Tamarindo"),
    ],
    "PA": [
        ("panama-city", "Panama City", "Ciudad de Panamá"),
        ("san-miguelito", "San Miguelito", "San Miguelito"),
        ("colon", "Colon", "Colón"),
        ("david", "David", "David"),
        ("la-chorrera", "La Chorrera", "La Chorrera"),
        ("santiago", "Santiago", "Santiago"),
        ("chitre", "Chitre", "Chitré"),
        ("penonome", "Penonome", "Penonomé"),
        ("las-tablas", "Las Tablas", "Las Tablas"),
        ("bocas-del-toro", "Bocas del Toro", "Bocas del Toro"),
    ],
}


def _seed_locations(now) -> None:
    op.bulk_insert(
        sa.table(
            "countries",
            sa.column("code", sa.String),
            sa.column("name_en", sa.String),
            sa.column("name_es", sa.String),
            sa.column("is_active", sa.Boolean),
            sa.column("created_at", sa.DateTime(timezone=True)),
            sa.column("updated_at", sa.DateTime(timezone=True)),
        ),
        [
            {
                "code": code,
                "name_en": name_en,
                "name_es": name_es,
                "is_active": True,
                "created_at": now,
                "updated_at": now,
            }
            for code, name_en, name_es in COUNTRIES
        ],
    )
    city_rows = []
    for country_code, cities in CITIES.items():
        for slug, name_en, name_es in cities:
            city_rows.append(
                {
                    "id": uuid.uuid4(),
                    "country_code": country_code,
                    "slug": slug,
                    "name_en": name_en,
                    "name_es": name_es,
                    "is_active": True,
                    "created_at": now,
                    "updated_at": now,
                }
            )
    op.bulk_insert(
        sa.table(
            "cities",
            sa.column("id", sa.UUID),
            sa.column("country_code", sa.String),
            sa.column("slug", sa.String),
            sa.column("name_en", sa.String),
            sa.column("name_es", sa.String),
            sa.column("is_active", sa.Boolean),
            sa.column("created_at", sa.DateTime(timezone=True)),
            sa.column("updated_at", sa.DateTime(timezone=True)),
        ),
        city_rows,
    )


def upgrade() -> None:
    # ### commands auto generated by Alembic - please adjust! ###
    op.create_table('countries',
    sa.Column('code', sa.String(length=2), nullable=False),
    sa.Column('name_en', sa.String(length=80), nullable=False),
    sa.Column('name_es', sa.String(length=80), nullable=False),
    sa.Column('is_active', sa.Boolean(), nullable=False),
    sa.Column('created_at', sa.DateTime(timezone=True), nullable=False),
    sa.Column('updated_at', sa.DateTime(timezone=True), nullable=False),
    sa.CheckConstraint("code ~ '^[A-Z]{2}$'", name='ck_countries_iso_code'),
    sa.PrimaryKeyConstraint('code')
    )
    op.create_table('admin_audit_log',
    sa.Column('admin_id', sa.UUID(), nullable=False),
    sa.Column('action', sa.String(length=64), nullable=False),
    sa.Column('entity_type', sa.String(length=64), nullable=False),
    sa.Column('entity_id', sa.String(length=64), nullable=False),
    sa.Column('details', postgresql.JSONB(astext_type=sa.Text()), nullable=False),
    sa.Column('id', sa.UUID(), nullable=False),
    sa.Column('created_at', sa.DateTime(timezone=True), nullable=False),
    sa.Column('updated_at', sa.DateTime(timezone=True), nullable=False),
    sa.ForeignKeyConstraint(['admin_id'], ['models.id'], ),
    sa.PrimaryKeyConstraint('id')
    )
    op.create_index(op.f('ix_admin_audit_log_action'), 'admin_audit_log', ['action'], unique=False)
    op.create_index(op.f('ix_admin_audit_log_admin_id'), 'admin_audit_log', ['admin_id'], unique=False)
    op.create_index(op.f('ix_admin_audit_log_entity_id'), 'admin_audit_log', ['entity_id'], unique=False)
    op.create_table('cities',
    sa.Column('country_code', sa.String(length=2), nullable=False),
    sa.Column('slug', sa.String(length=80), nullable=False),
    sa.Column('name_en', sa.String(length=120), nullable=False),
    sa.Column('name_es', sa.String(length=120), nullable=False),
    sa.Column('is_active', sa.Boolean(), nullable=False),
    sa.Column('id', sa.UUID(), nullable=False),
    sa.Column('created_at', sa.DateTime(timezone=True), nullable=False),
    sa.Column('updated_at', sa.DateTime(timezone=True), nullable=False),
    sa.ForeignKeyConstraint(['country_code'], ['countries.code'], ),
    sa.PrimaryKeyConstraint('id'),
    sa.UniqueConstraint('country_code', 'slug', name='uq_cities_country_slug')
    )
    op.create_index(op.f('ix_cities_country_code'), 'cities', ['country_code'], unique=False)
    op.create_table('verification_requests',
    sa.Column('model_id', sa.UUID(), nullable=False),
    sa.Column('kind', sa.String(length=20), nullable=False),
    sa.Column('status', sa.String(length=20), nullable=False),
    sa.Column('reference_code', sa.String(length=16), nullable=False),
    sa.Column('id_document_ref', sa.String(length=512), nullable=True),
    sa.Column('selfie_ref', sa.String(length=512), nullable=True),
    sa.Column('attestation_accepted', sa.Boolean(), nullable=False),
    sa.Column('consent_version', sa.String(length=32), nullable=True),
    sa.Column('reviewed_by_admin_id', sa.UUID(), nullable=True),
    sa.Column('reviewed_at', sa.DateTime(timezone=True), nullable=True),
    sa.Column('decision_note', sa.Text(), nullable=True),
    sa.Column('expires_at', sa.DateTime(timezone=True), nullable=True),
    sa.Column('id', sa.UUID(), nullable=False),
    sa.Column('created_at', sa.DateTime(timezone=True), nullable=False),
    sa.Column('updated_at', sa.DateTime(timezone=True), nullable=False),
    sa.ForeignKeyConstraint(['model_id'], ['models.id'], ),
    sa.ForeignKeyConstraint(['reviewed_by_admin_id'], ['models.id'], ),
    sa.PrimaryKeyConstraint('id')
    )
    op.create_index(op.f('ix_verification_requests_model_id'), 'verification_requests', ['model_id'], unique=False)
    op.create_index(op.f('ix_verification_requests_reference_code'), 'verification_requests', ['reference_code'], unique=True)
    op.create_index(op.f('ix_verification_requests_status'), 'verification_requests', ['status'], unique=False)
    op.add_column('ads', sa.Column('country_code', sa.String(length=2), nullable=True))
    op.add_column('ads', sa.Column('city_id', sa.UUID(), nullable=True))
    op.create_index(op.f('ix_ads_city_id'), 'ads', ['city_id'], unique=False)
    op.create_index(op.f('ix_ads_country_code'), 'ads', ['country_code'], unique=False)
    op.create_index('ix_ads_location_status', 'ads', ['country_code', 'city_id', 'status'], unique=False)
    op.create_foreign_key('fk_ads_city_id_cities', 'ads', 'cities', ['city_id'], ['id'])
    op.create_foreign_key('fk_ads_country_code_countries', 'ads', 'countries', ['country_code'], ['code'])
    op.add_column('media', sa.Column('perceptual_hash', sa.String(length=64), nullable=True))
    op.create_index(op.f('ix_media_perceptual_hash'), 'media', ['perceptual_hash'], unique=False)
    op.add_column('models', sa.Column('category', sa.String(length=10), server_default='female', nullable=False))
    op.add_column('models', sa.Column('verification_status', sa.String(length=20), server_default='unverified', nullable=False))
    op.add_column('models', sa.Column('verified_at', sa.DateTime(timezone=True), nullable=True))
    op.add_column('models', sa.Column('age_verified_at', sa.DateTime(timezone=True), nullable=True))
    op.create_index(op.f('ix_models_category'), 'models', ['category'], unique=False)
    op.create_index(op.f('ix_models_verification_status'), 'models', ['verification_status'], unique=False)
    _seed_locations(datetime.now(timezone.utc))
    # ### end Alembic commands ###


def downgrade() -> None:
    # ### commands auto generated by Alembic - please adjust! ###
    op.drop_index(op.f('ix_models_verification_status'), table_name='models')
    op.drop_index(op.f('ix_models_category'), table_name='models')
    op.drop_column('models', 'age_verified_at')
    op.drop_column('models', 'verified_at')
    op.drop_column('models', 'verification_status')
    op.drop_column('models', 'category')
    op.drop_index(op.f('ix_media_perceptual_hash'), table_name='media')
    op.drop_column('media', 'perceptual_hash')
    op.drop_constraint('fk_ads_city_id_cities', 'ads', type_='foreignkey')
    op.drop_constraint('fk_ads_country_code_countries', 'ads', type_='foreignkey')
    op.drop_index('ix_ads_location_status', table_name='ads')
    op.drop_index(op.f('ix_ads_country_code'), table_name='ads')
    op.drop_index(op.f('ix_ads_city_id'), table_name='ads')
    op.drop_column('ads', 'city_id')
    op.drop_column('ads', 'country_code')
    op.drop_index(op.f('ix_verification_requests_status'), table_name='verification_requests')
    op.drop_index(op.f('ix_verification_requests_reference_code'), table_name='verification_requests')
    op.drop_index(op.f('ix_verification_requests_model_id'), table_name='verification_requests')
    op.drop_table('verification_requests')
    op.drop_index(op.f('ix_cities_country_code'), table_name='cities')
    op.drop_table('cities')
    op.drop_index(op.f('ix_admin_audit_log_entity_id'), table_name='admin_audit_log')
    op.drop_index(op.f('ix_admin_audit_log_admin_id'), table_name='admin_audit_log')
    op.drop_index(op.f('ix_admin_audit_log_action'), table_name='admin_audit_log')
    op.drop_table('admin_audit_log')
    op.drop_table('countries')
    # ### end Alembic commands ###
