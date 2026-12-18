from flask.views import MethodView
from flask_smorest import Blueprint
from werkzeug.exceptions import NotFound

from app.comments.schemas import CommentCreateSchema, CommentSchema
from app.extensions import db
from app.models.ad import Ad
from app.models.comment import Comment

blp = Blueprint("Comments", __name__, description="Comment endpoints")


@blp.route("/ads/<uuid:ad_id>")
class AdCommentsResource(MethodView):
    @blp.response(200, CommentSchema(many=True))
    def get(self, ad_id):
        ad = db.session.get(Ad, ad_id)
        if not ad:
            raise NotFound("Ad not found")
        # Public only sees approved comments.
        comments = db.session.scalars(
            db.select(Comment).where(Comment.ad_id == ad.id, Comment.status == "approved").order_by(Comment.created_at.desc())
        ).all()
        return comments

    @blp.arguments(CommentCreateSchema)
    @blp.response(201, CommentSchema)
    def post(self, payload, ad_id):
        ad = db.session.get(Ad, ad_id)
        if not ad:
            raise NotFound("Ad not found")
        # Guest comments are untrusted: store as pending. (Rate limiting/sanitization to be added in middleware/service.)
        comment = Comment(ad_id=ad.id, author_name=payload["author_name"].strip(), body=payload["body"].strip(), status="pending")
        db.session.add(comment)
        db.session.commit()
        return comment
