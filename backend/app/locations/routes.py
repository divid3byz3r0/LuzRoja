from flask.views import MethodView
from flask_smorest import Blueprint
from sqlalchemy.orm import selectinload

from app.locations.schemas import LocationCountrySchema
from app.models.country import Country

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
