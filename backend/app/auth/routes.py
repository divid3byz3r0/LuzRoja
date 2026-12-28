import re

from flask import g
from flask.views import MethodView
from flask_smorest import Blueprint
from werkzeug.exceptions import BadRequest

from app.auth.firebase import firebase_auth_required
from app.auth.schemas import ProfileSchema, ProfileUpdateSchema
from app.extensions import db

blp = Blueprint("Auth", __name__, description="Auth/profile endpoints")

_E164_RE = re.compile(r"^\+[1-9]\d{7,14}$")


def normalize_phone_number(raw: str | None) -> str | None:
    if raw is None:
        return None
    cleaned = re.sub(r"[^\d+]", "", raw.strip())
    if not cleaned:
        return None
    if not _E164_RE.fullmatch(cleaned):
        raise BadRequest("Phone number must be in international E.164 format (e.g. +525512345678)")
    return cleaned


@blp.route("/me")
class MeResource(MethodView):
    @firebase_auth_required
    @blp.response(200, ProfileSchema)
    def get(self):
        return g.current_model

    @firebase_auth_required
    @blp.arguments(ProfileUpdateSchema)
    @blp.response(200, ProfileSchema)
    def patch(self, payload):
        model = g.current_model
        for field in ["display_name", "category", "physical"]:
            if field in payload:
                setattr(model, field, payload[field])
        if "contact_email" in payload:
            model.contact_email = payload["contact_email"].strip().lower()
        if "phone_number" in payload:
            new_phone = normalize_phone_number(payload["phone_number"])
            if new_phone != model.phone_number:
                model.phone_verified_at = None
            model.phone_number = new_phone
        db.session.commit()
        return model
