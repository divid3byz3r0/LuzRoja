from __future__ import annotations

from dataclasses import dataclass
from functools import wraps
from typing import Any, Callable

from flask import current_app, g, request
from werkzeug.exceptions import Forbidden, Unauthorized

from app.extensions import db
from app.models.model import Model

_firebase_initialized = False


@dataclass
class AuthIdentity:
    uid: str
    email: str | None
    name: str | None
    claims: dict[str, Any]


def _init_firebase() -> None:
    global _firebase_initialized
    if _firebase_initialized:
        return
    import firebase_admin
    from firebase_admin import credentials

    cred_path = current_app.config.get("FIREBASE_CREDENTIALS_FILE")
    project_id = current_app.config.get("FIREBASE_PROJECT_ID")
    options = {"projectId": project_id} if project_id else None
    if not firebase_admin._apps:
        if cred_path:
            cred = credentials.Certificate(cred_path)
            firebase_admin.initialize_app(cred, options)
        else:
            # Allows GOOGLE_APPLICATION_CREDENTIALS / default env in managed setups.
            firebase_admin.initialize_app(options=options)
    _firebase_initialized = True


def verify_firebase_token(id_token: str) -> AuthIdentity:
    _init_firebase()
    from firebase_admin import auth as firebase_auth

    decoded = firebase_auth.verify_id_token(id_token)
    return AuthIdentity(
        uid=decoded["uid"],
        email=decoded.get("email"),
        name=decoded.get("name") or decoded.get("email"),
        claims=decoded,
    )


def get_or_create_model(identity: AuthIdentity) -> Model:
    model = db.session.scalar(db.select(Model).where(Model.firebase_uid == identity.uid))
    if model:
        # Keep profile in sync with identity basics.
        if identity.email and model.email != identity.email:
            model.email = identity.email
        if identity.name and not model.display_name:
            model.display_name = identity.name
        db.session.commit()
        return model

    email = identity.email or f"{identity.uid}@firebase.local"
    display_name = identity.name or (identity.email.split("@")[0] if identity.email else "Model")
    model = Model(firebase_uid=identity.uid, email=email, display_name=display_name, role="model", is_admin=False)
    db.session.add(model)
    db.session.commit()
    return model


def firebase_auth_required(fn: Callable):
    @wraps(fn)
    def wrapper(*args, **kwargs):
        auth_header = request.headers.get("Authorization", "")
        if not auth_header.startswith("Bearer "):
            raise Unauthorized("Missing Bearer token")
        token = auth_header.split(" ", 1)[1].strip()
        if not token:
            raise Unauthorized("Missing Bearer token")
        try:
            identity = verify_firebase_token(token)
        except Exception as exc:  # firebase_admin raises multiple types
            raise Unauthorized("Invalid or expired token") from exc
        g.auth_identity = identity
        g.current_model = get_or_create_model(identity)
        return fn(*args, **kwargs)

    return wrapper


def admin_required(fn: Callable):
    @wraps(fn)
    @firebase_auth_required
    def wrapper(*args, **kwargs):
        model: Model = g.current_model
        if not (model.is_admin or model.role == "admin"):
            raise Forbidden("Admin access required")
        return fn(*args, **kwargs)

    return wrapper
