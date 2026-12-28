from datetime import datetime, timezone

from app.extensions import db
from app.models.ad import Ad
from app.models.media import Media
from app.models.model import Model
from tests.conftest import auth_headers, complete_profile


def _city_id(client, country="MX", slug="mexico-city"):
    countries = client.get("/api/locations/").get_json()
    c = next(x for x in countries if x["code"] == country)
    return next(x for x in c["cities"] if x["slug"] == slug)["id"]


def _create_ad(client, uid="mr-owner", status="draft", **extra):
    headers = auth_headers(uid)
    client.get("/api/auth/me", headers=headers)
    complete_profile(client, headers)
    payload = {"title": "Test ad", "status": status}
    payload.update(extra)
    resp = client.post("/api/ads/", json=payload, headers=headers)
    assert resp.status_code == 201, resp.get_json()
    return headers, resp.get_json()


def _promote_admin(client, uid):
    headers = auth_headers(uid)
    client.get("/api/auth/me", headers=headers)
    model = db.session.scalar(db.select(Model).where(Model.firebase_uid == uid))
    model.is_admin = True
    model.role = "admin"
    db.session.commit()
    return headers


def test_guest_can_report_ad_and_comment_and_admin_resolves(client):
    headers, ad = _create_ad(client, "mr-owner-1", title="Reportable ad")
    comment = client.post(
        f"/api/comments/ads/{ad['id']}",
        json={"author_name": "Guest", "body": "A comment"},
    ).get_json()

    ad_report = client.post(
        "/api/reports/",
        json={"target_type": "ad", "target_id": ad["id"], "reason": "spam", "details": "Looks fake"},
    )
    assert ad_report.status_code == 201, ad_report.get_json()
    assert ad_report.get_json()["status"] == "open"

    comment_report = client.post(
        "/api/reports/",
        json={"target_type": "comment", "target_id": comment["id"], "reason": "harassment"},
    )
    assert comment_report.status_code == 201

    missing = client.post(
        "/api/reports/",
        json={"target_type": "ad", "target_id": "00000000-0000-0000-0000-000000000000", "reason": "spam"},
    )
    assert missing.status_code == 404

    admin = _promote_admin(client, "mr-admin-1")
    reports = client.get("/api/admin/reports?status=open", headers=admin).get_json()
    assert len(reports) == 2
    ad_row = next(r for r in reports if r["target_type"] == "ad")
    assert "Reportable ad" in ad_row["target_context"]

    resolved = client.patch(
        f"/api/admin/reports/{ad_row['id']}",
        json={"status": "resolved", "resolution_note": "Removed"},
        headers=admin,
    )
    assert resolved.status_code == 200
    assert resolved.get_json()["status"] == "resolved"

    dismissed = client.patch(
        f"/api/admin/reports/{comment_report.get_json()['id']}",
        json={"status": "dismissed"},
        headers=admin,
    )
    assert dismissed.status_code == 200

    audit = client.get("/api/admin/audit-log", headers=admin).get_json()
    assert any(a["action"] == "report.resolved" for a in audit)
    assert any(a["action"] == "report.dismissed" for a in audit)


def test_media_requires_admin_approval_before_public(client):
    headers, ad = _create_ad(client, "mr-owner-2")
    created = client.post(
        "/api/media/",
        json={"type": "photo", "url": "https://cdn.example.com/pending.jpg"},
        headers=headers,
    )
    assert created.status_code == 201
    media = created.get_json()
    assert media["status"] == "pending"

    # Owner sees it; public doesn't
    assert len(client.get("/api/media/mine", headers=headers).get_json()) == 1
    assert client.get(f"/api/media/?ad_id={ad['id']}").get_json() == []

    admin = _promote_admin(client, "mr-admin-2")
    queue = client.get("/api/admin/media?status=pending", headers=admin).get_json()
    assert len(queue) == 1
    assert queue[0]["model_display_name"] == "Mr-Owner-2"

    approved = client.patch(
        f"/api/admin/media/{media['id']}",
        json={"action": "approve"},
        headers=admin,
    )
    assert approved.status_code == 200
    assert approved.get_json()["status"] == "approved"
    assert len(client.get(f"/api/media/?ad_id={ad['id']}").get_json()) == 1

    # Second media rejected stays hidden
    second = client.post(
        "/api/media/",
        json={"type": "photo", "url": "https://cdn.example.com/rejected.jpg"},
        headers=headers,
    ).get_json()
    rejected = client.patch(
        f"/api/admin/media/{second['id']}",
        json={"action": "reject"},
        headers=admin,
    )
    assert rejected.status_code == 200
    assert rejected.get_json()["status"] == "rejected"
    assert [m["id"] for m in client.get(f"/api/media/?ad_id={ad['id']}").get_json()] == [media["id"]]


def test_ad_view_counter_and_owner_delete(client):
    headers, ad = _create_ad(
        client, "mr-owner-3", status="published", country_code="MX", city_id=_city_id(client)
    )
    model = db.session.scalar(db.select(Model).where(Model.firebase_uid == "mr-owner-3"))
    model.verification_status = "verified"
    db.session.commit()
    # Re-fetch after verification to ensure published
    published = client.get(f"/api/ads/{ad['id']}").get_json()
    assert published["status"] == "pending_review"
    # Status became pending_review because created before verification; republish as verified owner
    republished = client.patch(f"/api/ads/{ad['id']}", json={"status": "published"}, headers=headers).get_json()
    assert republished["status"] == "published"

    view = client.post(f"/api/ads/{ad['id']}/view")
    assert view.status_code == 200
    assert view.get_json()["view_count"] == 1
    assert client.get(f"/api/ads/{ad['id']}").get_json()["view_count"] == 1

    # Draft ads cannot be tracked
    draft_headers, draft = _create_ad(client, "mr-owner-4")
    assert client.post(f"/api/ads/{draft['id']}/view").status_code == 404

    other = auth_headers("mr-owner-5")
    assert client.delete(f"/api/ads/{ad['id']}", headers=other).status_code == 403
    assert client.delete(f"/api/ads/{ad['id']}", headers=headers).status_code == 204
    assert client.get(f"/api/ads/{ad['id']}").status_code == 404


def test_services_and_physical_filters(client):
    countries = client.get("/api/locations/").get_json()
    mx = next(c for c in countries if c["code"] == "MX")
    city = next(c for c in mx["cities"] if c["slug"] == "mexico-city")["id"]

    def make(uid, name, height, tag):
        headers = auth_headers(uid)
        client.get("/api/auth/me", headers=headers)
        complete_profile(client, headers)
        client.patch(
            "/api/auth/me",
            json={"display_name": name, "physical": {"height_cm": height, "hair_color": "brown", "eye_color": "green"}},
            headers=headers,
        )
        model = db.session.scalar(db.select(Model).where(Model.firebase_uid == uid))
        model.verification_status = "verified"
        db.session.commit()
        resp = client.post(
            "/api/ads/",
            json={
                "title": name + " ad",
                "status": "published",
                "country_code": "MX",
                "city_id": city,
                "services": {"tags": [tag]},
            },
            headers=headers,
        )
        assert resp.status_code == 201, resp.get_json()
        return resp.get_json()

    tall = make("mr-phys-1", "Tall Alice", 180, "massage")
    short = make("mr-phys-2", "Short Bob", 165, "dinner")

    by_service = client.get("/api/ads/?service=massage").get_json()
    assert [a["id"] for a in by_service["items"]] == [tall["id"]]
    by_height = client.get("/api/ads/?height_min=170").get_json()
    assert [a["id"] for a in by_height["items"]] == [tall["id"]]
    max_height = client.get("/api/ads/?height_max=170").get_json()
    assert [a["id"] for a in max_height["items"]] == [short["id"]]
    item = by_service["items"][0]
    assert item["services"]["tags"] == ["massage"]
    assert item["model_physical"]["height_cm"] == 180


def test_cli_promote_and_demote_admin(client, app):
    headers, _ = _create_ad(client, "mr-cli-user")
    runner = app.test_cli_runner()
    result = runner.invoke(args=["promote-admin", "mr-cli-user@example.com"])
    assert result.exit_code == 0, result.output
    model = db.session.scalar(db.select(Model).where(Model.firebase_uid == "mr-cli-user"))
    assert model.is_admin is True and model.role == "admin"

    result2 = runner.invoke(args=["demote-admin", "mr-cli-user@example.com"])
    assert result2.exit_code == 0
    db.session.refresh(model)
    assert model.is_admin is False and model.role == "model"


def test_comment_sanitization_and_rate_limit(client):
    headers, ad = _create_ad(client, "mr-owner-6")
    resp = client.post(
        f"/api/comments/ads/{ad['id']}",
        json={"author_name": "<script>x</script>Guest", "body": "<script>alert(1)</script><b>Hi</b>"},
    )
    assert resp.status_code == 201
    data = resp.get_json()
    assert "<" not in data["body"] and "<" not in data["author_name"]
    assert "Hi" in data["body"]

    statuses = []
    for i in range(10):
        r = client.post(
            f"/api/comments/ads/{ad['id']}",
            json={"author_name": "Spam", "body": f"comment {i}"},
        )
        statuses.append(r.status_code)
    assert 429 in statuses
