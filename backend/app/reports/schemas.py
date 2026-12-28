from marshmallow import Schema, fields, validate

REPORT_REASONS = ("spam", "stolen_photos", "underage", "harassment", "fake_profile", "other")


class ReportCreateSchema(Schema):
    target_type = fields.String(required=True, validate=validate.OneOf(["ad", "comment"]))
    target_id = fields.UUID(required=True)
    reason = fields.String(required=True, validate=validate.OneOf(REPORT_REASONS))
    details = fields.String(load_default=None, allow_none=True, validate=validate.Length(max=2000))
    reporter_name = fields.String(load_default=None, allow_none=True, validate=validate.Length(max=80))
    reporter_email = fields.Email(load_default=None, allow_none=True)


class ReportSchema(Schema):
    id = fields.String()
    target_type = fields.String()
    target_id = fields.String()
    reason = fields.String()
    details = fields.String(allow_none=True)
    reporter_name = fields.String(allow_none=True)
    reporter_email = fields.String(allow_none=True)
    status = fields.String()
    resolution_note = fields.String(allow_none=True)
    reviewed_by_admin_id = fields.String(allow_none=True)
    reviewed_at = fields.DateTime(allow_none=True)
    created_at = fields.DateTime()
    updated_at = fields.DateTime()
    target_context = fields.String(allow_none=True)
