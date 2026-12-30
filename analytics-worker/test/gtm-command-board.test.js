import test from 'node:test';
import assert from 'node:assert/strict';
import { computeFunnelLeaks, computeGtmSummary, computeMachineIntelligence, detectEmailQaPattern } from '../src/gtm-metrics.js';
import { rangeSelection } from '../worker/index.js';

test('empty and undefined payloads return safe zeros without throwing', () => {
  const fromEmpty = computeGtmSummary({});
  const fromUndef = computeGtmSummary(undefined);
  assert.deepEqual(fromEmpty, {
    trafficMode: 'human',
    headlineVisits: 0,
    headlineUnique: 0,
    headlineEngaged: 0,
    headlineEngagedRate: 0,
    humanVisits: 0,
    humanUnique: 0,
    engagedVisits: 0,
    engagedRate: 0,
    automatedEngaged: 0,
    returningVisitors: 0,
    returningRate: 0,
    returningScope: 'human',
    commercialDoors: 0,
    verifiedInquiries: 0,
    testInquiries: 0,
    filteredAutomated: 0
  });
  assert.deepEqual(fromUndef, fromEmpty);

  const leaks = computeFunnelLeaks(null);
  assert.equal(leaks.length, 4);
  for (const item of leaks) {
    assert.equal(item.status, 'warn');
  }

  const qa = detectEmailQaPattern(undefined);
  assert.equal(qa.suspectedQa, false);
  assert.equal(qa.nonZeroCount, 0);
});

test('Dec 29 realistic payload flags all 4 funnel leaks and uniform 1/1 QA pattern', () => {
  const data = {
    traffic_mode: 'human',
    summary: { visits: 1476, unique_visitors: 1264, engaged_visits: 254, conversion_actions: 66 },
    returning_visitors: 65,
    traffic_quality: {
      human_sessions: 1476,
      human_visitors: 1264,
      human_engaged: 254,
      suspected_automated_sessions: 2370
    },
    hiring_funnel: [
      { step: 'homepage', actions: 400 },
      { step: 'gtm-systems', actions: 22 },
      { step: 'resume', actions: 18 },
      { step: 'case-study', actions: 14 }
    ],
    revenue_funnel: { offer_visits: 6 },
    contact_submissions: [
      { id: 1, name: 'QA Test', is_test: 1 },
      { id: 2, name: 'Real Note', is_test: 0 }
    ],
    fragment_follow_through: {
      rows: [
        { landings: 37, clicks: 1, opens: 0 },
        { landings: 20, clicks: 0, opens: 0 }
      ]
    },
    book_two: {
      summary: {
        hub_visits: 110,
        hub_to_map: 0,
        book_two_sessions: 1994,
        substack_clicks: 1
      }
    },
    ai_referrals: []
  };

  const summary = computeGtmSummary(data);
  assert.equal(summary.humanVisits, 1476);
  assert.equal(summary.humanUnique, 1264);
  assert.equal(summary.engagedVisits, 254);
  assert.equal(summary.engagedRate, 17);
  assert.equal(summary.returningRate, 5);
  assert.equal(summary.commercialDoors, 60);
  assert.equal(summary.verifiedInquiries, 1);
  assert.equal(summary.testInquiries, 1);
  assert.equal(summary.filteredAutomated, 2370);

  const leaks = new Map(computeFunnelLeaks(data).map((item) => [item.id, item]));
  assert.equal(leaks.get('read-next').status, 'leak');
  assert.match(leaks.get('read-next').detail, /\(1 click\)/);
  assert.equal(leaks.get('substack-bridge').status, 'leak');
  assert.equal(leaks.get('hub-to-map').status, 'leak');
  assert.equal(leaks.get('ai-referrals').status, 'warn');
  assert.match(leaks.get('ai-referrals').detail, /5-prompt manual citation check/);

  const qaRows = ['/', '/gtm-systems/', '/resume.html', '/case-studies/'].flatMap((page) =>
    ['gmail', 'email', 'copy-email'].map((destination) => ({
      page,
      destination,
      clicks: 1,
      sessions: 1
    }))
  );
  const qa = detectEmailQaPattern(qaRows);
  assert.equal(qa.suspectedQa, true);
  assert.equal(qa.uniformOneCount, 12);
  assert.equal(qa.pageCount, 4);
  assert.match(qa.note, /12 routes on 4 pages/);
});

test('healthy payload clears leaks and uneven organic email clicks avoid QA flag', () => {
  const data = {
    traffic_mode: 'all',
    summary: { visits: 5000, unique_visitors: 4000, engaged_visits: 100 },
    traffic_quality: {
      human_sessions: 2000,
      human_visitors: 1600,
      human_engaged: 600,
      suspected_automated_sessions: 3000
    },
    fragment_follow_through: {
      rows: [{ landings: 200, clicks: 30, opens: 12 }]
    },
    book_two: {
      summary: {
        hub_visits: 120,
        hub_to_map: 15,
        book_two_sessions: 1000,
        substack_clicks: 24
      }
    },
    ai_referrals: [
      { source: 'chatgpt.com', visits: 7 },
      { source: 'perplexity.ai', visits: 3 }
    ]
  };

  const summary = computeGtmSummary(data);
  assert.equal(summary.humanVisits, 2000);
  assert.equal(summary.engagedRate, 30);

  const leaks = computeFunnelLeaks(data);
  for (const item of leaks) {
    assert.equal(item.status, 'ok');
  }

  const organicRows = [
    { page: '/', destination: 'gmail', clicks: 5, sessions: 4 },
    { page: '/', destination: 'copy-email', clicks: 2, sessions: 2 },
    { page: '/gtm-systems/', destination: 'email', clicks: 1, sessions: 1 },
    { page: '/resume.html', destination: 'gmail', clicks: 3, sessions: 3 }
  ];
  assert.equal(detectEmailQaPattern(organicRows).suspectedQa, false);
});

test('unicode names and huge counts format cleanly without NaN', () => {
  const data = {
    traffic_mode: 'human',
    summary: { visits: 1250000, unique_visitors: 900000, engaged_visits: 450000 },
    returning_visitors: 90000,
    contact_submissions: [
      { id: 1, name: 'José-María Núñez', is_test: 0 },
      { id: 2, name: 'Café de Flore: Note', is_test: 0 }
    ],
    ai_referrals: [{ source: 'perplexity.ai/search?q=café', visits: 12000 }],
    fragment_follow_through: {
      rows: [{ landings: 500000, clicks: 40000, opens: 25000 }]
    },
    book_two: {
      summary: { hub_visits: 100000, hub_to_map: 10000, book_two_sessions: 200000, substack_clicks: 5000 }
    }
  };
  const summary = computeGtmSummary(data);
  assert.equal(summary.engagedRate, 36);
  assert.equal(summary.returningRate, 10);
  assert.equal(summary.verifiedInquiries, 2);

  const leaks = computeFunnelLeaks(data);
  for (const item of leaks) {
    assert.equal(item.status, 'ok');
    assert.equal(item.metric.includes('NaN'), false);
    assert.equal(item.detail.includes('NaN'), false);
  }
});

test('computeMachineIntelligence handles empty, Dec 29 0-referral, and active AI referral states', () => {
  const empty = computeMachineIntelligence(null);
  assert.deepEqual(empty, {
    crawlerReads: 0,
    kagiCrawls: 0,
    sgProxy: 0,
    aiReferrals: 0,
    aiEngineCount: 0,
    machineToHumanPct: 0,
    status: 'idle',
    verdict: 'No crawler or AI-referral sessions recorded in this window.'
  });

  const dec29 = computeMachineIntelligence({
    traffic_quality: {
      suspected_automated_sessions: 2370,
      kagi_zero_scroll_sessions: 1956,
      sg_zero_scroll_sessions: 1148
    },
    ai_referrals: []
  });
  assert.equal(dec29.crawlerReads, 2370);
  assert.equal(dec29.kagiCrawls, 1956);
  assert.equal(dec29.sgProxy, 1148);
  assert.equal(dec29.aiReferrals, 0);
  assert.equal(dec29.machineToHumanPct, 0);
  assert.equal(dec29.status, 'warn');
  assert.match(dec29.verdict, /2,370/);

  const active = computeMachineIntelligence({
    traffic_quality: {
      suspected_automated_sessions: 1000,
      kagi_zero_scroll_sessions: 600,
      sg_zero_scroll_sessions: 200
    },
    ai_referrals: [
      { source: 'chatgpt.com', visits: 15 },
      { source: 'perplexity.ai', visits: 10 },
      { source: 'grok.com', visits: 0 }
    ]
  });
  assert.equal(active.aiReferrals, 25);
  assert.equal(active.aiEngineCount, 2);
  assert.equal(active.machineToHumanPct, 2.5);
  assert.equal(active.status, 'ok');
  assert.match(active.verdict, /25 attributable AI-referred human visits across 2 engines/);
});

test('rangeSelection accepts 1y, 3y, 5y, 7y, and 10y windows and clamps unknown days to 30', () => {
  for (const expected of [365, 1095, 1825, 2555, 3650]) {
    const selected = rangeSelection(new URL(`https://example.com/v1/dashboard?days=${expected}`));
    assert.equal(selected.days, expected);
    assert.equal(selected.mode, 'range');
    assert.equal(selected.since >= '2026-08-09 00:00:00', true);
  }
  const allMode = computeGtmSummary({
    traffic_mode: 'all',
    summary: { visits: 3850, unique_visitors: 3622, engaged_visits: 1110 },
    returning_visitors: 65,
    traffic_quality: {
      human_sessions: 1432,
      human_visitors: 1231,
      human_engaged: 242,
      suspected_automated_sessions: 2418,
      suspected_automated_engaged: 868
    }
  });
  assert.equal(allMode.trafficMode, 'all');
  assert.equal(allMode.headlineVisits, 3850);
  assert.equal(allMode.headlineUnique, 3622);
  assert.equal(allMode.headlineEngaged, 1110);
  assert.equal(allMode.headlineEngagedRate, 29);
  assert.equal(allMode.humanVisits, 1432);
  assert.equal(allMode.engagedVisits, 242);
  assert.equal(allMode.automatedEngaged, 868);
  assert.equal(allMode.filteredAutomated, 2418);
  assert.equal(allMode.returningScope, 'all');
  assert.equal(allMode.returningRate, 2);

  const fallback = rangeSelection(new URL('https://example.com/v1/dashboard?days=999'));
  assert.equal(fallback.days, 30);
});
