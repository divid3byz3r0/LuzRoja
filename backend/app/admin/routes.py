from datetime import datetime, timedelta, timezone

from flask import g
from flask.views import MethodView
from flask_smorest import Blueprint
from werkzeug.exceptions import NotFound

from app.admin.schemas import (
    AdminModelSchema,
    CommentModerationQuerySchema,
    CommentModerationSchema,
    PremiumGrantCreateSchema,
    PremiumGrantSchema,
)
from app.admin.constants import ALLOWED_DURATION_DAYS, ALLOWED_PREMIUM_TIERS
from app.ads.schemas import AdSchema
from app.auth.firebase import admin_required
from app.comments.schemas import CommentSchema
from app.extensions import db
from app.models.ad import Ad
from app.models.comment import Comment
from app.models.model import Model
from app.models.premium_grant import PremiumGrant

blp = Blueprint("Admin", __name__, description="Admin endpoints")


@blp.route("/ads")
class AdminAdsResource(MethodView):
    @admin_required
    @blp.response(200, AdSchema(many=True))
    def get(self):
        return db.session.scalars(db.select(Ad).order_by(Ad.created_at.desc())).all()


@blp.route("/ads/<uuid:ad_id>/premium-grants")
class AdminPremiumGrantResource(MethodView):
    @admin_required
    @blp.arguments(PremiumGrantCreateSchema)
    @blp.response(201, PremiumGrantSchema)
    def post(self, payload, ad_id):
        """Manual, audited premium activation (MVP). No frontend/self-serve activation."""
        if payload["tier"] not in ALLOWED_PREMIUM_TIERS or payload["duration_days"] not in ALLOWED_DURATION_DAYS:
            raise NotFound("Invalid tier or duration")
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
        return db.session.scalars(db.select(Model).order_by(Model.created_at.desc())).all()
