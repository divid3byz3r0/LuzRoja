from app.extensions import db
from app.models.model import Model
from tests.conftest import auth_headers


def _promote_admin(client, uid):
    headers = auth_headers(uid)
    client.get("/api/auth/me", headers=headers)
    model = db.session.scalar(db.select(Model).where(Model.firebase_uid == uid))
    model.is_admin = True
    model.role = "admin"
    db.session.commit()
    return headers


def test_public_contact_message_and_admin_workflow(client):
    created = client.post(
        "/api/contact/",
        json={
            "category": "premium",
            "name": "Test Model",
            "email": "Model@Example.com",
            "message": "I want a premium listing.",
        },
    )
    assert created.status_code == 201, created.get_json()
    data = created.get_json()
    assert data["status"] == "new"
    assert data["email"] == "model@example.com"

    bad = client.post(
        "/api/contact/",
        json={"category": "invalid", "name": "A", "email": "nope", "message": "x"},
    )
    assert bad.status_code in (400, 422)

    assert client.get("/api/admin/contact-messages").status_code in (401, 403)

    admin = _promote_admin(client, "contact-admin")
    rows = client.get("/api/admin/contact-messages?status=new", headers=admin).get_json()
    assert len(rows) == 1
    msg_id = rows[0]["id"]

    read = client.patch(f"/api/admin/contact-messages/{msg_id}", json={"status": "read"}, headers=admin)
    assert read.status_code == 200
    assert read.get_json()["status"] == "read"

    resolved = client.patch(f"/api/admin/contact-messages/{msg_id}", json={"status": "resolved"}, headers=admin)
    assert resolved.status_code == 200
    assert resolved.get_json()["status"] == "resolved"
    assert resolved.get_json()["reviewed_by_admin_id"] is not None

    all_rows = client.get("/api/admin/contact-messages?status=all", headers=admin).get_json()
    assert len(all_rows) == 1
    audit = client.get("/api/admin/audit-log", headers=admin).get_json()
    assert any(a["action"] == "contact_message.resolved" for a in audit)


def test_contact_form_is_rate_limited(client):
    statuses = []
    for i in range(6):
        resp = client.post(
            "/api/contact/",
            json={
                "category": "support",
                "name": f"Guest {i}",
                "email": "guest@example.com",
                "message": "Hello there support",
            },
        )
        statuses.append(resp.status_code)
    assert statuses.count(201) == 5
    assert 429 in statuses
