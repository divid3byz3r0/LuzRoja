from flask import current_app, g
from flask.views import MethodView
from flask_smorest import Blueprint
from sqlalchemy import func, select
from werkzeug.exceptions import BadRequest, Forbidden, NotFound, ServiceUnavailable

from app.auth.firebase import firebase_auth_required, require_verified_email
from app.extensions import db, limiter
from app.media.schemas import MediaCreateSchema, MediaQuerySchema, MediaSchema, MediaSignResponseSchema, MediaSignSchema
from app.media.service import check_count_limit, create_signed_upload, delete_stored_object, storage_key_from_public_url, validate_media_payload
from app.models.ad import Ad
from app.models.media import Media
from app.models.model import Model

blp = Blueprint("Media", __name__, description="Media upload signing endpoints")


def _media_counts(model_id) -> tuple[int, int]:
    photos = db.session.scalar(select(func.count(Media.id)).where(Media.model_id == model_id, Media.type == "photo")) or 0
    videos = db.session.scalar(select(func.count(Media.id)).where(Media.model_id == model_id, Media.type == "video")) or 0
    return int(photos), int(videos)


def _is_admin(model) -> bool:
    return bool(model.is_admin or model.role == "admin")


@blp.route("/sign")
class MediaSignResource(MethodView):
    @firebase_auth_required
    @blp.arguments(MediaSignSchema)
    @blp.response(200, MediaSignResponseSchema)
    @limiter.limit("20 per minute")
    def post(self, payload):
        """Return a presigned direct-upload URL. API never proxies media bytes."""
        require_verified_email()
        try:
            validate_media_payload(
                media_type=payload["type"],
                size_bytes=payload["size_bytes"],
                duration_seconds=payload.get("duration_seconds"),
            )
            photos, videos = _media_counts(g.current_model.id)
            check_count_limit(photos, videos, payload["type"])
        except ValueError as exc:
            raise BadRequest(str(exc)) from exc

        storage_zone = current_app.config.get("BUNNY_STORAGE_ZONE") or ""
        pull_zone = current_app.config.get("BUNNY_PULL_ZONE_URL") or ""
        try:
            signed = create_signed_upload(
                model_id=str(g.current_model.id),
                filename=payload["filename"],
                content_type=payload["content_type"],
                storage_zone=storage_zone,
                storage_password=current_app.config.get("BUNNY_STORAGE_PASSWORD"),
                storage_region=current_app.config.get("BUNNY_STORAGE_REGION", "de"),
                pull_zone_url=pull_zone,
            )
        except RuntimeError as exc:
            raise ServiceUnavailable(str(exc)) from exc
        return {
            "upload_url": signed.upload_url,
            "method": signed.method,
            "headers": signed.headers,
            "public_url": signed.public_url,
            "expires_in": signed.expires_in,
        }


@blp.route("/mine")
class MyMediaResource(MethodView):
    @firebase_auth_required
    @blp.response(200, MediaSchema(many=True))
    def get(self):
        return db.session.scalars(
            select(Media)
            .where(Media.model_id == g.current_model.id)
            .order_by(Media.position.asc(), Media.created_at.asc())
        ).all()


@blp.route("/")
class MediaResource(MethodView):
    @firebase_auth_required
    @blp.arguments(MediaCreateSchema)
    @blp.response(201, MediaSchema)
    @limiter.limit("40 per minute")
    def post(self, payload):
        """Store media metadata after the client uploaded directly to Bunny."""
        require_verified_email()
        photos, videos = _media_counts(g.current_model.id)
        try:
            check_count_limit(photos, videos, payload["type"])
        except ValueError as exc:
            raise BadRequest(str(exc)) from exc

        processing_status = "processed"
        if payload["type"] == "photo":
            pull_zone = current_app.config.get("BUNNY_PULL_ZONE_URL")
            if (
                storage_key_from_public_url(payload["url"], pull_zone)
                and current_app.config.get("BUNNY_STORAGE_ZONE")
                and current_app.config.get("BUNNY_STORAGE_PASSWORD")
            ):
                processing_status = "queued"
        media = Media(
            model_id=g.current_model.id,
            type=payload["type"],
            url=payload["url"],
            thumbnail_url=payload.get("thumbnail_url"),
            position=payload.get("position", 0),
            perceptual_hash=payload.get("perceptual_hash"),
            status="pending",
            processing_status=processing_status,
        )
        db.session.add(media)
        db.session.commit()
        return media

    @blp.arguments(MediaQuerySchema, location="query")
    @blp.response(200, MediaSchema(many=True))
    def get(self, args):
        """Public list of media for a model (by model_id or via ad_id for the ad's model)."""
        model_id = args.get("model_id")
        if not model_id and args.get("ad_id"):
            ad = db.session.get(Ad, args["ad_id"])
            if not ad:
                raise NotFound("Ad not found")
            model_id = ad.model_id
        if not model_id:
            raise BadRequest("model_id or ad_id query parameter is required")
        return db.session.scalars(
            select(Media)
            .join(Model, Model.id == Media.model_id)
            .where(
                Media.model_id == model_id,
                Media.status == "approved",
                Media.processing_status == "processed",
                Model.account_status == "active",
            )
            .order_by(Media.position.asc(), Media.created_at.asc())
        ).all()


@blp.route("/<uuid:media_id>")
class MediaItemResource(MethodView):
    @firebase_auth_required
    @blp.response(204)
    def delete(self, media_id):
        media = db.session.get(Media, media_id)
        if not media:
            raise NotFound("Media not found")
        if str(media.model_id) != str(g.current_model.id) and not _is_admin(g.current_model):
            raise Forbidden("You do not own this media")

        storage_zone = current_app.config.get("BUNNY_STORAGE_ZONE") or ""
        storage_password = current_app.config.get("BUNNY_STORAGE_PASSWORD")
        storage_region = current_app.config.get("BUNNY_STORAGE_REGION", "de")
        pull_zone = current_app.config.get("BUNNY_PULL_ZONE_URL")
        try:
            delete_stored_object(
                media.url,
                storage_zone=storage_zone,
                storage_password=storage_password,
                storage_region=storage_region,
                pull_zone_url=pull_zone,
            )
            if media.thumbnail_url and media.thumbnail_url != media.url:
                delete_stored_object(
                    media.thumbnail_url,
                    storage_zone=storage_zone,
                    storage_password=storage_password,
                    storage_region=storage_region,
                    pull_zone_url=pull_zone,
                )
        except RuntimeError as exc:
            raise ServiceUnavailable(str(exc)) from exc

        db.session.delete(media)
        db.session.commit()
        return ""
