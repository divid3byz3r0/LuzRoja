import os
import sys
import uuid

import pytest
from sqlalchemy import create_engine, text
from sqlalchemy.engine import make_url

# Allow `import app...` when running pytest from repo root or backend dir.
BACKEND_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
if BACKEND_DIR not in sys.path:
    sys.path.insert(0, BACKEND_DIR)

from app.config import Config  # noqa: E402
from app.auth.firebase import AuthIdentity  # noqa: E402


@pytest.fixture(scope="session")
def flask_app():
    base_url = make_url(Config.SQLALCHEMY_DATABASE_URI)
    schema = f"luzroja_test_{uuid.uuid4().hex[:8]}"
    admin_engine = create_engine(base_url)
    with admin_engine.begin() as conn:
        conn.execute(text(f'CREATE SCHEMA "{schema}"'))

    test_url = base_url.update_query_dict({"options": f"-csearch_path={schema}"})
    url_str = test_url.render_as_string(hide_password=False)

    class TestConfig(Config):
        TESTING = True
        SQLALCHEMY_DATABASE_URI = url_str
        BUNNY_PRIVATE_STORAGE_ZONE = "test-private"
        BUNNY_PRIVATE_STORAGE_PASSWORD = "test-private-password"
        BUNNY_PRIVATE_STORAGE_REGION = "ny"

    from app import create_app
    from app.extensions import db
    from app.locations.seed import seed_locations

    app = create_app(TestConfig)
    with app.app_context():
        db.create_all()
        seed_locations(db.session)

    yield app

    with app.app_context():
        db.session.remove()
        db.engine.dispose()
    with admin_engine.begin() as conn:
        conn.execute(text(f'DROP SCHEMA "{schema}" CASCADE'))
    admin_engine.dispose()


@pytest.fixture()
def app(flask_app):
    from app.extensions import db, limiter

    limiter.reset()
    ctx = flask_app.app_context()
    ctx.push()
    try:
        db.session.execute(
            text(
                "TRUNCATE TABLE admin_audit_log, premium_grants, verification_requests, "
                "comments, media, ads, models CASCADE"
            )
        )
        db.session.commit()
        yield flask_app
    finally:
        db.session.remove()
        ctx.pop()


@pytest.fixture()
def client(app, monkeypatch):
    import app.auth.firebase as firebase_module

    def fake_verify(id_token: str) -> AuthIdentity:
        parts = id_token.split("|")
        uid = parts[0]
        email = parts[1] if len(parts) > 1 else f"{uid}@example.com"
        name = parts[2] if len(parts) > 2 else uid.title()
        verified = not (len(parts) > 3 and parts[3] == "unverified")
        return AuthIdentity(uid=uid, email=email, name=name, claims={"email_verified": verified})

    monkeypatch.setattr(firebase_module, "verify_firebase_token", fake_verify)
    return app.test_client()


def auth_headers(uid: str, email: str | None = None, name: str | None = None) -> dict:
    email = email or f"{uid}@example.com"
    name = name or uid.title()
    return {"Authorization": f"Bearer {uid}|{email}|{name}"}


def complete_profile(
    client,
    headers: dict,
    email: str = "contact@example.com",
    phone: str = "+525500000000",
) -> dict:
    resp = client.patch(
        "/api/auth/me",
        json={"contact_email": email, "phone_number": phone},
        headers=headers,
    )
    assert resp.status_code == 200, resp.get_json()
    return resp.get_json()
