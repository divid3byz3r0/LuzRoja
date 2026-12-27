from flask import g
from flask.views import MethodView
from flask_smorest import Blueprint

from app.auth.firebase import firebase_auth_required
from app.auth.schemas import ProfileSchema, ProfileUpdateSchema
from app.extensions import db

blp = Blueprint("Auth", __name__, description="Auth/profile endpoints")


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
        db.session.commit()
        return model
