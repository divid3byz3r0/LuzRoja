from marshmallow import Schema, fields, validate

from app.admin.constants import ALLOWED_DURATION_DAYS, ALLOWED_PREMIUM_TIERS


class PremiumGrantCreateSchema(Schema):
    tier = fields.String(required=True, validate=validate.OneOf(sorted(ALLOWED_PREMIUM_TIERS)))
    duration_days = fields.Integer(required=True, validate=validate.OneOf(sorted(ALLOWED_DURATION_DAYS)))
    proof_reference = fields.String(load_default=None, allow_none=True, validate=validate.Length(max=255))
    notes = fields.String(load_default=None, allow_none=True)


class PremiumGrantSchema(Schema):
    id = fields.String()
    ad_id = fields.String()
    granted_by_admin_id = fields.String()
    tier = fields.String()
    duration_days = fields.Integer()
    proof_reference = fields.String(allow_none=True)
    notes = fields.String(allow_none=True)
    starts_at = fields.DateTime()
    expires_at = fields.DateTime()
    created_at = fields.DateTime()


class CommentModerationSchema(Schema):
    status = fields.String(required=True, validate=validate.OneOf(["approved", "rejected"]))


class CommentModerationQuerySchema(Schema):
    status = fields.String(load_default="pending", validate=validate.OneOf(["pending", "approved", "rejected", "all"]))


class AdminModelSchema(Schema):
    id = fields.String()
    email = fields.String()
    display_name = fields.String()
    role = fields.String()
    is_admin = fields.Boolean()
    created_at = fields.DateTime()
