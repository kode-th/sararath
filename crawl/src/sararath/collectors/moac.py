"""moac pages: the press release list, and each `news-preview-<id>` article.

The list page replaces the site's RSS file, which moac stopped regenerating on
2026-11-18.
"""

from __future__ import annotations

from urllib.parse import urljoin

from selectolax.lexbor import LexborHTMLParser

from sararath.collectors.base import ParsedArticle
from sararath.collectors.html import html_to_text
from sararath.domain.links import moac_article_url
from sararath.domain.normalize import normalize_whitespace
from sararath.domain.thai_date import parse_thai_date

LIST_URL = "https://www.moac.go.th/news-news_release"
AGENCY = "กระทรวงเกษตรและสหกรณ์"
CATEGORY = "ข่าวสารเกษตร"

CONTENT = "div.txt-desc"
GALLERY = ".gallery-item img"


def parse_list(html: str) -> list[ParsedArticle]:
    """Return the listed articles, without body. An empty list is an error."""
    articles: list[ParsedArticle] = []
    for link in LexborHTMLParser(html).css('a[href*="news-preview-"]'):
        title = link.css_first("div.txt-nm")
        date = link.css_first("span.dt-txt")
        # Menu links share the URL shape but carry no title or date.
        if title is None or date is None:
            continue
        url = moac_article_url(urljoin(LIST_URL, str(link.attributes["href"])))
        published_raw = normalize_whitespace(date.text())
        articles.append(
            ParsedArticle(
                external_id=f"moac-{url.rsplit('-', 1)[-1]}",
                canonical_url=url,
                title=normalize_whitespace(title.text()),
                summary="",
                body_text="",
                language="th",
                category=CATEGORY,
                agency_name=AGENCY,
                published_at=parse_thai_date(published_raw),
                published_raw=published_raw,
            )
        )
    if not articles:
        raise ValueError(f"no news found on {LIST_URL}")
    return articles


def parse_article(html: str, url: str) -> tuple[str, tuple[str, ...]]:
    """Return (body_text, image_urls) from a moac article page."""
    tree = LexborHTMLParser(html)
    return _body_text(tree), _images(tree, url)


def _body_text(tree: LexborHTMLParser) -> str:
    node = tree.css_first(CONTENT)
    if node is None:
        return ""
    return html_to_text(node.html or "")


def _images(tree: LexborHTMLParser, url: str) -> tuple[str, ...]:
    urls: list[str] = []
    og = tree.css_first('meta[property="og:image"]')
    if og is not None and og.attributes.get("content"):
        urls.append(str(og.attributes["content"]).strip())
    for img in tree.css(GALLERY):
        src = img.attributes.get("src")
        if src:
            urls.append(urljoin(url, str(src)))
    seen: set[str] = set()
    out: list[str] = []
    for image in urls:
        if image and image not in seen:
            seen.add(image)
            out.append(image)
    return tuple(out)
