"""Background media processing worker.

Claims queued photo rows from Postgres (FOR UPDATE SKIP LOCKED), downloads the
raw upload from Bunny Storage, runs the canonical server-side processor
(WebP re-encode, EXIF strip, perceptual hash, prominent watermark), uploads the
processed object, updates the DB row and removes the raw original.
"""
from __future__ import annotations

import logging
import time

from flask import current_app
from sqlalchemy import select, update

from app import create_app
from app.config import Config
from app.extensions import db
from app.media.processor import process_photo_bytes
from app.media.service import delete_stored_object, download_stored_object, upload_processed_object
from app.models.media import Media

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s %(message)s")
logger = logging.getLogger("media-worker")


def reset_stale_processing() -> int:
    result = db.session.execute(
        update(Media).where(Media.processing_status == "processing").values(processing_status="queued")
    )
    db.session.commit()
    return int(result.rowcount or 0)


def claim_next_media_id() -> str | None:
    media_id = db.session.execute(
        select(Media.id)
        .where(Media.processing_status == "queued")
        .order_by(Media.created_at.asc(), Media.id.asc())
        .with_for_update(skip_locked=True)
        .limit(1)
    ).scalar_one_or_none()
    if media_id is None:
        db.session.rollback()
        return None
    media = db.session.get(Media, media_id)
    if media is None:
        db.session.rollback()
        return None
    media.processing_status = "processing"
    media.processing_error = None
    db.session.commit()
    return str(media_id)


def process_media_record(media_id) -> bool:
    media = db.session.get(Media, media_id)
    if media is None:
        return False
    if media.type != "photo":
        media.processing_status = "processed"
        media.processing_error = None
        db.session.commit()
        return True

    old_url = media.url
    storage_zone = current_app.config.get("BUNNY_STORAGE_ZONE") or ""
    storage_password = current_app.config.get("BUNNY_STORAGE_PASSWORD")
    storage_region = current_app.config.get("BUNNY_STORAGE_REGION", "de")
    pull_zone = current_app.config.get("BUNNY_PULL_ZONE_URL") or ""
    try:
        raw = download_stored_object(
            old_url,
            storage_zone=storage_zone,
            storage_password=storage_password,
            storage_region=storage_region,
            pull_zone_url=pull_zone,
        )
        processed = process_photo_bytes(raw)
        _key, new_url = upload_processed_object(
            processed.data,
            model_id=str(media.model_id),
            storage_zone=storage_zone,
            storage_password=storage_password,
            storage_region=storage_region,
            pull_zone_url=pull_zone,
        )
        media.url = new_url
        media.thumbnail_url = None
        media.perceptual_hash = processed.perceptual_hash
        media.processing_status = "processed"
        media.processing_error = None
        db.session.commit()
    except Exception as exc:
        db.session.rollback()
        failed = db.session.get(Media, media_id)
        if failed is not None:
            failed.processing_status = "failed"
            failed.processing_error = str(exc)[:500]
            db.session.commit()
        logger.exception("Media processing failed for %s", media_id)
        return False

    try:
        delete_stored_object(
            old_url,
            storage_zone=storage_zone,
            storage_password=storage_password,
            storage_region=storage_region,
            pull_zone_url=pull_zone,
        )
    except Exception:
        logger.warning("Processed media %s but could not delete raw original", media_id, exc_info=True)
    return True


def run_once() -> bool:
    """Process one queued item; returns True when work was handled."""
    media_id = claim_next_media_id()
    if not media_id:
        return False
    process_media_record(media_id)
    return True


def main() -> None:
    app = create_app()
    poll_seconds = max(0.5, float(getattr(Config, "MEDIA_WORKER_POLL_SECONDS", 2)))
    with app.app_context():
        reset_count = reset_stale_processing()
        if reset_count:
            logger.info("Reset %s stale processing media rows to queued", reset_count)
        logger.info("Media worker started (poll every %.1fs)", poll_seconds)
        while True:
            try:
                handled = run_once()
                db.session.remove()
                if not handled:
                    time.sleep(poll_seconds)
            except Exception:
                logger.exception("Media worker loop error")
                db.session.rollback()
                db.session.remove()
                time.sleep(poll_seconds)


if __name__ == "__main__":
    main()
