from app.extensions import db
from app.models.ad import Ad
from app.models.media import Media
from app.models.model import Model
from tests.conftest import auth_headers, complete_profile


def _city_id(client):
    countries = client.get("/api/locations/").get_json()
    mx = next(c for c in countries if c["code"] == "MX")
    return next(c for c in mx["cities"] if c["slug"] == "mexico-city")["id"]


def test_admin_suspend_hides_content_blocks_auth_and_reactivates(client):
    owner = auth_headers("susp-owner", "susp-owner@example.com", "Susp Owner")
    client.get("/api/auth/me", headers=owner)
    complete_profile(client, owner)
    model = db.session.scalar(db.select(Model).where(Model.firebase_uid == "susp-owner"))
    model.verification_status = "verified"
    db.session.commit()
    ad = client.post(
        "/api/ads/",
        json={"title": "Visible ad", "status": "published", "country_code": "MX", "city_id": _city_id(client)},
        headers=owner,
    ).get_json()
    media = client.post(
        "/api/media/",
        json={"type": "photo", "url": "https://cdn.example.com/photo.jpg"},
        headers=owner,
    ).get_json()
    media_row = db.session.get(Media, media["id"])
    media_row.status = "approved"
    db.session.commit()

    assert client.get("/api/ads/").get_json()["total"] == 1
    assert len(client.get(f"/api/media/?ad_id={ad['id']}").get_json()) == 1

    admin = auth_headers("susp-admin")
    client.get("/api/auth/me", headers=admin)
    admin_model = db.session.scalar(db.select(Model).where(Model.firebase_uid == "susp-admin"))
    admin_model.is_admin = True
    admin_model.role = "admin"
    db.session.commit()

    suspend = client.post(
        f"/api/admin/models/{model.id}/suspend",
        json={"reason": "Spam and unauthorized content"},
        headers=admin,
    )
    assert suspend.status_code == 200, suspend.get_json()
    data = suspend.get_json()
    assert data["account_status"] == "suspended"
    assert data["suspension_reason"] == "Spam and unauthorized content"
    assert data["suspended_at"] is not None

    # Suspended model cannot use authenticated endpoints
    assert client.get("/api/auth/me", headers=owner).status_code == 403
    assert client.get("/api/ads/mine", headers=owner).status_code == 403

    # Public content is hidden
    assert client.get("/api/ads/").get_json()["total"] == 0
    assert client.get(f"/api/ads/{ad['id']}").status_code == 404
    assert client.get(f"/api/ads/{ad['id']}/contact").status_code == 404
    assert client.get(f"/api/media/?ad_id={ad['id']}").get_json() == []
    assert client.get(f"/api/comments/ads/{ad['id']}").get_json() == []

    audit = client.get("/api/admin/audit-log", headers=admin).get_json()
    assert any(a["action"] == "model.suspended" and a["entity_id"] == str(model.id) for a in audit)

    # Admin cannot suspend self
    self_suspend = client.post(
        f"/api/admin/models/{admin_model.id}/suspend",
        json={"reason": "Self test"},
        headers=admin,
    )
    assert self_suspend.status_code == 400

    # Reactivate restores access and public visibility
    reactivate = client.post(f"/api/admin/models/{model.id}/reactivate", headers=admin)
    assert reactivate.status_code == 200
    reactivated = reactivate.get_json()
    assert reactivated["account_status"] == "active"
    assert reactivated["suspended_at"] is None
    assert reactivated["suspension_reason"] is None
    assert client.get("/api/auth/me", headers=owner).status_code == 200
    assert client.get("/api/ads/").get_json()["total"] == 1
    assert len(client.get(f"/api/media/?ad_id={ad['id']}").get_json()) == 1
    audit2 = client.get("/api/admin/audit-log", headers=admin).get_json()
    assert any(a["action"] == "model.reactivated" for a in audit2)


def test_admin_reports_include_owner_info_for_moderation(client):
    owner = auth_headers("susp-owner-2", "susp-owner-2@example.com", "Owner Two")
    client.get("/api/auth/me", headers=owner)
    ad = client.post("/api/ads/", json={"title": "Reported owner ad", "status": "draft"}, headers=owner).get_json()
    report = client.post(
        "/api/reports/",
        json={"target_type": "ad", "target_id": ad["id"], "reason": "spam"},
    ).get_json()

    admin = auth_headers("susp-admin-2")
    client.get("/api/auth/me", headers=admin)
    admin_model = db.session.scalar(db.select(Model).where(Model.firebase_uid == "susp-admin-2"))
    admin_model.is_admin = True
    admin_model.role = "admin"
    db.session.commit()
    rows = client.get("/api/admin/reports?status=open", headers=admin).get_json()
    row = next(r for r in rows if r["id"] == report["id"])
    assert row["owner_model_id"] is not None
    assert row["owner_display_name"] == "Owner Two"
    assert row["owner_email"] == "susp-owner-2@example.com"
