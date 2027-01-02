from app.extensions import db
from app.models.ad import Ad
from app.models.admin_audit_log import AdminAuditLog
from app.models.comment import Comment
from app.models.media import Media
from app.models.model import Model
from app.models.verification_request import VerificationRequest
from tests.conftest import auth_headers, complete_profile


def _city_id(client, country="MX", slug="mexico-city"):
    countries = client.get("/api/locations/").get_json()
    c = next(x for x in countries if x["code"] == country)
    return next(x for x in c["cities"] if x["slug"] == slug)["id"]


def test_admin_deletes_anonymizes_account_and_audits(client, app, monkeypatch):
    # Target model with ad, media, comment reply, verification request and referral signup.
    owner = auth_headers("del-owner", "del-owner@example.com", "Delete Me")
    me = client.get("/api/auth/me", headers=owner).get_json()
    complete_profile(client, owner)
    model = db.session.get(Model, me["id"])
    model.verification_status = "verified"
    db.session.commit()

    ad = client.post(
        "/api/ads/",
        json={
            "title": "Delete me ad",
            "status": "published",
            "country_code": "MX",
            "city_id": _city_id(client),
        },
        headers=owner,
    ).get_json()
    media = client.post(
        "/api/media/",
        json={"type": "photo", "url": "https://cdn.example.com/delete-me.jpg"},
        headers=owner,
    ).get_json()
    reply = client.post(
        f"/api/comments/ads/{ad['id']}/reply",
        json={"body": "My reply"},
        headers=owner,
    )
    assert reply.status_code == 201, reply.get_json()

    request = client.post(
        "/api/verification/requests",
        json={"attestation_accepted": True},
        headers=owner,
    ).get_json()
    patched = client.patch(
        f"/api/verification/requests/{request['id']}",
        json={"id_document_ref": "verification/id.jpg", "selfie_ref": "verification/selfie.jpg"},
        headers=owner,
    )
    assert patched.status_code == 200

    referred_headers = auth_headers("del-referred")
    referred_headers["X-Acquisition"] = f"{me['referral_code']}"
    # Referral codes use encoded acquisition header in real client; use plain ref through existing helper style.
    import json
    from urllib.parse import quote
    referred_headers["X-Acquisition"] = quote(json.dumps({"ref": me["referral_code"]}))
    invited = client.get("/api/auth/me", headers=referred_headers).get_json()
    invited_model = db.session.get(Model, invited["id"])
    assert str(invited_model.referred_by_model_id) == me["id"]

    # Promote admin.
    admin = auth_headers("del-admin")
    client.get("/api/auth/me", headers=admin)
    admin_model = db.session.scalar(db.select(Model).where(Model.firebase_uid == "del-admin"))
    admin_model.is_admin = True
    admin_model.role = "admin"
    db.session.commit()

    deleted_storage = []
    deleted_private = []
    firebase_calls = []
    monkeypatch.setattr(
        "app.accounts.deletion.delete_stored_object",
        lambda url, **kwargs: deleted_storage.append(url) or True,
    )
    monkeypatch.setattr(
        "app.verification.retention.verification_service.delete_private_object",
        lambda **kwargs: deleted_private.append(kwargs.get("storage_key")) or True,
    )
    monkeypatch.setattr(
        "app.accounts.deletion.delete_firebase_user",
        lambda uid: firebase_calls.append(uid) or True,
    )

    wrong = client.post(
        f"/api/admin/models/{me['id']}/delete-account",
        json={"confirm_email": "wrong@example.com"},
        headers=admin,
    )
    assert wrong.status_code == 400
    assert firebase_calls == []

    resp = client.post(
        f"/api/admin/models/{me['id']}/delete-account",
        json={"confirm_email": "del-owner@example.com", "request_reference": "contact-123"},
        headers=admin,
    )
    assert resp.status_code == 200, resp.get_json()
    result = resp.get_json()
    assert result["status"] == "deleted"
    assert result["ads_deleted"] == 1
    assert result["media_deleted"] == 1
    assert result["verification_documents_purged"] == 2
    assert result["firebase_user_deleted"] is True
    assert firebase_calls == ["del-owner"]
    assert set(deleted_private) == {"verification/id.jpg", "verification/selfie.jpg"}
    assert "https://cdn.example.com/delete-me.jpg" in deleted_storage

    db.session.expire_all()
    tombstone = db.session.get(Model, me["id"])
    assert tombstone.account_status == "deleted"
    assert tombstone.email.startswith("deleted-") and tombstone.email.endswith("@deleted.invalid")
    assert tombstone.display_name == "Deleted account"
    assert tombstone.phone_number is None
    assert tombstone.physical == {}
    assert tombstone.acquisition == {}
    assert tombstone.suspension_reason is None
    assert tombstone.referral_code != me["referral_code"]

    assert db.session.get(Ad, ad["id"]) is None
    assert db.session.get(Media, media["id"]) is None
    req_row = db.session.get(VerificationRequest, request["id"])
    assert req_row is not None
    assert req_row.id_document_ref is None and req_row.selfie_ref is None
    db.session.expire_all()
    invited_model = db.session.get(Model, invited["id"])
    assert invited_model.referred_by_model_id is None

    audit = db.session.scalar(
        db.select(AdminAuditLog).where(AdminAuditLog.action == "model.deleted", AdminAuditLog.entity_id == me["id"])
    )
    assert audit is not None
    assert audit.details["ads_deleted"] == 1
    assert audit.details["request_reference"] == "contact-123"

    # Old token now maps to the deleted tombstone and is blocked.
    assert client.get("/api/auth/me", headers=owner).status_code == 403

    # Admin accounts cannot be deleted via this endpoint.
    self_delete = client.post(
        f"/api/admin/models/{admin_model.id}/delete-account",
        json={"confirm_email": admin_model.email},
        headers=admin,
    )
    assert self_delete.status_code == 400


def test_contact_form_accepts_account_deletion_category(client):
    resp = client.post(
        "/api/contact/",
        json={
            "category": "account_deletion",
            "name": "Delete Request",
            "email": "delete@example.com",
            "message": "Please delete my account and data.",
        },
    )
    assert resp.status_code == 201, resp.get_json()
    assert resp.get_json()["category"] == "account_deletion"
