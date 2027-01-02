from marshmallow import Schema, fields, validate

from app.admin.constants import ALLOWED_DURATION_DAYS, ALLOWED_PREMIUM_TIERS
from app.ads.schemas import AdSchema
from app.reports.schemas import ReportSchema
from app.models.constants import AD_STATUSES, CATEGORIES, VERIFICATION_STATUSES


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
    category = fields.String()
    physical = fields.Dict()
    verification_status = fields.String()
    verified = fields.Boolean()
    verified_at = fields.DateTime(allow_none=True)
    age_verified_at = fields.DateTime(allow_none=True)
    phone_number = fields.String(allow_none=True)
    phone_verified_at = fields.DateTime(allow_none=True)
    account_status = fields.String()
    suspended_at = fields.DateTime(allow_none=True)
    suspension_reason = fields.String(allow_none=True)
    acquisition = fields.Dict()
    referral_code = fields.String()
    referred_by_model_id = fields.String(allow_none=True)
    referred_by_model_name = fields.Method("get_referred_by_model_name")
    referral_signups = fields.Method("get_referral_signups")
    profile_ad_id = fields.Method("get_profile_ad_id")
    created_at = fields.DateTime()

    def get_referred_by_model_name(self, obj) -> str | None:
        referrer = getattr(obj, "referrer", None)
        return referrer.display_name if referrer else None

    def get_referral_signups(self, obj) -> int:
        from app.extensions import db
        from app.models.model import Model

        return int(
            db.session.scalar(
                db.select(db.func.count()).select_from(Model).where(Model.referred_by_model_id == obj.id)
            )
            or 0
        )

    def get_profile_ad_id(self, obj) -> str | None:
        ads = list(getattr(obj, "ads", None) or [])
        if not ads:
            return None
        published = [ad for ad in ads if ad.status == "published"]
        latest = max(published or ads, key=lambda ad: ad.created_at)
        return str(latest.id)


class AdminModelUpdateSchema(Schema):
    category = fields.String(validate=validate.OneOf(CATEGORIES))


class AdminModelSuspendSchema(Schema):
    reason = fields.String(required=True, validate=validate.Length(min=3, max=1000))


class AdminModelDeleteAccountSchema(Schema):
    confirm_email = fields.Email(required=True, validate=validate.Length(max=320))
    request_reference = fields.String(load_default=None, allow_none=True, validate=validate.Length(max=120))


class AdminModelDeleteAccountResultSchema(Schema):
    model_id = fields.String()
    status = fields.String()
    ads_deleted = fields.Integer()
    media_deleted = fields.Integer()
    verification_documents_purged = fields.Integer()
    firebase_user_deleted = fields.Boolean()


class AdminStatsSchema(Schema):
    models_total = fields.Integer()
    models_verified = fields.Integer()
    ads_total = fields.Integer()
    ads_published = fields.Integer()
    ads_premium = fields.Integer()
    ads_pending_review = fields.Integer()
    ad_views_total = fields.Integer()
    pending_comments = fields.Integer()
    pending_media = fields.Integer()
    pending_verifications = fields.Integer()
    open_reports = fields.Integer()
    new_contact_messages = fields.Integer()


class AdminAdQuerySchema(Schema):
    status = fields.String(validate=validate.OneOf(list(AD_STATUSES)))
    country = fields.String(validate=validate.Regexp(r"^[A-Za-z]{2}$"))
    city = fields.String(validate=validate.Length(min=1, max=80))
    model_name = fields.String(validate=validate.Length(max=120))
    model_email = fields.String(validate=validate.Length(max=320))
    model_phone = fields.String(validate=validate.Length(max=32))
    page = fields.Integer(load_default=1, validate=validate.Range(min=1))
    pageSize = fields.Integer(load_default=20, validate=validate.Range(min=1, max=100))


class AdminAdSchema(AdSchema):
    model_email = fields.String(allow_none=True)
    model_phone_number = fields.String(allow_none=True)


class AdminAdsPageSchema(Schema):
    items = fields.List(fields.Nested(AdminAdSchema))
    total = fields.Integer()
    page = fields.Integer()
    pageSize = fields.Integer()


class AdminAdModerationSchema(Schema):
    status = fields.String(required=True, validate=validate.OneOf(list(AD_STATUSES)))
    note = fields.String(load_default=None, allow_none=True, validate=validate.Length(max=500))


class AdminVerificationQuerySchema(Schema):
    status = fields.String(
        load_default="pending", validate=validate.OneOf(["pending", "approved", "rejected", "all"])
    )


class AdminVerificationDecisionSchema(Schema):
    action = fields.String(required=True, validate=validate.OneOf(["approve", "reject"]))
    decision_note = fields.String(load_default=None, allow_none=True, validate=validate.Length(max=1000))


class AdminVerificationRequestSchema(Schema):
    id = fields.String()
    model_id = fields.String()
    model_display_name = fields.Method("get_model_display_name")
    model_email = fields.Method("get_model_email")
    kind = fields.String()
    status = fields.String()
    reference_code = fields.String()
    id_document_ref = fields.String(allow_none=True)
    selfie_ref = fields.String(allow_none=True)
    attestation_accepted = fields.Boolean()
    consent_version = fields.String(allow_none=True)
    reviewed_by_admin_id = fields.String(allow_none=True)
    reviewed_at = fields.DateTime(allow_none=True)
    decision_note = fields.String(allow_none=True)
    expires_at = fields.DateTime(allow_none=True)
    created_at = fields.DateTime()
    updated_at = fields.DateTime()

    def get_model_display_name(self, obj) -> str | None:
        return obj.model.display_name if obj.model else None

    def get_model_email(self, obj) -> str | None:
        return obj.model.email if obj.model else None


class AdminAuditLogSchema(Schema):
    id = fields.String()
    admin_id = fields.String()
    action = fields.String()
    entity_type = fields.String()
    entity_id = fields.String()
    details = fields.Dict()
    created_at = fields.DateTime()


class AdminDocumentUrlSchema(Schema):
    url = fields.String()
    expires_in = fields.Integer()


class AdminReportQuerySchema(Schema):
    status = fields.String(load_default="open", validate=validate.OneOf(["open", "resolved", "dismissed", "all"]))


class AdminReportUpdateSchema(Schema):
    status = fields.String(required=True, validate=validate.OneOf(["resolved", "dismissed"]))
    resolution_note = fields.String(load_default=None, allow_none=True, validate=validate.Length(max=2000))


class AdminReportSchema(ReportSchema):
    owner_model_id = fields.String(allow_none=True)
    owner_display_name = fields.String(allow_none=True)
    owner_email = fields.String(allow_none=True)


class AdminContactQuerySchema(Schema):
    status = fields.String(load_default="new", validate=validate.OneOf(["new", "read", "resolved", "all"]))


class AdminContactUpdateSchema(Schema):
    status = fields.String(required=True, validate=validate.OneOf(["read", "resolved"]))
