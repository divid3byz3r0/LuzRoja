from tests.conftest import auth_headers, complete_profile


def _unverified_headers(uid: str) -> dict:
    return {"Authorization": f"Bearer {uid}|{uid}@example.com|{uid.title()}|unverified"}


def _city_id(client, country="MX", slug="mexico-city") -> str:
    countries = client.get("/api/locations/").get_json()
    c = next(x for x in countries if x["code"] == country)
    return next(x for x in c["cities"] if x["slug"] == slug)["id"]


def test_unverified_email_can_prepare_profile_but_cannot_publish_verify_or_upload(client):
    uid = "unverified-owner"
    headers = _unverified_headers(uid)
    me = client.get("/api/auth/me", headers=headers)
    assert me.status_code == 200
    complete_profile(client, headers)

    # Draft creation is allowed so users can prepare before verifying email.
    draft = client.post(
        "/api/ads/",
        json={
            "title": "Draft before email verification",
            "status": "draft",
            "country_code": "MX",
            "city_id": _city_id(client),
        },
        headers=headers,
    )
    assert draft.status_code == 201, draft.get_json()
    ad_id = draft.get_json()["id"]

    blocked_publish = client.patch(f"/api/ads/{ad_id}", json={"status": "published"}, headers=headers)
    assert blocked_publish.status_code == 403

    blocked_publish_direct = client.post(
        "/api/ads/",
        json={
            "title": "Publish before email verification",
            "status": "published",
            "country_code": "MX",
            "city_id": _city_id(client),
        },
        headers=headers,
    )
    assert blocked_publish_direct.status_code == 403

    blocked_verify = client.post(
        "/api/verification/requests",
        json={"attestation_accepted": True},
        headers=headers,
    )
    assert blocked_verify.status_code == 403

    blocked_media_sign = client.post(
        "/api/media/sign",
        json={"type": "photo", "filename": "photo.webp", "content_type": "image/webp", "size_bytes": 1000},
        headers=headers,
    )
    assert blocked_media_sign.status_code == 403

    blocked_media_create = client.post(
        "/api/media/",
        json={"type": "photo", "url": "https://cdn.example.com/photo.webp"},
        headers=headers,
    )
    assert blocked_media_create.status_code == 403

    # Verification claim in the Firebase token unlocks the actions (same Firebase UID).
    verified = auth_headers(uid)
    verified_media = client.post(
        "/api/media/",
        json={"type": "photo", "url": "https://cdn.example.com/photo.webp"},
        headers=verified,
    )
    assert verified_media.status_code == 201, verified_media.get_json()

    verified_publish = client.patch(f"/api/ads/{ad_id}", json={"status": "published"}, headers=verified)
    assert verified_publish.status_code == 200, verified_publish.get_json()
    assert verified_publish.get_json()["status"] == "pending_review"

    verified_request = client.post(
        "/api/verification/requests",
        json={"attestation_accepted": True},
        headers=verified,
    )
    assert verified_request.status_code == 201, verified_request.get_json()
