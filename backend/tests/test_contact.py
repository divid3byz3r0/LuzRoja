from app.extensions import db
from app.models.model import Model
from tests.conftest import auth_headers, complete_profile


def _city_id(client, country="MX", slug="mexico-city") -> str:
    countries = client.get("/api/locations/").get_json()
    country_obj = next(c for c in countries if c["code"] == country)
    return next(c for c in country_obj["cities"] if c["slug"] == slug)["id"]


def _verify(uid: str) -> None:
    model = db.session.scalar(db.select(Model).where(Model.firebase_uid == uid))
    model.verification_status = "verified"
    db.session.commit()


def _published_ad(client, uid: str) -> dict:
    headers = auth_headers(uid)
    client.get("/api/auth/me", headers=headers)
    complete_profile(client, headers)
    _verify(uid)
    resp = client.post(
        "/api/ads/",
        json={
            "title": "Contactable ad",
            "status": "published",
            "country_code": "MX",
            "city_id": _city_id(client),
        },
        headers=headers,
    )
    assert resp.status_code == 201, resp.get_json()
    return {"headers": headers, "ad": resp.get_json()}


def test_profile_contact_fields_validation_and_normalization(client):
    headers = auth_headers("contact-owner-1")
    client.get("/api/auth/me", headers=headers)

    resp = client.patch(
        "/api/auth/me",
        json={"contact_email": "public@example.com", "phone_number": "+52 55 1234-5678"},
        headers=headers,
    )
    assert resp.status_code == 200, resp.get_json()
    data = resp.get_json()
    assert data["contact_email"] == "public@example.com"
    assert data["phone_number"] == "+525512345678"

    bad_phone = client.patch("/api/auth/me", json={"phone_number": "12345"}, headers=headers)
    assert bad_phone.status_code == 400

    bad_email = client.patch("/api/auth/me", json={"contact_email": "not-an-email"}, headers=headers)
    assert bad_email.status_code in (400, 422)

    cleared = client.patch("/api/auth/me", json={"contact_email": None, "phone_number": None}, headers=headers)
    assert cleared.status_code in (400, 422)

    emptied = client.patch("/api/auth/me", json={"contact_email": "", "phone_number": ""}, headers=headers)
    assert emptied.status_code in (400, 422)

    unchanged = client.get("/api/auth/me", headers=headers).get_json()
    assert unchanged["contact_email"] == "public@example.com"
    assert unchanged["phone_number"] == "+525512345678"


def test_public_contact_endpoint_only_for_published_ads(client):
    ctx = _published_ad(client, "contact-owner-2")
    headers, ad = ctx["headers"], ctx["ad"]
    client.patch(
        "/api/auth/me",
        json={"contact_email": "model@example.com", "phone_number": "+525512345678"},
        headers=headers,
    )

    public = client.get(f"/api/ads/{ad['id']}/contact")
    assert public.status_code == 200
    assert public.get_json() == {"contact_email": "model@example.com", "phone_number": "+525512345678"}

    # Draft ads do not expose contact info
    draft = client.post(
        "/api/ads/",
        json={"title": "Draft contact", "status": "draft"},
        headers=headers,
    ).get_json()
    assert client.get(f"/api/ads/{draft['id']}/contact").status_code == 404

    # A model without contact fields cannot publish an ad
    no_contact = auth_headers("contact-owner-3")
    client.get("/api/auth/me", headers=no_contact)
    _verify("contact-owner-3")
    blocked = client.post(
        "/api/ads/",
        json={
            "title": "No contact ad",
            "status": "published",
            "country_code": "MX",
            "city_id": _city_id(client),
        },
        headers=no_contact,
    )
    assert blocked.status_code == 400


def test_admin_model_schema_includes_contact_fields(client):
    headers = auth_headers("contact-owner-4")
    client.get("/api/auth/me", headers=headers)
    client.patch(
        "/api/auth/me",
        json={"contact_email": "adminview@example.com", "phone_number": "+525500000000"},
        headers=headers,
    )

    admin = auth_headers("contact-admin")
    client.get("/api/auth/me", headers=admin)
    model = db.session.scalar(db.select(Model).where(Model.firebase_uid == "contact-admin"))
    model.is_admin = True
    model.role = "admin"
    db.session.commit()

    models = client.get("/api/admin/models", headers=admin).get_json()
    row = next(m for m in models if m["email"] == "contact-owner-4@example.com")
    assert row["contact_email"] == "adminview@example.com"
    assert row["phone_number"] == "+525500000000"
