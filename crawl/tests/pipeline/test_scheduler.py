from datetime import datetime, timedelta, timezone

from sqlalchemy import create_engine
from sqlalchemy.orm import Session, sessionmaker

from sararath.models import Article, Base, Source
from sararath.pipeline.scheduler import due_sources, quiet_sources, stale_sources


def memory_session() -> Session:
    engine = create_engine("sqlite://")
    Base.metadata.create_all(engine)
    return sessionmaker(bind=engine, expire_on_commit=False)()


NOW = datetime(2026, 9, 20, 12, 0, tzinfo=timezone.utc)


def seed(session: Session) -> None:
    session.add_all(
        [
            Source(
                slug="fresh",
                name_th="f",
                homepage_url="https://x.go.th",
                collector="rss",
                crawl_interval_minutes=60,
                last_success_at=NOW - timedelta(minutes=30),
            ),
            Source(
                slug="due",
                name_th="d",
                homepage_url="https://x.go.th",
                collector="rss",
                crawl_interval_minutes=60,
                last_success_at=NOW - timedelta(minutes=61),
            ),
            Source(
                slug="never",
                name_th="n",
                homepage_url="https://x.go.th",
                collector="rss",
                crawl_interval_minutes=60,
            ),
            Source(
                slug="off",
                name_th="o",
                homepage_url="https://x.go.th",
                collector="rss",
                enabled=False,
            ),
        ]
    )
    session.commit()


def test_due_sources():
    session = memory_session()
    seed(session)
    assert [s.slug for s in due_sources(session, NOW)] == ["due", "never"]


def test_stale_sources():
    session = memory_session()
    seed(session)
    assert [s.slug for s in stale_sources(session, 26, NOW)] == ["never"]
    assert [s.slug for s in stale_sources(session, 0, NOW)] == [
        "due",
        "fresh",
        "never",
    ]


def test_quiet_sources_flags_successful_source_without_new_articles():
    session = memory_session()
    for slug, days in (("quiet", 8), ("active", 6), ("off", 90), ("empty", None)):
        source = Source(
            slug=slug,
            name_th=slug,
            homepage_url="https://x.go.th",
            collector="rss",
            enabled=slug != "off",
            last_success_at=NOW,
        )
        session.add(source)
        session.flush()
        if days is None:
            continue
        for age in (days, days + 30):
            session.add(
                Article(
                    source_id=source.id,
                    external_id=f"{slug}-{age}",
                    canonical_url=f"https://x.go.th/{slug}/{age}",
                    title="t",
                    content_hash="h",
                    published_at=NOW - timedelta(days=age),
                )
            )
    session.commit()

    limits = {"quiet": 7, "active": 7, "off": 7, "empty": 7}
    quiet = quiet_sources(session, limits, now=NOW)
    assert [slug for slug, _ in quiet] == ["empty", "quiet"]
    # A source without a limit is not checked.
    assert quiet_sources(session, {}, now=NOW) == []
