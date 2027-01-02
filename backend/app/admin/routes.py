import re
from datetime import datetime, timedelta, timezone

from flask import current_app, g
from flask.views import MethodView
from flask_smorest import Blueprint
from sqlalchemy import func
from sqlalchemy.orm import selectinload
from werkzeug.exceptions import BadRequest, NotFound, ServiceUnavailable

from app.admin.schemas import (
    AdminAdModerationSchema,
    AdminAdSchema,
    AdminAdsPageSchema,
    AdminAdQuerySchema,
    AdminAuditLogSchema,
    AdminContactQuerySchema,
    AdminContactUpdateSchema,
    AdminDocumentUrlSchema,
    AdminModelSchema,
    AdminModelDeleteAccountResultSchema,
    AdminModelDeleteAccountSchema,
    AdminModelSuspendSchema,
    AdminModelUpdateSchema,
    AdminReportQuerySchema,
    AdminReportSchema,
    AdminReportUpdateSchema,
    AdminStatsSchema,
    AdminVerificationDecisionSchema,
    AdminVerificationQuerySchema,
    AdminVerificationRequestSchema,
    CommentModerationQuerySchema,
    CommentModerationSchema,
    PremiumGrantCreateSchema,
    PremiumGrantSchema,
)
from app.admin.constants import ALLOWED_DURATION_DAYS, ALLOWED_PREMIUM_TIERS
from app.verification import service as verification_service
from app.verification.retention import purge_request_documents
from app.media.schemas import AdminDuplicateMediaGroupSchema, AdminMediaModerationSchema, AdminMediaQuerySchema, AdminMediaSchema
from app.accounts.deletion import anonymize_account
from app.ads.schemas import AdSchema
from app.ads.service import apply_free_ad_expiry, serialize_ad
from app.auth.firebase import admin_required
from app.comments.schemas import CommentSchema
from app.contact.schemas import ContactMessageSchema
from app.extensions import db
from app.i18n import request_lang
from app.models.ad import Ad
from app.models.admin_audit_log import AdminAuditLog
from app.models.city import City
from app.models.comment import Comment
from app.models.contact_message import ContactMessage
from app.models.model import Model
from app.models.media import Media
from app.models.premium_grant import PremiumGrant
from app.models.report import Report
from app.models.verification_request import VerificationRequest

blp = Blueprint("Admin", __name__, description="Admin endpoints")


def _audit(admin_id, action: str, entity_type: str, entity_id: str, details: dict | None = None) -> None:
    db.session.add(
        AdminAuditLog(
            admin_id=admin_id,
            action=action,
            entity_type=entity_type,
            entity_id=entity_id,
            details=details or {},
        )
    )


@blp.route("/stats")
class AdminStatsResource(MethodView):
    @admin_required
    @blp.response(200, AdminStatsSchema)
    def get(self):
        now = datetime.now(timezone.utc)

        def count(model, *conditions) -> int:
            return int(db.session.scalar(db.select(func.count()).select_from(model).where(*conditions)) or 0)

        return {
            "models_total": count(Model),
            "models_verified": count(Model, Model.verification_status == "verified"),
            "ads_total": count(Ad),
            "ads_published": count(Ad, Ad.status == "published"),
            "ads_premium": count(Ad, Ad.status == "published", Ad.tier != "free", Ad.premium_expires_at > now),
            "ads_pending_review": count(Ad, Ad.status == "pending_review"),
            "ad_views_total": int(db.session.scalar(db.select(func.coalesce(func.sum(Ad.view_count), 0))) or 0),
            "pending_comments": count(Comment, Comment.status == "pending"),
            "pending_media": count(Media, Media.status == "pending", Media.processing_status == "processed"),
            "pending_verifications": count(VerificationRequest, VerificationRequest.status == "pending"),
            "open_reports": count(Report, Report.status == "open"),
            "new_contact_messages": count(ContactMessage, ContactMessage.status == "new"),
        }


@blp.route("/ads")
class AdminAdsResource(MethodView):
    @admin_required
    @blp.arguments(AdminAdQuerySchema, location="query")
    @blp.response(200, AdminAdsPageSchema)
    def get(self, args):
        conditions = []
        if args.get("status"):
            conditions.append(Ad.status == args["status"])
        if args.get("country"):
            conditions.append(Ad.country_code == args["country"].strip().upper())
        if args.get("city"):
            conditions.append(City.slug == args["city"].strip().lower())
        if args.get("model_name"):
            conditions.append(Model.display_name.ilike(f"%{args['model_name'].strip()}%"))
        if args.get("model_email"):
            pattern = f"%{args['model_email'].strip()}%"
            conditions.append(Model.email.ilike(pattern))
        if args.get("model_phone"):
            cleaned = re.sub(r"[^\d+]", "", args["model_phone"])
            if cleaned:
                conditions.append(Model.phone_number.ilike(f"%{cleaned}%"))

        base = db.select(Ad).join(Model, Model.id == Ad.model_id).outerjoin(City, City.id == Ad.city_id)
        for condition in conditions:
            base = base.where(condition)
        total = db.session.scalar(
            db.select(func.count(Ad.id))
            .select_from(Ad)
            .join(Model, Model.id == Ad.model_id)
            .outerjoin(City, City.id == Ad.city_id)
            .where(*conditions)
        ) or 0

        page = args["page"]
        page_size = args["pageSize"]
        stmt = (
            base.options(
                selectinload(Ad.model).selectinload(Model.media),
                selectinload(Ad.city),
                selectinload(Ad.country),
            )
            .order_by(Ad.created_at.desc(), Ad.id.desc())
            .limit(page_size)
            .offset((page - 1) * page_size)
        )
        ads = db.session.scalars(stmt).all()
        lang = request_lang()
        result = []
        for ad in ads:
            data = serialize_ad(ad, lang=lang)
            data["model_email"] = ad.model.email if ad.model else None
            data["model_phone_number"] = ad.model.phone_number if ad.model else None
            result.append(data)
        return {"items": result, "total": int(total), "page": page, "pageSize": page_size}


@blp.route("/ads/<uuid:ad_id>")
class AdminAdResource(MethodView):
    @admin_required
    @blp.arguments(AdminAdModerationSchema)
    @blp.response(200, AdSchema)
    def patch(self, payload, ad_id):
        ad = db.session.get(
            Ad, ad_id, options=[selectinload(Ad.model).selectinload(Model.media), selectinload(Ad.city), selectinload(Ad.country)]
        )
        if not ad:
            raise NotFound("Ad not found")
        old_status = ad.status
        ad.status = payload["status"]
        apply_free_ad_expiry(ad, previous_status=old_status)
        _audit(
            g.current_model.id,
            "ad.status_changed",
            "ad",
            str(ad.id),
            {"old_status": old_status, "new_status": ad.status, "note": payload.get("note")},
        )
        db.session.commit()
        return serialize_ad(ad, lang=request_lang())


@blp.route("/ads/<uuid:ad_id>/premium-grants")
class AdminPremiumGrantResource(MethodView):
    @admin_required
    @blp.arguments(PremiumGrantCreateSchema)
    @blp.response(201, PremiumGrantSchema)
    def post(self, payload, ad_id):
        """Manual, audited premium activation (MVP). No frontend/self-serve activation."""
        if payload["tier"] not in ALLOWED_PREMIUM_TIERS or payload["duration_days"] not in ALLOWED_DURATION_DAYS:
            raise BadRequest("Invalid tier or duration")
        ad = db.session.get(Ad, ad_id)
        if not ad:
            raise NotFound("Ad not found")

        now = datetime.now(timezone.utc)
        starts_at = now
        # If ad already has active premium, extend from current expiry.
        if ad.premium_expires_at and ad.premium_expires_at > now:
            starts_at = ad.premium_expires_at
        expires_at = starts_at + timedelta(days=payload["duration_days"])

        grant = PremiumGrant(
            ad_id=ad.id,
            granted_by_admin_id=g.current_model.id,
            tier=payload["tier"],
            duration_days=payload["duration_days"],
            proof_reference=payload.get("proof_reference"),
            notes=payload.get("notes"),
            starts_at=starts_at,
            expires_at=expires_at,
        )
        ad.tier = payload["tier"]
        ad.premium_expires_at = expires_at
        ad.expires_at = None

        db.session.add(grant)
        db.session.commit()
        return grant


@blp.route("/premium-grants")
class AdminPremiumGrantListResource(MethodView):
    @admin_required
    @blp.response(200, PremiumGrantSchema(many=True))
    def get(self):
        grants = db.session.scalars(db.select(PremiumGrant).order_by(PremiumGrant.created_at.desc())).all()
        return grants


@blp.route("/comments")
class AdminCommentsResource(MethodView):
    @admin_required
    @blp.arguments(CommentModerationQuerySchema, location="query")
    @blp.response(200, CommentSchema(many=True))
    def get(self, args):
        stmt = db.select(Comment).order_by(Comment.created_at.desc())
        if args["status"] != "all":
            stmt = stmt.where(Comment.status == args["status"])
        return db.session.scalars(stmt).all()


@blp.route("/comments/<uuid:comment_id>")
class AdminCommentResource(MethodView):
    @admin_required
    @blp.arguments(CommentModerationSchema)
    @blp.response(200, CommentSchema)
    def patch(self, payload, comment_id):
        comment = db.session.get(Comment, comment_id)
        if not comment:
            raise NotFound("Comment not found")
        comment.status = payload["status"]
        db.session.commit()
        return comment


@blp.route("/models")
class AdminModelsResource(MethodView):
    @admin_required
    @blp.response(200, AdminModelSchema(many=True))
    def get(self):
        return db.session.scalars(
            db.select(Model)
            .options(selectinload(Model.ads), selectinload(Model.referrer))
            .order_by(Model.created_at.desc())
        ).all()


@blp.route("/models/<uuid:model_id>")
class AdminModelResource(MethodView):
    @admin_required
    @blp.arguments(AdminModelUpdateSchema)
    @blp.response(200, AdminModelSchema)
    def patch(self, payload, model_id):
        model = db.session.get(Model, model_id)
        if not model:
            raise NotFound("Model not found")
        if "category" in payload and payload["category"] != model.category:
            old_category = model.category
            model.category = payload["category"]
            _audit(
                g.current_model.id,
                "model.category_changed",
                "model",
                str(model.id),
                {"old_category": old_category, "new_category": model.category},
            )
        db.session.commit()
        return model


@blp.route("/models/<uuid:model_id>/delete-account")
class AdminModelDeleteAccountResource(MethodView):
    @admin_required
    @blp.arguments(AdminModelDeleteAccountSchema)
    @blp.response(200, AdminModelDeleteAccountResultSchema)
    def post(self, payload, model_id):
        model = db.session.get(Model, model_id)
        if not model:
            raise NotFound("Model not found")
        if model.is_admin or model.role == "admin":
            raise BadRequest("Demote admin accounts before deleting them")
        if (payload["confirm_email"] or "").strip().lower() != (model.email or "").lower():
            raise BadRequest("confirm_email does not match the model email")
        try:
            return anonymize_account(
                model,
                admin_id=g.current_model.id,
                request_reference=payload.get("request_reference"),
            )
        except ValueError as exc:
            raise BadRequest(str(exc)) from exc
        except RuntimeError as exc:
            db.session.rollback()
            raise ServiceUnavailable(str(exc)) from exc


@blp.route("/models/<uuid:model_id>/suspend")
class AdminModelSuspendResource(MethodView):
    @admin_required
    @blp.arguments(AdminModelSuspendSchema)
    @blp.response(200, AdminModelSchema)
    def post(self, payload, model_id):
        model = db.session.get(Model, model_id)
        if not model:
            raise NotFound("Model not found")
        if str(model.id) == str(g.current_model.id):
            raise BadRequest("You cannot suspend your own account")
        model.account_status = "suspended"
        model.suspended_at = datetime.now(timezone.utc)
        model.suspended_by_admin_id = g.current_model.id
        model.suspension_reason = payload["reason"].strip()
        _audit(
            g.current_model.id,
            "model.suspended",
            "model",
            str(model.id),
            {"reason": model.suspension_reason},
        )
        db.session.commit()
        return model


@blp.route("/models/<uuid:model_id>/reactivate")
class AdminModelReactivateResource(MethodView):
    @admin_required
    @blp.response(200, AdminModelSchema)
    def post(self, model_id):
        model = db.session.get(Model, model_id)
        if not model:
            raise NotFound("Model not found")
        model.account_status = "active"
        model.suspended_at = None
        model.suspended_by_admin_id = None
        model.suspension_reason = None
        _audit(g.current_model.id, "model.reactivated", "model", str(model.id), {})
        db.session.commit()
        return model


@blp.route("/verification-requests")
class AdminVerificationRequestsResource(MethodView):
    @admin_required
    @blp.arguments(AdminVerificationQuerySchema, location="query")
    @blp.response(200, AdminVerificationRequestSchema(many=True))
    def get(self, args):
        stmt = db.select(VerificationRequest).order_by(VerificationRequest.created_at.desc())
        if args["status"] != "all":
            stmt = stmt.where(VerificationRequest.status == args["status"])
        return db.session.scalars(stmt).all()


@blp.route("/verification-requests/<uuid:request_id>")
class AdminVerificationRequestResource(MethodView):
    @admin_required
    @blp.arguments(AdminVerificationDecisionSchema)
    @blp.response(200, AdminVerificationRequestSchema)
    def patch(self, payload, request_id):
        request = db.session.get(VerificationRequest, request_id)
        if not request:
            raise NotFound("Verification request not found")
        if request.status != "pending":
            raise BadRequest("Verification request was already reviewed")

        now = datetime.now(timezone.utc)
        request.reviewed_by_admin_id = g.current_model.id
        request.reviewed_at = now
        request.decision_note = payload.get("decision_note")
        model = db.session.get(Model, request.model_id)

        if payload["action"] == "approve":
            request.status = "approved"
            if model:
                model.verification_status = "verified"
                model.verified_at = now
                model.age_verified_at = now
            _audit(
                g.current_model.id,
                "verification.approved",
                "verification_request",
                str(request.id),
                {"model_id": str(request.model_id)},
            )
        else:
            request.status = "rejected"
            if model:
                model.verification_status = "rejected"
            _audit(
                g.current_model.id,
                "verification.rejected",
                "verification_request",
                str(request.id),
                {"model_id": str(request.model_id), "note": payload.get("decision_note")},
            )
        db.session.commit()
        return request


@blp.route("/verification-requests/<uuid:request_id>/documents/<string:kind>")
class AdminVerificationDocumentResource(MethodView):
    @admin_required
    @blp.response(200, AdminDocumentUrlSchema)
    def get(self, request_id, kind):
        if kind not in ("id_document", "selfie"):
            raise BadRequest("kind must be id_document or selfie")
        request = db.session.get(VerificationRequest, request_id)
        if not request:
            raise NotFound("Verification request not found")
        storage_key = request.id_document_ref if kind == "id_document" else request.selfie_ref
        if not storage_key:
            raise NotFound("Document not uploaded")
        try:
            url = verification_service.create_private_download_url(
                storage_key=storage_key,
                storage_zone=current_app.config.get("BUNNY_PRIVATE_STORAGE_ZONE"),
                storage_password=current_app.config.get("BUNNY_PRIVATE_STORAGE_PASSWORD"),
                storage_region=current_app.config.get("BUNNY_PRIVATE_STORAGE_REGION", "de"),
            )
        except RuntimeError as exc:
            raise ServiceUnavailable(str(exc)) from exc
        _audit(
            g.current_model.id,
            "verification.document_viewed",
            "verification_request",
            str(request.id),
            {"kind": kind, "model_id": str(request.model_id)},
        )
        db.session.commit()
        return {"url": url, "expires_in": 300}


@blp.route("/verification-requests/<uuid:request_id>/purge-documents")
class AdminVerificationPurgeResource(MethodView):
    @admin_required
    @blp.response(200, AdminVerificationRequestSchema)
    def post(self, request_id):
        request = db.session.get(VerificationRequest, request_id)
        if not request:
            raise NotFound("Verification request not found")
        try:
            deleted = purge_request_documents(request)
        except RuntimeError as exc:
            raise ServiceUnavailable(str(exc)) from exc
        if deleted:
            _audit(
                g.current_model.id,
                "verification.documents_purged",
                "verification_request",
                str(request.id),
                {"model_id": str(request.model_id), "deleted_count": deleted},
            )
        db.session.commit()
        return request


def _admin_media_dict(media: Media) -> dict:
    model = media.model
    return {
        "id": str(media.id),
        "model_id": str(media.model_id),
        "type": media.type,
        "url": media.url,
        "thumbnail_url": media.thumbnail_url,
        "position": media.position,
        "status": media.status,
        "processing_status": media.processing_status,
        "processing_error": media.processing_error,
        "created_at": media.created_at,
        "model_display_name": model.display_name if model else None,
        "model_email": model.email if model else None,
    }


def _report_dict(report: Report, lang: str = "en") -> dict:
    context = None
    owner = None
    if report.target_type == "ad":
        ad = db.session.get(Ad, report.target_id)
        if ad:
            context = f"{ad.title} ({ad.status})"
            owner = db.session.get(Model, ad.model_id)
    else:
        comment = db.session.get(Comment, report.target_id)
        if comment:
            snippet = (comment.body or "")[:120]
            context = f"Comment: {snippet}"
            ad = db.session.get(Ad, comment.ad_id)
            if ad:
                owner = db.session.get(Model, ad.model_id)
    owner_id = str(owner.id) if owner else None
    owner_name = owner.display_name if owner else None
    owner_email = owner.email if owner else None
    return {
        "id": str(report.id),
        "target_type": report.target_type,
        "target_id": str(report.target_id),
        "reason": report.reason,
        "details": report.details,
        "reporter_name": report.reporter_name,
        "reporter_email": report.reporter_email,
        "status": report.status,
        "resolution_note": report.resolution_note,
        "reviewed_by_admin_id": str(report.reviewed_by_admin_id) if report.reviewed_by_admin_id else None,
        "reviewed_at": report.reviewed_at,
        "created_at": report.created_at,
        "updated_at": report.updated_at,
        "target_context": context,
        "owner_model_id": owner_id,
        "owner_display_name": owner_name,
        "owner_email": owner_email,
    }


@blp.route("/media")
class AdminMediaResource(MethodView):
    @admin_required
    @blp.arguments(AdminMediaQuerySchema, location="query")
    @blp.response(200, AdminMediaSchema(many=True))
    def get(self, args):
        stmt = (
            db.select(Media)
            .options(selectinload(Media.model))
            .order_by(Media.created_at.desc())
        )
        if args["status"] != "all":
            stmt = stmt.where(Media.status == args["status"])
        if args["status"] == "pending":
            stmt = stmt.where(Media.processing_status == "processed")
        media = db.session.scalars(stmt).all()
        return [_admin_media_dict(m) for m in media]


@blp.route("/media/duplicates")
class AdminDuplicateMediaResource(MethodView):
    @admin_required
    @blp.response(200, AdminDuplicateMediaGroupSchema(many=True))
    def get(self):
        groups = db.session.execute(
            db.select(Media.perceptual_hash, func.count(Media.id))
            .where(
                Media.perceptual_hash.is_not(None),
                Media.perceptual_hash != "",
                Media.processing_status == "processed",
            )
            .group_by(Media.perceptual_hash)
            .having(func.count(Media.id) > 1)
        ).all()
        result = []
        for hash_value, _count in groups:
            items = db.session.scalars(
                db.select(Media)
                .options(selectinload(Media.model))
                .where(Media.perceptual_hash == hash_value)
                .order_by(Media.created_at.desc())
            ).all()
            result.append(
                {
                    "perceptual_hash": hash_value,
                    "count": len(items),
                    "items": [_admin_media_dict(item) for item in items],
                }
            )
        return result


@blp.route("/media/<uuid:media_id>")
class AdminMediaItemResource(MethodView):
    @admin_required
    @blp.arguments(AdminMediaModerationSchema)
    @blp.response(200, AdminMediaSchema)
    def patch(self, payload, media_id):
        media = db.session.get(Media, media_id, options=[selectinload(Media.model)])
        if not media:
            raise NotFound("Media not found")
        if payload["action"] == "approve" and media.processing_status != "processed":
            raise BadRequest("Media is still processing")
        media.status = "approved" if payload["action"] == "approve" else "rejected"
        _audit(
            g.current_model.id,
            f"media.{media.status}",
            "media",
            str(media.id),
            {"model_id": str(media.model_id), "type": media.type},
        )
        db.session.commit()
        return _admin_media_dict(media)


@blp.route("/reports")
class AdminReportsResource(MethodView):
    @admin_required
    @blp.arguments(AdminReportQuerySchema, location="query")
    @blp.response(200, AdminReportSchema(many=True))
    def get(self, args):
        stmt = db.select(Report).order_by(Report.created_at.desc())
        if args["status"] != "all":
            stmt = stmt.where(Report.status == args["status"])
        reports = db.session.scalars(stmt).all()
        return [_report_dict(r, request_lang()) for r in reports]


@blp.route("/reports/<uuid:report_id>")
class AdminReportResource(MethodView):
    @admin_required
    @blp.arguments(AdminReportUpdateSchema)
    @blp.response(200, AdminReportSchema)
    def patch(self, payload, report_id):
        report = db.session.get(Report, report_id)
        if not report:
            raise NotFound("Report not found")
        report.status = payload["status"]
        report.resolution_note = payload.get("resolution_note")
        report.reviewed_by_admin_id = g.current_model.id
        report.reviewed_at = datetime.now(timezone.utc)
        _audit(
            g.current_model.id,
            f"report.{report.status}",
            "report",
            str(report.id),
            {
                "target_type": report.target_type,
                "target_id": str(report.target_id),
                "reason": report.reason,
            },
        )
        db.session.commit()
        return _report_dict(report, request_lang())


@blp.route("/contact-messages")
class AdminContactMessagesResource(MethodView):
    @admin_required
    @blp.arguments(AdminContactQuerySchema, location="query")
    @blp.response(200, ContactMessageSchema(many=True))
    def get(self, args):
        stmt = db.select(ContactMessage).order_by(ContactMessage.created_at.desc())
        if args["status"] != "all":
            stmt = stmt.where(ContactMessage.status == args["status"])
        return db.session.scalars(stmt).all()


@blp.route("/contact-messages/<uuid:message_id>")
class AdminContactMessageResource(MethodView):
    @admin_required
    @blp.arguments(AdminContactUpdateSchema)
    @blp.response(200, ContactMessageSchema)
    def patch(self, payload, message_id):
        message = db.session.get(ContactMessage, message_id)
        if not message:
            raise NotFound("Contact message not found")
        message.status = payload["status"]
        message.reviewed_by_admin_id = g.current_model.id
        message.reviewed_at = datetime.now(timezone.utc)
        _audit(
            g.current_model.id,
            f"contact_message.{message.status}",
            "contact_message",
            str(message.id),
            {"category": message.category},
        )
        db.session.commit()
        return message


@blp.route("/audit-log")
class AdminAuditLogResource(MethodView):
    @admin_required
    @blp.response(200, AdminAuditLogSchema(many=True))
    def get(self):
        return db.session.scalars(
            db.select(AdminAuditLog).order_by(AdminAuditLog.created_at.desc()).limit(200)
        ).all()
