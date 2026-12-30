import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { readdirSync, readFileSync } from 'node:fs';
import worker from '../worker/index.js';
import { BOOK_TWO_HUB, BOOK_TWO_MAP, BOOK_TWO_PAGES, BOOK_TWO_SUMMARY_SQL, BOOK_TWO_PAGES_SQL } from '../worker/book-two.js';

function createDb() {
  const db = new DatabaseSync(':memory:');
  for (const file of readdirSync(new URL('../migrations/', import.meta.url)).filter(f => f.endsWith('.sql')).sort()) {
    db.exec(readFileSync(new URL('../migrations/' + file, import.meta.url), 'utf8'));
  }
  return db;
}

test('Book Two funnel SQL tracks hub, map walk-throughs, reel plays, chapters, hallways, and Substack clicks', () => {
  const db = createDb();
  const add = db.prepare(`
    INSERT INTO events(received_at, event_type, session_hash, visitor_hash, page, conversion_category, conversion_action, depth)
    VALUES(?, ?, ?, ?, ?, ?, ?, ?)
  `);

  // Session 1: Hub -> Engaged -> Studio Reel play (twice, should deduplicate) -> Map -> Chapter 00 -> 75% & 100% -> Substack click
  add.run('2026-11-29 10:00:00', 'Pageview', 's1', 'v1', BOOK_TWO_HUB, '', '', null);
  add.run('2026-11-29 10:00:20', 'Engaged Visit', 's1', 'v1', BOOK_TWO_HUB, '', '', null);
  add.run('2026-11-29 10:00:25', 'Conversion', 's1', 'v1', BOOK_TWO_HUB, 'Reader interest', 'reel-play', null);
  add.run('2026-11-29 10:00:40', 'Conversion', 's1', 'v1', BOOK_TWO_HUB, 'Reader interest', 'reel-play', null);
  add.run('2026-11-29 10:01:00', 'Pageview', 's1', 'v1', BOOK_TWO_MAP, '', '', null);
  add.run('2026-11-29 10:01:20', 'Engaged Visit', 's1', 'v1', BOOK_TWO_MAP, '', '', null);
  add.run('2026-11-29 10:02:00', 'Pageview', 's1', 'v1', '/fiction/the-vanishing-archive/', '', '', null);
  add.run('2026-11-29 10:02:20', 'Engaged Visit', 's1', 'v1', '/fiction/the-vanishing-archive/', '', '', null);
  add.run('2026-11-29 10:02:40', 'Scroll Depth', 's1', 'v1', '/fiction/the-vanishing-archive/', '', '', 75);
  add.run('2026-11-29 10:03:00', 'Scroll Depth', 's1', 'v1', '/fiction/the-vanishing-archive/', '', '', 100);
  add.run('2026-11-29 10:03:05', 'Conversion', 's1', 'v1', '/fiction/the-vanishing-archive/', 'Reader interest', 'audio-play', null);
  add.run('2026-11-29 10:03:10', 'Conversion', 's1', 'v1', '/fiction/the-vanishing-archive/', 'Reader interest', 'subscription-outbound', null);

  // Session 2: Lands directly on Fragment 17 -> 75% scroll -> Substack click
  add.run('2026-11-29 11:00:00', 'Pageview', 's2', 'v2', '/blog/posts/fragment-17.html', '', '', null);
  add.run('2026-11-29 11:00:20', 'Engaged Visit', 's2', 'v2', '/blog/posts/fragment-17.html', '', '', null);
  add.run('2026-11-29 11:00:35', 'Scroll Depth', 's2', 'v2', '/blog/posts/fragment-17.html', '', '', 75);
  add.run('2026-11-29 11:00:40', 'Conversion', 's2', 'v2', '/blog/posts/fragment-17.html', 'Reader interest', 'subscription-outbound', null);

  // Session 3: Map first, then Hub (should NOT count as hub_to_map), then live Chapter 08
  add.run('2026-11-29 12:00:00', 'Pageview', 's3', 'v3', BOOK_TWO_MAP, '', '', null);
  add.run('2026-11-29 12:01:00', 'Pageview', 's3', 'v3', BOOK_TWO_HUB, '', '', null);
  add.run('2026-11-29 12:02:00', 'Pageview', 's3', 'v3', '/blog/posts/sam-ink-the-deleted-sentence.html', '', '', null);

  // Session 5: Lands directly on Fragment 21
  add.run('2026-11-29 12:03:00', 'Pageview', 's5', 'v5', '/blog/posts/fragment-21.html', '', '', null);

  // Session 4: Non-Book-Two page (should be excluded)
  add.run('2026-11-29 12:05:00', 'Pageview', 's4', 'v4', '/work-with-me/', '', '', null);

  const summary = db.prepare(BOOK_TWO_SUMMARY_SQL).get('2026-11-29 00:00:00', '2026-11-30 00:00:00');
  assert.deepEqual({ ...summary }, {
    book_two_sessions: 4,
    hub_visits: 2,
    hub_engaged: 1,
    reel_plays: 1,
    map_visits: 2,
    map_engaged: 1,
    hub_to_map: 1,
    hub_to_chapter: 2,
    map_to_chapter: 2,
    chapter_sessions: 2,
    audio_plays: 1,
    fragment_sessions: 2,
    substack_clicks: 2
  });

  const pages = db.prepare(BOOK_TWO_PAGES_SQL).all('2026-11-29 00:00:00', '2026-11-30 00:00:00');
  assert.equal(pages.length, BOOK_TWO_PAGES.length);
  const hubRow = pages.find(p => p.path === BOOK_TWO_HUB);
  assert.equal(hubRow.visits, 2);
  assert.equal(hubRow.engaged, 1);
  assert.equal(hubRow.reel_plays, 1);

  const ch00 = pages.find(p => p.path === '/fiction/the-vanishing-archive/');
  assert.equal(ch00.visits, 1);
  assert.equal(ch00.engaged, 1);
  assert.equal(ch00.deep_scrolls, 1);
  assert.equal(ch00.completed, 1);
  assert.equal(ch00.substack_clicks, 1);

  const f17 = pages.find(p => p.path === '/blog/posts/fragment-17.html');
  assert.equal(f17.visits, 1);
  assert.equal(f17.deep_scrolls, 1);
  assert.equal(f17.completed, 0);
  assert.equal(f17.substack_clicks, 1);

  const ch08 = pages.find(p => p.path === '/blog/posts/sam-ink-the-deleted-sentence.html');
  assert.equal(ch08.kind, 'chapter');
  assert.equal(ch08.visits, 1);
  assert.ok(pages.some(p => p.code === 'F19' && p.path === '/blog/posts/fragment-19.html'));
  assert.ok(pages.some(p => p.code === 'F20' && p.path === '/blog/posts/fragment-20.html'));
  const f21 = pages.find(p => p.code === 'F21' && p.path === '/blog/posts/fragment-21.html');
  assert.ok(f21);
  assert.equal(f21.visits, 1);

  db.close();
});

test('dashboard API includes book_two summary and ordered pages', async () => {
  const db = createDb();
  const add = db.prepare(`
    INSERT INTO events(received_at, event_type, session_hash, visitor_hash, page, conversion_category, conversion_action)
    VALUES(?, ?, ?, ?, ?, ?, ?)
  `);
  const baseMs = Date.now() - 3600_000;
  const recentSql = (offsetSec = 0) =>
    new Date(baseMs + offsetSec * 1000).toISOString().slice(0, 19).replace('T', ' ');
  const recentIso = (offsetSec = 0) =>
    new Date(baseMs + offsetSec * 1000).toISOString().replace(/\.\d{3}Z$/, 'Z');
  add.run(recentSql(0), 'Pageview', 's-hub', 'v-hub', BOOK_TWO_HUB, '', '');
  add.run(recentSql(10), 'Conversion', 's-hub', 'v-hub', BOOK_TWO_HUB, 'Reader interest', 'reel-play');
  add.run(recentSql(60), 'Pageview', 's-hub', 'v-hub', BOOK_TWO_MAP, '', '');

  const env = {
    ADMIN_TOKEN: 'fixture-owner',
    SYSTEM_STATE: {
      validators: [],
      sitemap: { missing: [] },
      releases: [{ commit: 'latest', at: recentIso(-86400) }]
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

  const response = await worker.fetch(
    new Request('https://fixture/v1/dashboard?days=30', { headers: { authorization: 'Bearer fixture-owner' } }),
    env
  );
  assert.equal(response.status, 200);
  const data = await response.json();
  assert.equal(data.book_two.summary.hub_visits, 1);
  assert.equal(data.book_two.summary.reel_plays, 1);
  assert.equal(data.book_two.summary.hub_to_map, 1);
  assert.equal(data.book_two.pages.length, BOOK_TWO_PAGES.length);
  db.close();
});
