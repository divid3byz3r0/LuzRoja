from app.extensions import db
from app.models.model import Model
from tests.conftest import auth_headers


def _make_media(client, uid: str, url: str, hash_value: str):
    headers = auth_headers(uid)
    client.get("/api/auth/me", headers=headers)
    model = db.session.scalar(db.select(Model).where(Model.firebase_uid == uid))
    assert model is not None
    resp = client.post(
        "/api/media/",
        json={"type": "photo", "url": url, "perceptual_hash": hash_value},
        headers=headers,
    )
    assert resp.status_code == 201, resp.get_json()
    return resp.get_json()


def test_admin_duplicate_media_groups(client):
    a = _make_media(client, "dup-a", "https://cdn.example.com/a1.jpg", "0123456789abcdef")
    b = _make_media(client, "dup-b", "https://cdn.example.com/b1.jpg", "0123456789abcdef")
    _make_media(client, "dup-c", "https://cdn.example.com/c1.jpg", "fedcba9876543210")
    _make_media(client, "dup-d", "https://cdn.example.com/d1.jpg", "fedcba9876543210")
    _make_media(client, "dup-e", "https://cdn.example.com/e1.jpg", "aaaaaaaaaaaaaaaa")

    admin = auth_headers("dup-admin")
    client.get("/api/auth/me", headers=admin)
    model = db.session.scalar(db.select(Model).where(Model.firebase_uid == "dup-admin"))
    model.is_admin = True
    model.role = "admin"
    db.session.commit()

    assert client.get("/api/admin/media/duplicates", headers=admin).status_code == 200
    groups = client.get("/api/admin/media/duplicates", headers=admin).get_json()
    assert len(groups) == 2
    by_hash = {g["perceptual_hash"]: g for g in groups}
    assert by_hash["0123456789abcdef"]["count"] == 2
    assert {i["id"] for i in by_hash["0123456789abcdef"]["items"]} == {a["id"], b["id"]}
    assert "aaaaaaaaaaaaaaaa" not in by_hash

    non_admin = auth_headers("dup-a")
    assert client.get("/api/admin/media/duplicates", headers=non_admin).status_code == 403
