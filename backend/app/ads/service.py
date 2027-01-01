from __future__ import annotations

from datetime import datetime, timedelta, timezone

from sqlalchemy import Integer, Text, case, cast, desc, func, or_, select, update
from sqlalchemy.orm import selectinload

from app.extensions import db
from app.models.ad import Ad
from app.models.city import City
from app.models.comment import Comment
from app.models.country import Country
from app.models.model import Model

TIER_WEIGHT = {
    "free": 0,
    "silver": 10,
    "gold": 20,
    "platinum": 30,
}

USER_EDITABLE_STATUSES = ("draft", "published", "paused", "archived", "expired")
FREE_AD_TTL_DAYS = 3


def _normalize_pagination(page: int, page_size: int) -> tuple[int, int]:
    page = max(1, int(page or 1))
    page_size = min(100, max(1, int(page_size or 20)))
    return page, page_size


def cover_image_url(ad: Ad) -> str | None:
    model = getattr(ad, "model", None)
    if not model or getattr(model, "account_status", "active") != "active":
        return None
    media = [
        m
        for m in (getattr(model, "media", None) or [])
        if getattr(m, "status", "approved") == "approved"
        and getattr(m, "processing_status", "processed") == "processed"
    ]
    photos = sorted((m for m in media if m.type == "photo"), key=lambda m: (m.position or 0))
    if photos:
        return photos[0].url
    videos = sorted((m for m in media if m.type == "video"), key=lambda m: (m.position or 0))
    for video in videos:
        if video.thumbnail_url:
            return video.thumbnail_url
    return None


def serialize_ad(ad: Ad, lang: str = "en") -> dict:
    """Public ad representation (shared by ranking and CRUD responses)."""
    name_key = "name_es" if lang == "es" else "name_en"
    model = getattr(ad, "model", None)
    city = getattr(ad, "city", None)
    country = getattr(ad, "country", None)
    city_id = getattr(ad, "city_id", None)
    return {
        "id": str(ad.id),
        "model_id": str(ad.model_id),
        "model_display_name": getattr(model, "display_name", None) if model else None,
        "title": ad.title,
        "description": ad.description,
        "services": ad.services or {},
        "tier": ad.tier,
        "premium_expires_at": ad.premium_expires_at,
        "expires_at": getattr(ad, "expires_at", None),
        "status": ad.status,
        "view_count": ad.view_count,
        "created_at": ad.created_at,
        "updated_at": ad.updated_at,
        "country_code": getattr(ad, "country_code", None),
        "city_id": str(city_id) if city_id else None,
        "city_name": getattr(city, name_key, None) if city else None,
        "city_slug": getattr(city, "slug", None) if city else None,
        "country_name": getattr(country, name_key, None) if country else None,
        "category": getattr(model, "category", None) if model else None,
        "verified": bool(model and getattr(model, "verification_status", None) == "verified"),
        "cover_image_url": cover_image_url(ad),
        "model_physical": (getattr(model, "physical", None) or {}) if model else {},
    }


def get_ranked_ads(
    *,
    page: int = 1,
    page_size: int = 20,
    status: str = "published",
    tier: str | None = None,
    category: str | None = None,
    country: str | None = None,
    city: str | None = None,
    service: str | None = None,
    q: str | None = None,
    height_min: int | None = None,
    height_max: int | None = None,
    lang: str = "en",
) -> dict:
    """Return ranked ads with locked contract: {items, total, page, pageSize}."""
    page, page_size = _normalize_pagination(page, page_size)
    now = datetime.now(timezone.utc)

    comment_count = (
        select(Comment.ad_id, func.count(Comment.id).label("comment_count"))
        .where(Comment.status == "approved")
        .group_by(Comment.ad_id)
        .subquery()
    )

    tier_weight = case(*[(Ad.tier == k, v) for k, v in TIER_WEIGHT.items()], else_=0)
    is_premium_active = case((Ad.premium_expires_at.is_not(None) & (Ad.premium_expires_at > now), 1), else_=0)
    # Small boost for remaining premium time (capped), in days.
    premium_days_remaining = case(
        (Ad.premium_expires_at.is_not(None) & (Ad.premium_expires_at > now), func.greatest(func.extract("epoch", Ad.premium_expires_at - now) / 86400.0, 0)),
        else_=0.0,
    )

    base = (
        select(Ad)
        .join(Model, Model.id == Ad.model_id)
        .outerjoin(City, City.id == Ad.city_id)
        .outerjoin(Country, Country.code == Ad.country_code)
        .outerjoin(comment_count, comment_count.c.ad_id == Ad.id)
        .options(selectinload(Ad.model).selectinload(Model.media), selectinload(Ad.city), selectinload(Ad.country))
    )
    if status:
        base = base.where(Ad.status == status)
    if tier:
        base = base.where(Ad.tier == tier)
    if category:
        base = base.where(Model.category == category)
    if country:
        base = base.where(Ad.country_code == country.strip().upper())
    if city:
        base = base.where(City.slug == city.strip().lower())
    base = base.where(Model.account_status == "active")
    if service:
        base = base.where(Ad.services.contains({"tags": [service.strip().lower()]}))
    if q and q.strip():
        term = q.strip()
        pattern = f"%{term.replace('\\', '\\\\').replace('%', '\\%').replace('_', '\\_')}%"
        base = base.where(
            or_(
                Ad.title.ilike(pattern, escape="\\"),
                Ad.description.ilike(pattern, escape="\\"),
                cast(Ad.services["tags"], Text).ilike(pattern, escape="\\"),
                Model.display_name.ilike(pattern, escape="\\"),
            )
        )
    if height_min is not None:
        base = base.where(cast(Model.physical["height_cm"].astext, Integer) >= height_min)
    if height_max is not None:
        base = base.where(cast(Model.physical["height_cm"].astext, Integer) <= height_max)

    total = db.session.scalar(select(func.count()).select_from(base.subquery())) or 0

    rank_score = (
        (tier_weight * 1000)
        + (is_premium_active * 100)
        + (func.least(premium_days_remaining, 30) * 2)
        + (func.coalesce(comment_count.c.comment_count, 0) * 3)
        + (func.coalesce(Ad.view_count, 0) * 0.1)
    )

    stmt = (
        base.add_columns(func.coalesce(comment_count.c.comment_count, 0).label("comment_count"))
        .order_by(desc(rank_score), desc(Ad.created_at), desc(Ad.id))
        .limit(page_size)
        .offset((page - 1) * page_size)
    )

    rows = db.session.execute(stmt).all()
    items = [serialize_ad(ad, lang=lang) for ad, _comment_count in rows]

    return {"items": items, "total": int(total), "page": page, "pageSize": page_size}


def validate_location(country_code: str | None, city_id) -> tuple[Country | None, City | None]:
    """Validate optional country/city pair. Raises ValueError when inconsistent."""
    country_code = (country_code or "").strip().upper() or None
    if not country_code and not city_id:
        return None, None
    if not country_code or not city_id:
        raise ValueError("Both country_code and city_id are required together")

    country = db.session.get(Country, country_code)
    if not country or not country.is_active:
        raise ValueError("Invalid or inactive country")
    city = db.session.get(City, city_id)
    if not city or not city.is_active:
        raise ValueError("Invalid or inactive city")
    if city.country_code != country.code:
        raise ValueError("City does not belong to the selected country")
    return country, city


def apply_publication_policy(ad: Ad, model: Model, requested_status: str) -> str:
    """Apply verification/location gating; returns the effective status."""
    if requested_status not in USER_EDITABLE_STATUSES:
        raise ValueError("Invalid status")
    if requested_status != "published":
        return requested_status

    if not ad.country_code or not ad.city_id:
        raise ValueError("Country and city are required to publish an ad")
    if not model.category:
        raise ValueError("Model category is required to publish an ad")
    if not model.phone_number:
        raise ValueError("Phone number is required to publish an ad")
    if model.verification_status != "verified":
        return "pending_review"
    return "published"


def apply_free_ad_expiry(ad: Ad, previous_status: str | None = None, now: datetime | None = None) -> None:
    """Set the 3-day free-ad expiry when a free ad becomes/stays published."""
    if ad.tier != "free" or ad.status != "published":
        return
    now = now or datetime.now(timezone.utc)
    if previous_status != "published" or ad.expires_at is None:
        ad.expires_at = now + timedelta(days=FREE_AD_TTL_DAYS)


def expire_free_ads(now: datetime | None = None) -> int:
    now = now or datetime.now(timezone.utc)
    stmt = (
        update(Ad)
        .where(Ad.tier == "free")
        .where(Ad.status == "published")
        .where(Ad.expires_at.is_not(None))
        .where(Ad.expires_at <= now)
        .values(status="expired")
    )
    result = db.session.execute(stmt)
    db.session.commit()
    return int(result.rowcount or 0)


def demote_expired_premium_ads(now: datetime | None = None) -> int:
    now = now or datetime.now(timezone.utc)
    stmt = (
        update(Ad)
        .where(Ad.tier != "free")
        .where(Ad.premium_expires_at.is_not(None))
        .where(Ad.premium_expires_at <= now)
        .values(
            tier="free",
            premium_expires_at=None,
            expires_at=now + timedelta(days=FREE_AD_TTL_DAYS),
        )
    )
    result = db.session.execute(stmt)
    db.session.commit()
    return int(result.rowcount or 0)
