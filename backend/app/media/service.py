"""Bunny signed upload URL generation.

MVP scaffold: implement real Bunny Storage/Stream signed uploads here.
The API must never proxy media bytes.
"""
from __future__ import annotations

from dataclasses import dataclass


@dataclass
class SignedUpload:
    upload_url: str
    method: str
    headers: dict[str, str]
    public_url: str
    expires_in: int


def create_signed_upload(*, ad_id: str, filename: str, content_type: str, storage_zone: str, pull_zone_url: str) -> SignedUpload:
    key = f"ads/{ad_id}/{filename}"
    return SignedUpload(
        upload_url=f"https://storage.bunnycdn.com/{storage_zone}/{key}",
        method="PUT",
        headers={"Content-Type": content_type, "AccessKey": "<sign-on-server>"},
        public_url=f"{pull_zone_url.rstrip('/')}/{key}",
        expires_in=300,
    )
