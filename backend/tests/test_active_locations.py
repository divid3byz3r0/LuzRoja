from app.extensions import db
from app.models.model import Model
from tests.conftest import auth_headers, complete_profile


def _city(client, country="MX", city="mexico-city"):
    countries = client.get("/api/locations/").get_json()
    c = next(x for x in countries if x["code"] == country)
    return next(x for x in c["cities"] if x["slug"] == city)


def _publish(client, uid, category, country="MX", city="mexico-city"):
    headers = auth_headers(uid)
    me = client.get("/api/auth/me", headers=headers).get_json()
    complete_profile(client, headers)
    model = db.session.scalar(db.select(Model).where(Model.id == me["id"]))
    model.category = category
    model.verification_status = "verified"
    db.session.commit()
    loc = _city(client, country, city)
    resp = client.post(
        "/api/ads/",
        json={
            "title": f"{category} ad {city}",
            "status": "published",
            "country_code": country,
            "city_id": loc["id"],
        },
        headers=headers,
    )
    assert resp.status_code == 201, resp.get_json()
    return headers, resp.get_json()


def test_active_locations_returns_only_published_location_pairs(client):
    _, ad1 = _publish(client, "act-owner-1", "female", "MX", "mexico-city")
    _, _ad2 = _publish(client, "act-owner-2", "female", "MX", "mexico-city")
    _, ad3 = _publish(client, "act-owner-3", "trans", "HN", "tegucigalpa")

    # Draft ad in another city must not appear.
    headers = auth_headers("act-owner-4")
    client.get("/api/auth/me", headers=headers)
    complete_profile(client, headers)
    client.post(
        "/api/ads/",
        json={"title": "Draft", "status": "draft", "country_code": "MX", "city_id": _city(client, "MX", "cancun")["id"]},
        headers=headers,
    )

    rows = client.get("/api/locations/active").get_json()
    assert len(rows) == 2
    assert {
        (r["category"], r["country_code"], r["city_slug"]) for r in rows
    } == {
        ("female", "MX", "mexico-city"),
        ("trans", "HN", "tegucigalpa"),
    }
    mx = next(r for r in rows if r["city_slug"] == "mexico-city")
    assert mx["city_name_en"] == "Mexico City"
    assert mx["city_name_es"] == "Ciudad de México"
    assert mx["country_name_es"] == "México"
    assert ad1 and ad3
