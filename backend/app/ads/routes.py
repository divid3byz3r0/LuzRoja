from uuid import UUID

from flask import g, request
from flask.views import MethodView
from flask_smorest import Blueprint
from sqlalchemy.orm import selectinload
from werkzeug.exceptions import BadRequest, Forbidden, NotFound

from app.ads.schemas import (
    AdContactSchema,
    AdViewCountSchema,
    AdCreateSchema,
    AdQuerySchema,
    AdSchema,
    AdUpdateSchema,
    RankedAdsResponseSchema,
)
from app.ads.service import (
    apply_free_ad_expiry,
    apply_publication_policy,
    get_ranked_ads,
    serialize_ad,
    validate_location,
)
from app.auth.firebase import firebase_auth_required, require_verified_email
from app.extensions import db, limiter
from app.models.ad import Ad
from app.models.model import Model
from app.notifications.telegram import notify_ad_submitted

blp = Blueprint("Ads", __name__, description="Ads endpoints")


def request_lang() -> str:
    best = request.accept_languages.best_match(["en", "es"])
    return "es" if best == "es" else "en"


def _load_ad(ad_id: UUID) -> Ad:
    ad = db.session.get(
        Ad,
        ad_id,
        options=[selectinload(Ad.model).selectinload(Model.media), selectinload(Ad.city), selectinload(Ad.country)],
    )
    if not ad:
        raise NotFound("Ad not found")
    return ad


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
        return get_ranked_ads(
            page=args["page"],
            page_size=args["pageSize"],
            status=args.get("status", "published"),
            tier=args.get("tier"),
            category=args.get("category"),
            country=args.get("country"),
            city=args.get("city"),
            service=args.get("service"),
            q=args.get("q"),
            height_min=args.get("height_min"),
            height_max=args.get("height_max"),
            lang=request_lang(),
        )

    @firebase_auth_required
    @blp.arguments(AdCreateSchema)
    @blp.response(201, AdSchema)
    @limiter.limit("10 per hour")
    def post(self, payload):
        model = g.current_model
        requested_status = payload.get("status", "draft")
        if requested_status == "published":
            require_verified_email()
        try:
            country, city = validate_location(payload.get("country_code"), payload.get("city_id"))
        except ValueError as exc:
            raise BadRequest(str(exc)) from exc

        ad = Ad(
            model_id=model.id,
            title=payload["title"],
            description=payload.get("description", ""),
            services=payload.get("services", {}),
            status="draft",
            tier="free",
            country_code=country.code if country else None,
            city_id=city.id if city else None,
        )
        try:
            ad.status = apply_publication_policy(ad, model, requested_status)
        except ValueError as exc:
            raise BadRequest(str(exc)) from exc
        apply_free_ad_expiry(ad)
        db.session.add(ad)
        db.session.commit()
        loaded_ad = _load_ad(ad.id)
        if loaded_ad.status == "pending_review":
            notify_ad_submitted(loaded_ad, model)
        return serialize_ad(loaded_ad, lang=request_lang())


@blp.route("/mine")
class MyAdsResource(MethodView):
    @firebase_auth_required
    @blp.response(200, AdSchema(many=True))
    def get(self):
        ads = db.session.scalars(
            db.select(Ad)
            .options(selectinload(Ad.model).selectinload(Model.media), selectinload(Ad.city), selectinload(Ad.country))
            .where(Ad.model_id == g.current_model.id)
            .order_by(Ad.created_at.desc())
        ).all()
        lang = request_lang()
        return [serialize_ad(ad, lang=lang) for ad in ads]


@blp.route("/<uuid:ad_id>")
class AdResource(MethodView):
    @blp.response(200, AdSchema)
    def get(self, ad_id):
        ad = _load_ad(ad_id)
        model = ad.model
        if model and getattr(model, "account_status", "active") != "active":
            raise NotFound("Ad not found")
        return serialize_ad(ad, lang=request_lang())

    @firebase_auth_required
    @blp.arguments(AdUpdateSchema)
    @blp.response(200, AdSchema)
    @limiter.limit("120 per hour")
    def patch(self, payload, ad_id):
        ad = _load_ad(ad_id)
        _ad_owner_required(ad)
        if payload.get("status") == "published":
            require_verified_email()
        previous_status = ad.status

        for field in ["title", "description", "services"]:
            if field in payload:
                setattr(ad, field, payload[field])

        if "country_code" in payload or "city_id" in payload:
            try:
                country, city = validate_location(
                    payload.get("country_code", ad.country_code),
                    payload.get("city_id", ad.city_id),
                )
            except ValueError as exc:
                raise BadRequest(str(exc)) from exc
            ad.country = country
            ad.city = city
            ad.country_code = country.code if country else None
            ad.city_id = city.id if city else None

        if "status" in payload:
            try:
                ad.status = apply_publication_policy(ad, ad.model, payload["status"])
            except ValueError as exc:
                raise BadRequest(str(exc)) from exc
        apply_free_ad_expiry(ad, previous_status=previous_status)

        # Never allow premium fields to be changed here.
        db.session.commit()
        if ad.status == "pending_review" and previous_status != "pending_review":
            notify_ad_submitted(ad, ad.model)
        return serialize_ad(ad, lang=request_lang())

    @firebase_auth_required
    @blp.response(204)
    def delete(self, ad_id):
        ad = _load_ad(ad_id)
        _ad_owner_required(ad)
        db.session.delete(ad)
        db.session.commit()
        return ""


@blp.route("/<uuid:ad_id>/view", methods=["POST"])
class AdViewResource(MethodView):
    @blp.response(200, AdViewCountSchema)
    @limiter.limit("60 per minute")
    def post(self, ad_id):
        ad = db.session.get(Ad, ad_id)
        if not ad or ad.status != "published":
            raise NotFound("Ad not found")
        ad.view_count = (ad.view_count or 0) + 1
        db.session.commit()
        return {"view_count": ad.view_count}


@blp.route("/<uuid:ad_id>/contact")
class AdContactResource(MethodView):
    @blp.response(200, AdContactSchema)
    @limiter.limit("30 per minute")
    def get(self, ad_id):
        ad = db.session.get(Ad, ad_id, options=[selectinload(Ad.model)])
        if not ad or ad.status != "published":
            raise NotFound("Ad not found")
        model = ad.model
        if model and getattr(model, "account_status", "active") != "active":
            raise NotFound("Ad not found")
        return {"phone_number": model.phone_number if model else None}
