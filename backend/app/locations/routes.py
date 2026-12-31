from flask.views import MethodView
from flask_smorest import Blueprint
from sqlalchemy import select
from sqlalchemy.orm import selectinload

from app.extensions import db
from app.locations.schemas import ActiveLocationSchema, LocationCountrySchema
from app.models.ad import Ad
from app.models.city import City
from app.models.country import Country
from app.models.model import Model

blp = Blueprint("Locations", __name__, description="Countries and cities")


@blp.route("/")
class LocationsResource(MethodView):
    @blp.response(200, LocationCountrySchema(many=True))
    def get(self):
        countries = Country.query.options(selectinload(Country.cities)).filter_by(is_active=True).order_by(Country.name_en).all()
        result = []
        for country in countries:
            cities = sorted((c for c in country.cities if c.is_active), key=lambda c: c.name_en)
            result.append(
                {
                    "code": country.code,
                    "name_en": country.name_en,
                    "name_es": country.name_es,
                    "cities": [
                        {
                            "id": str(city.id),
                            "slug": city.slug,
                            "name_en": city.name_en,
                            "name_es": city.name_es,
                        }
                        for city in cities
                    ],
                }
            )
        return result


@blp.route("/active")
class ActiveLocationsResource(MethodView):
    @blp.response(200, ActiveLocationSchema(many=True))
    def get(self):
        """Unique category/country/city landing pages that currently have published ads."""
        rows = db.session.execute(
            select(
                Model.category.label("category"),
                Country.code.label("country_code"),
                City.slug.label("city_slug"),
                City.name_en.label("city_name_en"),
                City.name_es.label("city_name_es"),
                Country.name_en.label("country_name_en"),
                Country.name_es.label("country_name_es"),
            )
            .select_from(Ad)
            .join(Model, Model.id == Ad.model_id)
            .join(City, City.id == Ad.city_id)
            .join(Country, Country.code == Ad.country_code)
            .where(Ad.status == "published", Model.account_status == "active")
            .distinct()
            .order_by(Model.category, Country.code, City.slug)
        ).all()
        return [
            {
                "category": row.category,
                "country_code": row.country_code,
                "city_slug": row.city_slug,
                "city_name_en": row.city_name_en,
                "city_name_es": row.city_name_es,
                "country_name_en": row.country_name_en,
                "country_name_es": row.country_name_es,
            }
            for row in rows
        ]
