from marshmallow import Schema, fields


class LocationCitySchema(Schema):
    id = fields.String()
    slug = fields.String()
    name_en = fields.String()
    name_es = fields.String()


class LocationCountrySchema(Schema):
    code = fields.String()
    name_en = fields.String()
    name_es = fields.String()
    cities = fields.List(fields.Nested(LocationCitySchema))


class ActiveLocationSchema(Schema):
    category = fields.String()
    country_code = fields.String()
    city_slug = fields.String()
    city_name_en = fields.String()
    city_name_es = fields.String()
    country_name_en = fields.String()
    country_name_es = fields.String()
