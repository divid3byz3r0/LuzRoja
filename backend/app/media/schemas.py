from marshmallow import Schema, fields, validate


class MediaSignSchema(Schema):
    ad_id = fields.UUID(required=True)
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
