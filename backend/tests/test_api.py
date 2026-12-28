from datetime import datetime, timedelta, timezone

from app.extensions import db
from app.models.ad import Ad
from app.models.comment import Comment
from app.models.model import Model
from app.models.premium_grant import PremiumGrant
from tests.conftest import auth_headers, complete_profile


def _create_ad(client, headers, **overrides) -> dict:
    payload = {"title": "Elite companion", "description": "Good company", "status": "draft"}
    payload.update(overrides)
    resp = client.post("/api/ads/", json=payload, headers=headers)
    assert resp.status_code == 201, resp.get_json()
    return resp.get_json()


def _promote_admin(uid: str) -> None:
    model = db.session.scalar(db.select(Model).where(Model.firebase_uid == uid))
    assert model is not None
    model.is_admin = True
    model.role = "admin"
    db.session.commit()


def test_guest_comment_is_pending_until_admin_approves(client, app):
    owner = auth_headers("owner-1", "owner1@example.com", "Owner One")
    ad = _create_ad(client, owner)

    resp = client.post(
        f"/api/comments/ads/{ad['id']}",
        json={"author_name": "Guest", "body": "<b>Hello there</b>"},
    )
    assert resp.status_code == 201
    assert resp.get_json()["status"] == "pending"
    assert resp.get_json()["body"] == "Hello there"

    # Public only sees approved comments
    assert client.get(f"/api/comments/ads/{ad['id']}").get_json() == []

    admin = auth_headers("admin-1", "admin@example.com", "Admin")
    client.get("/api/auth/me", headers=admin)
    with app.app_context():
        _promote_admin("admin-1")

    pending = client.get("/api/admin/comments", headers=admin).get_json()
    assert len(pending) == 1
    comment_id = pending[0]["id"]

    approved = client.patch(
        f"/api/admin/comments/{comment_id}",
        json={"status": "approved"},
        headers=admin,
    )
    assert approved.status_code == 200
    assert approved.get_json()["status"] == "approved"

    public = client.get(f"/api/comments/ads/{ad['id']}").get_json()
    assert len(public) == 1
    assert public[0]["body"] == "Hello there"


def test_non_admin_cannot_moderate_comments(client):
    owner = auth_headers("owner-2")
    ad = _create_ad(client, owner)
    comment = client.post(
        f"/api/comments/ads/{ad['id']}",
        json={"author_name": "Guest", "body": "Hi"},
    ).get_json()

    resp = client.patch(
        f"/api/admin/comments/{comment['id']}",
        json={"status": "approved"},
        headers=owner,
    )
    assert resp.status_code == 403


def test_admin_premium_grant_is_audited_and_extends_active_premium(client, app):
    owner = auth_headers("owner-3")
    ad = _create_ad(client, owner)

    # Owner cannot grant premium
    denied = client.post(
        f"/api/admin/ads/{ad['id']}/premium-grants",
        json={"tier": "gold", "duration_days": 15},
        headers=owner,
    )
    assert denied.status_code == 403

    admin = auth_headers("admin-3", "admin3@example.com", "Admin Three")
    client.get("/api/auth/me", headers=admin)
    with app.app_context():
        _promote_admin("admin-3")

    before = datetime.now(timezone.utc)
    resp = client.post(
        f"/api/admin/ads/{ad['id']}/premium-grants",
        json={"tier": "gold", "duration_days": 15, "proof_reference": "WU-123", "notes": "verified"},
        headers=admin,
    )
    assert resp.status_code == 201, resp.get_json()
    grant = resp.get_json()
    assert grant["tier"] == "gold"
    assert grant["duration_days"] == 15

    ad_after = client.get(f"/api/ads/{ad['id']}").get_json()
    assert ad_after["tier"] == "gold"
    assert ad_after["premium_expires_at"] is not None
    first_expiry = datetime.fromisoformat(ad_after["premium_expires_at"])
    assert first_expiry >= before + timedelta(days=15) - timedelta(seconds=5)

    # Second grant on active premium extends from current expiry
    resp2 = client.post(
        f"/api/admin/ads/{ad['id']}/premium-grants",
        json={"tier": "platinum", "duration_days": 30},
        headers=admin,
    )
    assert resp2.status_code == 201
    ad_after2 = client.get(f"/api/ads/{ad['id']}").get_json()
    assert ad_after2["tier"] == "platinum"
    second_expiry = datetime.fromisoformat(ad_after2["premium_expires_at"])
    assert second_expiry >= first_expiry + timedelta(days=30) - timedelta(seconds=5)

    with app.app_context():
        grants = db.session.scalars(db.select(PremiumGrant).order_by(PremiumGrant.created_at.asc())).all()
        assert len(grants) == 2
        assert grants[0].proof_reference == "WU-123"


def test_owner_cannot_update_someone_elses_ad(client):
    owner = auth_headers("owner-4")
    other = auth_headers("owner-5")
    ad = _create_ad(client, owner)

    resp = client.patch(f"/api/ads/{ad['id']}", json={"title": "Hijacked"}, headers=other)
    assert resp.status_code == 403

    own = client.patch(f"/api/ads/{ad['id']}", json={"title": "Updated title"}, headers=owner)
    assert own.status_code == 200
    assert own.get_json()["title"] == "Updated title"


def test_my_ads_only_returns_current_models_ads(client):
    owner = auth_headers("owner-6")
    other = auth_headers("owner-7")
    _create_ad(client, owner, title="Mine one")
    _create_ad(client, owner, title="Mine two")
    _create_ad(client, other, title="Not mine")

    mine = client.get("/api/ads/mine", headers=owner).get_json()
    assert sorted(a["title"] for a in mine) == ["Mine one", "Mine two"]


def test_expired_premium_is_demoted_to_free(client, app):
    from app.ads.service import demote_expired_premium_ads

    owner = auth_headers("owner-8")
    ad = _create_ad(client, owner)
    with app.app_context():
        row = db.session.get(Ad, ad["id"])
        row.tier = "platinum"
        row.premium_expires_at = datetime.now(timezone.utc) - timedelta(minutes=1)
        db.session.commit()

        count = demote_expired_premium_ads()
        assert count == 1

        row = db.session.get(Ad, ad["id"])
        assert row.tier == "free"
        assert row.premium_expires_at is None


def test_media_is_model_scoped_and_limits_enforced(client, app):
    owner = auth_headers("owner-9")
    ad = _create_ad(client, owner)
    second_ad = _create_ad(client, owner, title="Second ad same model")

    # 12 photos allowed on the model gallery, 13th rejected
    created_ids = []
    for i in range(12):
        resp = client.post(
            "/api/media/",
            json={"type": "photo", "url": f"https://cdn.example.com/p{i}.jpg", "position": i},
            headers=owner,
        )
        assert resp.status_code == 201, resp.get_json()
        created_ids.append(resp.get_json()["id"])
    over = client.post(
        "/api/media/",
        json={"type": "photo", "url": "https://cdn.example.com/p12.jpg"},
        headers=owner,
    )
    assert over.status_code == 400

    # 2 videos allowed, 3rd rejected
    for i in range(2):
        resp = client.post(
            "/api/media/",
            json={"type": "video", "url": f"https://cdn.example.com/v{i}.mp4"},
            headers=owner,
        )
        assert resp.status_code == 201, resp.get_json()
    over_video = client.post(
        "/api/media/",
        json={"type": "video", "url": "https://cdn.example.com/v2.mp4"},
        headers=owner,
    )
    assert over_video.status_code == 400

    # New media is pending moderation (not public) but visible in the owner's gallery
    assert client.get(f"/api/media/?ad_id={ad['id']}").get_json() == []
    mine = client.get("/api/media/mine", headers=owner).get_json()
    assert len(mine) == 14
    assert all(m["model_id"] == ad["model_id"] for m in mine)
    assert all(m["status"] == "pending" for m in mine)

    # Sign endpoint rejects oversized image and >30s video
    big = client.post(
        "/api/media/sign",
        json={
            "type": "photo",
            "filename": "big.jpg",
            "content_type": "image/jpeg",
            "size_bytes": 11 * 1024 * 1024,
        },
        headers=owner,
    )
    assert big.status_code in (400, 403)

    long_video = client.post(
        "/api/media/sign",
        json={
            "type": "video",
            "filename": "long.mp4",
            "content_type": "video/mp4",
            "size_bytes": 1000,
            "duration_seconds": 31,
        },
        headers=owner,
    )
    assert long_video.status_code in (400, 403)

    # Another model cannot delete this model's media
    other = auth_headers("owner-10")
    forbidden = client.delete(f"/api/media/{created_ids[0]}", headers=other)
    assert forbidden.status_code == 403

    # Owner can delete own media
    deleted = client.delete(f"/api/media/{created_ids[0]}", headers=owner)
    assert deleted.status_code == 204


def test_ranked_ad_includes_cover_image_from_model_media(client, app):
    owner = auth_headers("cover-owner")
    client.get("/api/auth/me", headers=owner)
    complete_profile(client, owner)
    with app.app_context():
        model = db.session.scalar(db.select(Model).where(Model.firebase_uid == "cover-owner"))
        model.verification_status = "verified"
        db.session.commit()
    countries = client.get("/api/locations/").get_json()
    mx = next(c for c in countries if c["code"] == "MX")
    city = next(c for c in mx["cities"] if c["slug"] == "mexico-city")
    ad = client.post(
        "/api/ads/",
        json={"title": "With cover", "status": "published", "country_code": "MX", "city_id": city["id"]},
        headers=owner,
    ).get_json()
    media_resp = client.post(
        "/api/media/",
        json={"type": "photo", "url": "https://cdn.example.com/cover.jpg", "position": 0},
        headers=owner,
    )
    assert media_resp.status_code == 201
    from app.models.media import Media
    media_row = db.session.get(Media, media_resp.get_json()["id"])
    media_row.status = "approved"
    db.session.commit()
    ranked = client.get("/api/ads/?country=MX&city=mexico-city").get_json()
    item = next(i for i in ranked["items"] if i["id"] == ad["id"])
    assert item["cover_image_url"] == "https://cdn.example.com/cover.jpg"


def test_admin_lists_ads_and_grants(client, app):
    owner = auth_headers("owner-11")
    ad = _create_ad(client, owner)
    admin = auth_headers("admin-11")
    client.get("/api/auth/me", headers=admin)
    with app.app_context():
        _promote_admin("admin-11")

    ads = client.get("/api/admin/ads", headers=admin).get_json()["items"]
    assert any(a["id"] == ad["id"] for a in ads)

    client.post(
        f"/api/admin/ads/{ad['id']}/premium-grants",
        json={"tier": "silver", "duration_days": 7},
        headers=admin,
    )
    grants = client.get("/api/admin/premium-grants", headers=admin).get_json()
    assert len(grants) == 1

    models = client.get("/api/admin/models", headers=admin).get_json()
    assert any(m["email"] == "owner-11@example.com" for m in models)


def test_owner_reply_is_approved_immediately(client):
    owner = auth_headers("owner-12")
    other = auth_headers("owner-13")
    ad = _create_ad(client, owner)

    denied = client.post(
        f"/api/comments/ads/{ad['id']}/reply",
        json={"body": "Not my ad"},
        headers=other,
    )
    assert denied.status_code == 403

    reply = client.post(
        f"/api/comments/ads/{ad['id']}/reply",
        json={"body": "Thanks for visiting"},
        headers=owner,
    )
    assert reply.status_code == 201
    assert reply.get_json()["status"] == "approved"

    public = client.get(f"/api/comments/ads/{ad['id']}").get_json()
    assert len(public) == 1
    assert public[0]["body"] == "Thanks for visiting"


def test_ad_description_max_length(client):
    owner = auth_headers("desc-owner")
    client.get("/api/auth/me", headers=owner)

    ok = client.post("/api/ads/", json={"title": "Long but ok", "description": "a" * 5000}, headers=owner)
    assert ok.status_code == 201, ok.get_json()

    too_long = client.post(
        "/api/ads/",
        json={"title": "Too long", "description": "a" * 5001},
        headers=owner,
    )
    assert too_long.status_code in (400, 422)

    ad_id = ok.get_json()["id"]
    bad_update = client.patch(f"/api/ads/{ad_id}", json={"description": "b" * 5001}, headers=owner)
    assert bad_update.status_code in (400, 422)
