from marshmallow import Schema, fields, validate


class AdCreateSchema(Schema):
    title = fields.String(required=True, validate=validate.Length(min=3, max=160))
    description = fields.String(load_default="")
    services = fields.Dict(load_default=dict)
    status = fields.String(load_default="draft", validate=validate.OneOf(["draft", "published", "paused", "archived"]))


class AdUpdateSchema(Schema):
    title = fields.String(validate=validate.Length(min=3, max=160))
    description = fields.String()
    services = fields.Dict()
    status = fields.String(validate=validate.OneOf(["draft", "published", "paused", "archived"]))


class AdQuerySchema(Schema):
    page = fields.Integer(load_default=1, validate=validate.Range(min=1))
    pageSize = fields.Integer(load_default=20, validate=validate.Range(min=1, max=100))
    status = fields.String(load_default="published")
    tier = fields.String(validate=validate.OneOf(["free", "silver", "gold", "platinum"]))


class AdSchema(Schema):
    id = fields.String()
    model_id = fields.String()
    title = fields.String()
    description = fields.String()
    services = fields.Dict()
    tier = fields.String()
    premium_expires_at = fields.DateTime(allow_none=True)
    status = fields.String()
    view_count = fields.Integer()
    created_at = fields.DateTime()
    updated_at = fields.DateTime()


class RankedAdsResponseSchema(Schema):
    items = fields.List(fields.Nested(AdSchema))
    total = fields.Integer()
    page = fields.Integer()
    pageSize = fields.Integer()
