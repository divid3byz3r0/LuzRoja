from flask import g
from flask.views import MethodView
from flask_smorest import Blueprint
from werkzeug.exceptions import Forbidden, NotFound

from app.ads.schemas import AdCreateSchema, AdQuerySchema, AdSchema, AdUpdateSchema, RankedAdsResponseSchema
from app.ads.service import get_ranked_ads
from app.auth.firebase import firebase_auth_required
from app.extensions import db
from app.models.ad import Ad

blp = Blueprint("Ads", __name__, description="Ads endpoints")


def _ad_owner_required(ad: Ad):
    model = g.current_model
    if str(ad.model_id) != str(model.id) and not (model.is_admin or model.role == "admin"):
        raise Forbidden("You do not own this ad")


@blp.route("/")
class AdsResource(MethodView):
    @blp.arguments(AdQuerySchema, location="query")
    @blp.response(200, RankedAdsResponseSchema)
    def get(self, args):
        # Public listing endpoint - ranking contract must remain stable.
        return get_ranked_ads(page=args["page"], page_size=args["pageSize"], status=args.get("status", "published"), tier=args.get("tier"))

    @firebase_auth_required
    @blp.arguments(AdCreateSchema)
    @blp.response(201, AdSchema)
    def post(self, payload):
        ad = Ad(
            model_id=g.current_model.id,
            title=payload["title"],
            description=payload.get("description", ""),
            services=payload.get("services", {}),
            status=payload.get("status", "draft"),
            tier="free",
        )
        db.session.add(ad)
        db.session.commit()
        return ad


@blp.route("/mine")
class MyAdsResource(MethodView):
    @firebase_auth_required
    @blp.response(200, AdSchema(many=True))
    def get(self):
        return db.session.scalars(
            db.select(Ad).where(Ad.model_id == g.current_model.id).order_by(Ad.created_at.desc())
        ).all()


@blp.route("/<uuid:ad_id>")
class AdResource(MethodView):
    @blp.response(200, AdSchema)
    def get(self, ad_id):
        ad = db.session.get(Ad, ad_id)
        if not ad:
            raise NotFound("Ad not found")
        return ad

    @firebase_auth_required
    @blp.arguments(AdUpdateSchema)
    @blp.response(200, AdSchema)
    def patch(self, payload, ad_id):
        ad = db.session.get(Ad, ad_id)
        if not ad:
            raise NotFound("Ad not found")
        _ad_owner_required(ad)
        for field in ["title", "description", "services", "status"]:
            if field in payload:
                setattr(ad, field, payload[field])
        # Never allow premium fields to be changed here.
        db.session.commit()
        return ad
