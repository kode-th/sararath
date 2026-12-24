"""Due/stale selection over sources."""

from __future__ import annotations

from datetime import datetime, timedelta

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from sararath.clock import naive_utc, utcnow
from sararath.models import Article, Source


def due_sources(session: Session, now: datetime | None = None) -> list[Source]:
    ref = naive_utc(now or utcnow())
    rows = session.scalars(
        select(Source).where(Source.enabled).order_by(Source.slug)
    ).all()
    return [
        s
        for s in rows
        if s.last_success_at is None
        or ref - naive_utc(s.last_success_at)
        >= timedelta(minutes=s.crawl_interval_minutes)
    ]


def stale_sources(
    session: Session, max_age_hours: int = 26, now: datetime | None = None
) -> list[Source]:
    ref = naive_utc(now or utcnow())
    rows = session.scalars(
        select(Source).where(Source.enabled).order_by(Source.slug)
    ).all()
    return [
        s
        for s in rows
        if s.last_success_at is None
        or ref - naive_utc(s.last_success_at) >= timedelta(hours=max_age_hours)
    ]


def quiet_sources(
    session: Session, max_quiet_days: dict[str, int], now: datetime | None = None
) -> list[tuple[str, datetime | None]]:
    """Enabled sources whose newest article is older than their limit.

    A list that stops changing still crawls without an error, so
    ``last_success_at`` cannot show it.
    """
    ref = naive_utc(now or utcnow())
    rows = session.execute(
        select(Source.slug, func.max(Article.published_at))
        .outerjoin(Article, Article.source_id == Source.id)
        .where(Source.enabled, Source.slug.in_(max_quiet_days))
        .group_by(Source.slug)
        .order_by(Source.slug)
    ).all()
    return [
        (slug, newest)
        for slug, newest in rows
        if newest is None
        or ref - naive_utc(newest) >= timedelta(days=max_quiet_days[slug])
    ]
