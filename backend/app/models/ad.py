import uuid
from datetime import datetime

from sqlalchemy import DateTime, ForeignKey, Index, Integer, String, Text
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.extensions import db
from app.models.base import TimestampMixin, UUIDMixin


class Ad(UUIDMixin, TimestampMixin, db.Model):
    __tablename__ = "ads"
    __table_args__ = (Index("ix_ads_location_status", "country_code", "city_id", "status"),)

    model_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("models.id"), nullable=False, index=True)
    title: Mapped[str] = mapped_column(String(160), nullable=False)
    description: Mapped[str] = mapped_column(Text, nullable=False, default="")
    services: Mapped[dict] = mapped_column(JSONB, nullable=False, default=dict)
    tier: Mapped[str] = mapped_column(String(20), nullable=False, default="free", index=True)  # free|silver|gold|platinum
    premium_expires_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True, index=True)
    expires_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True, index=True)
    status: Mapped[str] = mapped_column(String(20), nullable=False, default="draft", index=True)  # draft|pending_review|published|paused|archived
    view_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    country_code: Mapped[str | None] = mapped_column(String(2), ForeignKey("countries.code"), nullable=True, index=True)
    city_id: Mapped[uuid.UUID | None] = mapped_column(UUID(as_uuid=True), ForeignKey("cities.id"), nullable=True, index=True)

    model = relationship("Model", back_populates="ads")
    country = relationship("Country")
    city = relationship("City")
    comments = relationship("Comment", back_populates="ad", cascade="all, delete-orphan")
    premium_grants = relationship("PremiumGrant", back_populates="ad", cascade="all, delete-orphan")
