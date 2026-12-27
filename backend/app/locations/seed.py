"""Seed data for initial countries (Mexico + Central America) and cities."""
from __future__ import annotations

import uuid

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


def seed_locations(session) -> None:
    """Insert initial countries and cities if the tables are empty."""
    from app.models.city import City
    from app.models.country import Country

    if session.query(Country).count() > 0:
        return
    for code, name_en, name_es in COUNTRIES:
        session.add(Country(code=code, name_en=name_en, name_es=name_es, is_active=True))
    session.flush()
    for country_code, cities in CITIES.items():
        for slug, name_en, name_es in cities:
            session.add(
                City(
                    country_code=country_code,
                    slug=slug,
                    name_en=name_en,
                    name_es=name_es,
                    is_active=True,
                )
            )
    session.commit()
