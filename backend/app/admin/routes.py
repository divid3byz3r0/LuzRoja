from datetime import datetime, timedelta, timezone

from flask import g
from flask.views import MethodView
from flask_smorest import Blueprint
from werkzeug.exceptions import NotFound

from app.admin.schemas import PremiumGrantCreateSchema, PremiumGrantSchema
from app.auth.firebase import admin_required
from app.extensions import db
from app.models.ad import Ad
from app.models.premium_grant import PremiumGrant

blp = Blueprint("Admin", __name__, description="Admin endpoints")


@blp.route("/ads/<uuid:ad_id>/premium-grants")
class AdminPremiumGrantResource(MethodView):
    @admin_required
    @blp.arguments(PremiumGrantCreateSchema)
    @blp.response(201, PremiumGrantSchema)
    def post(self, payload, ad_id):
        """Manual, audited premium activation (MVP). No frontend/self-serve activation."""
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
