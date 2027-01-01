from app.extensions import db
from app.models.model import Model
from tests.conftest import auth_headers, complete_profile


def _city_id(client, country="MX", slug="mexico-city"):
    countries = client.get("/api/locations/").get_json()
    c = next(x for x in countries if x["code"] == country)
    return next(x for x in c["cities"] if x["slug"] == slug)["id"]


def _publish(client, uid, *, display_name, title, description="", tags=None, category="female"):
    headers = auth_headers(uid, f"{uid}@example.com", display_name)
    client.get("/api/auth/me", headers=headers)
    complete_profile(client, headers)
    model = db.session.scalar(db.select(Model).where(Model.firebase_uid == uid))
    model.category = category
    model.verification_status = "verified"
    db.session.commit()
    resp = client.post(
        "/api/ads/",
        json={
            "title": title,
            "description": description,
            "services": {"tags": tags or []},
            "status": "published",
            "country_code": "MX",
            "city_id": _city_id(client),
        },
        headers=headers,
    )
    assert resp.status_code == 201, resp.get_json()
    return resp.get_json()


def _search(client, q, **extra):
    params = {"q": q, **extra}
    resp = client.get("/api/ads/", query_string=params)
    assert resp.status_code == 200, resp.get_json()
    return resp.get_json()


def test_text_search_matches_title_description_services_and_model_name(client):
    yordana = _publish(
        client,
        "search-owner-1",
        display_name="Yordana Flow",
        title="Elegant companion",
        description="Available for dinner and guitar music",
        tags=["masaje", "cena"],
    )
    reno = _publish(
        client,
        "search-owner-2",
        display_name="Reno Sky",
        title="100% real photos",
        description="Calm conversation",
        tags=["tour"],
    )

    by_title = _search(client, "elegant")
    assert [a["id"] for a in by_title["items"]] == [yordana["id"]]

    by_description = _search(client, "GUITAR")
    assert [a["id"] for a in by_description["items"]] == [yordana["id"]]

    by_service = _search(client, "masaje")
    assert [a["id"] for a in by_service["items"]] == [yordana["id"]]

    by_model = _search(client, "yordana")
    assert [a["id"] for a in by_model["items"]] == [yordana["id"]]

    # SQL wildcard characters are treated literally.
    percent = _search(client, "%")
    assert [a["id"] for a in percent["items"]] == [reno["id"]]

    # No match still returns the locked ranking contract.
    none = _search(client, "zzzz-not-found")
    assert none == {"items": [], "total": 0, "page": 1, "pageSize": 20}


def test_text_search_respects_pagination_and_location_filters(client):
    ids = []
    for i in range(3):
        ids.append(
            _publish(
                client,
                f"search-page-{i}",
                display_name=f"Model {i}",
                title=f"Shared keyword ad {i}",
                description="common text",
                tags=["shared-tag"],
            )["id"]
        )
    _publish(
        client,
        "search-page-other",
        display_name="Other",
        title="Shared keyword elsewhere",
        description="common text",
        tags=["shared-tag"],
        category="male",
    )

    page1 = _search(client, "shared", pageSize=2, page=1, category="female")
    assert page1["total"] == 3
    assert page1["page"] == 1
    assert page1["pageSize"] == 2
    assert len(page1["items"]) == 2

    page2 = _search(client, "shared", pageSize=2, page=2, category="female")
    assert page2["total"] == 3
    assert len(page2["items"]) == 1
    assert set(a["id"] for a in page1["items"] + page2["items"]) == set(ids)
