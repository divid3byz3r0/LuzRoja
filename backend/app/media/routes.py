from flask import current_app, g
from flask.views import MethodView
from flask_smorest import Blueprint
from sqlalchemy import func, select
from werkzeug.exceptions import BadRequest, Forbidden, NotFound

from app.auth.firebase import firebase_auth_required
from app.extensions import db
from app.media.schemas import MediaCreateSchema, MediaQuerySchema, MediaSchema, MediaSignResponseSchema, MediaSignSchema
from app.media.service import check_count_limit, create_signed_upload, validate_media_payload
from app.models.ad import Ad
from app.models.media import Media

blp = Blueprint("Media", __name__, description="Media upload signing endpoints")


def _load_owned_ad(ad_id) -> Ad:
    ad = db.session.get(Ad, ad_id)
    if not ad:
        raise NotFound("Ad not found")
    model = g.current_model
    if str(ad.model_id) != str(model.id) and not (model.is_admin or model.role == "admin"):
        raise Forbidden("You do not own this ad")
    return ad


def _media_counts(ad_id) -> tuple[int, int]:
    photos = db.session.scalar(select(func.count(Media.id)).where(Media.ad_id == ad_id, Media.type == "photo")) or 0
    videos = db.session.scalar(select(func.count(Media.id)).where(Media.ad_id == ad_id, Media.type == "video")) or 0
    return int(photos), int(videos)


@blp.route("/sign")
class MediaSignResource(MethodView):
    @firebase_auth_required
    @blp.arguments(MediaSignSchema)
    @blp.response(200, MediaSignResponseSchema)
    def post(self, payload):
        """Return signed/direct upload info. API never proxies media bytes."""
        _load_owned_ad(payload["ad_id"])
        try:
            validate_media_payload(
                media_type=payload["type"],
                size_bytes=payload["size_bytes"],
                duration_seconds=payload.get("duration_seconds"),
            )
            photos, videos = _media_counts(payload["ad_id"])
            check_count_limit(photos, videos, payload["type"])
        except ValueError as exc:
            raise BadRequest(str(exc)) from exc

        storage_zone = current_app.config.get("BUNNY_STORAGE_ZONE") or "storage-zone"
        pull_zone = current_app.config.get("BUNNY_PULL_ZONE_URL") or "https://example.b-cdn.net"
        signed = create_signed_upload(
            ad_id=str(payload["ad_id"]),
            filename=payload["filename"],
            content_type=payload["content_type"],
            storage_zone=storage_zone,
            pull_zone_url=pull_zone,
        )
        return {
            "upload_url": signed.upload_url,
            "method": signed.method,
            "headers": signed.headers,
            "public_url": signed.public_url,
            "expires_in": signed.expires_in,
        }


@blp.route("/")
class MediaResource(MethodView):
    @firebase_auth_required
    @blp.arguments(MediaCreateSchema)
    @blp.response(201, MediaSchema)
    def post(self, payload):
        """Store media metadata after the client uploaded directly to Bunny."""
        _load_owned_ad(payload["ad_id"])
        photos, videos = _media_counts(payload["ad_id"])
        try:
            check_count_limit(photos, videos, payload["type"])
        except ValueError as exc:
            raise BadRequest(str(exc)) from exc

        media = Media(
            ad_id=payload["ad_id"],
            type=payload["type"],
            url=payload["url"],
            thumbnail_url=payload.get("thumbnail_url"),
            position=payload.get("position", 0),
            perceptual_hash=payload.get("perceptual_hash"),
        )
        db.session.add(media)
        db.session.commit()
        return media

    @blp.arguments(MediaQuerySchema, location="query")
    @blp.response(200, MediaSchema(many=True))
    def get(self, args):
        """Public list of media for an ad."""
        return db.session.scalars(select(Media).where(Media.ad_id == args["ad_id"]).order_by(Media.position.asc())).all()


@blp.route("/<uuid:media_id>")
class MediaItemResource(MethodView):
    @firebase_auth_required
    @blp.response(204)
    def delete(self, media_id):
        media = db.session.get(Media, media_id)
        if not media:
            raise NotFound("Media not found")
        _load_owned_ad(media.ad_id)
        db.session.delete(media)
        db.session.commit()
        return ""
