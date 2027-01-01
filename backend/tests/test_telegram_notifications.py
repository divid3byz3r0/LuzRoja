from tests.conftest import auth_headers, complete_profile


def _configure(monkeypatch, app, chat_ids=("111", "222")):
    app.config["TELEGRAM_BOT_TOKEN"] = "test-token"
    app.config["TELEGRAM_ADMIN_CHAT_IDS"] = list(chat_ids)


def _capture(monkeypatch):
    sent = []

    def fake_send(token, chat_id, text, timeout):
        sent.append({"token": token, "chat_id": chat_id, "text": text, "timeout": timeout})
        return True

    monkeypatch.setattr("app.notifications.telegram._send_text", fake_send)
    return sent


def test_telegram_disabled_without_config(monkeypatch, app):
    app.config["TELEGRAM_BOT_TOKEN"] = ""
    app.config["TELEGRAM_ADMIN_CHAT_IDS"] = []
    sent = _capture(monkeypatch)
    from app.notifications.telegram import notify_admins

    notify_admins("hello")
    assert sent == []


def test_contact_form_sends_escaped_telegram_alert(client, app, monkeypatch):
    _configure(monkeypatch, app, chat_ids=("111",))
    sent = _capture(monkeypatch)

    resp = client.post(
        "/api/contact/",
        json={
            "category": "premium",
            "name": "<b>Alice</b>",
            "email": "alice@example.com",
            "message": "I want premium <script>alert(1)</script>",
        },
    )
    assert resp.status_code == 201
    assert len(sent) == 1
    payload = sent[0]
    assert payload["chat_id"] == "111"
    assert "Premium inquiry" in payload["text"]
    assert "alice@example.com" in payload["text"]
    assert "&lt;b&gt;Alice&lt;/b&gt;" in payload["text"]
    assert "<script>" not in payload["text"]
    assert "&lt;script&gt;" in payload["text"]
    assert "/admin" in payload["text"]


def test_verification_selfie_upload_sends_ready_alert(client, app, monkeypatch):
    _configure(monkeypatch, app, chat_ids=("333",))
    sent = _capture(monkeypatch)

    headers = auth_headers("tele-verify")
    client.get("/api/auth/me", headers=headers)
    req = client.post(
        "/api/verification/requests",
        json={"attestation_accepted": True},
        headers=headers,
    ).get_json()
    assert sent == []  # Not alerted on empty request creation.

    patched = client.patch(
        f"/api/verification/requests/{req['id']}",
        json={"selfie_ref": "verification/photo-with-code.jpg"},
        headers=headers,
    )
    assert patched.status_code == 200
    assert len(sent) == 1
    assert req["reference_code"] in sent[0]["text"]
    assert "tele-verify@example.com" in sent[0]["text"]
    assert "Verification ready for review" in sent[0]["text"]

    # Uploading the optional ID afterwards should not send a duplicate alert.
    client.patch(
        f"/api/verification/requests/{req['id']}",
        json={"id_document_ref": "verification/id.jpg"},
        headers=headers,
    )
    assert len(sent) == 1


def test_pending_ad_and_report_send_telegram_alerts(client, app, monkeypatch):
    _configure(monkeypatch, app, chat_ids=("444",))
    sent = _capture(monkeypatch)

    headers = auth_headers("tele-ad-owner", "tele-ad@example.com", "Tele Owner")
    client.get("/api/auth/me", headers=headers)
    complete_profile(client, headers)
    countries = client.get("/api/locations/").get_json()
    mx = next(c for c in countries if c["code"] == "MX")
    city = next(c for c in mx["cities"] if c["slug"] == "mexico-city")
    ad = client.post(
        "/api/ads/",
        json={
            "title": "Review me ad",
            "status": "published",
            "country_code": "MX",
            "city_id": city["id"],
        },
        headers=headers,
    ).get_json()
    assert ad["status"] == "pending_review"
    assert len(sent) == 1
    assert "Ad submitted for review" in sent[0]["text"]
    assert "Review me ad" in sent[0]["text"]

    report = client.post(
        "/api/reports/",
        json={"target_type": "ad", "target_id": ad["id"], "reason": "spam", "details": "looks fake"},
    )
    assert report.status_code == 201
    assert len(sent) == 2
    assert "New content report" in sent[1]["text"]
    assert "spam" in sent[1]["text"]


def test_daily_digest_sends_pending_counts(client, app, monkeypatch):
    _configure(monkeypatch, app, chat_ids=("555",))
    sent = _capture(monkeypatch)

    client.post(
        "/api/contact/",
        json={
            "category": "support",
            "name": "Digest Tester",
            "email": "digest@example.com",
            "message": "Checking the daily digest",
        },
    )
    sent.clear()

    from app.notifications.telegram import notify_daily_digest

    notify_daily_digest()
    assert len(sent) == 1
    text = sent[0]["text"]
    assert "Luz Roja daily digest" in text
    assert "Pending ads:" in text
    assert "Pending media:" in text
    assert "Pending comments:" in text
    assert "Pending verifications:" in text
    assert "Open reports:" in text
    assert "New contact messages: <b>1</b>" in text
    assert "Referral signups (24h):" in text
    assert "/admin" in text
