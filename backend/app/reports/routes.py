from flask.views import MethodView
from flask_smorest import Blueprint
from werkzeug.exceptions import NotFound

from app.extensions import db, limiter
from app.models.ad import Ad
from app.models.comment import Comment
from app.models.report import Report
from app.notifications.telegram import notify_report
from app.reports.schemas import ReportCreateSchema, ReportSchema

blp = Blueprint("Reports", __name__, description="Public content reports")


@blp.route("/")
class ReportsResource(MethodView):
    @blp.arguments(ReportCreateSchema)
    @blp.response(201, ReportSchema)
    @limiter.limit("10 per minute")
    def post(self, payload):
        if payload["target_type"] == "ad":
            if not db.session.get(Ad, payload["target_id"]):
                raise NotFound("Ad not found")
        else:
            if not db.session.get(Comment, payload["target_id"]):
                raise NotFound("Comment not found")

        report = Report(
            target_type=payload["target_type"],
            target_id=payload["target_id"],
            reason=payload["reason"],
            details=(payload.get("details") or "").strip() or None,
            reporter_name=(payload.get("reporter_name") or "").strip() or None,
            reporter_email=payload.get("reporter_email"),
            status="open",
        )
        db.session.add(report)
        db.session.commit()
        notify_report(report)
        return report
