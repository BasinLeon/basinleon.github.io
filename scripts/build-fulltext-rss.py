#!/usr/bin/env python3
"""Upgrade blog/rss.xml with clean full-text <content:encoded> and <category> tags.

Idempotent: preserves existing <title>, <link>, <description>, <pubDate>, <guid>,
and resolves each item's local HTML article inside the repository root.
"""

from __future__ import annotations

import html
import re
import sys
import xml.etree.ElementTree as ET
from pathlib import Path
from urllib.parse import urlparse

ROOT = Path(__file__).resolve().parents[1]
RSS_PATH = ROOT / "blog" / "rss.xml"
BASE_HOST = "basinleon.github.io"

REMOVE_TAG_BLOCKS = (
    r"<script\b[^>]*>.*?</script>",
    r"<style\b[^>]*>.*?</style>",
    r"<aside\b[^>]*class=\"[^\"]*(?:hub-reading-preferences|read-next|hub-follow)[^\"]*\"[^>]*>.*?</aside>",
    r"<div\b[^>]*class=\"[^\"]*(?:hub-reading-preferences|read-next|hub-follow)[^\"]*\"[^>]*>.*?</div>",
    r"<p\b[^>]*data-reader-reply[^>]*>.*?</p>",
)

OPS_KEYWORDS = (
    "gtm",
    "pipeline",
    "revenue",
    "sales",
    "sdr",
    "crm",
    "saas",
    "cybersecurity",
    "outbound",
    "architecture",
    "tprm",
    "pam",
    "zero-trust",
    "systems-compound",
    "one-win",
    "se-journey",
    "discovery",
    "interview",
)


def classify_category(title: str, slug: str) -> str:
    hay = f"{title} {slug}".lower()
    if (
        "sam & ink" in hay
        or "sam-ink" in hay
        or "fragment-" in hay
        or "vanishing-archive" in hay
        or "archivist" in hay
        or "starlight" in hay
        or "deleted-sentence" in hay
        or "outage" in hay
        or "typewriter" in hay
    ):
        return "Fiction"
    if any(k in hay for k in OPS_KEYWORDS):
        return "Operations"
    return "Essays"


def resolve_local_html(link: str) -> Path | None:
    parsed = urlparse(link.strip())
    if parsed.netloc and parsed.netloc != BASE_HOST:
        return None
    rel = parsed.path.lstrip("/")
    if not rel:
        return None
    candidate = ROOT / rel
    if candidate.is_file():
        return candidate
    if rel.endswith("/") and (ROOT / rel / "index.html").is_file():
        return ROOT / rel / "index.html"
    if (ROOT / rel / "index.html").is_file():
        return ROOT / rel / "index.html"
    return None


def extract_article_html(page_path: Path) -> str:
    raw = page_path.read_text(encoding="utf-8", errors="ignore")
    m = re.search(r"<article\b[^>]*>(.*?)</article>", raw, flags=re.S | re.I)
    if not m:
        m = re.search(r"<main\b[^>]*>(.*?)</main>", raw, flags=re.S | re.I)
    if not m:
        return ""
    body = m.group(1)
    for pat in REMOVE_TAG_BLOCKS:
        body = re.sub(pat, "", body, flags=re.S | re.I)
    # Remove any CDATA terminator inside content so XML remains well-formed
    body = body.replace("]]>", "]]&gt;")
    # Remove excessive blank lines
    body = re.sub(r"\n{3,}", "\n\n", body).strip()
    return body


def escape_xml_text(text: str) -> str:
    return html.escape(text, quote=False)


def build_rss() -> tuple[int, int, int]:
    xml_text = RSS_PATH.read_text(encoding="utf-8")
    root = ET.fromstring(xml_text)
    channel = root.find("channel")
    if channel is None:
        raise ValueError("Missing <channel> in blog/rss.xml")

    ns_atom = "http://www.w3.org/2005/Atom"
    atom_link = channel.find(f"{{{ns_atom}}}link")
    atom_href = (
        atom_link.attrib.get("href", "https://basinleon.github.io/blog/rss.xml")
        if atom_link is not None
        else "https://basinleon.github.io/blog/rss.xml"
    )

    lines = [
        '<?xml version="1.0" encoding="UTF-8"?>',
        '<?xml-stylesheet type="text/xsl" href="/blog/rss.xsl"?>',
        '<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom" xmlns:content="http://purl.org/rss/1.0/modules/content/">',
        "  <channel>",
    ]

    for tag in ("title", "link", "description", "language", "lastBuildDate"):
        el = channel.find(tag)
        if el is not None and el.text:
            lines.append(f"    <{tag}>{escape_xml_text(el.text.strip())}</{tag}>")

    lines.append(
        f'    <atom:link href="{html.escape(atom_href, quote=True)}" rel="self" type="application/rss+xml"/>'
    )

    for tag in ("generator", "copyright", "ttl"):
        el = channel.find(tag)
        if el is not None and el.text:
            lines.append(f"    <{tag}>{escape_xml_text(el.text.strip())}</{tag}>")

    total = 0
    with_content = 0
    missing = 0

    for item in channel.findall("item"):
        total += 1
        title = (item.findtext("title") or "").strip()
        link = (item.findtext("link") or "").strip()
        description = (item.findtext("description") or "").strip()
        pub_date = (item.findtext("pubDate") or "").strip()
        guid = (item.findtext("guid") or link).strip()

        local_path = resolve_local_html(link)
        content_html = extract_article_html(local_path) if local_path else ""
        if content_html:
            with_content += 1
        else:
            missing += 1

        category = classify_category(title, link)

        lines.append("    <item>")
        lines.append(f"      <title>{escape_xml_text(title)}</title>")
        lines.append(f"      <link>{escape_xml_text(link)}</link>")
        lines.append(f"      <description>{escape_xml_text(description)}</description>")
        if pub_date:
            lines.append(f"      <pubDate>{escape_xml_text(pub_date)}</pubDate>")
        lines.append(f"      <guid>{escape_xml_text(guid)}</guid>")
        lines.append(f"      <category>{escape_xml_text(category)}</category>")
        if content_html:
            lines.append(f"      <content:encoded><![CDATA[{content_html}]]></content:encoded>")
        lines.append("    </item>")

    lines.append("  </channel>")
    lines.append("</rss>")
    output = "\n".join(lines) + "\n"

    # Validate well-formed XML before writing
    ET.fromstring(output)
    RSS_PATH.write_text(output, encoding="utf-8")
    return total, with_content, missing


def main() -> int:
    total, with_content, missing = build_rss()
    print(f"RSS_XML: VALID | items={total} fulltext={with_content} missing={missing}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
