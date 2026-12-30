/* Quiet Ink: zero-token, public-corpus librarian for The Writing Library. */
(() => {
  "use strict";
  const host = document.getElementById("ink-librarian");
  if (!host || host.dataset.ready === "1") return;
  host.dataset.ready = "1";

  const INDEX_URL = "/data/ink-librarian-index.json?v=20261230";
  const HISTORY_KEY = "lb:librarian:history:v1";
  const EMAIL = "lbasin23@gmail.com";

  const STOP = new Set([
    "a", "an", "and", "are", "as", "at", "be", "by", "can", "do", "for", "from",
    "how", "i", "in", "is", "it", "me", "my", "of", "on", "or", "read", "reading",
    "should", "tell", "that", "the", "this", "to", "what", "where", "which", "who",
    "with", "about", "after", "best", "next", "give", "show", "find", "start"
  ]);

  const input = host.querySelector("#ink-librarian-input");
  const form = host.querySelector("#ink-librarian-form");
  const output = host.querySelector("#ink-librarian-response");
  const chips = [...host.querySelectorAll("[data-librarian-prompt]")];

  let indexData = null;
  let loadPromise = null;

  const escapeHtml = (s) =>
    String(s || "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  const scrubQuery = (raw) =>
    String(raw || "")
      .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, "[redacted]")
      .replace(/(?:\+?1[\s.-]?)?(?:\(?\d{3}\)?[\s.-]?)\d{3}[\s.-]?\d{4}/g, "[redacted]")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 100);

  const tokenize = (text) =>
    String(text || "")
      .toLowerCase()
      .replace(/[^a-z0-9&\s-]/g, " ")
      .split(/\s+/)
      .filter((w) => w.length >= 2 && !STOP.has(w));

  const readHistory = () => {
    try {
      const parsed = JSON.parse(localStorage.getItem(HISTORY_KEY) || "[]");
      return Array.isArray(parsed) ? parsed.filter((x) => typeof x === "string") : [];
    } catch {
      return [];
    }
  };

  const recordHistory = (url) => {
    if (!url || !/^\/blog\/posts\/[a-z0-9-]+\.html$/i.test(url)) return;
    try {
      const list = readHistory().filter((u) => u !== url);
      list.unshift(url);
      localStorage.setItem(HISTORY_KEY, JSON.stringify(list.slice(0, 10)));
    } catch {
      /* Reading stays private and works without storage. */
    }
  };

  const loadIndex = () => {
    if (indexData) return Promise.resolve(indexData);
    if (!loadPromise) {
      loadPromise = fetch(INDEX_URL)
        .then((r) => (r.ok ? r.json() : { items: [] }))
        .then((data) => {
          indexData = Array.isArray(data?.items) ? data.items : [];
          return indexData;
        })
        .catch(() => {
          indexData = [];
          return indexData;
        });
    }
    return loadPromise;
  };

  const findByUrl = (items, url) => items.find((it) => it.url === url);

  const pickRecommendations = (items, rawQuery) => {
    const qLower = String(rawQuery || "").toLowerCase().trim();
    const rawWords = qLower.replace(/[^a-z0-9&\s-]/g, " ").split(/\s+/).filter((w) => w.length >= 2);
    const tokens = tokenize(qLower);

    // 1. "Where do I start?" curated entrance
    if (/where\s+(do\s+i|to)\s+start|new\s+here|start\s+here/.test(qLower)) {
      const history = readHistory();
      if (history.length) {
        const lastItem = findByUrl(items, history[0]);
        if (lastItem && Array.isArray(lastItem.neighbors) && lastItem.neighbors.length) {
          return {
            note: `Since you already visited ${lastItem.title}, here are the closest next rooms from the public shelf.`,
            picks: lastItem.neighbors.map((n) => {
              const full = findByUrl(items, n.url);
              return full || { title: n.title, url: n.url, lane: "Essay", summary: "Semantic match from the library index." };
            })
          };
        }
      }
      const urls = [
        "/blog/posts/reading-standing-up.html",
        "/blog/posts/two-people-pay-for-this.html",
        "/blog/fiction/sam-and-ink/"
      ];
      return {
        note: "Start with one personal essay, the honest patronage note, or the Book Two reading room.",
        picks: urls.map((u) => findByUrl(items, u)).filter(Boolean)
      };
    }

    // 2. "What to read after <title>" semantic neighbor lookup
    if (/(after|like|similar|next\s+after|follow)/i.test(qLower)) {
      let bestAnchor = null;
      let bestHits = 0;
      items.forEach((it) => {
        const titleLower = it.title.toLowerCase();
        if (titleLower.length >= 5 && qLower.includes(titleLower)) {
          if (titleLower.length > bestHits) {
            bestAnchor = it;
            bestHits = titleLower.length;
          }
          return;
        }
        const tWords = tokenize(titleLower);
        const hits = tWords.filter((w) => rawWords.includes(w)).length;
        if (hits >= 2 && hits > bestHits) {
          bestAnchor = it;
          bestHits = hits;
        }
      });
      if (bestAnchor && Array.isArray(bestAnchor.neighbors) && bestAnchor.neighbors.length) {
        return {
          note: `Closest reads after ${bestAnchor.title}, ranked from the archive index:`,
          picks: bestAnchor.neighbors.map((n) => {
            const full = findByUrl(items, n.url);
            return full || { title: n.title, url: n.url, lane: "Essay", summary: "Semantic neighbor in the library." };
          })
        };
      }
    }

    // 3. Sam & Ink / reading order shortcut
    if (/sam\s*&?\s*ink|reading\s+order|chapter|fragment|book\s+two/.test(qLower)) {
      const urls = [
        "/blog/fiction/sam-and-ink/",
        "/blog/fiction/sam-and-ink/map/",
        "/blog/fiction/"
      ];
      return {
        note: "Book Two opens with the 12-chapter ledger, then branches across Fragments 06 to 21 on the walkable map.",
        picks: urls.map((u) => findByUrl(items, u)).filter(Boolean)
      };
    }

    // 4. Fudo / Flow::Nexus / GTM proof shortcut
    if (/fudo|flow::?nexus|nexus|gtm\s+proof|case\s+stud|obvio|resume|hire|hiring/.test(qLower)) {
      const urls = ["/case-studies/", "/flow-nexus/", "/gtm-systems/"];
      return {
        note: "Here are the three inspected public rooms covering Fudo, Flow::Nexus, and the first-90-days GTM blueprint.",
        picks: urls.map((u) => findByUrl(items, u)).filter(Boolean)
      };
    }

    // 5. General scored keyword match over APPROVED_PUBLIC index
    const searchTokens = tokens.length ? tokens : rawWords;
    if (!searchTokens.length) {
      const urls = [
        "/blog/posts/reading-standing-up.html",
        "/case-studies/",
        "/blog/fiction/sam-and-ink/"
      ];
      return {
        note: "Ask about a topic, an essay title, GTM proof, or where to start in Sam & Ink.",
        picks: urls.map((u) => findByUrl(items, u)).filter(Boolean)
      };
    }

    const scored = items
      .map((it) => {
        const titleL = String(it.title || "").toLowerCase();
        const tagsL = (it.tags || []).join(" ").toLowerCase();
        const sumL = String(it.summary || "").toLowerCase();
        const laneL = String(it.lane || "").toLowerCase();
        const urlL = String(it.url || "").toLowerCase();
        let score = 0;
        searchTokens.forEach((tok) => {
          if (titleL.includes(tok)) score += 6;
          if (tagsL.includes(tok)) score += 4;
          if (sumL.includes(tok)) score += 2;
          if (laneL.includes(tok)) score += 2;
          if (urlL.includes(tok)) score += 1;
        });
        if (it.lane === "Room" && score > 0) score += 1.5;
        return { item: it, score };
      })
      .filter((x) => x.score > 0)
      .sort((a, b) => b.score - a.score || String(b.item.date || "").localeCompare(String(a.item.date || "")));

    if (!scored.length) {
      return {
        note: "No exact public entry matched that question. Ask Leon directly or try a broader topic like GTM, Fudo, Small Web, or Sam & Ink.",
        picks: []
      };
    }

    return {
      note: "From the public shelf, here are the closest rooms for that question:",
      picks: scored.slice(0, 3).map((x) => x.item)
    };
  };

  const renderAnswer = (rawQuery, result) => {
    const cleanQ = scrubQuery(rawQuery);
    const subject = encodeURIComponent(`Question from The Writing Library: ${cleanQ || "Reader note"}`);
    const body = encodeURIComponent(`Hi Leon,\n\nI asked the library librarian: "${cleanQ}"\n\n`);
    const cardsHtml = result.picks
      .map(
        (p) =>
          `<a class="ink-lib-card" href="${escapeHtml(p.url)}" data-track="Librarian: open recommendation">` +
          `<span class="ink-lib-meta">${escapeHtml(p.lane || "Essay")}${p.date ? ` · ${escapeHtml(p.date)}` : ""}</span>` +
          `<strong>${escapeHtml(p.title)}</strong>` +
          `<span class="ink-lib-sum">${escapeHtml(p.summary || "")}</span>` +
          `</a>`
      )
      .join("");

    output.hidden = false;
    output.innerHTML =
      `<p class="ink-lib-note">${escapeHtml(result.note)}</p>` +
      (cardsHtml ? `<div class="ink-lib-grid">${cardsHtml}</div>` : "") +
      `<p class="ink-lib-handoff">Didn't find it? <a href="/#contact" data-track="Librarian: contact handoff">Send this question directly to Leon →</a> · ` +
      `<a href="mailto:${EMAIL}?subject=${subject}&amp;body=${body}" data-track="Librarian: mailto handoff">Open email</a></p>`;

    output.querySelectorAll(".ink-lib-card").forEach((a) => {
      a.addEventListener("click", () => recordHistory(a.getAttribute("href") || ""));
    });

    if (cleanQ.length >= 4) {
      window.dispatchEvent(
        new CustomEvent("lb:librarian-query", {
          detail: {
            query: cleanQ,
            topUrl: result.picks[0]?.url || "/blog/",
            matchCount: result.picks.length
          }
        })
      );
    }
  };

  const runQuery = (rawQuery) => {
    const q = String(rawQuery || "").trim();
    if (!q) return;
    if (input) input.value = q;
    output.hidden = false;
    output.innerHTML = `<p class="ink-lib-note">Checking the public shelf...</p>`;
    loadIndex().then((items) => {
      renderAnswer(q, pickRecommendations(items, q));
    });
  };

  form?.addEventListener("submit", (ev) => {
    ev.preventDefault();
    runQuery(input?.value || "");
  });

  chips.forEach((btn) => {
    btn.addEventListener("click", () => {
      const prompt = btn.getAttribute("data-librarian-prompt") || btn.textContent || "";
      runQuery(prompt);
    });
  });

  // Track visits inside /blog/ when clicking any catalog or story link
  document.addEventListener("click", (ev) => {
    const link = ev.target.closest("a[href]");
    if (!link) return;
    const href = link.getAttribute("href") || "";
    const normalized = href.startsWith("posts/") ? `/blog/${href}` : href;
    recordHistory(normalized);
  });

  // Show a quiet memory hint if the reader has already opened a post on this device
  const history = readHistory();
  if (history.length && output) {
    loadIndex().then((items) => {
      const lastItem = findByUrl(items, history[0]);
      if (!lastItem || !output.hidden) return;
      const next = lastItem.neighbors?.[0];
      if (!next) return;
      output.hidden = false;
      output.innerHTML =
        `<p class="ink-lib-memory">Based on your last read (<em>${escapeHtml(lastItem.title)}</em>), the closest next room is ` +
        `<a href="${escapeHtml(next.url)}" data-track="Librarian: open recommendation">${escapeHtml(next.title)} →</a></p>`;
    });
  }
})();
