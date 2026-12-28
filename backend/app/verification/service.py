"""Private storage helpers for verification documents.

Verification files (ID document + selfie with code) must never be placed in a
public pull zone. They are uploaded to a dedicated private Bunny Storage zone
with S3 compatibility enabled, using presigned PUT/GET URLs.
"""
from __future__ import annotations

import re
import unicodedata
import uuid
from dataclasses import dataclass


@dataclass
class PrivateUpload:
    upload_url: str
    method: str
    headers: dict[str, str]
    storage_key: str
    expires_in: int


def sanitize_filename(filename: str, max_length: int = 120) -> str:
    base = (filename or "file").replace("\\", "/").split("/")[-1]
    normalized = unicodedata.normalize("NFKD", base).encode("ascii", "ignore").decode("ascii")
    cleaned = re.sub(r"[^A-Za-z0-9._-]+", "_", normalized).strip("._")
    if not cleaned:
        cleaned = "file"
    return cleaned[:max_length]


def _make_private_client(*, storage_zone: str, storage_password: str, storage_region: str):
    import boto3
    from botocore.config import Config as BotoConfig

    region = (storage_region or "de").strip().lower()
    return boto3.client(
        "s3",
        endpoint_url=f"https://{region}-s3.storage.bunnycdn.com",
        region_name=region,
        aws_access_key_id=storage_zone,
        aws_secret_access_key=storage_password,
        config=BotoConfig(signature_version="s3v4", s3={"addressing_style": "path"}),
    )


def _require_private_config(storage_zone: str | None, storage_password: str | None) -> tuple[str, str]:
    if not storage_zone or not storage_password:
        raise RuntimeError(
            "Private verification storage is not configured "
            "(set BUNNY_PRIVATE_STORAGE_ZONE and BUNNY_PRIVATE_STORAGE_PASSWORD)"
        )
    return storage_zone, storage_password


def create_private_upload(
    *,
    model_id: str,
    filename: str,
    content_type: str,
    storage_zone: str | None,
    storage_password: str | None,
    storage_region: str,
    expires_in: int = 300,
) -> PrivateUpload:
    zone, password = _require_private_config(storage_zone, storage_password)
    safe_name = sanitize_filename(filename)
    storage_key = f"verification/{model_id}/{uuid.uuid4().hex}-{safe_name}"
    client = _make_private_client(
        storage_zone=zone,
        storage_password=password,
        storage_region=storage_region,
    )
    upload_url = client.generate_presigned_url(
        "put_object",
        Params={"Bucket": zone, "Key": storage_key, "ContentType": content_type},
        ExpiresIn=expires_in,
    )
    return PrivateUpload(
        upload_url=upload_url,
        method="PUT",
        headers={"Content-Type": content_type},
        storage_key=storage_key,
        expires_in=expires_in,
    )


def delete_private_object(
    *,
    storage_key: str,
    storage_zone: str | None,
    storage_password: str | None,
    storage_region: str,
) -> None:
    zone, password = _require_private_config(storage_zone, storage_password)
    client = _make_private_client(
        storage_zone=zone,
        storage_password=password,
        storage_region=storage_region,
    )
    try:
        client.delete_object(Bucket=zone, Key=storage_key)
    except Exception as exc:
        status = getattr(exc, "response", {}).get("ResponseMetadata", {}).get("HTTPStatusCode")
        code = getattr(exc, "response", {}).get("Error", {}).get("Code")
        if status == 404 or code in ("NoSuchKey", "NotFound"):
            return
        raise RuntimeError(f"Could not delete private verification object: {exc}") from exc


def create_private_download_url(
    *,
    storage_key: str,
    storage_zone: str | None,
    storage_password: str | None,
    storage_region: str,
    expires_in: int = 300,
) -> str:
    zone, password = _require_private_config(storage_zone, storage_password)
    client = _make_private_client(
        storage_zone=zone,
        storage_password=password,
        storage_region=storage_region,
    )
    return client.generate_presigned_url(
        "get_object",
        Params={"Bucket": zone, "Key": storage_key},
        ExpiresIn=expires_in,
    )
