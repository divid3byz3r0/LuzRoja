from __future__ import annotations

import json
from dataclasses import dataclass
from functools import wraps
from typing import Any, Callable
from urllib.parse import unquote

from flask import current_app, g, request
from sqlalchemy.exc import IntegrityError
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
        name=decoded.get("name") or None,
        claims=decoded,
    )


def _email_is_verified(identity: AuthIdentity) -> bool:
    return identity.claims.get("email_verified") is True


ACQUISITION_FIELDS = (
    "utm_source",
    "utm_medium",
    "utm_campaign",
    "utm_content",
    "utm_term",
    "ref",
    "referrer",
    "landing_path",
    "captured_at",
)


def _acquisition_from_request() -> dict[str, str]:
    """Parse the first-touch attribution payload injected by the Angular client."""
    raw = request.headers.get("X-Acquisition", "").strip()
    if not raw:
        return {}
    try:
        data = json.loads(unquote(raw))
    except (TypeError, ValueError):
        return {}
    if not isinstance(data, dict):
        return {}
    result: dict[str, str] = {}
    for field in ACQUISITION_FIELDS:
        value = data.get(field)
        if not isinstance(value, str):
            continue
        cleaned = value.strip()[:500]
        if cleaned:
            result[field] = cleaned
    return result


def _resolve_referrer(acquisition: dict[str, str] | None) -> Model | None:
    code = ((acquisition or {}).get("ref") or "").strip().upper()
    if not code:
        return None
    return db.session.scalar(db.select(Model).where(Model.referral_code == code))


def require_verified_email() -> None:
    """Block high-impact actions for accounts that have not verified their email."""
    model = getattr(g, "current_model", None)
    if model and (model.is_admin or model.role == "admin"):
        return
    identity = getattr(g, "auth_identity", None)
    if identity is None or not _email_is_verified(identity):
        raise Forbidden("Please verify your email address before performing this action")


def _apply_acquisition(model: Model, acquisition: dict[str, str]) -> None:
    if acquisition and not (model.acquisition or {}):
        model.acquisition = acquisition
    if model.referred_by_model_id is None:
        ref = ((model.acquisition or {}).get("ref") or (acquisition or {}).get("ref") or "").strip().upper()
        if ref:
            referrer = _resolve_referrer({"ref": ref})
            if referrer and referrer.id != model.id:
                model.referred_by_model_id = referrer.id


def _link_existing_email_model(
    model: Model, identity: AuthIdentity, acquisition: dict[str, str] | None = None
) -> Model:
    if not _email_is_verified(identity):
        raise Unauthorized("Email is not verified; cannot link existing account")
    model.firebase_uid = identity.uid
    if identity.name and not model.display_name:
        model.display_name = identity.name
    _apply_acquisition(model, acquisition or {})
    db.session.commit()
    return model


def get_or_create_model(identity: AuthIdentity) -> Model:
    acquisition = _acquisition_from_request()
    # 1) Normal path: lookup by Firebase UID.
    model = db.session.scalar(db.select(Model).where(Model.firebase_uid == identity.uid))
    if model:
        # Keep profile in sync with identity basics.
        if identity.email and model.email != identity.email:
            existing_by_email = db.session.scalar(
                db.select(Model).where(Model.email == identity.email, Model.id != model.id)
            )
            if not existing_by_email:
                model.email = identity.email
        if identity.name and (
            not model.display_name
            or model.display_name == model.email
            or model.display_name == model.email.split("@")[0]
        ):
            model.display_name = identity.name
        _apply_acquisition(model, acquisition)
        db.session.commit()
        return model

    # 2) Existing local model with the same email but a different Firebase UID
    #    (e.g. Firebase project recreated or provider account re-linked).
    if identity.email:
        model_by_email = db.session.scalar(db.select(Model).where(Model.email == identity.email))
        if model_by_email:
            return _link_existing_email_model(model_by_email, identity, acquisition)

    # 3) New model creation (with race-condition handling on unique constraints).
    email = identity.email or f"{identity.uid}@firebase.local"
    display_name = identity.name or (identity.email.split("@")[0] if identity.email else "Model")
    referrer = _resolve_referrer(acquisition)
    model = Model(
        firebase_uid=identity.uid,
        email=email,
        display_name=display_name,
        role="model",
        is_admin=False,
        acquisition=acquisition,
        referred_by_model_id=referrer.id if referrer else None,
    )
    db.session.add(model)
    try:
        db.session.commit()
        return model
    except IntegrityError:
        db.session.rollback()
        model = db.session.scalar(db.select(Model).where(Model.firebase_uid == identity.uid))
        if model:
            _apply_acquisition(model, acquisition)
            db.session.commit()
            return model
        if identity.email:
            model_by_email = db.session.scalar(db.select(Model).where(Model.email == identity.email))
            if model_by_email:
                return _link_existing_email_model(model_by_email, identity, acquisition)
        raise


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
        model = get_or_create_model(identity)
        if getattr(model, "account_status", "active") != "active":
            raise Forbidden("Account suspended")
        g.current_model = model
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
