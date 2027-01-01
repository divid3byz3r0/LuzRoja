import secrets

from flask import current_app, g
from flask.views import MethodView
from flask_smorest import Blueprint
from werkzeug.exceptions import BadRequest, Conflict, Forbidden, NotFound, ServiceUnavailable

from app.auth.firebase import firebase_auth_required, require_verified_email
from app.extensions import db, limiter
from app.models.verification_request import VerificationRequest
from app.notifications.telegram import notify_verification_ready
from app.verification import service as verification_service
from app.verification.schemas import (
    VerificationRequestCreateSchema,
    VerificationRequestSchema,
    VerificationRequestUpdateSchema,
    VerificationUploadSignResponseSchema,
    VerificationUploadSignSchema,
)

blp = Blueprint("Verification", __name__, description="Model verification requests")


def _new_reference_code() -> str:
    alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"
    for _ in range(10):
        code = "".join(secrets.choice(alphabet) for _ in range(8))
        if not db.session.scalar(db.select(VerificationRequest).where(VerificationRequest.reference_code == code)):
            return code
    raise RuntimeError("Could not generate unique verification code")


@blp.route("/requests")
class VerificationRequestsResource(MethodView):
    @firebase_auth_required
    @blp.response(200, VerificationRequestSchema(many=True))
    def get(self):
        return db.session.scalars(
            db.select(VerificationRequest)
            .where(VerificationRequest.model_id == g.current_model.id)
            .order_by(VerificationRequest.created_at.desc())
        ).all()

    @firebase_auth_required
    @blp.arguments(VerificationRequestCreateSchema)
    @blp.response(201, VerificationRequestSchema)
    @limiter.limit("10 per hour")
    def post(self, payload):
        require_verified_email()
        if payload.get("attestation_accepted") is not True:
            raise BadRequest("Attestation (18+ / record-keeping consent) must be accepted")

        pending = db.session.scalar(
            db.select(VerificationRequest).where(
                VerificationRequest.model_id == g.current_model.id,
                VerificationRequest.status == "pending",
            )
        )
        if pending:
            raise Conflict("A verification request is already pending")

        request = VerificationRequest(
            model_id=g.current_model.id,
            kind="initial",
            status="pending",
            reference_code=_new_reference_code(),
            attestation_accepted=True,
            consent_version=payload.get("consent_version", "v1"),
        )
        db.session.add(request)
        if g.current_model.verification_status != "verified":
            g.current_model.verification_status = "pending"
        db.session.commit()
        return request


@blp.route("/requests/<uuid:request_id>")
class VerificationRequestResource(MethodView):
    @firebase_auth_required
    @blp.arguments(VerificationRequestUpdateSchema)
    @blp.response(200, VerificationRequestSchema)
    def patch(self, payload, request_id):
        request = db.session.get(VerificationRequest, request_id)
        if not request:
            raise NotFound("Verification request not found")
        if str(request.model_id) != str(g.current_model.id):
            raise Forbidden("You do not own this verification request")
        if request.status != "pending":
            raise BadRequest("Only pending verification requests can be updated")
        had_selfie = bool(request.selfie_ref)
        for field in ["id_document_ref", "selfie_ref", "attestation_accepted", "consent_version"]:
            if field in payload:
                setattr(request, field, payload[field])
        db.session.commit()
        if not had_selfie and request.selfie_ref:
            notify_verification_ready(request, g.current_model)
        return request


@blp.route("/upload-sign")
class VerificationUploadSignResource(MethodView):
    @firebase_auth_required
    @blp.arguments(VerificationUploadSignSchema)
    @blp.response(200, VerificationUploadSignResponseSchema)
    @limiter.limit("20 per minute")
    def post(self, payload):
        """Sign a private verification upload. Files must never enter the public pull zone."""
        require_verified_email()
        pending = db.session.scalar(
            db.select(VerificationRequest).where(
                VerificationRequest.model_id == g.current_model.id,
                VerificationRequest.status == "pending",
            )
        )
        if not pending:
            raise BadRequest("Create a verification request before uploading documents")
        try:
            upload = verification_service.create_private_upload(
                model_id=str(g.current_model.id),
                filename=payload["filename"],
                content_type=payload["content_type"],
                storage_zone=current_app.config.get("BUNNY_PRIVATE_STORAGE_ZONE"),
                storage_password=current_app.config.get("BUNNY_PRIVATE_STORAGE_PASSWORD"),
                storage_region=current_app.config.get("BUNNY_PRIVATE_STORAGE_REGION", "de"),
            )
        except RuntimeError as exc:
            raise ServiceUnavailable(str(exc)) from exc
        return {
            "upload_url": upload.upload_url,
            "method": upload.method,
            "headers": upload.headers,
            "storage_key": upload.storage_key,
            "expires_in": upload.expires_in,
        }
