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
