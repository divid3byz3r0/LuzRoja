import uuid

from sqlalchemy import ForeignKey, Integer, String
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.extensions import db
from app.models.base import TimestampMixin, UUIDMixin


class Media(UUIDMixin, TimestampMixin, db.Model):
    __tablename__ = "media"

    model_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("models.id"), nullable=False, index=True)
    type: Mapped[str] = mapped_column(String(10), nullable=False)  # photo|video
    url: Mapped[str] = mapped_column(String(1024), nullable=False)
    thumbnail_url: Mapped[str | None] = mapped_column(String(1024), nullable=True)
    position: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    perceptual_hash: Mapped[str | None] = mapped_column(String(64), nullable=True, index=True)
    status: Mapped[str] = mapped_column(String(20), nullable=False, default="pending", server_default="pending", index=True)
    processing_status: Mapped[str] = mapped_column(
        String(20), nullable=False, default="processed", server_default="processed", index=True
    )  # queued|processing|processed|failed
    processing_error: Mapped[str | None] = mapped_column(String(500), nullable=True)

    model = relationship("Model", back_populates="media")
