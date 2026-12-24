from contextlib import nullcontext
from datetime import datetime
from types import SimpleNamespace

from sararath import cli
from sararath.cli import build_parser


def test_parser_export_legacy_args():
    args = build_parser().parse_args(
        ["export-legacy", "--date", "2026-09-19", "--out", "data/x.json"]
    )
    assert args.command == "export-legacy"
    assert args.date == "2026-09-19"
    assert args.out == "data/x.json"
    assert args.manifest is None


def test_parser_crawl_args():
    args = build_parser().parse_args(["crawl", "--source", "prd"])
    assert args.command == "crawl"
    assert args.source == "prd"


def test_parser_crawl_due_and_check():
    assert build_parser().parse_args(["crawl-due"]).command == "crawl-due"
    args = build_parser().parse_args(["crawl-due", "--source", "rd"])
    assert args.source == ["rd"]
    args = build_parser().parse_args(["check"])
    assert args.command == "check"
    assert args.max_age_hours == 26


def test_parser_dedupe_articles():
    args = build_parser().parse_args(["dedupe-articles", "--dry-run"])
    assert args.command == "dedupe-articles"
    assert args.source is None
    assert args.dry_run is True


def test_parser_repair_links():
    args = build_parser().parse_args(["repair-links", "--source", "moac"])
    assert args.command == "repair-links"
    assert args.source == "moac"
    assert args.dry_run is False


def test_parser_strip_script():
    args = build_parser().parse_args(["strip-script", "--source", "prd", "--dry-run"])
    assert args.command == "strip-script"
    assert args.source == "prd"
    assert args.dry_run is True


def test_parser_requires_command():
    parser = build_parser()
    try:
        parser.parse_args([])
    except SystemExit as exc:
        assert exc.code == 2
    else:
        raise AssertionError("expected SystemExit")


def _fake_due(monkeypatch, outcomes: dict[str, bool]) -> None:
    """Make crawl-due see one source per entry, bad=True meaning it fails."""
    monkeypatch.setattr(cli, "get_session", lambda: nullcontext())
    monkeypatch.setattr(
        cli,
        "due_sources",
        lambda session: [SimpleNamespace(slug=slug) for slug in outcomes],
    )
    monkeypatch.setattr(
        cli,
        "_crawl_one",
        lambda slug: (f"crawl {slug}", outcomes[slug]),
    )


def test_crawl_due_one_broken_source_keeps_exit_zero(monkeypatch):
    _fake_due(monkeypatch, {"rd": False, "prd": True})
    assert cli._cmd_crawl_due(build_parser().parse_args(["crawl-due"])) == 0


def test_crawl_due_all_broken_sources_exit_one(monkeypatch):
    _fake_due(monkeypatch, {"rd": True, "prd": True})
    assert cli._cmd_crawl_due(build_parser().parse_args(["crawl-due"])) == 1


def test_crawl_due_nothing_due_exits_zero(monkeypatch):
    _fake_due(monkeypatch, {})
    assert cli._cmd_crawl_due(build_parser().parse_args(["crawl-due"])) == 0


def _fake_check(monkeypatch, quiet: list) -> None:
    monkeypatch.setattr(cli, "get_session", lambda: nullcontext())
    monkeypatch.setattr(cli, "stale_sources", lambda session, hours: [])
    monkeypatch.setattr(cli, "quiet_sources", lambda session, limits: quiet)


def test_check_quiet_source_exits_one(monkeypatch, capsys):
    _fake_check(monkeypatch, [("moac", datetime(2026, 11, 18, 9))])
    assert cli._cmd_check(build_parser().parse_args(["check"])) == 1
    out = capsys.readouterr().out
    assert "quiet moac: no new article since 2026-11-18 (limit 10 days)\n" in out


def test_check_healthy_exits_zero(monkeypatch):
    _fake_check(monkeypatch, [])
    assert cli._cmd_check(build_parser().parse_args(["check"])) == 0
