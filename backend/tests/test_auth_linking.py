from app.extensions import db
from app.models.model import Model
from tests.conftest import auth_headers


def _create_existing_model(uid: str, email: str, name: str = "Existing") -> Model:
    model = Model(firebase_uid=uid, email=email, display_name=name, role="model", is_admin=False)
    db.session.add(model)
    db.session.commit()
    return model


def test_verified_email_links_existing_model_to_new_firebase_uid(client):
    existing = _create_existing_model("old-uid", "dup@example.com", "Existing Name")

    resp = client.get("/api/auth/me", headers=auth_headers("new-uid", "dup@example.com", "New Name"))
    assert resp.status_code == 200, resp.get_json()
    data = resp.get_json()
    assert data["id"] == str(existing.id)
    assert data["firebase_uid"] == "new-uid"
    assert data["email"] == "dup@example.com"
    assert data["display_name"] == "Existing Name"

    # No duplicate model row was created.
    assert db.session.query(Model).filter_by(email="dup@example.com").count() == 1


def test_unverified_email_cannot_link_existing_model(client):
    existing = _create_existing_model("old-uid-2", "unverified@example.com")
    headers = {"Authorization": "Bearer new-uid-2|unverified@example.com|New Name|unverified"}

    resp = client.get("/api/auth/me", headers=headers)
    assert resp.status_code == 401

    db.session.refresh(existing)
    assert existing.firebase_uid == "old-uid-2"


def test_new_google_user_is_created(client):
    resp = client.get("/api/auth/me", headers=auth_headers("brand-new-uid", "brandnew@example.com", "Brand New"))
    assert resp.status_code == 200
    data = resp.get_json()
    assert data["firebase_uid"] == "brand-new-uid"
    assert data["email"] == "brandnew@example.com"
    assert data["category"] == "female"
    assert data["verification_status"] == "unverified"


def test_email_password_user_gets_email_prefix_then_can_sync_display_name(client):
    # Email/password accounts may briefly have no display-name claim right after signup.
    no_name = {"Authorization": "Bearer email-uid|newuser@example.com|"}
    first = client.get("/api/auth/me", headers=no_name)
    assert first.status_code == 200, first.get_json()
    assert first.get_json()["display_name"] == "newuser"

    named = {"Authorization": "Bearer email-uid|newuser@example.com|Chosen Name"}
    second = client.get("/api/auth/me", headers=named)
    assert second.status_code == 200
    assert second.get_json()["display_name"] == "Chosen Name"
