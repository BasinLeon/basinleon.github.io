import { DatabaseSync } from "node:sqlite";
import { readdirSync, readFileSync } from "node:fs";
import test from "node:test";
import assert from "node:assert/strict";
import worker, { isAutomatedRequest, normalizeContact, normalizeEvent, rangeSelection } from "../worker/index.js";

const base = {
  v: 1,
  type: "Pageview",
  page: "/index.html",
  session: "session-one",
  visitor: "visitor-one",
  campaign: {},
  detail: {}
};

test("normalizes a valid event without retaining excess input", () => {
  const event = normalizeEvent({ ...base, title: "  Leon   Basin  ", referrer: "google.com" });
  assert.equal(event.page, "/");
  assert.equal(event.title, "Leon Basin");
  assert.equal(event.referrer, "google.com");
  assert.equal(event.depth, null);
});

test("requires anonymous session and visitor identifiers", () => {
  assert.equal(normalizeEvent({ ...base, visitor: "" }), null);
  assert.equal(normalizeEvent({ ...base, session: "" }), null);
});

test("rejects unknown event types and schema versions", () => {
  assert.equal(normalizeEvent({ ...base, type: "Mystery" }), null);
  assert.equal(normalizeEvent({ ...base, v: 2 }), null);
});

test("bounds numeric event detail", () => {
  const depth = normalizeEvent({ ...base, type: "Scroll Depth", detail: { depth: 140 } });
  const reading = normalizeEvent({ ...base, type: "Reading Time", detail: { seconds: -20 } });
  assert.equal(depth.depth, 100);
  assert.equal(reading.seconds, 0);
});

test("accepts hiring funnel events and preserves the step", () => {
  const event = normalizeEvent({ ...base, type: "Hiring Funnel Step", detail: { step: "case-study" } });
  assert.equal(event.type, "Hiring Funnel Step");
  assert.equal(event.conversionAction, "case-study");
});

test("rejects automated and prefetch requests", () => {
  assert.equal(isAutomatedRequest(new Request("https://example.com", {
    headers: { "user-agent": "Mozilla/5.0 HeadlessChrome Playwright" }
  })), true);
  for (const ua of ["KagiFetcher/1.0", "curl/8.7.1", "python-requests/2.32.0", "meta-externalagent/1.1"]) {
    assert.equal(isAutomatedRequest(new Request("https://example.com", {
      headers: { "user-agent": ua }
    })), true);
  }
  assert.equal(isAutomatedRequest(new Request("https://example.com", {
    headers: { purpose: "prefetch" }
  })), true);
});

test("allows ordinary browser requests", () => {
  assert.equal(isAutomatedRequest(new Request("https://example.com", {
    headers: { "user-agent": "Mozilla/5.0 Chrome/140.0 Safari/537.36" }
  })), false);
});

test("uses the clean measurement boundary without rewriting history", () => {
  const clean = rangeSelection(new URL("https://example.com/v1/dashboard?days=clean"));
  assert.equal(clean.mode, "clean");
  assert.equal(clean.since, "2026-08-14 21:22:00");

  const year = rangeSelection(new URL("https://example.com/v1/dashboard?days=365"));
  assert.equal(year.mode, "range");
  assert.equal(year.days, 365);
});

test("normalizes a valid private contact request", () => {
  const contact = normalizeContact({
    v: 1,
    name: " Leon Basin ",
    email: "LEON@example.com",
    company: "Example",
    intent: "Senior role",
    problem: "We need to build a repeatable public-sector motion.",
    page: "/work-with-me/",
    startedAt: Date.now() - 5000,
    campaign: { source: "linkedin", medium: "social", campaign: "operator-proof" }
  });
  assert.equal(contact.email, "leon@example.com");
  assert.equal(contact.page, "/work-with-me/");
  assert.equal(contact.campaignSource, "linkedin");
});

test("rejects malformed and too-fast contact requests", () => {
  assert.equal(normalizeContact({ v: 1, name: "Leon", email: "bad", problem: "Long enough problem", startedAt: Date.now() - 5000 }), null);
  assert.deepEqual(normalizeContact({
    v: 1,
    name: "Leon",
    email: "leon@example.com",
    problem: "This message is long enough.",
    startedAt: Date.now()
  }), { spam: true });
});

test("diagnostic-score intake accepts an empty name with a valid conversation", () => {
  const contact = normalizeContact({
    v: 1,
    type: "diagnostic-score",
    name: "",
    email: "reader@example.com",
    problem: "Diagnostic score 18/24. Weakest area: Follow-up. Answers: 2,3,1,2,3,2,1,2",
    startedAt: Date.now(),
    conversation_id: "conv-20260910-a3f9k2"
  });
  assert.ok(contact);
  assert.equal(contact.email, "reader@example.com");
  assert.equal(contact.conversationId, "conv-20260910-a3f9k2");
  assert.equal(contact.intakeType, "diagnostic-score");
});

test("diagnostic-score without a conversation still trips the timing heuristic", () => {
  assert.deepEqual(normalizeContact({
    v: 1,
    type: "diagnostic-score",
    name: "",
    email: "reader@example.com",
    problem: "Diagnostic score 18/24. Weakest area: Follow-up. Answers: 2,3,1,2,3,2,1,2",
    startedAt: Date.now(),
    conversation_id: ""
  }), { spam: true });
});

test("non-diagnostic intakes still require a name", () => {
  assert.equal(normalizeContact({
    v: 1,
    name: "",
    email: "reader@example.com",
    problem: "This message is long enough to pass.",
    startedAt: Date.now() - 5000
  }), null);
});

test("events and contacts carry the conversation id", () => {
  const event = normalizeEvent({ ...base, conversation: "conv-20260910-a3f9k2" });
  assert.equal(event.conversationId, "conv-20260910-a3f9k2");
  const detailEvent = normalizeEvent({ ...base, detail: { conversation_id: "conv-20260910-zz99" } });
  assert.equal(detailEvent.conversationId, "conv-20260910-zz99");
  const contact = normalizeContact({
    v: 1,
    name: "Leon",
    email: "leon@example.com",
    problem: "We need to build a repeatable public-sector motion.",
    startedAt: Date.now() - 5000,
    conversation_id: "conv-20260910-a3f9k2"
  });
  assert.equal(contact.conversationId, "conv-20260910-a3f9k2");
  assert.equal(contact.intakeType, "");
});

test("events and contacts carry utm_content without touching other campaign fields", () => {
  const event = normalizeEvent({
    ...base,
    campaign: { source: "x", medium: "social", campaign: "conversation_engine_2026_09", content: "reply" }
  });
  assert.equal(event.campaignContent, "reply");
  assert.equal(event.campaignSource, "x");
  assert.equal(event.campaignName, "conversation_engine_2026_09");

  const detailEvent = normalizeEvent({ ...base, detail: { utm_content: "post" } });
  assert.equal(detailEvent.campaignContent, "post");

  const topLevelEvent = normalizeEvent({ ...base, utm_content: "profile-bio" });
  assert.equal(topLevelEvent.campaignContent, "profile-bio");

  const contact = normalizeContact({
    v: 1,
    name: "Leon",
    email: "leon@example.com",
    problem: "We need to build a repeatable public-sector motion.",
    startedAt: Date.now() - 5000,
    campaign: { source: "x", medium: "social", campaign: "conversation_engine_2026_09", content: "reply" }
  });
  assert.equal(contact.campaignContent, "reply");

  // Missing content stays empty, never breaks normalization.
  const bare = normalizeEvent({ ...base, campaign: {} });
  assert.equal(bare.campaignContent, "");
});

test("dashboard keeps AI referrals, revenue steps and private contacts in their own fields", async () => {
  const resultSets = Array.from({ length: 36 }, () => ({ results: [] }));
  resultSets[0] = { results: [{ unique_visitors: 12, visits: 15, engaged_visits: 7, conversion_actions: 2 }] };
  resultSets[8] = { results: [{ source: "ChatGPT", visits: 2 }] };
  resultSets[9] = { results: [{ site_visits: 15, engaged_visits: 7, offer_visits: 3, commercial_action_visits: 1 }] };
  resultSets[10] = { results: [{ leads: 1 }] };
  resultSets[11] = { results: [{ id: 9, name: "Founder", email: "founder@example.com", problem: "Our activity is not becoming revenue." }] };

  resultSets[20] = { results: [{ submitted: 1 }] };
  resultSets[24] = { results: [{ verified_inquiries: 0 }] };
  resultSets[25] = {results:[{unique_visitors:12,visits:15,engaged_visits:7,conversion_actions:2,offer_visits:3,email_actions:0}]};
  const statement = { bind() { return this; } };
  const env = {
    SYSTEM_STATE: {releases:[],validators:[],sitemap:{missing:[]}},
    ADMIN_TOKEN: "owner-token",
    RETENTION_DAYS: "400",
    DB: {
      prepare() { return statement; },
      async batch(statements) {
        assert.equal(statements.length, 36);
        return resultSets;
      }
    }
  };
  const response = await worker.fetch(new Request("https://example.com/v1/dashboard?days=30", {
    headers: { authorization: "Bearer owner-token" }
  }), env);
  const data = await response.json();

  assert.equal(response.status, 200);
  assert.deepEqual(data.ai_referrals, [{ source: "ChatGPT", visits: 2 }]);
  assert.deepEqual(data.revenue_funnel, {
    site_visits: 15,
    engaged_visits: 7,
    offer_visits: 3,
    commercial_action_visits: 1,
    leads: 1
  });
  assert.equal(data.contact_submissions[0].email, "founder@example.com");
  assert.equal(data.working_session.submitted, 1);
  assert.equal(data.working_session.verified_inquiries, 0);
  assert.deepEqual(data.reader_pages, []);
  assert.deepEqual(data.distribution, []);
});

test("ingests text/plain click beacon payloads cleanly and attributes www/x.ai AI referrals", async () => {
  const db = new DatabaseSync(":memory:");
  for (const file of readdirSync(new URL("../migrations/", import.meta.url)).filter((f) => f.endsWith(".sql")).sort()) {
    db.exec(readFileSync(new URL("../migrations/" + file, import.meta.url), "utf8"));
  }
  const env = {
    ALLOWED_ORIGINS: "https://basinleon.github.io",
    ADMIN_TOKEN: "owner-token",
    HASH_SECRET: "fixture-hash-secret",
    SYSTEM_STATE: { releases: [{ commit: "latest", at: "2026-12-09T00:00:00Z" }], validators: [], sitemap: { missing: [] } },
    DB: {
      prepare(sql) {
        const q = db.prepare(sql);
        return { q, args: [], bind(...args) { return { q, args, async run() { return q.run(...args); } }; }, async run() { return q.run(...this.args); } };
      },
      async batch(statements) {
        return statements.map(({ q, args }) => ({ results: q.all(...args) }));
      }
    }
  };

  for (const [session, referrer] of [
    ["s-pplx", "www.perplexity.ai"],
    ["s-grok", "x.ai"],
    ["s-muse", "www.muse.ai"]
  ]) {
    const res = await worker.fetch(new Request("https://example.com/v1/event", {
      method: "POST",
      headers: {
        origin: "https://basinleon.github.io",
        "content-type": "text/plain;charset=UTF-8",
        "user-agent": "Mozilla/5.0 Chrome/140.0 Safari/537.36"
      },
      body: JSON.stringify({ ...base, session, visitor: `v-${session}`, referrer })
    }), env);
    assert.equal(res.status, 202);
  }

  db.exec("UPDATE events SET received_at = datetime('now', '-5 minutes')");
  const dash = await worker.fetch(new Request("https://example.com/v1/dashboard?days=7", {
    headers: { authorization: "Bearer owner-token" }
  }), env);
  assert.equal(dash.status, 200);
  const data = await dash.json();
  assert.deepEqual(data.ai_referrals, [
    { source: "Grok", visits: 1 },
    { source: "Muse.ai", visits: 1 },
    { source: "Perplexity", visits: 1 }
  ]);
  db.close();
});

test("POST /v1/event returns 503 with CORS headers when D1 throws", async () => {
  const env = {
    ALLOWED_ORIGINS: "https://basinleon.github.io",
    HASH_SECRET: "fixture-hash-secret",
    DB: {
      prepare() {
        return {
          bind() {
            return {
              async run() {
                throw new Error("D1_ERROR: exceeded daily row read limit");
              }
            };
          }
        };
      }
    }
  };
  const res = await worker.fetch(new Request("https://example.com/v1/event", {
    method: "POST",
    headers: {
      origin: "https://basinleon.github.io",
      "content-type": "application/json",
      "user-agent": "Mozilla/5.0 Chrome/140.0 Safari/537.36"
    },
    body: JSON.stringify(base)
  }), env);
  assert.equal(res.status, 503);
  assert.equal(res.headers.get("access-control-allow-origin"), "https://basinleon.github.io");
  assert.equal(res.headers.get("vary"), "Origin");
  assert.deepEqual(await res.json(), { error: "storage_unavailable" });
});

test("POST /v1/event rejects disallowed or missing Origin with 403 and no CORS header", async () => {
  const env = {
    ALLOWED_ORIGINS: "https://basinleon.github.io",
    HASH_SECRET: "fixture-hash-secret",
    DB: { prepare() { throw new Error("should not query DB"); } }
  };
  for (const headers of [
    { origin: "https://evil.example", "content-type": "application/json" },
    { "content-type": "application/json" }
  ]) {
    const res = await worker.fetch(new Request("https://example.com/v1/event", {
      method: "POST",
      headers,
      body: JSON.stringify(base)
    }), env);
    assert.equal(res.status, 403);
    assert.equal(res.headers.get("access-control-allow-origin"), null);
  }
});

test("GET and POST /v1/comments return 503 with CORS headers when D1 throws", async () => {
  const failingDb = {
    prepare() {
      return {
        bind() {
          return {
            async all() { throw new Error("no such table: comments"); },
            async first() { throw new Error("no such table: comments"); },
            async run() { throw new Error("no such table: comments"); }
          };
        }
      };
    }
  };
  const env = {
    ALLOWED_ORIGINS: "https://basinleon.github.io",
    DB: failingDb
  };
  const getRes = await worker.fetch(new Request("https://example.com/v1/comments?page=/", {
    headers: { origin: "https://basinleon.github.io" }
  }), env);
  assert.equal(getRes.status, 503);
  assert.equal(getRes.headers.get("access-control-allow-origin"), "https://basinleon.github.io");
  assert.deepEqual(await getRes.json(), { error: "storage_unavailable" });

  const postRes = await worker.fetch(new Request("https://example.com/v1/comments", {
    method: "POST",
    headers: {
      origin: "https://basinleon.github.io",
      "content-type": "application/json",
      "user-agent": "Mozilla/5.0 Chrome/140.0 Safari/537.36"
    },
    body: JSON.stringify({
      v: 1,
      name: "Reader",
      body: "Valid comment body.",
      page: "/blog/posts/fragment-08.html",
      startedAt: Date.now() - 5000
    })
  }), env);
  assert.equal(postRes.status, 503);
  assert.equal(postRes.headers.get("access-control-allow-origin"), "https://basinleon.github.io");
  assert.deepEqual(await postRes.json(), { error: "storage_unavailable" });
});

test("rewritten analytics queries return zeros on empty DB without NULLs", async () => {
  const { WRITING_LIBRARY_SQL, FRAGMENT_FOLLOW_THROUGH_SQL } = await import("../worker/writing-library.js");
  const { BOOK_TWO_SUMMARY_SQL } = await import("../worker/book-two.js");
  const { READER_COHORT_SQL } = await import("../worker/decision-metrics.js");
  const db = new DatabaseSync(":memory:");
  for (const file of readdirSync(new URL("../migrations/", import.meta.url)).filter((f) => f.endsWith(".sql")).sort()) {
    db.exec(readFileSync(new URL("../migrations/" + file, import.meta.url), "utf8"));
  }
  const since = "2026-11-05 00:00:00";
  const until = "2026-12-24 00:00:00";
  assert.deepEqual({ ...db.prepare(WRITING_LIBRARY_SQL).get(since, until) }, {
    hub_visits: 0, article_landings: 0, second_reads: 0, library: 0, coffee_shop: 0, garden: 0
  });
  assert.deepEqual({ ...db.prepare(BOOK_TWO_SUMMARY_SQL).get(since, until) }, {
    book_two_sessions: 0, hub_visits: 0, hub_engaged: 0, reel_plays: 0, map_visits: 0,
    map_engaged: 0, hub_to_map: 0, hub_to_chapter: 0, map_to_chapter: 0,
    chapter_sessions: 0, audio_plays: 0, fragment_sessions: 0, substack_clicks: 0
  });
  assert.deepEqual(db.prepare(READER_COHORT_SQL).all(since, until), []);
  const fragRows = db.prepare(FRAGMENT_FOLLOW_THROUGH_SQL).all(since, until);
  assert.ok(fragRows.length > 0);
  assert.ok(fragRows.every((r) => r.landings === 0 && r.clicks === 0 && r.opens === 0));
  db.close();
});

test("unicode event payloads normalize and rewritten queries handle 7,000 rows under 500ms", async () => {
  const unicode = normalizeEvent({
    ...base,
    title: "Café & Résumé 🌍",
    detail: { label: "Lire la suite · 日本語", destination: "/blog/" }
  });
  assert.equal(unicode.title, "Café & Résumé 🌍");
  assert.equal(unicode.label, "Lire la suite · 日本語");

  const { WRITING_LIBRARY_SQL, FRAGMENT_FOLLOW_THROUGH_SQL } = await import("../worker/writing-library.js");
  const { BOOK_TWO_SUMMARY_SQL } = await import("../worker/book-two.js");
  const { READER_COHORT_SQL } = await import("../worker/decision-metrics.js");
  const db = new DatabaseSync(":memory:");
  for (const file of readdirSync(new URL("../migrations/", import.meta.url)).filter((f) => f.endsWith(".sql")).sort()) {
    db.exec(readFileSync(new URL("../migrations/" + file, import.meta.url), "utf8"));
  }
  const insert = db.prepare(`
    INSERT INTO events (received_at, event_type, page, session_hash, visitor_hash, destination, label, region, conversion_action, depth)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const pages = [
    "/blog/",
    "/blog/posts/fragment-16.html",
    "/blog/posts/fragment-17.html",
    "/blog/fiction/sam-and-ink/",
    "/blog/fiction/sam-and-ink/map/",
    "/fiction/the-vanishing-archive/"
  ];
  db.exec("BEGIN");
  for (let i = 0; i < 7000; i += 1) {
    const day = String(1 + (i % 20)).padStart(2, "0");
    const session = i % 2 === 0 ? `s-ret-${i % 1000}` : `s-one-${i}`;
    const visitor = i % 2 === 0 ? `v-ret-${i % 500}` : `v-one-${i}`;
    const page = pages[i % pages.length];
    const type = i % 10 === 0 ? "Internal Click" : i % 7 === 0 ? "Scroll Depth" : i % 5 === 0 ? "Engaged Visit" : "Pageview";
    insert.run(
      `2026-12-${day} 12:00:00`,
      type,
      page,
      session,
      visitor,
      type === "Internal Click" ? "/blog/posts/fragment-17.html" : "",
      type === "Internal Click" ? "Writing: read next" : "",
      i % 3 === 0 ? "library" : i % 3 === 1 ? "coffee-shop" : "garden",
      "",
      type === "Scroll Depth" ? (i % 2 === 0 ? 75 : 100) : null
    );
  }
  db.exec("COMMIT");

  const start = performance.now();
  const wl = db.prepare(WRITING_LIBRARY_SQL).get("2026-12-01 00:00:00", "2026-12-24 00:00:00");
  const bt = db.prepare(BOOK_TWO_SUMMARY_SQL).get("2026-12-01 00:00:00", "2026-12-24 00:00:00");
  const rc = db.prepare(READER_COHORT_SQL).all("2026-12-01 00:00:00", "2026-12-24 00:00:00");
  const ff = db.prepare(FRAGMENT_FOLLOW_THROUGH_SQL).all("2026-12-01 00:00:00", "2026-12-24 00:00:00");
  const elapsedMs = performance.now() - start;

  assert.ok(wl.hub_visits > 0);
  assert.ok(bt.book_two_sessions > 0);
  assert.equal(rc.length, 2);
  assert.ok(ff.length > 0);
  assert.ok(elapsedMs < 500, `Expected < 500ms, got ${elapsedMs.toFixed(1)}ms`);
  db.close();
});

test("dashboard API supports traffic=human filtering and returns empty zeros cleanly", async () => {
  const { TRAFFIC_QUALITY_SQL } = await import("../worker/decision-metrics.js");
  const db = new DatabaseSync(":memory:");
  for (const file of readdirSync(new URL("../migrations/", import.meta.url)).filter((f) => f.endsWith(".sql")).sort()) {
    db.exec(readFileSync(new URL("../migrations/" + file, import.meta.url), "utf8"));
  }
  const emptyQ = db.prepare(TRAFFIC_QUALITY_SQL).get("2026-12-01 00:00:00", "2026-12-26 00:00:00");
  assert.deepEqual({ ...emptyQ }, {
    total_sessions: 0, human_sessions: 0, human_visitors: 0, human_engaged: 0,
    suspected_automated_sessions: 0, suspected_automated_engaged: 0,
    kagi_zero_scroll_sessions: 0, sg_zero_scroll_sessions: 0
  });

  const add = db.prepare(`
    INSERT INTO events (received_at, event_type, page, referrer, session_hash, visitor_hash, geo_country, depth)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const nowDay = new Date().toISOString().slice(0, 10);
  add.run(`${nowDay} 01:00:00`, "Pageview", "/blog/posts/fragment-17.html", "kagi.com", "s-bot", "v-bot", "SG", null);
  add.run(`${nowDay} 01:00:20`, "Engaged Visit", "/blog/posts/fragment-17.html", "kagi.com", "s-bot", "v-bot", "SG", null);
  add.run(`${nowDay} 02:00:00`, "Pageview", "/blog/posts/fragment-17.html", "t.co", "s-human", "v-human", "US", null);
  add.run(`${nowDay} 02:00:10`, "Scroll Depth", "/blog/posts/fragment-17.html", "t.co", "s-human", "v-human", "US", 75);
  add.run(`${nowDay} 02:00:20`, "Engaged Visit", "/blog/posts/fragment-17.html", "t.co", "s-human", "v-human", "US", null);

  const env = {
    ADMIN_TOKEN: "fixture-owner",
    SYSTEM_STATE: {
      validators: [],
      sitemap: { missing: [] },
      releases: [{ commit: "latest", at: `${nowDay}T00:00:00Z` }]
    },
    DB: {
      prepare(sql) {
        const q = db.prepare(sql);
        return { q, args: [], bind(...args) { return { q, args }; } };
      },
      async batch(statements) {
        return statements.map(({ q, args }) => ({ results: q.all(...args) }));
      }
    }
  };

  const allRes = await worker.fetch(new Request("https://fixture/v1/dashboard?days=30", { headers: { authorization: "Bearer fixture-owner" } }), env);
  assert.equal(allRes.status, 200);
  const allData = await allRes.json();
  assert.equal(allData.traffic_mode, "all");
  assert.equal(allData.summary.visits, 2);
  assert.equal(allData.traffic_quality.human_sessions, 1);
  assert.equal(allData.traffic_quality.suspected_automated_sessions, 1);

  const humanRes = await worker.fetch(new Request("https://fixture/v1/dashboard?days=30&traffic=human", { headers: { authorization: "Bearer fixture-owner" } }), env);
  assert.equal(humanRes.status, 200);
  const humanData = await humanRes.json();
  assert.equal(humanData.traffic_mode, "human");
  assert.equal(humanData.summary.visits, 1);
  assert.equal(humanData.summary.engaged_visits, 1);
  assert.equal(humanData.book_two.summary.fragment_sessions, 1);
  assert.equal(humanData.traffic_quality.suspected_automated_sessions, 1);
  db.close();
});

test("traffic=human dashboard query path handles 7,000 rows under 500ms", async () => {
  const { WRITING_LIBRARY_SQL, FRAGMENT_FOLLOW_THROUGH_SQL } = await import("../worker/writing-library.js");
  const { BOOK_TWO_SUMMARY_SQL } = await import("../worker/book-two.js");
  const { SUSPECTED_AUTOMATED_SESSIONS_SQL, TRAFFIC_QUALITY_SQL } = await import("../worker/decision-metrics.js");
  const db = new DatabaseSync(":memory:");
  for (const file of readdirSync(new URL("../migrations/", import.meta.url)).filter((f) => f.endsWith(".sql")).sort()) {
    db.exec(readFileSync(new URL("../migrations/" + file, import.meta.url), "utf8"));
  }
  const insert = db.prepare(`
    INSERT INTO events (received_at, event_type, page, referrer, session_hash, visitor_hash, geo_country, depth)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);
  db.exec("BEGIN");
  for (let i = 0; i < 7000; i += 1) {
    const day = String(1 + (i % 20)).padStart(2, "0");
    const isBot = i % 3 === 0;
    const isScroll = !isBot && i >= 1500 && i % 5 === 0;
    insert.run(
      `2026-12-${day} 12:00:00`,
      isScroll ? "Scroll Depth" : "Pageview",
      i % 2 === 0 ? "/blog/posts/fragment-17.html" : "/blog/",
      isBot ? "kagi.com" : "t.co",
      `s-${i % 1500}`,
      `v-${i % 1000}`,
      isBot ? "SG" : "US",
      isScroll ? 75 : null
    );
  }
  db.exec("COMMIT");

  const since = "2026-12-01 00:00:00";
  const until = "2026-12-24 00:00:00";
  const sub = SUSPECTED_AUTOMATED_SESSIONS_SQL.replace("?1", `'${since}'`).replace("?2", `'${until}'`);
  const src = `(SELECT * FROM events WHERE received_at < '${until}' AND session_hash NOT IN (${sub}))`;
  const start = performance.now();
  const tq = db.prepare(TRAFFIC_QUALITY_SQL).get(since, until);
  const wl = db.prepare(WRITING_LIBRARY_SQL.replace(/\b(FROM|JOIN) events\b/g, `$1 ${src}`)).get(since, until);
  const bt = db.prepare(BOOK_TWO_SUMMARY_SQL.replace(/\b(FROM|JOIN) events\b/g, `$1 ${src}`)).get(since, until);
  const ff = db.prepare(FRAGMENT_FOLLOW_THROUGH_SQL.replace(/\b(FROM|JOIN) events\b/g, `$1 ${src}`)).all(since, until);
  const elapsedMs = performance.now() - start;

  assert.equal(tq.total_sessions, 1500);
  assert.ok(wl.hub_visits > 0);
  assert.ok(bt.book_two_sessions > 0);
  assert.ok(ff.length > 0);
  assert.ok(elapsedMs < 500, `Expected < 500ms, got ${elapsedMs.toFixed(1)}ms`);
  db.close();
});

test("blog/reader.js emits only event types accepted by worker EVENT_TYPES", () => {
  const readerSrc = readFileSync(new URL("../../blog/reader.js", import.meta.url), "utf8");
  const matches = [...readerSrc.matchAll(/lbInsightsRecord\(\s*["']([^"']+)["']/g)].map((m) => m[1]);
  assert.ok(matches.length > 0, "expected reader.js to contain lbInsightsRecord calls");
  assert.ok(!readerSrc.includes("Fiction Bridge Impression"));
  assert.ok(!readerSrc.includes("Reader Signal"));
  for (const type of matches) {
    const ev = normalizeEvent({ ...base, type });
    assert.ok(ev, `worker rejected reader.js event type: ${type}`);
  }
});
