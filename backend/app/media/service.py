"""Bunny signed upload URL generation.

The API only signs upload info and stores metadata. Media bytes never pass
through the API.
"""
from __future__ import annotations

from dataclasses import dataclass

from app.media.constants import MAX_IMAGE_BYTES, MAX_PHOTOS, MAX_VIDEO_SECONDS, MAX_VIDEOS


@dataclass
class SignedUpload:
    upload_url: str
    method: str
    headers: dict[str, str]
    public_url: str
    expires_in: int


def validate_media_payload(*, media_type: str, size_bytes: int, duration_seconds: int | None) -> None:
    """Raise ValueError when the declared media violates server-side limits."""
    if media_type == "photo":
        if size_bytes > MAX_IMAGE_BYTES:
            raise ValueError("Image exceeds 10 MB limit")
        return
    if media_type == "video":
        if duration_seconds is None:
            raise ValueError("duration_seconds is required for videos")
        if duration_seconds > MAX_VIDEO_SECONDS:
            raise ValueError("Video exceeds 30 second limit")
        return
    raise ValueError("Unsupported media type")


def check_count_limit(existing_photos: int, existing_videos: int, media_type: str) -> None:
    if media_type == "photo" and existing_photos >= MAX_PHOTOS:
        raise ValueError(f"Ad cannot have more than {MAX_PHOTOS} photos")
    if media_type == "video" and existing_videos >= MAX_VIDEOS:
        raise ValueError(f"Ad cannot have more than {MAX_VIDEOS} videos")


def create_signed_upload(
    *,
    ad_id: str,
    filename: str,
    content_type: str,
    storage_zone: str,
    pull_zone_url: str,
) -> SignedUpload:
    # NOTE: Bunny Storage does not offer per-object presigned URLs; real
    # integration should use Bunny's server-side upload API or a short-lived
    # token in front of storage. Keep this placeholder free of secrets.
    safe_name = filename.replace("/", "_").replace("\\", "_")
    key = f"ads/{ad_id}/{safe_name}"
    return SignedUpload(
        upload_url=f"https://storage.bunnycdn.com/{storage_zone}/{key}",
        method="PUT",
        headers={"Content-Type": content_type, "AccessKey": "<signed-by-server>"},
        public_url=f"{pull_zone_url.rstrip('/')}/{key}",
        expires_in=300,
    )
