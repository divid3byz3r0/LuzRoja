from datetime import datetime, timezone

from app.extensions import db
from app.models.model import Model
from app.models.verification_request import VerificationRequest
from tests.conftest import auth_headers, complete_profile


def _get_location(client, country_code="MX", slug="mexico-city"):
    data = client.get("/api/locations/").get_json()
    country = next(c for c in data if c["code"] == country_code)
    city = next(c for c in country["cities"] if c["slug"] == slug)
    return country, city


def _verify_model(uid: str) -> None:
    model = db.session.scalar(db.select(Model).where(Model.firebase_uid == uid))
    assert model is not None
    model.verification_status = "verified"
    model.verified_at = datetime.now(timezone.utc)
    model.age_verified_at = datetime.now(timezone.utc)
    db.session.commit()


def _promote_admin(client, uid: str) -> None:
    headers = auth_headers(uid)
    client.get("/api/auth/me", headers=headers)
    model = db.session.scalar(db.select(Model).where(Model.firebase_uid == uid))
    assert model is not None
    model.is_admin = True
    model.role = "admin"
    db.session.commit()


def _create_verified_published_ad(client, uid, *, title, country_code, city_slug, category=None):
    headers = auth_headers(uid)
    client.get("/api/auth/me", headers=headers)
    complete_profile(client, headers)
    if category:
        resp = client.patch("/api/auth/me", json={"category": category}, headers=headers)
        assert resp.status_code == 200, resp.get_json()
    _verify_model(uid)
    _, city = _get_location(client, country_code, city_slug)
    resp = client.post(
        "/api/ads/",
        json={
            "title": title,
            "description": "desc",
            "status": "published",
            "country_code": country_code,
            "city_id": city["id"],
        },
        headers=headers,
    )
    assert resp.status_code == 201, resp.get_json()
    assert resp.get_json()["status"] == "published"
    return headers, resp.get_json()


def test_locations_endpoint_lists_seeded_countries_and_cities(client):
    resp = client.get("/api/locations/")
    assert resp.status_code == 200
    countries = resp.get_json()
    codes = {c["code"] for c in countries}
    assert codes == {"MX", "GT", "BZ", "SV", "HN", "NI", "CR", "PA"}
    for country in countries:
        assert 1 <= len(country["cities"]) <= 10
    mx = next(c for c in countries if c["code"] == "MX")
    mx_city = next(c for c in mx["cities"] if c["slug"] == "mexico-city")
    assert mx_city["name_en"] == "Mexico City"
    assert mx_city["name_es"] == "Ciudad de México"


def test_category_and_location_filters(client, app):
    _create_verified_published_ad(client, "cat-f", title="Female MX", country_code="MX", city_slug="mexico-city", category="female")
    _create_verified_published_ad(client, "cat-t", title="Trans MX", country_code="MX", city_slug="cancun", category="trans")
    _create_verified_published_ad(client, "cat-m", title="Male GT", country_code="GT", city_slug="guatemala-city", category="male")

    resp = client.get("/api/ads/?category=trans")
    assert resp.status_code == 200
    data = resp.get_json()
    assert set(data.keys()) == {"items", "total", "page", "pageSize"}
    assert data["total"] == 1
    assert data["items"][0]["title"] == "Trans MX"
    assert data["items"][0]["category"] == "trans"
    assert data["items"][0]["city_name"] == "Cancun"
    assert data["items"][0]["verified"] is True

    resp = client.get("/api/ads/?category=male&country=GT&city=guatemala-city")
    assert resp.get_json()["total"] == 1
    assert resp.get_json()["items"][0]["title"] == "Male GT"

    resp = client.get("/api/ads/?country=MX")
    assert resp.get_json()["total"] == 2

    resp = client.get("/api/ads/?country=MX&city=mexico-city", headers={"Accept-Language": "es"})
    items = resp.get_json()["items"]
    assert len(items) == 1
    assert items[0]["city_name"] == "Ciudad de México"
    assert items[0]["country_name"] == "México"


def test_publish_policy_requires_location_and_verification(client, app):
    headers = auth_headers("policy-1")
    client.get("/api/auth/me", headers=headers)

    # Publishing without location is rejected
    bad = client.post("/api/ads/", json={"title": "No location", "status": "published"}, headers=headers)
    assert bad.status_code == 400

    # Mismatched city/country rejected
    _, city_mx = _get_location(client, "MX", "mexico-city")
    mismatch = client.post(
        "/api/ads/",
        json={"title": "Mismatch", "status": "draft", "country_code": "GT", "city_id": city_mx["id"]},
        headers=headers,
    )
    assert mismatch.status_code == 400

    # Publishing without contact email/phone is rejected
    no_contact = client.post(
        "/api/ads/",
        json={"title": "No contact", "status": "published", "country_code": "MX", "city_id": city_mx["id"]},
        headers=headers,
    )
    assert no_contact.status_code == 400
    complete_profile(client, headers)

    # Draft with location succeeds; publishing as unverified goes to pending_review
    created = client.post(
        "/api/ads/",
        json={"title": "Draft ad", "status": "draft", "country_code": "MX", "city_id": city_mx["id"]},
        headers=headers,
    )
    assert created.status_code == 201
    ad_id = created.get_json()["id"]
    assert created.get_json()["status"] == "draft"

    submitted = client.patch(f"/api/ads/{ad_id}", json={"status": "published"}, headers=headers)
    assert submitted.status_code == 200
    assert submitted.get_json()["status"] == "pending_review"

    # After verification the owner can publish
    _verify_model("policy-1")
    published = client.patch(f"/api/ads/{ad_id}", json={"status": "published"}, headers=headers)
    assert published.status_code == 200
    assert published.get_json()["status"] == "published"


def test_profile_category_update_and_admin_change_audited(client, app):
    headers = auth_headers("cat-owner")
    me = client.get("/api/auth/me", headers=headers).get_json()
    assert me["category"] == "female"
    model_id = me["id"]

    updated = client.patch("/api/auth/me", json={"category": "male"}, headers=headers)
    assert updated.status_code == 200
    assert updated.get_json()["category"] == "male"

    invalid = client.patch("/api/auth/me", json={"category": "invalid"}, headers=headers)
    assert invalid.status_code in (400, 422)

    forbidden = client.patch(f"/api/admin/models/{model_id}", json={"category": "trans"}, headers=headers)
    assert forbidden.status_code == 403

    _promote_admin(client, "cat-admin")
    admin_headers = auth_headers("cat-admin")
    changed = client.patch(f"/api/admin/models/{model_id}", json={"category": "trans"}, headers=admin_headers)
    assert changed.status_code == 200
    assert changed.get_json()["category"] == "trans"

    audit = client.get("/api/admin/audit-log", headers=admin_headers).get_json()
    entry = next(a for a in audit if a["action"] == "model.category_changed")
    assert entry["entity_id"] == model_id
    assert entry["details"]["old_category"] == "male"
    assert entry["details"]["new_category"] == "trans"


def test_verification_request_flow_and_admin_approval(client, app):
    headers = auth_headers("verify-owner")
    me = client.get("/api/auth/me", headers=headers).get_json()
    assert me["verification_status"] == "unverified"

    no_attestation = client.post(
        "/api/verification/requests", json={"attestation_accepted": False}, headers=headers
    )
    assert no_attestation.status_code == 400

    created = client.post(
        "/api/verification/requests",
        json={"attestation_accepted": True, "consent_version": "v1"},
        headers=headers,
    )
    assert created.status_code == 201
    req = created.get_json()
    assert req["status"] == "pending"
    assert len(req["reference_code"]) == 8

    duplicate = client.post("/api/verification/requests", json={"attestation_accepted": True}, headers=headers)
    assert duplicate.status_code == 409

    updated = client.patch(
        f"/api/verification/requests/{req['id']}",
        json={"id_document_ref": "verification/id.jpg", "selfie_ref": "verification/selfie.jpg"},
        headers=headers,
    )
    assert updated.status_code == 200
    assert updated.get_json()["selfie_ref"] == "verification/selfie.jpg"

    sign = client.post(
        "/api/verification/upload-sign",
        json={"kind": "selfie", "filename": "selfie.jpg", "content_type": "image/jpeg"},
        headers=headers,
    )
    assert sign.status_code == 200
    assert sign.get_json()["storage_key"].startswith("verification/")

    # Other model cannot update the request
    other = auth_headers("verify-other")
    other_patch = client.patch(
        f"/api/verification/requests/{req['id']}", json={"selfie_ref": "x"}, headers=other
    )
    assert other_patch.status_code == 403

    # Non-admin cannot view queue
    assert client.get("/api/admin/verification-requests", headers=headers).status_code == 403

    _promote_admin(client, "verify-admin")
    admin_headers = auth_headers("verify-admin")
    queue = client.get("/api/admin/verification-requests", headers=admin_headers).get_json()
    assert len(queue) == 1
    assert queue[0]["model_email"] == "verify-owner@example.com"

    approved = client.patch(
        f"/api/admin/verification-requests/{req['id']}",
        json={"action": "approve", "decision_note": "ID matches"},
        headers=admin_headers,
    )
    assert approved.status_code == 200
    assert approved.get_json()["status"] == "approved"

    profile = client.get("/api/auth/me", headers=headers).get_json()
    assert profile["verification_status"] == "verified"
    assert profile["verified"] is True
    assert profile["verified_at"] is not None
    assert profile["age_verified_at"] is not None

    audit = client.get("/api/admin/audit-log", headers=admin_headers).get_json()
    assert any(a["action"] == "verification.approved" for a in audit)

    # Already reviewed request cannot be decided again
    again = client.patch(
        f"/api/admin/verification-requests/{req['id']}",
        json={"action": "reject"},
        headers=admin_headers,
    )
    assert again.status_code == 400


def test_verification_rejection_sets_model_rejected(client, app):
    headers = auth_headers("verify-reject")
    client.get("/api/auth/me", headers=headers)
    req = client.post("/api/verification/requests", json={"attestation_accepted": True}, headers=headers).get_json()

    _promote_admin(client, "reject-admin")
    admin_headers = auth_headers("reject-admin")
    rejected = client.patch(
        f"/api/admin/verification-requests/{req['id']}",
        json={"action": "reject", "decision_note": "Selfie unclear"},
        headers=admin_headers,
    )
    assert rejected.status_code == 200
    assert rejected.get_json()["status"] == "rejected"

    profile = client.get("/api/auth/me", headers=headers).get_json()
    assert profile["verification_status"] == "rejected"
    assert profile["verified"] is False

    audit = client.get("/api/admin/audit-log", headers=admin_headers).get_json()
    assert any(a["action"] == "verification.rejected" for a in audit)


def test_admin_moderates_pending_ads_with_audit(client, app):
    headers = auth_headers("mod-owner")
    client.get("/api/auth/me", headers=headers)
    complete_profile(client, headers)
    _, city = _get_location(client, "MX", "tijuana")
    ad = client.post(
        "/api/ads/",
        json={
            "title": "Pending ad",
            "status": "published",
            "country_code": "MX",
            "city_id": city["id"],
        },
        headers=headers,
    ).get_json()
    assert ad["status"] == "pending_review"

    # Not publicly visible yet
    assert client.get("/api/ads/").get_json()["total"] == 0

    assert client.get(f"/api/admin/ads?status=pending_review", headers=headers).status_code == 403

    _promote_admin(client, "mod-admin")
    admin_headers = auth_headers("mod-admin")
    pending = client.get("/api/admin/ads?status=pending_review", headers=admin_headers).get_json()["items"]
    assert len(pending) == 1

    approved = client.patch(
        f"/api/admin/ads/{ad['id']}",
        json={"status": "published", "note": "Looks fine"},
        headers=admin_headers,
    )
    assert approved.status_code == 200
    assert approved.get_json()["status"] == "published"

    public = client.get("/api/ads/").get_json()
    assert public["total"] == 1
    assert public["items"][0]["id"] == ad["id"]

    audit = client.get("/api/admin/audit-log", headers=admin_headers).get_json()
    entry = next(a for a in audit if a["action"] == "ad.status_changed")
    assert entry["details"]["old_status"] == "pending_review"
    assert entry["details"]["new_status"] == "published"
