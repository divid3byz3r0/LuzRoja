from datetime import datetime, timedelta, timezone

from app.ads.service import FREE_AD_TTL_DAYS, demote_expired_premium_ads, expire_free_ads
from app.extensions import db
from app.models.ad import Ad
from app.models.model import Model
from tests.conftest import auth_headers, complete_profile


def _city_id(client):
    countries = client.get("/api/locations/").get_json()
    mx = next(c for c in countries if c["code"] == "MX")
    return next(c for c in mx["cities"] if c["slug"] == "mexico-city")["id"]


def _published_verified_ad(client, uid: str) -> tuple[dict, dict]:
    headers = auth_headers(uid)
    client.get("/api/auth/me", headers=headers)
    complete_profile(client, headers)
    model = db.session.scalar(db.select(Model).where(Model.firebase_uid == uid))
    model.verification_status = "verified"
    db.session.commit()
    resp = client.post(
        "/api/ads/",
        json={
            "title": "Expiring ad",
            "status": "published",
            "country_code": "MX",
            "city_id": _city_id(client),
        },
        headers=headers,
    )
    assert resp.status_code == 201, resp.get_json()
    return headers, resp.get_json()


def _parse(value: str) -> datetime:
    return datetime.fromisoformat(value)


def test_free_ad_expiry_is_set_and_expired_by_job(client, app):
    headers, ad = _published_verified_ad(client, "exp-owner-1")
    expires_at = _parse(ad["expires_at"])
    assert abs((expires_at - (datetime.now(timezone.utc) + timedelta(days=FREE_AD_TTL_DAYS))).total_seconds()) < 30

    # Owner edits while published should keep the original expiry.
    edited = client.patch(f"/api/ads/{ad['id']}", json={"title": "Expiring ad edited"}, headers=headers)
    assert edited.status_code == 200
    assert abs((_parse(edited.get_json()["expires_at"]) - expires_at).total_seconds()) < 1

    # Expire the ad via the scheduler job function
    with app.app_context():
        row = db.session.get(Ad, ad["id"])
        row.expires_at = datetime.now(timezone.utc) - timedelta(minutes=1)
        db.session.commit()
        count = expire_free_ads()
        assert count == 1

    expired = client.get(f"/api/ads/{ad['id']}").get_json()
    assert expired["status"] == "expired"
    assert client.get("/api/ads/").get_json()["total"] == 0

    # Owner can republish; expiry resets to 3 days from now
    republished = client.patch(f"/api/ads/{ad['id']}", json={"status": "published"}, headers=headers)
    assert republished.status_code == 200, republished.get_json()
    data = republished.get_json()
    assert data["status"] == "published"
    new_expiry = _parse(data["expires_at"])
    assert abs((new_expiry - (datetime.now(timezone.utc) + timedelta(days=FREE_AD_TTL_DAYS))).total_seconds()) < 30


def test_premium_grant_clears_free_expiry_and_demotion_grants_new_free_window(client, app):
    headers, ad = _published_verified_ad(client, "exp-owner-2")

    admin = auth_headers("exp-admin")
    client.get("/api/auth/me", headers=admin)
    model = db.session.scalar(db.select(Model).where(Model.firebase_uid == "exp-admin"))
    model.is_admin = True
    model.role = "admin"
    db.session.commit()

    granted = client.post(
        f"/api/admin/ads/{ad['id']}/premium-grants",
        json={"tier": "gold", "duration_days": 7},
        headers=admin,
    )
    assert granted.status_code == 201
    premium_ad = client.get(f"/api/ads/{ad['id']}").get_json()
    assert premium_ad["tier"] == "gold"
    assert premium_ad["expires_at"] is None

    with app.app_context():
        row = db.session.get(Ad, ad["id"])
        row.premium_expires_at = datetime.now(timezone.utc) - timedelta(minutes=1)
        db.session.commit()
        assert demote_expired_premium_ads() == 1

    demoted = client.get(f"/api/ads/{ad['id']}").get_json()
    assert demoted["tier"] == "free"
    assert demoted["status"] == "published"
    assert abs((_parse(demoted["expires_at"]) - (datetime.now(timezone.utc) + timedelta(days=FREE_AD_TTL_DAYS))).total_seconds()) < 30
