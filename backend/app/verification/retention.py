"""Retention cleanup for private verification documents."""
from __future__ import annotations

from datetime import datetime, timedelta, timezone

from flask import current_app

from app.extensions import db
from app.models.verification_request import VerificationRequest
from app.verification import service as verification_service

DOCUMENT_FIELDS = ("id_document_ref", "selfie_ref")


def purge_request_documents(request: VerificationRequest) -> int:
    """Delete any uploaded verification documents from private storage and clear refs."""
    deleted = 0
    zone = current_app.config.get("BUNNY_PRIVATE_STORAGE_ZONE")
    password = current_app.config.get("BUNNY_PRIVATE_STORAGE_PASSWORD")
    region = current_app.config.get("BUNNY_PRIVATE_STORAGE_REGION", "de")
    for field in DOCUMENT_FIELDS:
        key = getattr(request, field)
        if not key:
            continue
        verification_service.delete_private_object(
            storage_key=key,
            storage_zone=zone,
            storage_password=password,
            storage_region=region,
        )
        setattr(request, field, None)
        deleted += 1
    return deleted


def purge_expired_verification_documents(now: datetime | None = None) -> int:
    """Purge documents for rejected/approved requests older than configured retention.

    Returns the number of requests whose documents were purged.
    """
    now = now or datetime.now(timezone.utc)
    rejected_days = current_app.config.get("VERIFICATION_REJECTED_RETENTION_DAYS", 30)
    approved_days = current_app.config.get("VERIFICATION_APPROVED_RETENTION_DAYS", 0)

    candidates: list[VerificationRequest] = []
    if rejected_days and rejected_days > 0:
        cutoff = now - timedelta(days=rejected_days)
        candidates.extend(
            db.session.scalars(
                db.select(VerificationRequest).where(
                    VerificationRequest.status == "rejected",
                    VerificationRequest.reviewed_at.is_not(None),
                    VerificationRequest.reviewed_at <= cutoff,
                    (VerificationRequest.id_document_ref.is_not(None))
                    | (VerificationRequest.selfie_ref.is_not(None)),
                )
            ).all()
        )
    if approved_days and approved_days > 0:
        cutoff = now - timedelta(days=approved_days)
        candidates.extend(
            db.session.scalars(
                db.select(VerificationRequest).where(
                    VerificationRequest.status == "approved",
                    VerificationRequest.reviewed_at.is_not(None),
                    VerificationRequest.reviewed_at <= cutoff,
                    (VerificationRequest.id_document_ref.is_not(None))
                    | (VerificationRequest.selfie_ref.is_not(None)),
                )
            ).all()
        )

    purged = 0
    seen = set()
    for request in candidates:
        if request.id in seen:
            continue
        seen.add(request.id)
        deleted = purge_request_documents(request)
        if deleted:
            purged += 1
    if purged:
        db.session.commit()
    return purged
