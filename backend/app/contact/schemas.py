from marshmallow import Schema, fields, validate

CONTACT_CATEGORIES = ("premium", "verification", "report", "support", "account_deletion", "other")


class ContactMessageCreateSchema(Schema):
    category = fields.String(required=True, validate=validate.OneOf(CONTACT_CATEGORIES))
    name = fields.String(required=True, validate=validate.Length(min=2, max=120))
    email = fields.Email(required=True, validate=validate.Length(max=320))
    message = fields.String(required=True, validate=validate.Length(min=5, max=5000))


class ContactMessageSchema(Schema):
    id = fields.String()
    category = fields.String()
    name = fields.String()
    email = fields.String()
    message = fields.String()
    status = fields.String()
    reviewed_by_admin_id = fields.String(allow_none=True)
    reviewed_at = fields.DateTime(allow_none=True)
    created_at = fields.DateTime()
    updated_at = fields.DateTime()
