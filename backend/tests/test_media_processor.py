from io import BytesIO

import pytest
from PIL import Image

from app.extensions import db
from app.media.processor import process_photo_bytes
from app.media.worker import claim_next_media_id, process_media_record
from app.models.ad import Ad
from app.models.media import Media
from app.models.model import Model
from tests.conftest import auth_headers, complete_profile


def _jpeg_bytes(width=640, height=480, color=(120, 80, 200)) -> bytes:
    buf = BytesIO()
    Image.new("RGB", (width, height), color).save(buf, format="JPEG", quality=90)
    return buf.getvalue()


def test_process_photo_reencodes_strips_metadata_downscales_and_watermarks():
    raw = _jpeg_bytes(3000, 2000)
    processed = process_photo_bytes(raw)
    assert len(processed.perceptual_hash) == 16
    assert processed.width <= 2048 and processed.height <= 2048
    assert processed.width == 2048  # 3000x2000 scaled down

    with Image.open(BytesIO(processed.data)) as out:
        assert out.format == "WEBP"
        assert len(out.getexif()) == 0
        colors = out.convert("RGB").getcolors(maxcolors=100000)
        assert colors is not None and len(colors) > 10  # solid original became watermarked

    with pytest.raises(ValueError):
        process_photo_bytes(b"not-an-image")


def test_process_media_record_uploads_processed_object_and_deletes_raw(client, app, monkeypatch):
    headers = auth_headers("worker-owner-1")
    client.get("/api/auth/me", headers=headers)
    complete_profile(client, headers)
    model = db.session.scalar(db.select(Model).where(Model.firebase_uid == "worker-owner-1"))
    media = Media(
        model_id=model.id,
        type="photo",
        url="https://old-cdn.example.com/raw.jpg",
        status="pending",
        processing_status="queued",
    )
    db.session.add(media)
    db.session.commit()
    media_id = media.id

    raw = _jpeg_bytes()
    deleted = []
    monkeypatch.setattr("app.media.worker.download_stored_object", lambda *args, **kwargs: raw)
    monkeypatch.setattr(
        "app.media.worker.upload_processed_object",
        lambda data, **kwargs: ("models/m/new-processed.webp", "https://new-cdn.example.com/new-processed.webp"),
    )
    monkeypatch.setattr(
        "app.media.worker.delete_stored_object",
        lambda url, **kwargs: deleted.append(url) or True,
    )

    assert process_media_record(media_id) is True
    db.session.refresh(media)
    assert media.processing_status == "processed"
    assert media.processing_error is None
    assert media.url == "https://new-cdn.example.com/new-processed.webp"
    assert len(media.perceptual_hash) == 16
    assert deleted == ["https://old-cdn.example.com/raw.jpg"]


def test_process_media_record_marks_failed_on_processor_error(client, app, monkeypatch):
    headers = auth_headers("worker-owner-2")
    client.get("/api/auth/me", headers=headers)
    complete_profile(client, headers)
    model = db.session.scalar(db.select(Model).where(Model.firebase_uid == "worker-owner-2"))
    media = Media(
        model_id=model.id,
        type="photo",
        url="https://old-cdn.example.com/raw.jpg",
        status="pending",
        processing_status="queued",
    )
    db.session.add(media)
    db.session.commit()
    media_id = media.id

    monkeypatch.setattr("app.media.worker.download_stored_object", lambda *args, **kwargs: b"corrupt")
    assert process_media_record(media_id) is False
    db.session.refresh(media)
    assert media.processing_status == "failed"
    assert media.processing_error


def test_media_upload_queues_only_bunny_photos_and_claims_in_worker(client, app):
    app.config["BUNNY_STORAGE_ZONE"] = "test-public"
    app.config["BUNNY_STORAGE_PASSWORD"] = "test-secret"
    app.config["BUNNY_PULL_ZONE_URL"] = "https://test-pull.b-cdn.net"

    headers = auth_headers("worker-owner-3")
    client.get("/api/auth/me", headers=headers)
    complete_profile(client, headers)
    model = db.session.scalar(db.select(Model).where(Model.firebase_uid == "worker-owner-3"))

    bunny = client.post(
        "/api/media/",
        json={"type": "photo", "url": "https://test-pull.b-cdn.net/models/m/raw.webp"},
        headers=headers,
    )
    assert bunny.status_code == 201, bunny.get_json()
    assert bunny.get_json()["processing_status"] == "queued"

    external = client.post(
        "/api/media/",
        json={"type": "photo", "url": "https://cdn.example.com/external.jpg"},
        headers=headers,
    )
    assert external.status_code == 201
    assert external.get_json()["processing_status"] == "processed"

    # Worker claims only the queued photo.
    claimed = claim_next_media_id()
    assert claimed == bunny.get_json()["id"]
    db.session.refresh(db.session.get(Media, claimed))
    assert db.session.get(Media, claimed).processing_status == "processing"
    assert claim_next_media_id() is None

    # Public gallery only exposes approved + processed media.
    ad = Ad(
        model_id=model.id,
        title="Worker cover test",
        description="",
        services={},
        status="published",
        tier="free",
    )
    db.session.add(ad)
    db.session.commit()
    bunny_row = db.session.get(Media, claimed)
    bunny_row.status = "approved"
    bunny_row.processing_status = "processed"
    external_row = db.session.get(Media, external.get_json()["id"])
    external_row.status = "approved"
    external_row.processing_status = "processing"
    db.session.commit()
    public = client.get(f"/api/media/?ad_id={ad.id}").get_json()
    assert [m["id"] for m in public] == [str(bunny_row.id)]
