"""Account deletion / data-rights processing.

Anonymizes the account row (tombstone) after purging media objects, verification
documents and user content, while retaining minimal audit / record-keeping
metadata. Also deletes the Firebase Auth user so the sign-in identity is removed.
"""
from __future__ import annotations

import uuid

from flask import current_app
from sqlalchemy import select, update

from app.extensions import db
from app.models.admin_audit_log import AdminAuditLog
from app.models.comment import Comment
from app.models.media import Media
from app.models.model import Model, generate_referral_code
from app.models.verification_request import VerificationRequest
from app.media.service import delete_stored_object
from app.verification.retention import purge_request_documents


def delete_firebase_user(uid: str) -> bool:
    """Delete the Firebase Auth user. Returns False if already absent."""
    from app.auth.firebase import _init_firebase

    _init_firebase()
    from firebase_admin import auth as firebase_auth

    try:
        firebase_auth.delete_user(uid)
        return True
    except Exception as exc:
        if getattr(exc, "code", "") == "auth/user-not-found":
            return False
        raise


def anonymize_account(
    model: Model,
    *,
    admin_id=None,
    request_reference: str | None = None,
    delete_firebase: bool = True,
) -> dict:
    """Process an account deletion request for a non-admin model.

    - Deletes public/processed media objects and media rows
    - Purges private verification documents (keeps request audit metadata)
    - Deletes ads, their comments and premium grants
    - Anonymizes author replies and detaches referrals
    - Deletes the Firebase Auth user (optional for tests/imports)
    - Anonymizes the model row (account_status='deleted', placeholder identity)
    - Writes an admin audit entry when admin_id is provided
    """
    if model.is_admin or model.role == "admin":
        raise ValueError("Demote admin accounts before deleting them")

    original_uid = model.firebase_uid
    firebase_deleted = False
    if delete_firebase:
        firebase_deleted = delete_firebase_user(original_uid)

    storage_zone = current_app.config.get("BUNNY_STORAGE_ZONE") or ""
    storage_password = current_app.config.get("BUNNY_STORAGE_PASSWORD")
    storage_region = current_app.config.get("BUNNY_STORAGE_REGION", "de")
    pull_zone = current_app.config.get("BUNNY_PULL_ZONE_URL")

    media_items = list(model.media)
    for item in media_items:
        urls = {url for url in (item.url, item.thumbnail_url) if url}
        for url in urls:
            delete_stored_object(
                url,
                storage_zone=storage_zone,
                storage_password=storage_password,
                storage_region=storage_region,
                pull_zone_url=pull_zone,
            )

    verification_requests = list(
        db.session.scalars(
            select(VerificationRequest).where(VerificationRequest.model_id == model.id)
        ).all()
    )
    docs_purged = 0
    for request in verification_requests:
        docs_purged += purge_request_documents(request)

    ads = list(model.ads)
    for ad in ads:
        db.session.delete(ad)
    for item in media_items:
        db.session.delete(item)
    db.session.flush()

    db.session.execute(
        update(Model).where(Model.referred_by_model_id == model.id).values(referred_by_model_id=None)
    )
    db.session.execute(
        update(Comment)
        .where(Comment.model_id == model.id)
        .values(model_id=None, author_name="Deleted user")
    )

    model.email = f"deleted-{model.id}@deleted.invalid"
    model.display_name = "Deleted account"
    model.phone_number = None
    model.phone_verified_at = None
    model.physical = {}
    model.acquisition = {}
    model.referral_code = generate_referral_code()
    model.referred_by_model_id = None
    model.account_status = "deleted"
    model.suspended_at = None
    model.suspended_by_admin_id = None
    model.suspension_reason = None
    # Keep firebase_uid so a still-valid old token resolves to this tombstone and is blocked by account_status.
    # Keep verification_status / verified_at / age_verified_at as record-keeping metadata.

    result = {
        "model_id": str(model.id),
        "ads_deleted": len(ads),
        "media_deleted": len(media_items),
        "verification_documents_purged": docs_purged,
        "firebase_user_deleted": firebase_deleted,
        "status": "deleted",
    }
    if admin_id is not None:
        db.session.add(
            AdminAuditLog(
                admin_id=admin_id,
                action="model.deleted",
                entity_type="model",
                entity_id=str(model.id),
                details={
                    "request_reference": request_reference,
                    "ads_deleted": len(ads),
                    "media_deleted": len(media_items),
                    "verification_documents_purged": docs_purged,
                    "firebase_user_deleted": firebase_deleted,
                },
            )
        )
    db.session.commit()
    return result
