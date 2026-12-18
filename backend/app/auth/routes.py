from flask import g
from flask.views import MethodView
from flask_smorest import Blueprint

from app.auth.firebase import firebase_auth_required

blp = Blueprint("Auth", __name__, description="Auth/profile endpoints")


@blp.route("/me")
class MeResource(MethodView):
    @firebase_auth_required
    def get(self):
        model = g.current_model
        return {
            "id": str(model.id),
            "firebase_uid": model.firebase_uid,
            "email": model.email,
            "display_name": model.display_name,
            "role": model.role,
            "is_admin": model.is_admin,
        }
