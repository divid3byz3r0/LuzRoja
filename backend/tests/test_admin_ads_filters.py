from datetime import datetime, timedelta, timezone

from app.extensions import db
from app.models.ad import Ad
from app.models.model import Model
from tests.conftest import auth_headers


def _city_id(client, country, slug):
    countries = client.get("/api/locations/").get_json()
    c = next(x for x in countries if x["code"] == country)
    return next(x for x in c["cities"] if x["slug"] == slug)["id"]


def _make_published_ad(client, uid, name, email, phone, country, city, title, created_at):
    headers = auth_headers(uid, email, name)
    client.get("/api/auth/me", headers=headers)
    client.patch(
        "/api/auth/me",
        json={"contact_email": email, "phone_number": phone},
        headers=headers,
    )
    model = db.session.scalar(db.select(Model).where(Model.firebase_uid == uid))
    model.verification_status = "verified"
    db.session.commit()
    resp = client.post(
        "/api/ads/",
        json={"title": title, "status": "published", "country_code": country, "city_id": _city_id(client, country, city)},
        headers=headers,
    )
    assert resp.status_code == 201, resp.get_json()
    ad = db.session.get(Ad, resp.get_json()["id"])
    ad.created_at = created_at
    db.session.commit()
    return resp.get_json()


def test_admin_ads_status_filter_order_and_search_filters(client):
    now = datetime.now(timezone.utc)
    older = _make_published_ad(
        client, "flt-a", "Alice Model", "alice@example.com", "+525511112222",
        "MX", "cancun", "Alice Cancun", now - timedelta(hours=2),
    )
    newer = _make_published_ad(
        client, "flt-b", "Bob Model", "bob@example.com", "+50255553333",
        "GT", "antigua-guatemala", "Bob Antigua", now - timedelta(hours=1),
    )
    # Draft ad should not appear when filtering status=published
    draft_headers = auth_headers("flt-draft", "draft@example.com", "Draft Model")
    client.get("/api/auth/me", headers=draft_headers)
    client.post("/api/ads/", json={"title": "Draft only", "status": "draft"}, headers=draft_headers)

    admin = auth_headers("flt-admin")
    client.get("/api/auth/me", headers=admin)
    admin_model = db.session.scalar(db.select(Model).where(Model.firebase_uid == "flt-admin"))
    admin_model.is_admin = True
    admin_model.role = "admin"
    db.session.commit()

    published_resp = client.get("/api/admin/ads?status=published", headers=admin).get_json()
    published = published_resp["items"]
    assert published_resp["total"] == 2
    assert published_resp["page"] == 1
    assert published_resp["pageSize"] == 20
    assert [a["id"] for a in published] == [newer["id"], older["id"]]
    assert published[1]["model_email"] == "alice@example.com"
    assert published[1]["model_phone_number"] == "+525511112222"
    assert published[1]["model_display_name"] == "Alice Model"

    by_country = client.get("/api/admin/ads", query_string={"status": "published", "country": "MX"}, headers=admin).get_json()["items"]
    assert [a["id"] for a in by_country] == [older["id"]]

    by_city = client.get("/api/admin/ads", query_string={"status": "published", "city": "antigua-guatemala"}, headers=admin).get_json()["items"]
    assert [a["id"] for a in by_city] == [newer["id"]]

    by_name = client.get("/api/admin/ads", query_string={"status": "published", "model_name": "alice"}, headers=admin).get_json()["items"]
    assert [a["id"] for a in by_name] == [older["id"]]

    by_email = client.get("/api/admin/ads", query_string={"status": "published", "model_email": "bob@"}, headers=admin).get_json()["items"]
    assert [a["id"] for a in by_email] == [newer["id"]]

    by_phone = client.get("/api/admin/ads", query_string={"status": "published", "model_phone": "55 1111"}, headers=admin).get_json()["items"]
    assert [a["id"] for a in by_phone] == [older["id"]]

    page1 = client.get("/api/admin/ads", query_string={"status": "published", "page": 1, "pageSize": 1}, headers=admin).get_json()
    assert page1["total"] == 2
    assert page1["pageSize"] == 1
    assert [a["id"] for a in page1["items"]] == [newer["id"]]
    page2 = client.get("/api/admin/ads", query_string={"status": "published", "page": 2, "pageSize": 1}, headers=admin).get_json()
    assert [a["id"] for a in page2["items"]] == [older["id"]]
