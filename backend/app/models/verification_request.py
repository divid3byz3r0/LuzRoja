import uuid
from datetime import datetime

from sqlalchemy import Boolean, DateTime, ForeignKey, String, Text
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.extensions import db
from app.models.base import TimestampMixin, UUIDMixin


class VerificationRequest(UUIDMixin, TimestampMixin, db.Model):
    __tablename__ = "verification_requests"

    model_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("models.id"), nullable=False, index=True)
    kind: Mapped[str] = mapped_column(String(20), nullable=False, default="initial")  # initial|reverification
    status: Mapped[str] = mapped_column(String(20), nullable=False, default="pending", index=True)  # pending|approved|rejected
    reference_code: Mapped[str] = mapped_column(String(16), unique=True, nullable=False, index=True)
    id_document_ref: Mapped[str | None] = mapped_column(String(512), nullable=True)
    selfie_ref: Mapped[str | None] = mapped_column(String(512), nullable=True)
    attestation_accepted: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    consent_version: Mapped[str | None] = mapped_column(String(32), nullable=True)
    reviewed_by_admin_id: Mapped[uuid.UUID | None] = mapped_column(UUID(as_uuid=True), ForeignKey("models.id"), nullable=True)
    reviewed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    decision_note: Mapped[str | None] = mapped_column(Text, nullable=True)
    expires_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    model = relationship("Model", foreign_keys=[model_id])
    reviewed_by_admin = relationship("Model", foreign_keys=[reviewed_by_admin_id])
