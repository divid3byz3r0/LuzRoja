from __future__ import annotations

from datetime import datetime, timezone

from sqlalchemy import case, desc, func, select, update

from app.extensions import db
from app.models.ad import Ad
from app.models.comment import Comment

TIER_WEIGHT = {
    "free": 0,
    "silver": 10,
    "gold": 20,
    "platinum": 30,
}


def _normalize_pagination(page: int, page_size: int) -> tuple[int, int]:
    page = max(1, int(page or 1))
    page_size = min(100, max(1, int(page_size or 20)))
    return page, page_size


def get_ranked_ads(*, page: int = 1, page_size: int = 20, status: str = "published", tier: str | None = None) -> dict:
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

    base = select(Ad).outerjoin(comment_count, comment_count.c.ad_id == Ad.id)
    if status:
        base = base.where(Ad.status == status)
    if tier:
        base = base.where(Ad.tier == tier)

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
    items = []
    for ad, _comment_count in rows:
        items.append(
            {
                "id": str(ad.id),
                "model_id": str(ad.model_id),
                "title": ad.title,
                "description": ad.description,
                "services": ad.services or {},
                "tier": ad.tier,
                "premium_expires_at": ad.premium_expires_at,
                "status": ad.status,
                "view_count": ad.view_count,
                "created_at": ad.created_at,
                "updated_at": ad.updated_at,
            }
        )

    return {"items": items, "total": int(total), "page": page, "pageSize": page_size}


def demote_expired_premium_ads(now: datetime | None = None) -> int:
    now = now or datetime.now(timezone.utc)
    stmt = (
        update(Ad)
        .where(Ad.tier != "free")
        .where(Ad.premium_expires_at.is_not(None))
        .where(Ad.premium_expires_at <= now)
        .values(tier="free", premium_expires_at=None)
    )
    result = db.session.execute(stmt)
    db.session.commit()
    return int(result.rowcount or 0)
