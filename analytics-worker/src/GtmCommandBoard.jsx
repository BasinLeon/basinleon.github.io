import React from 'react';
import { computeFunnelLeaks, computeGtmSummary } from './gtm-metrics.js';

const STATUS_LABEL = {
  leak: 'LEAK',
  warn: 'WATCH',
  ok: 'HEALTHY'
};

function fmt(value) {
  return new Intl.NumberFormat('en-US').format(Number(value || 0));
}

export default function GtmCommandBoard({ data, trafficMode, onSwitchTraffic, onOpenConversations }) {
  const summary = computeGtmSummary({ ...(data || {}), traffic_mode: trafficMode });
  const leaks = computeFunnelLeaks(data);
  const isHuman = trafficMode === 'human';

  return (
    <section className="gtm-command-board" aria-label="GTM command board">
      <div className={`traffic-banner${isHuman ? ' is-human' : ' is-all'}`} role="status">
        <span className="traffic-banner-dot" aria-hidden="true" />
        <p>
          {isHuman
            ? `Human traffic only · ${fmt(summary.filteredAutomated)} crawler/proxy sessions filtered out`
            : `Showing all traffic (includes ${fmt(summary.filteredAutomated)} crawler/proxy sessions)`}
        </p>
        <button
          type="button"
          className="traffic-banner-btn"
          onClick={() => onSwitchTraffic(isHuman ? 'all' : 'human')}
        >
          {isHuman ? 'All traffic' : 'Human only'}
        </button>
      </div>

      <div className="gtm-kpi-grid">
        <article className={`gtm-kpi-card${isHuman ? '' : ' is-all-traffic'}`}>
          <span className="gtm-kpi-label">{isHuman ? 'Human visits' : 'All visits (human + machine)'}</span>
          <strong className="gtm-kpi-value">{fmt(summary.headlineVisits)}</strong>
          <small className="gtm-kpi-note">
            {isHuman
              ? `${fmt(summary.humanUnique)} unique · ${fmt(summary.returningVisitors)} returning (${summary.returningRate}%)`
              : `${fmt(summary.humanVisits)} human · ${fmt(summary.filteredAutomated)} crawler/proxy · ${fmt(summary.headlineUnique)} unique · ${fmt(summary.returningVisitors)} returning (${summary.returningRate}% all)`}
          </small>
        </article>

        <article className={`gtm-kpi-card${isHuman ? '' : ' is-all-traffic'}`}>
          <span className="gtm-kpi-label">{isHuman ? 'Engaged humans (15s+)' : 'Engaged visits (15s+)'}</span>
          <strong className="gtm-kpi-value">{fmt(summary.headlineEngaged)}</strong>
          <small className="gtm-kpi-note">
            {isHuman
              ? `${summary.headlineEngagedRate}% engagement rate`
              : `${summary.headlineEngagedRate}% total · ${fmt(summary.engagedVisits)} human · ${fmt(summary.automatedEngaged)} automated idle`}
          </small>
        </article>

        <article className="gtm-kpi-card">
          <span className="gtm-kpi-label">Commercial proof doors</span>
          <strong className="gtm-kpi-value">{fmt(summary.commercialDoors)}</strong>
          <small className="gtm-kpi-note">/gtm-systems/, /case-studies/, /resume.html, /working-session/</small>
        </article>

        <article className="gtm-kpi-card gtm-kpi-inbox">
          <span className="gtm-kpi-label">Verified inbound notes</span>
          <strong className="gtm-kpi-value">{fmt(summary.verifiedInquiries)}</strong>
          <div className="gtm-kpi-foot">
            <small className="gtm-kpi-note">{fmt(summary.testInquiries)} test excluded</small>
            <button type="button" className="gtm-inline-link" onClick={onOpenConversations}>
              Open inbox
            </button>
          </div>
        </article>
      </div>

      <section className="gtm-leak-section" aria-labelledby="funnel-leak-radar-title">
        <div className="gtm-leak-header">
          <div>
            <p className="eyebrow">Funnel leak radar</p>
            <h2 id="funnel-leak-radar-title">Where attention converts or drops</h2>
          </div>
          <span className="gtm-leak-count">
            {leaks.filter((item) => item.status === 'leak').length} leaks · {leaks.filter((item) => item.status === 'warn').length} watch
          </span>
        </div>

        <div className="gtm-leak-grid">
          {leaks.map((item) => (
            <article key={item.id} className={`gtm-leak-card is-${item.status}`}>
              <div className="gtm-leak-top">
                <span className={`status-badge is-${item.status}`}>{STATUS_LABEL[item.status]}</span>
                <strong className="gtm-leak-metric">{item.metric}</strong>
              </div>
              <h3>{item.label}</h3>
              <p>{item.detail}</p>
            </article>
          ))}
        </div>
      </section>
    </section>
  );
}
