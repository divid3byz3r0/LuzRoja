from marshmallow import Schema, fields, validate

from app.models.constants import AD_STATUSES, CATEGORIES

USER_STATUSES = ["draft", "published", "paused", "expired", "archived"]


class AdCreateSchema(Schema):
    title = fields.String(required=True, validate=validate.Length(min=3, max=160))
    description = fields.String(load_default="", validate=validate.Length(max=5000))
    services = fields.Dict(load_default=dict)
    status = fields.String(load_default="draft", validate=validate.OneOf(USER_STATUSES))
    country_code = fields.String(load_default=None, allow_none=True, validate=validate.Regexp(r"^[A-Za-z]{2}$"))
    city_id = fields.UUID(load_default=None, allow_none=True)


class AdUpdateSchema(Schema):
    title = fields.String(validate=validate.Length(min=3, max=160))
    description = fields.String(validate=validate.Length(max=5000))
    services = fields.Dict()
    status = fields.String(validate=validate.OneOf(USER_STATUSES))
    country_code = fields.String(allow_none=True, validate=validate.Regexp(r"^[A-Za-z]{2}$"))
    city_id = fields.UUID(allow_none=True)


class AdQuerySchema(Schema):
    page = fields.Integer(load_default=1, validate=validate.Range(min=1))
    pageSize = fields.Integer(load_default=20, validate=validate.Range(min=1, max=100))
    status = fields.String(load_default="published")
    tier = fields.String(validate=validate.OneOf(["free", "silver", "gold", "platinum"]))
    category = fields.String(validate=validate.OneOf(CATEGORIES))
    country = fields.String(validate=validate.Regexp(r"^[A-Za-z]{2}$"))
    city = fields.String(validate=validate.Length(min=1, max=80))
    service = fields.String(validate=validate.Length(min=1, max=50))
    q = fields.String(validate=validate.Length(min=1, max=100))
    height_min = fields.Integer(validate=validate.Range(min=100, max=250))
    height_max = fields.Integer(validate=validate.Range(min=100, max=250))


class AdSchema(Schema):
    id = fields.String()
    model_id = fields.String()
    model_display_name = fields.String(allow_none=True)
    title = fields.String()
    description = fields.String(validate=validate.Length(max=5000))
    services = fields.Dict()
    tier = fields.String()
    premium_expires_at = fields.DateTime(allow_none=True)
    expires_at = fields.DateTime(allow_none=True)
    status = fields.String()
    view_count = fields.Integer()
    created_at = fields.DateTime()
    updated_at = fields.DateTime()
    country_code = fields.String(allow_none=True)
    city_id = fields.String(allow_none=True)
    city_name = fields.String(allow_none=True)
    city_slug = fields.String(allow_none=True)
    country_name = fields.String(allow_none=True)
    category = fields.String(allow_none=True)
    verified = fields.Boolean()
    cover_image_url = fields.String(allow_none=True)
    model_physical = fields.Dict()


class RankedAdsResponseSchema(Schema):
    items = fields.List(fields.Nested(AdSchema))
    total = fields.Integer()
    page = fields.Integer()
    pageSize = fields.Integer()


class AdContactSchema(Schema):
    phone_number = fields.String(allow_none=True)


class AdViewCountSchema(Schema):
    view_count = fields.Integer()
