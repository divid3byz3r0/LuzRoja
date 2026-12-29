import json
from urllib.parse import quote

from app.extensions import db
from app.models.model import Model
from tests.conftest import auth_headers, complete_profile


def _acquisition_header(payload: dict) -> dict:
    return {"X-Acquisition": quote(json.dumps(payload))}


def test_first_touch_attribution_is_stored_on_model(client):
    headers = auth_headers("attr-owner")
    headers.update(
        _acquisition_header(
            {
                "utm_source": "whatsapp",
                "utm_medium": "share",
                "utm_campaign": "launch_cdmx",
                "referrer": "https://example.com/guide",
                "landing_path": "/es/ads/abc",
                "captured_at": "2026-12-29T15:00:00.000Z",
                "ignored": "drop-me",
            }
        )
    )
    me = client.get("/api/auth/me", headers=headers)
    assert me.status_code == 200

    model = db.session.scalar(db.select(Model).where(Model.firebase_uid == "attr-owner"))
    assert model.acquisition["utm_source"] == "whatsapp"
    assert model.acquisition["utm_medium"] == "share"
    assert model.acquisition["utm_campaign"] == "launch_cdmx"
    assert model.acquisition["referrer"] == "https://example.com/guide"
    assert "ignored" not in model.acquisition

    # A later touch must not overwrite the first-touch attribution.
    second = auth_headers("attr-owner")
    second.update(
        _acquisition_header(
            {"utm_source": "telegram", "utm_medium": "social", "captured_at": "2026-12-30T00:00:00Z"}
        )
    )
    assert client.get("/api/auth/me", headers=second).status_code == 200
    db.session.refresh(model)
    assert model.acquisition["utm_source"] == "whatsapp"


def test_invalid_acquisition_header_is_ignored(client):
    headers = auth_headers("attr-invalid")
    headers["X-Acquisition"] = "not-json"
    assert client.get("/api/auth/me", headers=headers).status_code == 200
    model = db.session.scalar(db.select(Model).where(Model.firebase_uid == "attr-invalid"))
    assert model.acquisition == {}


def test_admin_stats_endpoint(client):
    assert client.get("/api/admin/stats").status_code in (401, 403)

    owner = auth_headers("stats-owner")
    client.get("/api/auth/me", headers=owner)
    complete_profile(client, owner)
    model = db.session.scalar(db.select(Model).where(Model.firebase_uid == "stats-owner"))
    model.verification_status = "verified"
    db.session.commit()
    ad = client.post(
        "/api/ads/",
        json={"title": "Stats ad", "status": "published", "country_code": "MX", "city_id": _city_id(client)},
        headers=owner,
    ).get_json()

    admin = auth_headers("stats-admin")
    client.get("/api/auth/me", headers=admin)
    admin_model = db.session.scalar(db.select(Model).where(Model.firebase_uid == "stats-admin"))
    admin_model.is_admin = True
    admin_model.role = "admin"
    db.session.commit()

    stats = client.get("/api/admin/stats", headers=admin)
    assert stats.status_code == 200, stats.get_json()
    data = stats.get_json()
    assert data["models_total"] == 2
    assert data["models_verified"] == 1
    assert data["ads_total"] == 1
    assert data["ads_published"] == 1
    assert data["ads_pending_review"] == 0
    assert data["ad_views_total"] == 0
    assert data["open_reports"] == 0
    assert data["new_contact_messages"] == 0
    assert ad["id"]


def _city_id(client, country="MX", slug="mexico-city") -> str:
    countries = client.get("/api/locations/").get_json()
    c = next(x for x in countries if x["code"] == country)
    return next(x for x in c["cities"] if x["slug"] == slug)["id"]


def test_referral_code_signup_tracking_and_self_referral_guard(client):
    owner = auth_headers("ref-owner")
    me = client.get("/api/auth/me", headers=owner).get_json()
    code = me["referral_code"]
    assert len(code) == 8
    assert me["referral_signups"] == 0

    # Visiting your own link must not credit yourself.
    owner_with_ref = auth_headers("ref-owner")
    owner_with_ref.update(_acquisition_header({"ref": code.lower()}))
    client.get("/api/auth/me", headers=owner_with_ref)
    owner_row = db.session.scalar(db.select(Model).where(Model.firebase_uid == "ref-owner"))
    assert owner_row.referred_by_model_id is None

    # A new model arriving via the referral link gets attributed to the owner.
    invited = auth_headers("ref-invited")
    invited.update(
        _acquisition_header(
            {
                "ref": code.lower(),
                "utm_source": "model_referral",
                "utm_medium": "referral",
                "utm_campaign": "model_referral",
            }
        )
    )
    invited_me = client.get("/api/auth/me", headers=invited).get_json()
    assert invited_me["referral_code"] != code
    invited_row = db.session.scalar(db.select(Model).where(Model.firebase_uid == "ref-invited"))
    assert str(invited_row.referred_by_model_id) == owner_row.id.__str__()

    updated_owner = client.get("/api/auth/me", headers=owner).get_json()
    assert updated_owner["referral_signups"] == 1

    admin = auth_headers("ref-admin")
    client.get("/api/auth/me", headers=admin)
    admin_row = db.session.scalar(db.select(Model).where(Model.firebase_uid == "ref-admin"))
    admin_row.is_admin = True
    admin_row.role = "admin"
    db.session.commit()
    rows = client.get("/api/admin/models", headers=admin).get_json()
    invited_admin = next(r for r in rows if r["email"] == "ref-invited@example.com")
    assert invited_admin["referred_by_model_id"] == str(owner_row.id)
    assert invited_admin["referred_by_model_name"] == "Ref-Owner"
    assert invited_admin["referral_code"] == invited_me["referral_code"]
