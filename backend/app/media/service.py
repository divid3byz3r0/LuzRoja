"""Bunny signed upload URL generation.

The API only signs upload info and stores metadata. Media bytes never pass
through the API.

Bunny Storage zones with S3 compatibility enabled support presigned PUT URLs
(Frankfurt `de`, New York `ny`, Singapore `sg`). The storage zone password is
used as the S3 secret key; it must never be exposed to the browser.
"""
from __future__ import annotations

import re
import unicodedata
import uuid
from dataclasses import dataclass
from urllib.parse import unquote, urlparse

from app.media.constants import MAX_IMAGE_BYTES, MAX_PHOTOS, MAX_VIDEO_SECONDS, MAX_VIDEOS


def sanitize_filename(filename: str, max_length: int = 120) -> str:
    """Return a URL-safe ASCII filename (no spaces or special characters)."""
    base = (filename or "file").replace("\\", "/").split("/")[-1]
    normalized = unicodedata.normalize("NFKD", base).encode("ascii", "ignore").decode("ascii")
    cleaned = re.sub(r"[^A-Za-z0-9._-]+", "_", normalized).strip("._")
    if not cleaned:
        cleaned = "file"
    return cleaned[:max_length]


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
        raise ValueError(f"Gallery cannot have more than {MAX_PHOTOS} photos")
    if media_type == "video" and existing_videos >= MAX_VIDEOS:
        raise ValueError(f"Gallery cannot have more than {MAX_VIDEOS} videos")


def _make_s3_client(*, storage_zone: str, storage_password: str, storage_region: str):
    import boto3
    from botocore.config import Config as BotoConfig

    region = (storage_region or "de").strip().lower()
    endpoint_url = f"https://{region}-s3.storage.bunnycdn.com"
    return boto3.client(
        "s3",
        endpoint_url=endpoint_url,
        region_name=region,
        aws_access_key_id=storage_zone,
        aws_secret_access_key=storage_password,
        config=BotoConfig(signature_version="s3v4", s3={"addressing_style": "path"}),
    )


def storage_key_from_public_url(public_url: str, pull_zone_url: str | None) -> str | None:
    """Extract the Bunny object key if the URL belongs to the configured pull zone."""
    if not public_url or not pull_zone_url:
        return None
    public = urlparse(public_url)
    pull = urlparse(pull_zone_url)
    if public.netloc.lower() != pull.netloc.lower():
        return None
    key = unquote(public.path).lstrip("/")
    return key or None


def download_stored_object(
    public_url: str,
    *,
    storage_zone: str,
    storage_password: str | None,
    storage_region: str,
    pull_zone_url: str | None,
) -> bytes:
    """Fetch the original uploaded bytes from Bunny Storage for server-side processing."""
    key = storage_key_from_public_url(public_url, pull_zone_url)
    if not key:
        raise RuntimeError("Media URL is not in the configured Bunny pull zone")
    if not storage_zone or not storage_password:
        raise RuntimeError("Bunny Storage credentials are not configured (set BUNNY_STORAGE_PASSWORD)")
    client = _make_s3_client(
        storage_zone=storage_zone,
        storage_password=storage_password,
        storage_region=storage_region,
    )
    try:
        response = client.get_object(Bucket=storage_zone, Key=key)
        return response["Body"].read()
    except Exception as exc:
        raise RuntimeError(f"Could not download Bunny object: {exc}") from exc


def upload_processed_object(
    data: bytes,
    *,
    model_id: str,
    storage_zone: str,
    storage_password: str | None,
    storage_region: str,
    pull_zone_url: str,
    extension: str = "webp",
    content_type: str = "image/webp",
) -> tuple[str, str]:
    """Upload processed bytes under a new key and return (key, public_url)."""
    if not storage_zone or not storage_password:
        raise RuntimeError("Bunny Storage credentials are not configured (set BUNNY_STORAGE_PASSWORD)")
    key = f"models/{model_id}/{uuid.uuid4().hex}-processed.{extension}"
    client = _make_s3_client(
        storage_zone=storage_zone,
        storage_password=storage_password,
        storage_region=storage_region,
    )
    try:
        client.put_object(
            Bucket=storage_zone,
            Key=key,
            Body=data,
            ContentType=content_type,
            CacheControl="public, max-age=31536000, immutable",
        )
    except Exception as exc:
        raise RuntimeError(f"Could not upload processed Bunny object: {exc}") from exc
    return key, f"{pull_zone_url.rstrip('/')}/{key}"


def delete_stored_object(
    public_url: str,
    *,
    storage_zone: str,
    storage_password: str | None,
    storage_region: str,
    pull_zone_url: str | None,
) -> bool:
    """Delete the object from Bunny Storage if the URL belongs to our pull zone.

    Returns True when a remote delete was performed, False when the URL is external
    (e.g. legacy/test URLs) and skipped. Raises RuntimeError on Bunny failure.
    """
    key = storage_key_from_public_url(public_url, pull_zone_url)
    if not key:
        return False
    if not storage_zone or not storage_password:
        raise RuntimeError(
            "Bunny Storage credentials are not configured (set BUNNY_STORAGE_PASSWORD)"
        )
    client = _make_s3_client(
        storage_zone=storage_zone,
        storage_password=storage_password,
        storage_region=storage_region,
    )
    try:
        client.delete_object(Bucket=storage_zone, Key=key)
    except Exception as exc:  # botocore ClientError / connection errors
        status = getattr(exc, "response", {}).get("ResponseMetadata", {}).get("HTTPStatusCode")
        code = getattr(exc, "response", {}).get("Error", {}).get("Code")
        if status == 404 or code in ("NoSuchKey", "NotFound"):
            return True
        raise RuntimeError(f"Could not delete Bunny object: {exc}") from exc
    return True


def create_signed_upload(
    *,
    model_id: str,
    filename: str,
    content_type: str,
    storage_zone: str,
    storage_password: str | None,
    storage_region: str,
    pull_zone_url: str,
) -> SignedUpload:
    if not storage_zone or not storage_password:
        raise RuntimeError(
            "Bunny Storage S3 signing is not configured (set BUNNY_STORAGE_ZONE and BUNNY_STORAGE_PASSWORD)"
        )

    safe_name = sanitize_filename(filename)
    key = f"models/{model_id}/{uuid.uuid4().hex}-{safe_name}"
    client = _make_s3_client(
        storage_zone=storage_zone,
        storage_password=storage_password,
        storage_region=storage_region,
    )
    upload_url = client.generate_presigned_url(
        "put_object",
        Params={"Bucket": storage_zone, "Key": key, "ContentType": content_type},
        ExpiresIn=300,
    )
    return SignedUpload(
        upload_url=upload_url,
        method="PUT",
        headers={"Content-Type": content_type},
        public_url=f"{pull_zone_url.rstrip('/')}/{key}",
        expires_in=300,
    )
