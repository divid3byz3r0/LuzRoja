from flask.views import MethodView
from flask_smorest import Blueprint

from app.contact.schemas import ContactMessageCreateSchema, ContactMessageSchema
from app.extensions import db, limiter
from app.models.contact_message import ContactMessage
from app.notifications.telegram import notify_contact_message

blp = Blueprint("Contact", __name__, description="Public contact form")


@blp.route("/")
class ContactMessagesResource(MethodView):
    @blp.arguments(ContactMessageCreateSchema)
    @blp.response(201, ContactMessageSchema)
    @limiter.limit("5 per 10 minutes")
    def post(self, payload):
        message = ContactMessage(
            category=payload["category"],
            name=payload["name"].strip(),
            email=payload["email"].strip().lower(),
            message=payload["message"].strip(),
            status="new",
        )
        db.session.add(message)
        db.session.commit()
        notify_contact_message(message)
        return message
