// Counts use one bounded event window. No new identifiers or personal data.
export const EMAIL_PREDICATE = `event_type='Email Click' AND page IN ('/','/gtm-systems/','/resume.html','/case-studies/') AND destination IN ('email','gmail')`;
export const METRICS_SQL = `WITH bounded AS (
 SELECT * FROM events WHERE received_at>=? AND received_at<?
) SELECT
 COUNT(DISTINCT CASE WHEN event_type='Pageview' THEN visitor_hash END) AS unique_visitors,
 COUNT(DISTINCT CASE WHEN event_type='Pageview' THEN session_hash END) AS visits,
 COUNT(DISTINCT CASE WHEN event_type='Engaged Visit' THEN session_hash END) AS engaged_visits,
 SUM(event_type='Conversion') AS conversion_actions,
 COUNT(DISTINCT CASE WHEN event_type='Pageview' AND page='/working-session/' THEN session_hash END) AS offer_visits,
 COUNT(DISTINCT CASE WHEN page='/working-session/' AND conversion_action='working-session-request' THEN session_hash END) AS request_clicks,
 COUNT(DISTINCT CASE WHEN page='/working-session/' AND conversion_action='contact-form-start' THEN session_hash END) AS form_starts,
 COUNT(DISTINCT CASE WHEN ${EMAIL_PREDICATE} THEN session_hash END) AS email_actions
 FROM bounded`;
export const EMAIL_SQL = `SELECT
 page,
 CASE WHEN event_type='Conversion' AND conversion_action='copy-email' THEN 'copy-email' ELSE destination END AS destination,
 COUNT(*) AS clicks,
 COUNT(DISTINCT session_hash) AS sessions
 FROM events
 WHERE received_at>=? AND received_at<?
   AND page IN ('/','/gtm-systems/','/resume.html','/case-studies/')
   AND ((event_type='Email Click' AND destination IN ('email','gmail'))
        OR (event_type='Conversion' AND conversion_action='copy-email'))
 GROUP BY page, CASE WHEN event_type='Conversion' AND conversion_action='copy-email' THEN 'copy-email' ELSE destination END
 ORDER BY page, destination`;
export function releasePeriods(releases, now = new Date()) {
 const sorted = [...releases].sort((a,b)=>b.at.localeCompare(a.at));
 const latest=sorted[0], previous=sorted[1];
 if(!latest || !previous) return null;
 return {current:{since:latest.at,until:now.toISOString(),commit:latest.commit},previous:{since:previous.at,until:latest.at,commit:previous.commit}};
}
export function sqlTime(value) { return new Date(value).toISOString().slice(0,19).replace('T',' '); }
export function compareMetrics(current, previous) {
 return Object.fromEntries(['unique_visitors','visits','engaged_visits','conversion_actions','request_clicks','form_starts','email_actions'].map(key=>{
  const value=Number(current[key]||0), prior=Number(previous[key]||0);
  return [key,{current:value,previous:prior,delta:value-prior,percent:prior?(value-prior)/prior*100:null}];
 }));
}

// Adjacent periods of exactly the same duration, bounded by retained coverage.
export function equalWindow(since, until, coverage='2026-08-09 00:00:00') {
 const end=new Date(until.replace(' ','T')+'Z'), start=new Date(since.replace(' ','T')+'Z');
 const prior=new Date(start.getTime()-(end-start));
 return {current:{since,until},previous:{since:sqlTime(prior),until:since},available:sqlTime(prior)>=coverage};
}
export const READER_COHORT_SQL = `WITH session_stats AS (
  SELECT
    visitor_hash,
    session_hash,
    MAX(event_type = 'Pageview') AS has_pv,
    MAX(event_type = 'Engaged Visit') AS engaged,
    MAX(event_type = 'Scroll Depth' AND depth >= 75) AS deep_read,
    MAX(event_type = 'Scroll Depth' AND depth >= 100) AS completed
  FROM events
  WHERE received_at >= ? AND received_at < ?
  GROUP BY visitor_hash, session_hash
  HAVING has_pv = 1
), tagged AS (
  SELECT
    visitor_hash,
    session_hash,
    engaged,
    deep_read,
    completed,
    COUNT(*) OVER (PARTITION BY visitor_hash) AS visitor_sessions
  FROM session_stats
)
SELECT
  CASE WHEN visitor_sessions > 1 THEN 'returning' ELSE 'single' END AS cohort,
  COUNT(DISTINCT visitor_hash) AS visitors,
  COUNT(*) AS visits,
  SUM(engaged) AS engaged,
  SUM(deep_read) AS deep_reads,
  SUM(completed) AS completed
FROM tagged
GROUP BY cohort`;

const INTERACTION_TYPES_SQL = `('Internal Click','Outbound Click','Email Click','Phone Click','Download','Conversion','Form Start','Hiring Funnel Step')`;

// Single-pass classification of suspected crawler/proxy sessions inside [?1, ?2):
// zero scroll >=25%, zero interaction/conversion events, and either kagi.com entry
// referrer or single-page Singapore session. Humans who scroll, click, convert,
// or view 2+ pages stay classified as human.
export const SUSPECTED_AUTOMATED_SESSIONS_SQL = `SELECT session_hash FROM (
  SELECT
    session_hash,
    SUM(CASE WHEN event_type = 'Pageview' THEN 1 ELSE 0 END) AS pv_count,
    MAX(CASE WHEN event_type = 'Scroll Depth' AND depth >= 25 THEN 1 ELSE 0 END) AS has_scroll,
    MAX(CASE WHEN event_type IN ${INTERACTION_TYPES_SQL} THEN 1 ELSE 0 END) AS has_interaction,
    MAX(CASE WHEN event_type = 'Pageview' AND LOWER(referrer) IN ('kagi.com', 'www.kagi.com') THEN 1 ELSE 0 END) AS has_kagi_ref,
    MAX(CASE WHEN geo_country = 'SG' THEN 1 ELSE 0 END) AS has_sg_geo
  FROM events
  WHERE received_at >= ?1 AND received_at < ?2
  GROUP BY session_hash
) WHERE pv_count >= 1 AND has_scroll = 0 AND has_interaction = 0
  AND (has_kagi_ref = 1 OR (has_sg_geo = 1 AND pv_count = 1))`;

export const TRAFFIC_QUALITY_SQL = `WITH per_session AS MATERIALIZED (
  SELECT
    session_hash,
    visitor_hash,
    SUM(CASE WHEN event_type = 'Pageview' THEN 1 ELSE 0 END) AS pv_count,
    MAX(CASE WHEN event_type = 'Engaged Visit' THEN 1 ELSE 0 END) AS engaged,
    MAX(CASE WHEN event_type = 'Scroll Depth' AND depth >= 25 THEN 1 ELSE 0 END) AS has_scroll,
    MAX(CASE WHEN event_type IN ${INTERACTION_TYPES_SQL} THEN 1 ELSE 0 END) AS has_interaction,
    MAX(CASE WHEN event_type = 'Pageview' AND LOWER(referrer) IN ('kagi.com', 'www.kagi.com') THEN 1 ELSE 0 END) AS has_kagi_ref,
    MAX(CASE WHEN geo_country = 'SG' THEN 1 ELSE 0 END) AS has_sg_geo
  FROM events
  WHERE received_at >= ?1 AND received_at < ?2
  GROUP BY session_hash
), classified AS (
  SELECT
    session_hash,
    visitor_hash,
    engaged,
    CASE
      WHEN has_scroll = 0 AND has_interaction = 0 AND has_kagi_ref = 1 THEN 1
      ELSE 0
    END AS kagi_zero_scroll,
    CASE
      WHEN has_scroll = 0 AND has_interaction = 0 AND has_sg_geo = 1 AND pv_count = 1 THEN 1
      ELSE 0
    END AS sg_zero_scroll
  FROM per_session
  WHERE pv_count >= 1
)
SELECT
  COUNT(*) AS total_sessions,
  COALESCE(SUM(CASE WHEN kagi_zero_scroll = 0 AND sg_zero_scroll = 0 THEN 1 ELSE 0 END), 0) AS human_sessions,
  COUNT(DISTINCT CASE WHEN kagi_zero_scroll = 0 AND sg_zero_scroll = 0 THEN visitor_hash END) AS human_visitors,
  COALESCE(SUM(CASE WHEN kagi_zero_scroll = 0 AND sg_zero_scroll = 0 AND engaged = 1 THEN 1 ELSE 0 END), 0) AS human_engaged,
  COALESCE(SUM(CASE WHEN kagi_zero_scroll = 1 OR sg_zero_scroll = 1 THEN 1 ELSE 0 END), 0) AS suspected_automated_sessions,
  COALESCE(SUM(CASE WHEN (kagi_zero_scroll = 1 OR sg_zero_scroll = 1) AND engaged = 1 THEN 1 ELSE 0 END), 0) AS suspected_automated_engaged,
  COALESCE(SUM(kagi_zero_scroll), 0) AS kagi_zero_scroll_sessions,
  COALESCE(SUM(sg_zero_scroll), 0) AS sg_zero_scroll_sessions
FROM classified`;
