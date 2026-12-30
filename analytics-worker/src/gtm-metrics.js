const PROOF_STEPS = new Set(['gtm-systems', 'resume', 'case-study']);

function num(value) {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? n : 0;
}

function pct(part, total) {
  return total > 0 ? Math.round((part / total) * 100) : 0;
}

function formatCount(value) {
  return new Intl.NumberFormat('en-US').format(num(value));
}

function formatRate(part, total) {
  if (total <= 0) return '0%';
  const raw = (part / total) * 100;
  return raw > 0 && raw < 1 ? `${raw.toFixed(1)}%` : `${Math.round(raw)}%`;
}

export function computeGtmSummary(data) {
  const safe = data && typeof data === 'object' ? data : {};
  const summary = safe.summary && typeof safe.summary === 'object' ? safe.summary : {};
  const quality = safe.traffic_quality && typeof safe.traffic_quality === 'object' ? safe.traffic_quality : {};
  const mode = safe.traffic_mode === 'all' ? 'all' : 'human';

  const headlineVisits = num(summary.visits);
  const headlineUnique = num(summary.unique_visitors);
  const headlineEngaged = num(summary.engaged_visits);
  const humanVisits = mode === 'human'
    ? headlineVisits
    : num(quality.human_sessions ?? headlineVisits);
  const humanUnique = mode === 'human'
    ? headlineUnique
    : num(quality.human_visitors ?? headlineUnique);
  const engagedVisits = mode === 'human'
    ? headlineEngaged
    : num(quality.human_engaged ?? headlineEngaged);
  const automatedEngaged = num(quality.suspected_automated_engaged);
  const returningVisitors = num(safe.returning_visitors);
  const returningDenominator = mode === 'human' ? humanUnique : headlineUnique;

  const hiringRows = Array.isArray(safe.hiring_funnel) ? safe.hiring_funnel : [];
  const hiringProof = hiringRows.reduce(
    (sum, row) => (PROOF_STEPS.has(row?.step) ? sum + num(row?.actions) : sum),
    0
  );
  const offerVisits = num(safe.revenue_funnel?.offer_visits);
  const commercialDoors = hiringProof + offerVisits;

  const submissions = Array.isArray(safe.contact_submissions) ? safe.contact_submissions : [];
  const verifiedInquiries = submissions.filter((item) => item && !item.is_test).length;
  const testInquiries = submissions.filter((item) => item && Boolean(item.is_test)).length;
  const filteredAutomated = num(quality.suspected_automated_sessions);

  return {
    trafficMode: mode,
    headlineVisits,
    headlineUnique,
    headlineEngaged,
    headlineEngagedRate: pct(headlineEngaged, headlineVisits),
    humanVisits,
    humanUnique,
    engagedVisits,
    engagedRate: pct(engagedVisits, humanVisits),
    automatedEngaged,
    returningVisitors,
    returningRate: pct(returningVisitors, returningDenominator),
    returningScope: mode,
    commercialDoors,
    verifiedInquiries,
    testInquiries,
    filteredAutomated
  };
}

export function computeFunnelLeaks(data) {
  const safe = data && typeof data === 'object' ? data : {};

  // 1. Read next follow-through
  const followRows = Array.isArray(safe.fragment_follow_through?.rows)
    ? safe.fragment_follow_through.rows
    : [];
  const readNext = followRows.reduce(
    (acc, row) => ({
      landings: acc.landings + num(row?.landings),
      clicks: acc.clicks + num(row?.clicks),
      opens: acc.opens + num(row?.opens)
    }),
    { landings: 0, clicks: 0, opens: 0 }
  );
  let readNextStatus = 'ok';
  let readNextDetail = `${formatCount(readNext.clicks)} click${readNext.clicks === 1 ? '' : 's'} -> ${formatCount(readNext.opens)} opens from ${formatCount(readNext.landings)} landings.`;
  if (readNext.landings > 0 && readNext.opens === 0) {
    readNextStatus = 'leak';
    readNextDetail = `0 opens across ${formatCount(readNext.landings)} landing sessions (${formatCount(readNext.clicks)} click${readNext.clicks === 1 ? '' : 's'}). End-of-piece bridges are dead ends.`;
  } else if (readNext.landings > 0 && readNext.opens / readNext.landings < 0.02) {
    readNextStatus = 'warn';
    readNextDetail = `Low follow-through (${formatRate(readNext.opens, readNext.landings)}). Tighten the Read next hook and placement.`;
  } else if (readNext.landings === 0) {
    readNextStatus = 'warn';
    readNextDetail = 'No covered landing sessions in this window yet.';
  }

  // 2. Book Two -> Substack bridge
  const bookTwo = safe.book_two?.summary && typeof safe.book_two.summary === 'object'
    ? safe.book_two.summary
    : {};
  const bookTwoSessions = num(bookTwo.book_two_sessions);
  const substackClicks = num(bookTwo.substack_clicks);
  let substackStatus = 'ok';
  let substackDetail = `${formatCount(substackClicks)} outbound Substack clicks across ${formatCount(bookTwoSessions)} Book Two sessions.`;
  if (bookTwoSessions >= 20 && substackClicks <= 1) {
    substackStatus = 'leak';
    substackDetail = `Only ${formatCount(substackClicks)} click across ${formatCount(bookTwoSessions)} Book Two sessions. Subscribe bridge needs lift.`;
  } else if (bookTwoSessions > 0 && substackClicks / bookTwoSessions < 0.005) {
    substackStatus = 'warn';
    substackDetail = `Below 0.5% outbound subscribe intent (${formatRate(substackClicks, bookTwoSessions)}).`;
  } else if (bookTwoSessions === 0) {
    substackStatus = 'warn';
    substackDetail = 'No Book Two sessions recorded in this window.';
  }

  // 3. Hub -> Fragment Map walk-through
  const hubVisits = num(bookTwo.hub_visits);
  const hubToMap = num(bookTwo.hub_to_map);
  let mapStatus = 'ok';
  let mapDetail = `${formatCount(hubToMap)} Hub to Map walk-throughs from ${formatCount(hubVisits)} hub visits.`;
  if (hubVisits >= 10 && hubToMap === 0) {
    mapStatus = 'leak';
    mapDetail = `0 walk-throughs from ${formatCount(hubVisits)} Book Two Hub visits. Surface the Map CTA earlier.`;
  } else if (hubVisits > 0 && hubToMap / hubVisits < 0.05) {
    mapStatus = 'warn';
    mapDetail = `Under 5% Hub to Map conversion (${formatRate(hubToMap, hubVisits)}).`;
  } else if (hubVisits === 0) {
    mapStatus = 'warn';
    mapDetail = 'No Book Two Hub visits in this window.';
  }

  // 4. AI engine referrals
  const aiRows = Array.isArray(safe.ai_referrals) ? safe.ai_referrals : [];
  const aiVisits = aiRows.reduce((sum, row) => sum + num(row?.visits), 0);
  const aiStatus = aiVisits === 0 ? 'warn' : 'ok';
  const aiDetail = aiVisits === 0
    ? '0 attributable AI referrals. Run the 5-prompt manual citation check in ChatGPT, Perplexity, and Gemini.'
    : `${formatCount(aiVisits)} attributable AI-engine visits across ${aiRows.length} source${aiRows.length === 1 ? '' : 's'}.`;

  return [
    {
      id: 'read-next',
      label: 'Read next follow-through',
      metric: readNext.landings > 0 ? `${formatCount(readNext.opens)} / ${formatCount(readNext.landings)}` : '0 / 0',
      status: readNextStatus,
      detail: readNextDetail
    },
    {
      id: 'substack-bridge',
      label: 'Substack bridge (Book Two)',
      metric: bookTwoSessions > 0 ? `${formatCount(substackClicks)} (${formatRate(substackClicks, bookTwoSessions)})` : '0',
      status: substackStatus,
      detail: substackDetail
    },
    {
      id: 'hub-to-map',
      label: 'Hub to Fragment Map',
      metric: hubVisits > 0 ? `${formatCount(hubToMap)} (${formatRate(hubToMap, hubVisits)})` : '0',
      status: mapStatus,
      detail: mapDetail
    },
    {
      id: 'ai-referrals',
      label: 'AI-engine referrals',
      metric: formatCount(aiVisits),
      status: aiStatus,
      detail: aiDetail
    }
  ];
}

export function detectEmailQaPattern(rows) {
  const safeRows = Array.isArray(rows) ? rows : [];
  const nonZero = safeRows.filter((row) => num(row?.clicks) > 0);
  const uniformOnes = nonZero.filter(
    (row) => num(row?.clicks) === 1 && num(row?.sessions) === 1
  );
  const pages = new Set(uniformOnes.map((row) => row?.page).filter(Boolean));
  const suspectedQa = nonZero.length >= 4 && uniformOnes.length === nonZero.length && pages.size >= 2;
  const note = suspectedQa
    ? `Uniform 1/1 pattern detected across ${uniformOnes.length} routes on ${pages.size} pages (likely QA smoke test, not organic hiring clicks). Verify against Gmail before counting as pipeline.`
    : '';

  return {
    suspectedQa,
    nonZeroCount: nonZero.length,
    uniformOneCount: uniformOnes.length,
    pageCount: pages.size,
    note
  };
}

export function computeMachineIntelligence(data) {
  const safe = data && typeof data === 'object' ? data : {};
  const quality = safe.traffic_quality && typeof safe.traffic_quality === 'object'
    ? safe.traffic_quality
    : {};
  const aiRows = Array.isArray(safe.ai_referrals) ? safe.ai_referrals : [];

  const crawlerReads = num(quality.suspected_automated_sessions);
  const kagiCrawls = num(quality.kagi_zero_scroll_sessions);
  const sgProxy = num(quality.sg_zero_scroll_sessions);
  const activeEngines = aiRows.filter((row) => num(row?.visits) > 0);
  const aiReferrals = activeEngines.reduce((sum, row) => sum + num(row?.visits), 0);
  const aiEngineCount = activeEngines.length;
  const machineToHumanPct = crawlerReads > 0
    ? Number(((aiReferrals / crawlerReads) * 100).toFixed(2))
    : 0;

  let status = 'idle';
  let verdict = 'No crawler or AI-referral sessions recorded in this window.';
  if (aiReferrals > 0) {
    status = 'ok';
    verdict = `${formatCount(aiReferrals)} attributable AI-referred human visits across ${aiEngineCount} engine${aiEngineCount === 1 ? '' : 's'}.`;
  } else if (crawlerReads > 0) {
    status = 'warn';
    verdict = `Machines are reading (${formatCount(crawlerReads)} crawler/proxy sessions), but 0 humans have arrived via AI referrals yet.`;
  }

  return {
    crawlerReads,
    kagiCrawls,
    sgProxy,
    aiReferrals,
    aiEngineCount,
    machineToHumanPct,
    status,
    verdict
  };
}
