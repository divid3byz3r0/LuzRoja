from app.extensions import db
from app.models.model import Model
from tests.conftest import auth_headers, complete_profile


def test_profile_physical_fields_persist_in_jsonb(client):
    headers = auth_headers("profile-physical")
    client.get("/api/auth/me", headers=headers)

    saved = client.patch(
        "/api/auth/me",
        json={
            "physical": {
                "height_cm": 168,
                "hair_color": "  Black  ",
                "eye_color": "Brown",
            }
        },
        headers=headers,
    )
    assert saved.status_code == 200, saved.get_json()
    assert saved.get_json()["physical"] == {
        "height_cm": 168,
        "hair_color": "Black",
        "eye_color": "Brown",
    }

    me = client.get("/api/auth/me", headers=headers).get_json()
    assert me["physical"] == {"height_cm": 168, "hair_color": "Black", "eye_color": "Brown"}

    model = db.session.scalar(db.select(Model).where(Model.firebase_uid == "profile-physical"))
    assert model.physical == {"height_cm": 168, "hair_color": "Black", "eye_color": "Brown"}


def test_profile_physical_field_validation(client):
    headers = auth_headers("profile-physical-invalid")
    client.get("/api/auth/me", headers=headers)

    bad_height = client.patch("/api/auth/me", json={"physical": {"height_cm": 300}}, headers=headers)
    assert bad_height.status_code in (400, 422)

    bad_text = client.patch("/api/auth/me", json={"physical": {"hair_color": 12}}, headers=headers)
    assert bad_text.status_code in (400, 422)

    too_long = client.patch("/api/auth/me", json={"physical": {"eye_color": "x" * 41}}, headers=headers)
    assert too_long.status_code in (400, 422)


def test_profile_contact_fields_are_required_on_profile_save(client):
    headers = auth_headers("profile-required-contact")
    client.get("/api/auth/me", headers=headers)

    missing_email = client.patch(
        "/api/auth/me",
        json={"contact_email": None, "phone_number": "+525500000001"},
        headers=headers,
    )
    assert missing_email.status_code in (400, 422)

    missing_phone = client.patch(
        "/api/auth/me",
        json={"contact_email": "owner@example.com", "phone_number": None},
        headers=headers,
    )
    assert missing_phone.status_code in (400, 422)

    complete_profile(client, headers, email="owner@example.com", phone="+52 55 0000 0001")
    me = client.get("/api/auth/me", headers=headers).get_json()
    assert me["contact_email"] == "owner@example.com"
    assert me["phone_number"] == "+525500000001"


def test_admin_models_include_profile_ad_id(client):
    owner = auth_headers("profile-admin-target")
    client.get("/api/auth/me", headers=owner)
    complete_profile(client, owner)
    draft = client.post(
        "/api/ads/",
        json={"title": "Draft profile ad", "status": "draft"},
        headers=owner,
    ).get_json()

    admin = auth_headers("profile-admin")
    client.get("/api/auth/me", headers=admin)
    model = db.session.scalar(db.select(Model).where(Model.firebase_uid == "profile-admin"))
    model.is_admin = True
    model.role = "admin"
    db.session.commit()

    rows = client.get("/api/admin/models", headers=admin).get_json()
    target = next(row for row in rows if row["email"] == "profile-admin-target@example.com")
    assert target["profile_ad_id"] == draft["id"]
