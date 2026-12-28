import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { DISTRIBUTION_SQL } from '../worker/distribution.js';
import { OCT16_CHANNELS, OCT16_AI_ENGINES, DEFAULT_CAMPAIGN, buildDistributionLink, buildAiDiscoveryLink } from '../src/distribution-taxonomy.js';

test('distribution preserves entry attribution and deduplicates session outcomes', () => {
  const db = new DatabaseSync(':memory:');
  db.exec(`CREATE TABLE events (id INTEGER PRIMARY KEY, received_at TEXT, event_type TEXT, session_hash TEXT, page TEXT, campaign_source TEXT DEFAULT '', campaign_medium TEXT DEFAULT '', campaign_name TEXT DEFAULT '', referrer TEXT DEFAULT '', depth INTEGER, conversion_action TEXT DEFAULT '');`);
  const insert = db.prepare(`INSERT INTO events(received_at,event_type,session_hash,page,campaign_source,campaign_medium,campaign_name,depth,conversion_action) VALUES (?,?,?,?,?,?,?,?,?)`);
  const add = (type,session,page,depth=null,action='',source='x') => insert.run('2026-09-14 12:00:00',type,session,page,source,'social','test--a',depth,action);
  add('Pageview','one','/fiction/a/');
  add('Pageview','one','/fiction/a/');
  add('Engaged Visit','one','/fiction/a/');
  add('Engaged Visit','one','/fiction/a/');
  add('Scroll Depth','one','/fiction/a/',75);
  add('Pageview','one','/blog/posts/b.html');
  add('Conversion','one','/blog/posts/b.html',null,'subscription-outbound');
  add('Conversion','one','/blog/posts/b.html',null,'subscription-outbound');
  add('Pageview','two','/fiction/a/');
  add('Engaged Visit','two','/blog/posts/b.html');
  const rows = db.prepare(DISTRIBUTION_SQL).all('2026-09-14 00:00:00');
  assert.equal(rows.length,1);
  assert.equal(rows[0].visits,2);
  assert.equal(rows[0].engaged,1);
  assert.equal(rows[0].deep_scroll,1);
  assert.equal(rows[0].onward,1);
  assert.equal(rows[0].subscription_clicks,1);
  assert.equal(db.prepare(DISTRIBUTION_SQL).all('2026-09-15 00:00:00').length,0);
  db.close();
});

test('Oct 16 distribution taxonomy builds exact UTM tags without double-suffixing', () => {
  const expected = [
    ['facebook', 'social', 'organic-dist-02--fb'],
    ['instagram', 'social', 'organic-dist-02--ig'],
    ['threads', 'social', 'organic-dist-02--th'],
    ['linkedin', 'social', 'organic-dist-02--li'],
    ['substack', 'social', 'organic-dist-02--ss'],
    ['email', 'email', 'organic-dist-02--em'],
    ['intro', 'referral', 'organic-dist-02--wi'],
    ['x', 'social', 'organic-dist-02--x']
  ];
  assert.equal(DEFAULT_CAMPAIGN, 'organic-dist-02');
  assert.equal(OCT16_CHANNELS.length, expected.length);
  expected.forEach(([source, medium, campaign], i) => {
    const url = new URL(buildDistributionLink(OCT16_CHANNELS[i], '/blog/posts/fragment-17.html'));
    assert.equal(url.searchParams.get('utm_source'), source);
    assert.equal(url.searchParams.get('utm_medium'), medium);
    assert.equal(url.searchParams.get('utm_campaign'), campaign);
  });

  // Passing an already-suffixed campaign base does not double-append.
  const fb = OCT16_CHANNELS[0];
  const deduped = new URL(buildDistributionLink(fb, '/', 'organic-dist-02--fb'));
  assert.equal(deduped.searchParams.get('utm_campaign'), 'organic-dist-02--fb');
  const xCh = OCT16_CHANNELS[7];
  const dedupedX = new URL(buildDistributionLink(xCh, '/', 'organic-dist-02--x'));
  assert.equal(dedupedX.searchParams.get('utm_campaign'), 'organic-dist-02--x');

  // Optional variation appends cleanly after the channel suffix.
  const withVar = new URL(buildDistributionLink(OCT16_CHANNELS[3], '/case-studies/', 'organic-dist-02', 'a'));
  assert.equal(withVar.searchParams.get('utm_campaign'), 'organic-dist-02--li-a');

  // All 6 core AI discovery sources emit utm_medium=ai and utm_campaign=ai-discovery.
  const coreAi = ['chatgpt', 'claude', 'perplexity', 'gemini', 'grok', 'copilot'];
  for (const engine of coreAi) {
    assert.ok(OCT16_AI_ENGINES.some(item => item.value === engine));
    const aiUrl = new URL(buildAiDiscoveryLink(engine, '/blog/fiction/sam-and-ink/'));
    assert.equal(aiUrl.searchParams.get('utm_source'), engine);
    assert.equal(aiUrl.searchParams.get('utm_medium'), 'ai');
    assert.equal(aiUrl.searchParams.get('utm_campaign'), 'ai-discovery');
  }
});
