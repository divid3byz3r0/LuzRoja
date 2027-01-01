from marshmallow import Schema, fields, validate


class MediaSignSchema(Schema):
    type = fields.String(required=True, validate=validate.OneOf(["photo", "video"]))
    filename = fields.String(required=True, validate=validate.Length(min=1, max=255))
    content_type = fields.String(required=True, validate=validate.Length(min=1, max=120))
    size_bytes = fields.Integer(required=True, validate=validate.Range(min=1))
    duration_seconds = fields.Integer(load_default=None, allow_none=True, validate=validate.Range(min=0))


class MediaSignResponseSchema(Schema):
    upload_url = fields.String()
    method = fields.String()
    headers = fields.Dict()
    public_url = fields.String()
    expires_in = fields.Integer()


class MediaCreateSchema(Schema):
    type = fields.String(required=True, validate=validate.OneOf(["photo", "video"]))
    url = fields.String(required=True, validate=validate.URL(schemes=["http", "https"]))
    thumbnail_url = fields.String(load_default=None, allow_none=True, validate=validate.URL(schemes=["http", "https"]))
    position = fields.Integer(load_default=0, validate=validate.Range(min=0))
    perceptual_hash = fields.String(load_default=None, allow_none=True, validate=validate.Length(max=64))


class MediaSchema(Schema):
    id = fields.String()
    model_id = fields.String()
    type = fields.String()
    url = fields.String()
    thumbnail_url = fields.String(allow_none=True)
    position = fields.Integer()
    status = fields.String()
    processing_status = fields.String()
    processing_error = fields.String(allow_none=True)
    created_at = fields.DateTime()


class MediaQuerySchema(Schema):
    model_id = fields.UUID(load_default=None, allow_none=True)
    ad_id = fields.UUID(load_default=None, allow_none=True)


class AdminMediaQuerySchema(Schema):
    status = fields.String(load_default="pending", validate=validate.OneOf(["pending", "approved", "rejected", "all"]))


class AdminMediaModerationSchema(Schema):
    action = fields.String(required=True, validate=validate.OneOf(["approve", "reject"]))


class AdminMediaSchema(MediaSchema):
    model_display_name = fields.String(allow_none=True)
    model_email = fields.String(allow_none=True)


class AdminDuplicateMediaGroupSchema(Schema):
    perceptual_hash = fields.String()
    count = fields.Integer()
    items = fields.List(fields.Nested(AdminMediaSchema))
