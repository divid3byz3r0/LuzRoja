from marshmallow import Schema, fields, validate


class CommentCreateSchema(Schema):
    author_name = fields.String(required=True, validate=validate.Length(min=2, max=80))
    body = fields.String(required=True, validate=validate.Length(min=1, max=2000))


class CommentReplySchema(Schema):
    body = fields.String(required=True, validate=validate.Length(min=1, max=5000))


class CommentSchema(Schema):
    id = fields.String()
    ad_id = fields.String()
    model_id = fields.String(allow_none=True)
    author_name = fields.String(allow_none=True)
    body = fields.String()
    status = fields.String()
    created_at = fields.DateTime()
