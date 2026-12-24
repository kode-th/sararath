from datetime import datetime, timezone

import pytest

from sararath.collectors.moac import parse_article, parse_list

HTML = (
    '<html><head><meta property="og:image" '
    'content="https://m/data/news/l/1.jpg"></head><body>'
    '<div class="txt-desc"><p>one</p><p>two</p>'
    '<div class="gallery-item"><img src="/data/news/l/1.jpg">'
    '<img src="https://m/data/news/l/2.jpg"></div></div></body></html>'
)


def test_parse_article_body_and_images():
    body, images = parse_article(HTML, "https://m/news-preview-9")
    assert body == "one\n\ntwo"
    assert images == ("https://m/data/news/l/1.jpg", "https://m/data/news/l/2.jpg")


def test_parse_article_without_content():
    body, images = parse_article("<html></html>", "https://m/news-preview-9")
    assert body == ""
    assert images == ()


def test_parse_article_keeps_br_paragraphs():
    html = (
        '<html><body><div class="txt-desc"><p>heading<br><br>'
        "para one<br>one more<br><br>para two</p></div></body></html>"
    )
    body, _ = parse_article(html, "https://m/news-preview-9")
    assert body == "heading\n\npara one\none more\n\npara two"


LIST_HTML = (
    "<a href='https://www.moac.go.th/news-preview-1'><div>Agri Map</div></a>"
    "<ul><li><a href='../news-preview-482991792242' target='_blank'>"
    "<div class='txt-nm' title='ข่าวหนึ่ง'>ข่าวหนึ่ง</div>"
    "<span class='dt-txt'>24 ธ.ค. 2569</span></a></li>"
    "<li><a href='../news-preview-482891792681' target='_blank'>"
    "<div class='txt-nm' title='ข่าวสอง'>ข่าวสอง</div>"
    "<span class='dt-txt'>27 พ.ย. 2569</span></a></li></ul>"
)


def test_parse_list_reads_news_cards_only():
    first, second = parse_list(LIST_HTML)
    assert first.canonical_url == "https://www.moac.go.th/news-preview-482991792242"
    assert first.external_id == "moac-482991792242"
    assert first.title == "ข่าวหนึ่ง"
    assert first.published_raw == "24 ธ.ค. 2569"
    # Midnight in Bangkok: the page gives a date without a time.
    assert first.published_at == datetime(2026, 12, 23, 17, 0, tzinfo=timezone.utc)
    assert second.title == "ข่าวสอง"


def test_parse_list_without_cards_fails():
    with pytest.raises(ValueError, match="no news"):
        parse_list("<html></html>")
