import readingPaths from './reading-paths.json' with { type: 'json' };
export const WRITING_LIBRARY_RELEASE = {
  commit: 'ade162ede6e6ca35849657a72a8c012b7eb81593',
  name: 'The Writing Library',
  at: '2026-11-05T05:25:18Z',
  url: 'https://github.com/BasinLeon/basinleon.github.io/actions/runs/41973786084'
};

// Attribute a room click only when its destination also has a pageview in the
// same session. A navigation beacon can reach the server after the pageview.
export const WRITING_LIBRARY_SQL = `WITH views AS MATERIALIZED (
  SELECT id, session_hash, page,
    ROW_NUMBER() OVER (PARTITION BY session_hash ORDER BY id) AS rn
  FROM events
  WHERE event_type='Pageview' AND received_at>=?1 AND received_at<?2
), hub AS MATERIALIZED (
  SELECT session_hash, MIN(id) AS first_hub
  FROM views WHERE page='/blog/'
  GROUP BY session_hash
), post_hub_articles AS MATERIALIZED (
  SELECT v.session_hash, v.page
  FROM views v JOIN hub h ON h.session_hash=v.session_hash
  WHERE v.page LIKE '/blog/posts/%.html' AND v.id > h.first_hub
  GROUP BY v.session_hash, v.page
), room_reads AS MATERIALIZED (
  SELECT DISTINCT e.session_hash, e.region
  FROM events e
  JOIN post_hub_articles a ON a.session_hash=e.session_hash AND a.page=e.destination
  WHERE e.received_at>=?1 AND e.received_at<?2
    AND e.event_type='Internal Click'
    AND e.page='/blog/'
    AND e.region IN ('library','coffee-shop','garden')
)
SELECT
  (SELECT COUNT(*) FROM hub) AS hub_visits,
  (SELECT COUNT(*) FROM views WHERE rn=1 AND page LIKE '/blog/posts/%.html') AS article_landings,
  (SELECT COUNT(*) FROM (SELECT session_hash FROM post_hub_articles GROUP BY session_hash HAVING COUNT(*)>=2)) AS second_reads,
  COALESCE(SUM(region='library'), 0) AS library,
  COALESCE(SUM(region='coffee-shop'), 0) AS coffee_shop,
  COALESCE(SUM(region='garden'), 0) AS garden
FROM room_reads`;

// Earliest verified recommendation coverage; newer paths carry their own cutoff.
export const FRAGMENT_FOLLOW_THROUGH_START = '2026-11-05 08:14:25';

// The manifest is checked against the actual published cards before deployment.
export const FRAGMENT_FOLLOW_THROUGH_SQL = `WITH recommendations AS MATERIALIZED (
 SELECT json_extract(value,'$.fragment') AS fragment,
   json_extract(value,'$.destination') AS destination,
   json_extract(value,'$.title') AS title,
   json_extract(value,'$.destination_title') AS destination_title,
   json_extract(value,'$.since') AS coverage_since
 FROM json_each('${JSON.stringify(readingPaths).replaceAll("'", "''")}')
), landings AS MATERIALIZED (
  SELECT e.id, e.session_hash, r.fragment, r.destination
  FROM recommendations r JOIN events e ON e.page=r.fragment
  WHERE e.event_type='Pageview' AND e.received_at>=?1 AND e.received_at<?2 AND e.received_at>=r.coverage_since
    AND NOT EXISTS (
      SELECT 1 FROM events prior
      WHERE prior.session_hash=e.session_hash AND prior.event_type='Pageview' AND prior.id<e.id
    )
), outcomes AS (
  SELECT l.fragment, l.destination, l.session_hash,
    MAX(c.id IS NOT NULL) AS clicked,
    MAX(CASE WHEN c.id IS NOT NULL AND EXISTS (
      SELECT 1 FROM events v
      WHERE v.session_hash=l.session_hash AND v.event_type='Pageview' AND v.page=l.destination
        AND v.id>l.id AND v.received_at>=?1 AND v.received_at<?2
        AND v.received_at>=datetime(c.received_at, '-10 seconds')
    ) THEN 1 ELSE 0 END) AS opened
  FROM landings l LEFT JOIN events c ON c.session_hash=l.session_hash
    AND c.page=l.fragment AND c.destination=l.destination
    AND c.event_type='Internal Click' AND c.label IN ('Writing: read next', 'Sam & Ink: next', 'Sam & Ink: previous', 'Fiction: next story')
    AND c.id>l.id AND c.received_at>=?1 AND c.received_at<?2
  GROUP BY l.fragment, l.destination, l.session_hash
)
SELECT r.fragment, r.destination, r.title, r.destination_title, MAX(r.coverage_since, ?1) AS coverage_since, COUNT(o.session_hash) AS landings,
  COALESCE(SUM(o.clicked),0) AS clicks, COALESCE(SUM(o.opened),0) AS opens
FROM recommendations r LEFT JOIN outcomes o ON o.fragment=r.fragment AND o.destination=r.destination
GROUP BY r.fragment, r.destination ORDER BY r.fragment`;
