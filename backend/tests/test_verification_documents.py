from app.extensions import db
from app.models.model import Model
from tests.conftest import auth_headers


def _create_request(client, headers):
    resp = client.post("/api/verification/requests", json={"attestation_accepted": True}, headers=headers)
    assert resp.status_code == 201, resp.get_json()
    return resp.get_json()


def _promote_admin(client, uid: str):
    headers = auth_headers(uid)
    client.get("/api/auth/me", headers=headers)
    model = db.session.scalar(db.select(Model).where(Model.firebase_uid == uid))
    model.is_admin = True
    model.role = "admin"
    db.session.commit()
    return headers


def test_upload_sign_requires_pending_request_and_signs_private_urls(client):
    headers = auth_headers("vd-owner-1")
    client.get("/api/auth/me", headers=headers)

    no_request = client.post(
        "/api/verification/upload-sign",
        json={"kind": "id_document", "filename": "id.jpg", "content_type": "image/jpeg"},
        headers=headers,
    )
    assert no_request.status_code == 400

    request = _create_request(client, headers)

    id_sign = client.post(
        "/api/verification/upload-sign",
        json={"kind": "id_document", "filename": "My ID (front).jpg", "content_type": "image/jpeg"},
        headers=headers,
    )
    assert id_sign.status_code == 200, id_sign.get_json()
    id_data = id_sign.get_json()
    assert id_data["storage_key"].startswith("verification/")
    assert " " not in id_data["storage_key"]
    assert id_data["upload_url"].startswith("https://ny-s3.storage.bunnycdn.com/test-private/verification/")
    assert "X-Amz-Signature=" in id_data["upload_url"]

    selfie_sign = client.post(
        "/api/verification/upload-sign",
        json={"kind": "selfie", "filename": "selfie.jpg", "content_type": "image/jpeg"},
        headers=headers,
    )
    assert selfie_sign.status_code == 200
    selfie_data = selfie_sign.get_json()

    updated = client.patch(
        f"/api/verification/requests/{request['id']}",
        json={"id_document_ref": id_data["storage_key"], "selfie_ref": selfie_data["storage_key"]},
        headers=headers,
    )
    assert updated.status_code == 200
    assert updated.get_json()["id_document_ref"] == id_data["storage_key"]
    assert updated.get_json()["selfie_ref"] == selfie_data["storage_key"]


def test_admin_can_get_presigned_document_urls(client):
    headers = auth_headers("vd-owner-2")
    client.get("/api/auth/me", headers=headers)
    request = _create_request(client, headers)

    admin_headers = _promote_admin(client, "vd-admin")

    missing = client.get(
        f"/api/admin/verification-requests/{request['id']}/documents/id_document",
        headers=admin_headers,
    )
    assert missing.status_code == 404

    id_key = client.post(
        "/api/verification/upload-sign",
        json={"kind": "id_document", "filename": "id.jpg", "content_type": "image/jpeg"},
        headers=headers,
    ).get_json()["storage_key"]
    client.patch(f"/api/verification/requests/{request['id']}", json={"id_document_ref": id_key}, headers=headers)

    doc_url = client.get(
        f"/api/admin/verification-requests/{request['id']}/documents/id_document",
        headers=admin_headers,
    )
    assert doc_url.status_code == 200
    url = doc_url.get_json()["url"]
    assert url.startswith("https://ny-s3.storage.bunnycdn.com/test-private/verification/")
    assert "X-Amz-Signature=" in url

    bad_kind = client.get(
        f"/api/admin/verification-requests/{request['id']}/documents/passport",
        headers=admin_headers,
    )
    assert bad_kind.status_code == 400

    forbidden = client.get(
        f"/api/admin/verification-requests/{request['id']}/documents/id_document",
        headers=headers,
    )
    assert forbidden.status_code == 403
