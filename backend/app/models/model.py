from sqlalchemy import Boolean, String
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.extensions import db
from app.models.base import TimestampMixin, UUIDMixin


class Model(UUIDMixin, TimestampMixin, db.Model):
    __tablename__ = "models"

    firebase_uid: Mapped[str] = mapped_column(String(128), unique=True, nullable=False, index=True)
    email: Mapped[str] = mapped_column(String(320), unique=True, nullable=False, index=True)
    display_name: Mapped[str] = mapped_column(String(120), nullable=False)
    role: Mapped[str] = mapped_column(String(20), nullable=False, default="model")
    is_admin: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    physical: Mapped[dict] = mapped_column(JSONB, nullable=False, default=dict)

    ads = relationship("Ad", back_populates="model", cascade="all, delete-orphan")
