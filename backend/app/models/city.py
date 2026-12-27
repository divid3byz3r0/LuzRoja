import uuid

from sqlalchemy import Boolean, ForeignKey, String, UniqueConstraint
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.extensions import db
from app.models.base import TimestampMixin, UUIDMixin


class City(UUIDMixin, TimestampMixin, db.Model):
    __tablename__ = "cities"
    __table_args__ = (UniqueConstraint("country_code", "slug", name="uq_cities_country_slug"),)

    country_code: Mapped[str] = mapped_column(String(2), ForeignKey("countries.code"), nullable=False, index=True)
    slug: Mapped[str] = mapped_column(String(80), nullable=False)
    name_en: Mapped[str] = mapped_column(String(120), nullable=False)
    name_es: Mapped[str] = mapped_column(String(120), nullable=False)
    is_active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)

    country = relationship("Country", back_populates="cities")
