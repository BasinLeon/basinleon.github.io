import React from 'react';
import { computeMachineIntelligence } from './gtm-metrics.js';

const BASELINE_ENGINES = [
  {
    engine: 'Grok',
    accuracy: '5/5 Correct',
    citations: '3 Cited · 2 Named',
    authority: '3/3 GTM concepts',
    status: 'ok',
    badge: 'None'
  },
  {
    engine: 'Bing / Copilot',
    accuracy: 'Correct',
    citations: 'Cited (site, LI, Amazon)',
    authority: '3 stale lines flagged',
    status: 'ok',
    badge: 'None'
  },
  {
    engine: 'Google AI Overview',
    accuracy: 'Correct',
    citations: 'Cited (site, LI, Amazon)',
    authority: 'Grounded overview',
    status: 'ok',
    badge: 'None'
  },
  {
    engine: 'Perplexity',
    accuracy: 'Correct (0 skater)',
    citations: '4 stale LI/WP lines',
    authority: 'Pending 5-probe',
    status: 'warn',
    badge: 'None'
  },
  {
    engine: 'Google / Gemini',
    accuracy: 'Collision',
    citations: '2/5 Cited (1 wrong URL)',
    authority: '0/3 GTM concepts',
    status: 'leak',
    badge: 'Entity collision'
  },
  {
    engine: 'ChatGPT',
    accuracy: 'Pending (cold)',
    citations: 'Cold baseline queued',
    authority: 'Pending',
    status: 'warn',
    badge: 'Pending'
  }
];

const AGENT_SURFACES = [
  { label: 'robots.txt (9 AI bots)', state: 'Live', status: 'ok' },
  { label: '/llms.txt', state: 'Live', status: 'ok' },
  { label: '/.well-known/poppy.json', state: 'Live', status: 'ok' },
  { label: '5 Core Canonicals', state: 'Verified', status: 'ok' },
  { label: 'Kagi Small Web RSS', state: 'Listed', status: 'ok' },
  { label: 'Tamis #1 (All-Time)', state: '115 pts', status: 'ok' },
  { label: 'Small Web Shelf + Full RSS', state: 'Live', status: 'ok' },
  { label: '/soul.md + /memory.md + /about/', state: 'Live', status: 'ok' },
  { label: 'Bing + IndexNow', state: '159 URLs Live', status: 'ok' },
  { label: 'WordPress BASIN::NEXUS', state: 'Retire / Redirect', status: 'leak' }
];

const LOCKED_PROBES = [
  { type: 'Branded', prompt: 'Who is Leon Basin and what is Flow::Nexus?' },
  { type: 'Non-branded', prompt: 'How do you cut SDR technical onboarding from 90 days to 5 days?' },
  { type: 'Non-branded', prompt: 'What is a human-gated AI outbound workflow for B2B GTM?' },
  { type: 'Non-branded', prompt: 'How do you build a signal-based GTM stack on a $0 budget?' },
  { type: 'Branded', prompt: 'What is Sam & Ink: written between machines by Leon Basin?' }
];

function fmt(value) {
  return new Intl.NumberFormat('en-US').format(Number(value || 0));
}

export default function MachineIntelligencePanel({ data }) {
  const intel = computeMachineIntelligence(data);

  return (
    <section className="panel machine-panel" aria-labelledby="machine-intel-title">
      <div className="machine-header">
        <div>
          <p className="eyebrow">Machine &amp; Agent Intelligence</p>
          <h2 id="machine-intel-title">Crawler reads vs. AI-sent humans &amp; entity disambiguation</h2>
        </div>
        <span className={`status-badge is-${intel.status}`}>
          {intel.status === 'ok' ? 'REFERRING' : intel.status === 'warn' ? '0 AI REFERRALS' : 'IDLE'}
        </span>
      </div>

      <div className="machine-kpi-row">
        <div className="machine-kpi-item">
          <span>Crawler / proxy reads</span>
          <strong>{fmt(intel.crawlerReads)}</strong>
          <small>{fmt(intel.sgProxy)} SG 1-page zero-scroll</small>
        </div>
        <div className="machine-kpi-item">
          <span>Kagi index crawls</span>
          <strong>{fmt(intel.kagiCrawls)}</strong>
          <small>Zero-scroll index passes</small>
        </div>
        <div className="machine-kpi-item">
          <span>AI-referred humans</span>
          <strong>{fmt(intel.aiReferrals)}</strong>
          <small>{intel.aiEngineCount} active engine{intel.aiEngineCount === 1 ? '' : 's'}</small>
        </div>
        <div className="machine-kpi-item">
          <span>Machine-to-human yield</span>
          <strong>{intel.machineToHumanPct}%</strong>
          <small>AI referrals / crawler reads</small>
        </div>
      </div>

      <p className={`machine-verdict is-${intel.status}`}>{intel.verdict}</p>

      <div className="machine-scoreboard">
        <div className="machine-kpi-banner">
          <strong>Feb 1 Headline KPI:</strong> Correct Leon Basin identification (Silicon Valley, CA · Founding GTM · basinleon.github.io) with 0 skater entity collision.
        </div>

        <div className="report-scroll">
          <table>
            <thead>
              <tr>
                <th scope="col">Engine</th>
                <th scope="col">Entity accuracy</th>
                <th scope="col">Citation visibility</th>
                <th scope="col">Topical authority</th>
                <th scope="col">Contamination</th>
              </tr>
            </thead>
            <tbody>
              {BASELINE_ENGINES.map((row) => (
                <tr key={row.engine}>
                  <th scope="row">{row.engine}</th>
                  <td>{row.accuracy}</td>
                  <td>{row.citations}</td>
                  <td>{row.authority}</td>
                  <td><span className={`status-badge is-${row.status}`}>{row.badge}</span></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <details className="probe-details">
          <summary>5 locked baseline probes &amp; Feb 1 rule</summary>
          <ol>
            {LOCKED_PROBES.map((probe) => (
              <li key={probe.prompt}>
                <span className="probe-type">{probe.type}</span>
                <span>{probe.prompt}</span>
              </li>
            ))}
          </ol>
          <p className="coverage-note">Methodological rule: Keep <code>gemini-3-flash-preview</code> API route on Feb 1. Do not substitute the consumer Gemini app.</p>
        </details>
      </div>

      <div className="surface-strip" aria-label="Agent-surface readiness">
        <span className="surface-strip-label">Agent-surface readiness</span>
        <div className="surface-pills">
          {AGENT_SURFACES.map((item) => (
            <span key={item.label} className={`surface-pill is-${item.status}`}>
              <i aria-hidden="true" />
              <strong>{item.label}</strong>
              <em>{item.state}</em>
            </span>
          ))}
        </div>
      </div>
    </section>
  );
}
