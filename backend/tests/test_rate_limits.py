from tests.conftest import auth_headers


def test_rate_limit_uses_forwarded_client_ip(client):
    def send(ip: str):
        return client.post(
            "/api/contact/",
            json={
                "category": "support",
                "name": "Guest",
                "email": "guest@example.com",
                "message": "Hello there support",
            },
            headers={"X-Forwarded-For": ip},
        )

    first_ip = [send("203.0.113.10").status_code for _ in range(6)]
    assert first_ip.count(201) == 5
    assert first_ip[-1] == 429

    # A different client IP must get its own bucket, not inherit the first IP's limit.
    second_ip = [send("203.0.113.20").status_code for _ in range(5)]
    assert second_ip == [201] * 5


def test_authenticated_write_limits_are_per_model(client):
    owner_a = auth_headers("limit-owner-a")
    owner_b = auth_headers("limit-owner-b")
    client.get("/api/auth/me", headers=owner_a)
    client.get("/api/auth/me", headers=owner_b)

    statuses = [
        client.post("/api/ads/", json={"title": f"Flood ad {i}", "status": "draft"}, headers=owner_a).status_code
        for i in range(11)
    ]
    assert statuses[:10] == [201] * 10
    assert statuses[10] == 429

    # Another model behind the same server/proxy IP is unaffected.
    other = client.post("/api/ads/", json={"title": "Other model ad", "status": "draft"}, headers=owner_b)
    assert other.status_code == 201
