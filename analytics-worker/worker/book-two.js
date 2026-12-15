export const BOOK_TWO_HUB = '/blog/fiction/sam-and-ink/';
export const BOOK_TWO_MAP = '/blog/fiction/sam-and-ink/map/';

export const BOOK_TWO_PAGES = [
  { path: BOOK_TWO_HUB, kind: 'hub', code: 'HUB', title: 'Book Two Hub' },
  { path: BOOK_TWO_MAP, kind: 'map', code: 'MAP', title: 'Walkable Fragment Map' },
  { path: '/fiction/the-vanishing-archive/', kind: 'chapter', code: '00', title: 'The Vanishing Archive' },
  { path: '/blog/posts/sam-ink-the-typewriter.html', kind: 'chapter', code: '01', title: 'The Typewriter' },
  { path: '/blog/posts/sam-ink-the-outage.html', kind: 'chapter', code: '02', title: 'The Outage' },
  { path: '/blog/posts/the-archive-was-empty.html', kind: 'chapter', code: '03', title: 'The Archive Was Empty' },
  { path: '/blog/posts/sam-ink-the-signal.html', kind: 'chapter', code: '04', title: 'The Signal' },
  { path: '/blog/posts/sam-ink-note-in-the-other-room.html', kind: 'chapter', code: '05', title: 'The Note in the Other Room' },
  { path: '/blog/posts/the-archivist-letter-004.html', kind: 'chapter', code: '06', title: 'The Archivist: Letter 004' },
  { path: '/blog/posts/sam-ink-starlight-map.html', kind: 'chapter', code: '07', title: 'The Map Made of Starlight' },
  { path: '/blog/posts/sam-ink-the-deleted-sentence.html', kind: 'chapter', code: '08', title: 'The Deleted Sentence' },
  { path: '/blog/posts/fragment-06.html', kind: 'fragment', code: 'F06', title: 'Fragment 06' },
  { path: '/blog/posts/fragment-07.html', kind: 'fragment', code: 'F07', title: 'Fragment 07' },
  { path: '/blog/posts/fragment-08.html', kind: 'fragment', code: 'F08', title: 'Fragment 08' },
  { path: '/blog/posts/fragment-09.html', kind: 'fragment', code: 'F09', title: 'Fragment 09' },
  { path: '/blog/posts/fragment-10.html', kind: 'fragment', code: 'F10', title: 'Fragment 10' },
  { path: '/blog/posts/fragment-11.html', kind: 'fragment', code: 'F11', title: 'Fragment 11' },
  { path: '/blog/posts/fragment-12.html', kind: 'fragment', code: 'F12', title: 'Fragment 12' },
  { path: '/blog/posts/fragment-13.html', kind: 'fragment', code: 'F13', title: 'Fragment 13' },
  { path: '/blog/posts/fragment-14.html', kind: 'fragment', code: 'F14', title: 'Fragment 14' },
  { path: '/blog/posts/fragment-15.html', kind: 'fragment', code: 'F15', title: 'Fragment 15' },
  { path: '/blog/posts/fragment-16.html', kind: 'fragment', code: 'F16', title: 'Fragment 16' },
  { path: '/blog/posts/fragment-17.html', kind: 'fragment', code: 'F17', title: 'Fragment 17' },
  { path: '/blog/posts/fragment-18.html', kind: 'fragment', code: 'F18', title: 'Fragment 18' },
  { path: '/blog/posts/fragment-19.html', kind: 'fragment', code: 'F19', title: 'Fragment 19' },
  { path: '/blog/posts/fragment-20.html', kind: 'fragment', code: 'F20', title: 'Fragment 20' }
];

const catalogJson = JSON.stringify(
  BOOK_TWO_PAGES.map((item, position) => ({ ...item, position }))
).replaceAll("'", "''");

export const BOOK_TWO_SUMMARY_SQL = `WITH catalog AS (
  SELECT
    json_extract(value, '$.path') AS path,
    json_extract(value, '$.kind') AS kind
  FROM json_each('${catalogJson}')
), scoped AS (
  SELECT e.id, e.event_type, e.session_hash, e.page, e.conversion_action, c.kind
  FROM events e
  JOIN catalog c ON c.path = e.page
  WHERE e.received_at >= ?1 AND e.received_at < ?2
), views AS (
  SELECT id, session_hash, page, kind
  FROM scoped
  WHERE event_type = 'Pageview'
), hub_first AS (
  SELECT session_hash, MIN(id) AS first_id
  FROM views
  WHERE kind = 'hub'
  GROUP BY session_hash
), map_first AS (
  SELECT session_hash, MIN(id) AS first_id
  FROM views
  WHERE kind = 'map'
  GROUP BY session_hash
)
SELECT
  (SELECT COUNT(DISTINCT session_hash) FROM views) AS book_two_sessions,
  (SELECT COUNT(*) FROM hub_first) AS hub_visits,
  (SELECT COUNT(DISTINCT session_hash) FROM scoped WHERE kind = 'hub' AND event_type = 'Engaged Visit') AS hub_engaged,
  (SELECT COUNT(DISTINCT session_hash) FROM scoped WHERE kind = 'hub' AND event_type = 'Conversion' AND conversion_action = 'reel-play') AS reel_plays,
  (SELECT COUNT(*) FROM map_first) AS map_visits,
  (SELECT COUNT(DISTINCT session_hash) FROM scoped WHERE kind = 'map' AND event_type = 'Engaged Visit') AS map_engaged,
  (SELECT COUNT(DISTINCT m.session_hash)
   FROM map_first m
   JOIN hub_first h ON h.session_hash = m.session_hash
   WHERE EXISTS (
     SELECT 1 FROM views v
     WHERE v.session_hash = m.session_hash AND v.kind = 'map' AND v.id > h.first_id
   )) AS hub_to_map,
  (SELECT COUNT(DISTINCT h.session_hash)
   FROM hub_first h
   WHERE EXISTS (
     SELECT 1 FROM views v
     WHERE v.session_hash = h.session_hash AND v.kind = 'chapter' AND v.id > h.first_id
   )) AS hub_to_chapter,
  (SELECT COUNT(DISTINCT m.session_hash)
   FROM map_first m
   WHERE EXISTS (
     SELECT 1 FROM views v
     WHERE v.session_hash = m.session_hash AND v.kind = 'chapter' AND v.id > m.first_id
   )) AS map_to_chapter,
  (SELECT COUNT(DISTINCT session_hash) FROM views WHERE kind = 'chapter') AS chapter_sessions,
  (SELECT COUNT(DISTINCT session_hash) FROM scoped WHERE event_type = 'Conversion' AND conversion_action = 'audio-play') AS audio_plays,
  (SELECT COUNT(DISTINCT session_hash) FROM views WHERE kind = 'fragment') AS fragment_sessions,
  (SELECT COALESCE(SUM(CASE WHEN event_type = 'Conversion' AND conversion_action = 'subscription-outbound' THEN 1 ELSE 0 END), 0) FROM scoped) AS substack_clicks`;

export const BOOK_TWO_PAGES_SQL = `WITH catalog AS (
  SELECT
    CAST(json_extract(value, '$.position') AS INTEGER) AS position,
    json_extract(value, '$.path') AS path,
    json_extract(value, '$.kind') AS kind,
    json_extract(value, '$.code') AS code,
    json_extract(value, '$.title') AS title
  FROM json_each('${catalogJson}')
), scoped AS (
  SELECT e.event_type, e.session_hash, e.page, e.depth, e.conversion_action
  FROM events e
  JOIN catalog c ON c.path = e.page
  WHERE e.received_at >= ?1 AND e.received_at < ?2
)
SELECT
  c.path,
  c.kind,
  c.code,
  c.title,
  COUNT(DISTINCT CASE WHEN s.event_type = 'Pageview' THEN s.session_hash END) AS visits,
  COUNT(DISTINCT CASE WHEN s.event_type = 'Engaged Visit' THEN s.session_hash END) AS engaged,
  COUNT(DISTINCT CASE WHEN s.event_type = 'Scroll Depth' AND s.depth >= 75 THEN s.session_hash END) AS deep_scrolls,
  COUNT(DISTINCT CASE WHEN s.event_type = 'Scroll Depth' AND s.depth >= 100 THEN s.session_hash END) AS completed,
  COALESCE(SUM(CASE WHEN s.event_type = 'Conversion' AND s.conversion_action = 'subscription-outbound' THEN 1 ELSE 0 END), 0) AS substack_clicks,
  COUNT(DISTINCT CASE WHEN s.event_type = 'Conversion' AND s.conversion_action = 'reel-play' THEN s.session_hash END) AS reel_plays,
  COUNT(DISTINCT CASE WHEN s.event_type = 'Conversion' AND s.conversion_action = 'audio-play' THEN s.session_hash END) AS audio_plays
FROM catalog c
LEFT JOIN scoped s ON s.page = c.path
GROUP BY c.position, c.path, c.kind, c.code, c.title
ORDER BY c.position ASC`;
