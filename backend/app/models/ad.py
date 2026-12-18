import uuid
from datetime import datetime

from sqlalchemy import DateTime, ForeignKey, Integer, String, Text
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.extensions import db
from app.models.base import TimestampMixin, UUIDMixin


class Ad(UUIDMixin, TimestampMixin, db.Model):
    __tablename__ = "ads"

    model_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("models.id"), nullable=False, index=True)
    title: Mapped[str] = mapped_column(String(160), nullable=False)
    description: Mapped[str] = mapped_column(Text, nullable=False, default="")
    services: Mapped[dict] = mapped_column(JSONB, nullable=False, default=dict)
    tier: Mapped[str] = mapped_column(String(20), nullable=False, default="free", index=True)  # free|silver|gold|platinum
    premium_expires_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True, index=True)
    status: Mapped[str] = mapped_column(String(20), nullable=False, default="draft", index=True)  # draft|published|paused|archived
    view_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0)

    model = relationship("Model", back_populates="ads")
    media = relationship("Media", back_populates="ad", cascade="all, delete-orphan")
    comments = relationship("Comment", back_populates="ad", cascade="all, delete-orphan")
    premium_grants = relationship("PremiumGrant", back_populates="ad", cascade="all, delete-orphan")
