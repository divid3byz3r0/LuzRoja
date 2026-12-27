from marshmallow import Schema, fields, pre_load, validate

from app.models.constants import CATEGORIES


class ProfileSchema(Schema):
    id = fields.String()
    firebase_uid = fields.String()
    email = fields.String()
    display_name = fields.String()
    role = fields.String()
    is_admin = fields.Boolean()
    category = fields.String()
    verification_status = fields.String()
    verified = fields.Method("get_verified")
    verified_at = fields.DateTime(allow_none=True)
    age_verified_at = fields.DateTime(allow_none=True)
    contact_email = fields.String(allow_none=True)
    phone_number = fields.String(allow_none=True)
    phone_verified_at = fields.DateTime(allow_none=True)
    physical = fields.Dict()

    def get_verified(self, obj) -> bool:
        return obj.verification_status == "verified"


class ProfileUpdateSchema(Schema):
    display_name = fields.String(validate=validate.Length(min=1, max=120))
    category = fields.String(validate=validate.OneOf(CATEGORIES))
    physical = fields.Dict()
    contact_email = fields.Email(allow_none=True, validate=validate.Length(max=320))
    phone_number = fields.String(allow_none=True, validate=validate.Length(max=32))

    @pre_load
    def empty_strings_to_none(self, data, **kwargs):
        if isinstance(data, dict):
            for field in ("contact_email", "phone_number"):
                if data.get(field) == "":
                    data[field] = None
        return data
