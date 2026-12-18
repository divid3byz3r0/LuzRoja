from flask import current_app
from flask.views import MethodView
from flask_smorest import Blueprint
from werkzeug.exceptions import BadRequest

from app.auth.firebase import firebase_auth_required
from app.media.constants import MAX_IMAGE_BYTES, MAX_VIDEO_SECONDS
from app.media.schemas import MediaSignResponseSchema, MediaSignSchema

blp = Blueprint("Media", __name__, description="Media upload signing endpoints")


@blp.route("/sign")
class MediaSignResource(MethodView):
    @firebase_auth_required
    @blp.arguments(MediaSignSchema)
    @blp.response(200, MediaSignResponseSchema)
    def post(self, payload):
        """Return signed/direct upload info. API never proxies media bytes."""
        if payload["type"] == "photo" and payload["size_bytes"] > MAX_IMAGE_BYTES:
            raise BadRequest("Image exceeds 10 MB limit")
        if payload["type"] == "video":
            if payload.get("duration_seconds") is None:
                raise BadRequest("duration_seconds is required for videos")
            if payload["duration_seconds"] > MAX_VIDEO_SECONDS:
                raise BadRequest("Video exceeds 30 second limit")

        # MVP scaffold: return upload target metadata for Bunny. Real signature logic should
        # be implemented in app.media.service using Bunny API/storage keys from env.
        storage_zone = current_app.config.get("BUNNY_STORAGE_ZONE") or "storage-zone"
        pull_zone = (current_app.config.get("BUNNY_PULL_ZONE_URL") or "https://example.b-cdn.net").rstrip("/")
        key = f"ads/{payload['ad_id']}/{payload['filename']}"
        return {
            "upload_url": f"https://storage.bunnycdn.com/{storage_zone}/{key}",
            "method": "PUT",
            "headers": {"AccessKey": "<signed-by-server>", "Content-Type": payload["content_type"]},
            "public_url": f"{pull_zone}/{key}",
            "expires_in": 300,
        }
