from flask import g, request
from flask.views import MethodView
from flask_smorest import Blueprint
from werkzeug.exceptions import Forbidden, NotFound

from app.auth.firebase import firebase_auth_required
from app.comments.schemas import CommentCreateSchema, CommentReplySchema, CommentSchema
from app.comments.service import sanitize_comment_body
from app.extensions import db, limiter
from app.models.ad import Ad
from app.models.comment import Comment
from app.models.model import Model

blp = Blueprint("Comments", __name__, description="Comment endpoints")


def _load_ad(ad_id) -> Ad:
    ad = db.session.get(Ad, ad_id)
    if not ad:
        raise NotFound("Ad not found")
    return ad


@blp.route("/ads/<uuid:ad_id>")
class AdCommentsResource(MethodView):
    @blp.response(200, CommentSchema(many=True))
    def get(self, ad_id):
        ad = _load_ad(ad_id)
        owner = db.session.get(Model, ad.model_id)
        if owner and getattr(owner, "account_status", "active") != "active":
            return []
        # Public only sees approved comments.
        return db.session.scalars(
            db.select(Comment)
            .where(Comment.ad_id == ad.id, Comment.status == "approved")
            .order_by(Comment.created_at.desc())
        ).all()

    @blp.arguments(CommentCreateSchema)
    @blp.response(201, CommentSchema)
    @limiter.limit("10 per minute")
    def post(self, payload, ad_id):
        ad = _load_ad(ad_id)
        body = sanitize_comment_body(payload["body"])
        if not body:
            raise Forbidden("Comment body is empty after sanitization")
        # Guest comments are untrusted: store as pending moderation.
        comment = Comment(
            ad_id=ad.id,
            author_name=sanitize_comment_body(payload["author_name"])[:80],
            body=body,
            status="pending",
        )
        db.session.add(comment)
        db.session.commit()
        return comment


@blp.route("/ads/<uuid:ad_id>/reply")
class AdReplyResource(MethodView):
    @firebase_auth_required
    @blp.arguments(CommentReplySchema)
    @blp.response(201, CommentSchema)
    @limiter.limit("30 per minute")
    def post(self, payload, ad_id):
        ad = _load_ad(ad_id)
        model = g.current_model
        if str(ad.model_id) != str(model.id) and not (model.is_admin or model.role == "admin"):
            raise Forbidden("Only the ad owner can reply")
        body = sanitize_comment_body(payload["body"])
        comment = Comment(
            ad_id=ad.id,
            model_id=model.id,
            author_name=model.display_name,
            body=body,
            status="approved",
        )
        db.session.add(comment)
        db.session.commit()
        return comment
