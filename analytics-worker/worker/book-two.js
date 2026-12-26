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
  { path: '/blog/posts/fragment-20.html', kind: 'fragment', code: 'F20', title: 'Fragment 20' },
  { path: '/blog/posts/fragment-21.html', kind: 'fragment', code: 'F21', title: 'Fragment 21' }
];

const catalogJson = JSON.stringify(
  BOOK_TWO_PAGES.map((item, position) => ({ ...item, position }))
).replaceAll("'", "''");

export const BOOK_TWO_SUMMARY_SQL = `WITH catalog AS MATERIALIZED (
  SELECT
    json_extract(value, '$.path') AS path,
    json_extract(value, '$.kind') AS kind
  FROM json_each('${catalogJson}')
), scoped AS MATERIALIZED (
  SELECT e.id, e.event_type, e.session_hash, e.conversion_action, c.kind
  FROM catalog c
  JOIN events e ON e.page = c.path
  WHERE e.received_at >= ?1 AND e.received_at < ?2
), per_session AS (
  SELECT
    session_hash,
    MAX(event_type = 'Pageview') AS has_view,
    MIN(CASE WHEN event_type = 'Pageview' AND kind = 'hub' THEN id END) AS first_hub,
    MAX(CASE WHEN event_type = 'Pageview' AND kind = 'map' THEN id END) AS last_map,
    MIN(CASE WHEN event_type = 'Pageview' AND kind = 'map' THEN id END) AS first_map,
    MAX(CASE WHEN event_type = 'Pageview' AND kind = 'chapter' THEN id END) AS last_chapter,
    MAX(event_type = 'Pageview' AND kind = 'fragment') AS has_fragment,
    MAX(kind = 'hub' AND event_type = 'Engaged Visit') AS hub_engaged,
    MAX(kind = 'hub' AND event_type = 'Conversion' AND conversion_action = 'reel-play') AS reel_play,
    MAX(kind = 'map' AND event_type = 'Engaged Visit') AS map_engaged,
    MAX(event_type = 'Conversion' AND conversion_action = 'audio-play') AS audio_play,
    SUM(CASE WHEN event_type = 'Conversion' AND conversion_action = 'subscription-outbound' THEN 1 ELSE 0 END) AS substack_clicks
  FROM scoped
  GROUP BY session_hash
)
SELECT
  COALESCE(SUM(has_view), 0) AS book_two_sessions,
  COALESCE(SUM(CASE WHEN first_hub IS NOT NULL THEN 1 ELSE 0 END), 0) AS hub_visits,
  COALESCE(SUM(hub_engaged), 0) AS hub_engaged,
  COALESCE(SUM(reel_play), 0) AS reel_plays,
  COALESCE(SUM(CASE WHEN first_map IS NOT NULL THEN 1 ELSE 0 END), 0) AS map_visits,
  COALESCE(SUM(map_engaged), 0) AS map_engaged,
  COALESCE(SUM(CASE WHEN first_hub IS NOT NULL AND last_map > first_hub THEN 1 ELSE 0 END), 0) AS hub_to_map,
  COALESCE(SUM(CASE WHEN first_hub IS NOT NULL AND last_chapter > first_hub THEN 1 ELSE 0 END), 0) AS hub_to_chapter,
  COALESCE(SUM(CASE WHEN first_map IS NOT NULL AND last_chapter > first_map THEN 1 ELSE 0 END), 0) AS map_to_chapter,
  COALESCE(SUM(CASE WHEN last_chapter IS NOT NULL THEN 1 ELSE 0 END), 0) AS chapter_sessions,
  COALESCE(SUM(audio_play), 0) AS audio_plays,
  COALESCE(SUM(has_fragment), 0) AS fragment_sessions,
  COALESCE(SUM(substack_clicks), 0) AS substack_clicks
FROM per_session`;

export const BOOK_TWO_PAGES_SQL = `WITH catalog AS MATERIALIZED (
  SELECT
    CAST(json_extract(value, '$.position') AS INTEGER) AS position,
    json_extract(value, '$.path') AS path,
    json_extract(value, '$.kind') AS kind,
    json_extract(value, '$.code') AS code,
    json_extract(value, '$.title') AS title
  FROM json_each('${catalogJson}')
), scoped AS MATERIALIZED (
  SELECT e.event_type, e.session_hash, e.page, e.depth, e.conversion_action
  FROM catalog c
  JOIN events e ON e.page = c.path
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
