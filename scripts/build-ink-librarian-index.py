#!/usr/bin/env python3
"""Build compact APPROVED_PUBLIC index for Quiet Ink (The Writing Library Librarian).

Combines data/posts.json, semantic top-3 neighbors from basin_os/read_next_ml.py,
and curated core studio rooms. Reads only public repository files.
"""

from __future__ import annotations

import datetime as dt
import json
import re
import sys
from pathlib import Path
from typing import Dict, List

REPO_ROOT = Path(__file__).resolve().parent.parent
POSTS_DIR = REPO_ROOT / "blog" / "posts"
POSTS_JSON = REPO_ROOT / "data" / "posts.json"
OUT_PATH = REPO_ROOT / "data" / "ink-librarian-index.json"
BASIN_OS_DIR = REPO_ROOT.parent / "basin_os"

sys.path.insert(0, str(BASIN_OS_DIR))
import read_next_ml as rn  # noqa: E402

CURATED_ROOMS: List[Dict[str, object]] = [
    {
        "title": "GTM Systems & First-90-Days Blueprint",
        "url": "/gtm-systems/",
        "lane": "Room",
        "date": "",
        "summary": "How Leon builds repeatable zero-to-one pipeline engines, signal routing, and the 30/60/90-day operating plan.",
        "tags": ["GTM", "systems", "90 days", "pipeline", "fudo", "founding", "hiring"],
        "neighbors": [
            {"title": "Operating Record & Case Studies", "url": "/case-studies/", "score": 1.0},
            {"title": "Flow::Nexus Operating System", "url": "/flow-nexus/", "score": 0.96},
            {"title": "Executive Resume", "url": "/resume.html", "score": 0.91},
        ],
    },
    {
        "title": "Operating Record & Case Studies",
        "url": "/case-studies/",
        "lane": "Room",
        "date": "",
        "summary": "Role-by-role operating proof across Obvio (2026), Fudo Security ($2M+ partner pipeline, 90 to 5 day SDR ramp), Sense, and SurveyMonkey.",
        "tags": ["proof", "case studies", "fudo", "obvio", "sense", "surveymonkey", "gtm", "pipeline", "metrics"],
        "neighbors": [
            {"title": "Flow::Nexus Operating System", "url": "/flow-nexus/", "score": 0.98},
            {"title": "GTM Systems & First-90-Days Blueprint", "url": "/gtm-systems/", "score": 0.95},
            {"title": "Executive Resume", "url": "/resume.html", "score": 0.92},
        ],
    },
    {
        "title": "Flow::Nexus Operating System",
        "url": "/flow-nexus/",
        "lane": "Room",
        "date": "",
        "summary": "Inspectable signal-to-action architecture weighting raw signal, harness gates, owned commercial action, and learning loops.",
        "tags": ["flow nexus", "nexus", "signal", "architecture", "gtm", "fudo", "system", "worked example"],
        "neighbors": [
            {"title": "Operating Record & Case Studies", "url": "/case-studies/", "score": 0.98},
            {"title": "GTM Systems & First-90-Days Blueprint", "url": "/gtm-systems/", "score": 0.95},
            {"title": "Operator Q&A", "url": "/answers/", "score": 0.89},
        ],
    },
    {
        "title": "Executive Resume",
        "url": "/resume.html",
        "lane": "Room",
        "date": "",
        "summary": "Concise career record covering Founding GTM, public-sector market entry, cybersecurity, enterprise expansion, and downloadable PDF.",
        "tags": ["resume", "cv", "hiring", "experience", "fudo", "obvio", "sense", "surveymonkey", "google"],
        "neighbors": [
            {"title": "Operating Record & Case Studies", "url": "/case-studies/", "score": 0.97},
            {"title": "GTM Systems & First-90-Days Blueprint", "url": "/gtm-systems/", "score": 0.93},
            {"title": "Advisory & Working Sessions", "url": "/work-with-me/", "score": 0.84},
        ],
    },
    {
        "title": "Operator Q&A",
        "url": "/answers/",
        "lane": "Room",
        "date": "",
        "summary": "Direct plain-English answers on revenue architecture, 90 to 5 day SDR ramp, signal intelligence, and municipal GTM.",
        "tags": ["answers", "faq", "gtm", "sdr", "ramp", "public sector", "signal"],
        "neighbors": [
            {"title": "Flow::Nexus Operating System", "url": "/flow-nexus/", "score": 0.93},
            {"title": "GTM Systems & First-90-Days Blueprint", "url": "/gtm-systems/", "score": 0.91},
            {"title": "Operating Record & Case Studies", "url": "/case-studies/", "score": 0.89},
        ],
    },
    {
        "title": "Advisory & Working Sessions",
        "url": "/work-with-me/",
        "lane": "Room",
        "date": "",
        "summary": "Scoped Revenue Working Session and diagnostic sprint options for founders when timing aligns.",
        "tags": ["advisory", "consulting", "working session", "contact", "hire", "sprint"],
        "neighbors": [
            {"title": "GTM Systems & First-90-Days Blueprint", "url": "/gtm-systems/", "score": 0.94},
            {"title": "Operating Record & Case Studies", "url": "/case-studies/", "score": 0.9},
            {"title": "Executive Resume", "url": "/resume.html", "score": 0.85},
        ],
    },
    {
        "title": "Stories from Silicon Valley (Fiction Room)",
        "url": "/blog/fiction/",
        "lane": "Fiction",
        "date": "",
        "summary": "Ten illustrated literary stories with studio audio about attention, memory, fatherhood, and living beside intelligent machines.",
        "tags": ["fiction", "sam & ink", "stories", "audio", "reading order", "start"],
        "neighbors": [
            {"title": "Sam & Ink: Book Two Hub", "url": "/blog/fiction/sam-and-ink/", "score": 0.99},
            {"title": "Walkable Fragment Map", "url": "/blog/fiction/sam-and-ink/map/", "score": 0.95},
            {"title": "Reading Standing Up", "url": "/blog/posts/reading-standing-up.html", "score": 0.82},
        ],
    },
    {
        "title": "Sam & Ink: Book Two Hub",
        "url": "/blog/fiction/sam-and-ink/",
        "lane": "Fiction",
        "date": "",
        "summary": "Reading order for Book Two (written between machines): nine open chapters (00 to 08), sixteen fragment hallways, and the walkable map.",
        "tags": ["sam & ink", "book two", "reading order", "chapters", "start", "fiction", "arc"],
        "neighbors": [
            {"title": "Walkable Fragment Map", "url": "/blog/fiction/sam-and-ink/map/", "score": 0.99},
            {"title": "Stories from Silicon Valley (Fiction Room)", "url": "/blog/fiction/", "score": 0.97},
            {"title": "The Archive Was Empty", "url": "/blog/posts/the-archive-was-empty.html", "score": 0.88},
        ],
    },
    {
        "title": "Walkable Fragment Map",
        "url": "/blog/fiction/sam-and-ink/map/",
        "lane": "Fiction",
        "date": "",
        "summary": "Twelve story rooms connected by Fragments 06 to 21 inside the Sam & Ink universe.",
        "tags": ["map", "fragments", "sam & ink", "hallways", "reading order", "fiction"],
        "neighbors": [
            {"title": "Sam & Ink: Book Two Hub", "url": "/blog/fiction/sam-and-ink/", "score": 0.99},
            {"title": "Stories from Silicon Valley (Fiction Room)", "url": "/blog/fiction/", "score": 0.95},
            {"title": "The Archive Was Empty", "url": "/blog/posts/the-archive-was-empty.html", "score": 0.85},
        ],
    },
    {
        "title": "Small Web Shelf (Artifact 016)",
        "url": "/library/small-web/",
        "lane": "Room",
        "date": "2026-12-30",
        "summary": "Verified Kagi Small Web blogroll, Tamis #1 overall recognition for Reading Standing Up, OPML feed, and indie web neighbors.",
        "tags": ["small web", "tamis", "kagi", "blogroll", "opml", "rss", "indie"],
        "neighbors": [
            {"title": "Reading Standing Up", "url": "/blog/posts/reading-standing-up.html", "score": 0.97},
            {"title": "Two People Pay for This", "url": "/blog/posts/two-people-pay-for-this.html", "score": 0.91},
            {"title": "The Archive Was Empty", "url": "/blog/posts/the-archive-was-empty.html", "score": 0.87},
        ],
    },
]


def clean_text(value: str, limit: int = 180) -> str:
    text = re.sub(r"\s+", " ", str(value or "")).strip()
    text = text.replace("\u2014", " - ").replace("\u2013", "-")
    if len(text) > limit:
        text = text[: limit - 3].rstrip() + "..."
    return text


def main() -> int:
    posts_meta_raw = json.loads(POSTS_JSON.read_text(encoding="utf-8"))
    meta_by_file: Dict[str, Dict[str, object]] = {}
    for entry in posts_meta_raw:
        url = str(entry.get("url", "")).strip()
        fname = url.rsplit("/", 1)[-1]
        if fname:
            meta_by_file[fname] = entry

    ml_report = rn.recommend_posts(POSTS_DIR, top_k=3, dims=32)
    items: List[Dict[str, object]] = list(CURATED_ROOMS)

    for rec in ml_report["recommendations"]:
        fname = str(rec["file"])
        meta = meta_by_file.get(fname, {})
        title = clean_text(str(meta.get("title") or rec["title"]), limit=110)
        summary = clean_text(str(meta.get("excerpt") or ""), limit=170)
        if not summary:
            summary = f"{int(rec['word_count'])} words in the archive."
        lane = clean_text(str(meta.get("category") or "Essay"), limit=24)
        date = clean_text(str(meta.get("date") or ""), limit=16)
        raw_tags = meta.get("tags") if isinstance(meta.get("tags"), list) else []
        tags = [clean_text(str(t), limit=28) for t in raw_tags[:5]]
        neighbors = [
            {
                "title": clean_text(str(meta_by_file.get(n["file"], {}).get("title") or n["title"]), limit=90),
                "url": f"/blog/posts/{n['file']}",
                "score": round(float(n["score"]), 3),
            }
            for n in rec["top_matches"][:3]
        ]
        items.append(
            {
                "title": title,
                "url": f"/blog/posts/{fname}",
                "lane": lane,
                "date": date,
                "summary": summary,
                "tags": tags,
                "neighbors": neighbors,
            }
        )

    payload = {
        "generated_at": dt.datetime.now(dt.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "count": len(items),
        "items": items,
    }
    encoded = json.dumps(payload, ensure_ascii=False, separators=(",", ":"))
    if "\u2014" in encoded or "\u2013" in encoded:
        raise RuntimeError("Dash guardrail violated in generated index.")
    OUT_PATH.write_text(encoded + "\n", encoding="utf-8")
    size_kb = OUT_PATH.stat().st_size / 1024
    print(f"Wrote {OUT_PATH.relative_to(REPO_ROOT)}: {len(items)} items, {size_kb:.1f} KB")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
