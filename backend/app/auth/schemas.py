from marshmallow import Schema, ValidationError, fields, pre_load, validate

from app.models.constants import CATEGORIES

PHYSICAL_TEXT_FIELDS = ("hair_color", "eye_color")
PHYSICAL_TEXT_MAX = 40
HEIGHT_MIN_CM = 100
HEIGHT_MAX_CM = 250


def _normalize_physical(value):
    if not isinstance(value, dict):
        raise ValidationError("physical must be an object")

    normalized = dict(value)

    if "height_cm" in normalized:
        height = normalized["height_cm"]
        if height is None or height == "":
            normalized["height_cm"] = None
        else:
            if isinstance(height, bool):
                raise ValidationError("height_cm must be a number between 100 and 250")
            try:
                number = float(height)
            except (TypeError, ValueError) as exc:
                raise ValidationError("height_cm must be a number between 100 and 250") from exc
            if not number.is_integer() or not (HEIGHT_MIN_CM <= int(number) <= HEIGHT_MAX_CM):
                raise ValidationError("height_cm must be a whole number between 100 and 250")
            normalized["height_cm"] = int(number)

    for field in PHYSICAL_TEXT_FIELDS:
        if field in normalized:
            text = normalized[field]
            if text is None:
                continue
            if not isinstance(text, str):
                raise ValidationError(f"{field} must be text")
            text = text.strip()
            if len(text) > PHYSICAL_TEXT_MAX:
                raise ValidationError(f"{field} must be {PHYSICAL_TEXT_MAX} characters or fewer")
            normalized[field] = text or None

    return normalized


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
    referral_code = fields.String()
    referral_signups = fields.Method("get_referral_signups")

    def get_verified(self, obj) -> bool:
        return obj.verification_status == "verified"

    def get_referral_signups(self, obj) -> int:
        from app.extensions import db
        from app.models.model import Model

        return int(
            db.session.scalar(
                db.select(db.func.count()).select_from(Model).where(Model.referred_by_model_id == obj.id)
            )
            or 0
        )


class ProfileUpdateSchema(Schema):
    display_name = fields.String(validate=validate.Length(min=1, max=120))
    category = fields.String(validate=validate.OneOf(CATEGORIES))
    physical = fields.Dict()
    # Contact fields are optional in partial PATCHes, but when supplied they
    # must contain non-empty values (mandatory profile data).
    contact_email = fields.Email(validate=validate.Length(max=320))
    phone_number = fields.String(validate=validate.Length(min=1, max=32))

    @pre_load
    def strip_and_normalize_input(self, data, **kwargs):
        if isinstance(data, dict):
            cleaned = dict(data)
            for field in ("display_name", "contact_email", "phone_number"):
                if isinstance(cleaned.get(field), str):
                    cleaned[field] = cleaned[field].strip()
            for field in ("contact_email", "phone_number"):
                if field in cleaned and cleaned[field] in ("", None):
                    # Keep the key so marshmallow rejects explicit empties.
                    cleaned[field] = None
            if "physical" in cleaned:
                cleaned["physical"] = _normalize_physical(cleaned["physical"])
            return cleaned
        return data
