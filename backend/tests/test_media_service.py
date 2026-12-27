from marshmallow import ValidationError

from app.media.schemas import MediaCreateSchema
from app.media.service import create_signed_upload, sanitize_filename


def test_sanitize_filename_removes_unsafe_characters():
    assert sanitize_filename("WhatsApp Video 2026-12-27 at 10.21.37 AM.mp4") == "WhatsApp_Video_2026-12-27_at_10.21.37_AM.mp4"
    assert sanitize_filename("vacación niño #1.MOV") == "vacacion_nino_1.MOV"
    assert sanitize_filename("../../../etc/passwd") == "passwd"
    assert sanitize_filename("   ") == "file"


def test_signed_upload_public_url_is_valid_for_filenames_with_spaces():
    signed = create_signed_upload(
        model_id="11111111-1111-1111-1111-111111111111",
        filename="WhatsApp Video 2026-12-27 at 10.21.37 AM.mp4",
        content_type="video/mp4",
        storage_zone="luzroja-media",
        storage_password="dummy-secret",
        storage_region="ny",
        pull_zone_url="https://luzroja-media.b-cdn.net",
    )
    assert " " not in signed.public_url
    assert "What" not in signed.public_url or "WhatsApp_Video" in signed.public_url
    # Public URL passes the media metadata schema (which previously caused 422).
    payload = MediaCreateSchema().load({"type": "video", "url": signed.public_url})
    assert payload["url"] == signed.public_url
    assert signed.upload_url.startswith("https://ny-s3.storage.bunnycdn.com/luzroja-media/models/")
    assert signed.headers == {"Content-Type": "video/mp4"}


def test_media_create_rejects_invalid_urls_still():
    try:
        MediaCreateSchema().load({"type": "photo", "url": "not-a-url"})
    except ValidationError as exc:
        assert "url" in exc.messages
    else:
        raise AssertionError("Expected validation error")
