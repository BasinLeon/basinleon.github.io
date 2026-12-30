import { ReleaseComparison, EmailCounts, PeriodComparison, ReaderCohorts, SystemAttention, WritingRelease, WritingLibraryReport, FragmentFollowThrough, BookTwoFunnel } from './DecisionPanels.jsx';
import GtmCommandBoard from './GtmCommandBoard.jsx';
import MachineIntelligencePanel from './MachineIntelligencePanel.jsx';
import RevenueOperations from './RevenueOperations.jsx';
import { readOwnerConfirmation, saveOwnerConfirmation } from './owner-confirmation.js';
import React, { useEffect, useMemo, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import "./styles.css";
import {Library, DraftStudio} from "./Studio.jsx";
import { OCT16_CHANNELS, OCT16_AI_ENGINES, DEFAULT_CAMPAIGN, buildDistributionLink, buildAiDiscoveryLink } from "./distribution-taxonomy.js";

const EMPTY = {
  summary: { unique_visitors: 0, visits: 0, engaged_visits: 0, conversion_actions: 0 },
  trend: [],
  landing_pages: [],
  sources: [],
  ai_referrals: [],
  revenue_funnel: { site_visits: 0, engaged_visits: 0, offer_visits: 0, commercial_action_visits: 0, leads: 0 },
  conversions: [],
  hiring_funnel: [],
  contact_submissions: [],
  reading_completion: [],
  returning_visitors: 0,
  traffic_mode: "human",
  traffic_quality: {
    total_sessions: 0,
    human_sessions: 0,
    human_visitors: 0,
    human_engaged: 0,
    suspected_automated_sessions: 0,
    suspected_automated_engaged: 0,
    kagi_zero_scroll_sessions: 0,
    sg_zero_scroll_sessions: 0
  },
  retention_days: 3650,
  integrity: {
    collection_started: "2026-08-09",
    clean_measurement_started: "2026-08-14",
    latest_private_backup: "2026-10-04",
    production_only: true,
    automated_traffic_rejected: true,
    historical_status: "Pre-exclusion data quality uncertain"
  }
};

function countryName(code) {
  try { return new Intl.DisplayNames(['en'], { type: 'region' }).of(code) || code; }
  catch { return code; }
}
function ActivityReport({ recent = {}, geography = {}, generatedAt, busy, onRefresh }) {
  const countries = (geography.countries || []).map(r => ({ ...r, location: countryName(r.country) }));
  const regions = (geography.regions || []).map(r => ({ ...r, location: `${r.region}, ${countryName(r.country)}` }));
  return <section className="activity-report" aria-labelledby="activity-title">
    <div className="activity-heading"><div><span>Anonymous audience</span><h2 id="activity-title">Recent activity &amp; geography</h2></div>
      <button onClick={onRefresh} disabled={busy}>{busy ? 'Refreshing…' : 'Refresh activity'}</button></div>
    <p>Recent means a recorded event, not proof someone is still online. Updated {generatedAt ? new Date(generatedAt).toLocaleTimeString() : 'when loaded'}. Refresh to check again.</p>
    <div className="activity-counts"><Metric label="Sessions in last 5 minutes" value={recent.sessions_5m || 0} note="At least one recorded event" />
      <Metric label="Sessions in last 30 minutes" value={recent.sessions_30m || 0} note="Independent of selected date range" />
      <Metric label="Located event sessions" value={geography.located_sessions || 0} note={`${number(geography.total_sessions || 0)} sessions with any event in this window; separate from pageview-only Visits`} /></div>
    <div className="activity-grid"><RankedList title="Recent pages · 30 minutes" rows={recent.pages || []} nameKey="page" emptyLabel="No recorded activity in the last 30 minutes" />
      <RankedList title="Recent sources · 30 minutes" rows={recent.sources || []} nameKey="source" emptyLabel="No recent arrival sources" />
      <RankedList title="Countries / territories" rows={countries} nameKey="location" emptyLabel="No country group has three recorded visits yet" />
      <RankedList title="Regions" rows={regions} nameKey="location" emptyLabel="No region group has three recorded visits yet" /></div>
    <p className="coverage-note">Approximate network locations from Cloudflare, which can differ from a visitor’s actual location. Geography starts with new visits; older records stay unknown. Groups under three sessions are hidden. No cities, IP addresses, names, or subscriber matching are collected here.</p>
  </section>;
}

const INTENTS = ["Commercial intent", "Operating interest", "Reader interest"];
const HIRING_STEPS = [
  { step: "homepage", label: "Homepage" },
  { step: "gtm-systems", label: "GTM Systems" },
  { step: "resume", label: "Résumé" },
  { step: "case-study", label: "Case study" },
  { step: "email", label: "Email action" }
];
const DEPTHS = [
  { depth: 25, label: "Started" },
  { depth: 50, label: "Skimmed" },
  { depth: 75, label: "Deep read" },
  { depth: 100, label: "Completed" }
];
const DISTRIBUTION_LINKS = OCT16_CHANNELS;
const DISTRIBUTION_DESTINATIONS = [
  { label: "Sam & Ink · Book Two Hub", path: "/blog/fiction/sam-and-ink/" },
  { label: "Sam & Ink · Walkable Fragment Map", path: "/blog/fiction/sam-and-ink/map/" },
  { label: "Untitled · opening scene", path: "/plays/untitled/" },
  { label: "The Vanishing Archive · fiction", path: "/fiction/the-vanishing-archive/" },
  { label: "Fiction reading room", path: "/blog/fiction/" },
  { label: "Homepage", path: "/" },
  { label: "Operating proof", path: "/case-studies/" },
  { label: "Flow::Nexus", path: "/flow-nexus/" },
  { label: "Writing", path: "/blog/" },
  { label: "What Does a Moment Become?", path: "/blog/posts/what-does-a-moment-become.html" },
  { label: "Work with Leon", path: "/work-with-me/" }
];
const DISTRIBUTION_EXPERIMENTS = [
  { label: "LinkedIn · operating proof", path: "/case-studies/", source: "linkedin", medium: "social", suffix: "li", campaign: "organic-dist-02" },
  { label: "Substack · human writing", path: "/blog/posts/what-does-a-moment-become.html", source: "substack", medium: "social", suffix: "ss", campaign: "organic-dist-02" },
  { label: "Warm intro · work with Leon", path: "/work-with-me/", source: "intro", medium: "referral", suffix: "wi", campaign: "organic-dist-02" }
];

function number(value) {
  return new Intl.NumberFormat("en-US").format(Number(value || 0));
}

function Metric({ label, value, note, share }) {
  return (
    <div className="metric">
      <span>{label}</span>
      <strong>{number(value)}</strong>
      {share && <b className="metric-share">{share}</b>}
      <small>{note}</small>
    </div>
  );
}

function DistributionCoach({ data }) {
  const [channel, setChannel] = useState('linkedin');
  const [dest, setDest] = useState('/case-studies/');
  const [campaign, setCampaign] = useState(DEFAULT_CAMPAIGN);
  const [status, setStatus] = useState('');
  const sources = data?.sources || [];
  const totalVisits = Number(data?.summary?.visits || 0);
  const liVisits = sources.filter(s => /linkedin/i.test(s.source || '')).reduce((sum, s) => sum + Number(s.visits || 0), 0);
  const funnel = data?.hiring_funnel || [];
  const caseStudyVisits = Number(funnel.find(r => r.step === 'case-study')?.actions || 0);
  const emailSessions = Number(funnel.find(r => r.step === 'email')?.actions || 0);
  const chosen = OCT16_CHANNELS.find(item => item.key === channel) || OCT16_CHANNELS.find(item => item.key === 'linkedin');
  const built = buildDistributionLink(chosen, dest, campaign);
  const tips = [];
  if (totalVisits > 0 && liVisits / totalVisits < 0.05) {
    tips.push(`LinkedIn is ${liVisits} of ${totalVisits} visits (<5%). Send 5 warm 1st-degree DMs with a tracked /case-studies/ link to shift traffic from search noise to real operators.`);
  }
  if (caseStudyVisits < 20) {
    tips.push(`Case Studies has ${caseStudyVisits} sessions in this window. Put your tracked /case-studies/ or /blog/fiction/sam-and-ink/ link in your X pinned post and LinkedIn follow-ups.`);
  }
  if (emailSessions === 0) {
    tips.push('0 Email CTA clicks recorded yet. Pair every warm touch with one concrete artifact (/case-studies/ or /blog/fiction/sam-and-ink/) and a single low-friction ask.');
  }
  if (!tips.length) {
    tips.push('LinkedIn and Case Studies traffic are active. Double down on the highest-converting campaign row in the table below.');
  }
  return <section className="panel distribution-coach">
    <h2>Distribution coach &amp; outreach link builder</h2>
    <p>Turn passive traffic into tracked hiring-manager and reader conversations. Copy a tagged link below before sending any DM or post.</p>
    <ul>{tips.map((tip, i) => <li key={i}>{tip}</li>)}</ul>
    <div className="ai-link-builder">
      <label>Channel<select value={channel} onChange={e => { setChannel(e.target.value); setStatus(''); }}>{OCT16_CHANNELS.map(item => <option key={item.key} value={item.key}>{item.label}</option>)}</select></label>
      <label>Destination<select value={dest} onChange={e => { setDest(e.target.value); setStatus(''); }}><option value="/case-studies/">Case Studies (Operating Proof)</option><option value="/blog/fiction/sam-and-ink/">Sam &amp; Ink (Book Two)</option><option value="/blog/">Writing Library</option><option value="/flow-nexus/">Flow::Nexus</option><option value="/gtm-systems/">GTM Systems</option><option value="/resume.html">Résumé</option></select></label>
      <label>Campaign tag<input value={campaign} onChange={e => { setCampaign(e.target.value); setStatus(''); }} placeholder={DEFAULT_CAMPAIGN} /></label>
      <label>Tracked outreach link<textarea className="ai-link-output" readOnly rows={2} value={built} onFocus={e => e.target.select()} onClick={e => e.target.select()} /></label>
      <button type="button" className="studio-primary ai-link-copy" onClick={async () => { const ok = await copyText(built); setStatus(ok ? 'Tracked link copied' : 'Select and copy the link above'); }}>Copy outreach link</button>
      <p className="ai-link-status" role="status" aria-live="polite">{status}</p>
    </div>
  </section>;
}

function DistributionReport({ rows }) {
  const [filter, setFilter] = useState('all');
  const [spend, setSpend] = useState('');
  const [selected, setSelected] = useState('');
  const visible = (rows || []).filter(row => filter === 'all' || (filter === 'fiction'
    ? /\/(fiction|sam-ink)/.test(row.destination)
    : row.destination.startsWith('/blog/') && !/\/(fiction|sam-ink)/.test(row.destination)));
  const campaigns = [...new Set((rows || []).map(row => row.campaign).filter(Boolean))];
  const engaged = (rows || []).filter(row => row.campaign === selected).reduce((sum, row) => sum + Number(row.engaged), 0);
  const cost = spend !== '' && Number(spend) >= 0 && engaged > 0 ? Number(spend) / engaged : null;
  return <section className="panel distribution-report">
    <h2>Campaign to reading</h2>
    <p>First pageview in the selected UTC window assigns each session to one source, campaign and destination. Counts are sessions, not people. Outcomes may overlap and are not an ordered funnel. Maximum 100 entry groups.</p>
    <label>Entry destination <select value={filter} onChange={event => setFilter(event.target.value)}><option value="all">All destinations</option><option value="fiction">Fiction and Sam &amp; Ink paths</option><option value="blog">Other blog paths</option></select></label>
    {!rows ? <p>Distribution data is unavailable. Reload after the server update.</p> : !visible.length ? <p>No matching entries in this window. Share a tracked link to begin collecting evidence.</p> : <div className="distribution-table" tabIndex="0" aria-label="Campaign reading results, scroll horizontally"><table>
      <thead><tr>{['Source / medium','Campaign / variation','Entry page','Visits','15s on entry','Engaged %','75% scroll on entry','Another story or post','Subscription clicks'].map(label => <th key={label}>{label}</th>)}</tr></thead>
      <tbody>{visible.map((row,index) => <tr key={index}><td>{row.source}<small>{row.medium || 'Not tagged'}</small></td><td>{row.campaign || 'Not tagged'}</td><td>{row.destination}</td><td>{number(row.visits)}</td><td>{number(row.engaged)}</td><td>{row.visits ? `${Math.round(100 * row.engaged / row.visits)}%` : '-'}</td><td>{number(row.deep_scroll)}</td><td>{number(row.onward)}</td><td>{number(row.subscription_clicks)}</td></tr>)}</tbody>
    </table></div>}
    <p>15 seconds measures visible-tab time, not attention. Scroll depth does not prove completion. Subscription clicks do not confirm signups. Unattributed includes missing referrers, not just typed addresses. Inquiries remain in the private inbox; they are not linked to anonymous reader sessions.</p>
    <details><summary>Paid distribution calculator and two-week test</summary>
      <p>Choose one story and one essay. Share each directly through relevant channels using the same campaign and distinct post variations. Compare entry engagement, onward reading and responses after 14 days. No campaign is launched by these controls.</p>
      <label>Exact campaign / variation <select value={selected} onChange={event => {setSelected(event.target.value);setSpend('');}}><option value="">Choose a campaign</option>{campaigns.map(value => <option key={value}>{value}</option>)}</select></label>
      <label>Actual spend in USD for this campaign and selected date window <input type="number" min="0" step="0.01" value={spend} onChange={event => setSpend(event.target.value)} /></label>
      <p>Calculator only, not saved or connected to an ad account. Include all destinations for the exact campaign above. {rows?.length >= 100 ? 'Results are capped; do not calculate costs until a narrower window returns fewer than 100 groups.' : `Cost per engaged entry visit: ${cost === null ? 'not available' : '$' + cost.toFixed(2)}.`} Confirmed subscribers, qualified inquiries, revenue and acquisition cost are unavailable until reconciled with their original records.</p>
    </details>
  </section>;
}

function trackedLink(item, destination = "/") {
  const month = new Date().toISOString().slice(0, 7);
  const url = new URL(destination, "https://basinleon.github.io/");
  url.searchParams.set("utm_source", item.source);
  url.searchParams.set("utm_medium", item.medium);
  url.searchParams.set("utm_campaign", item.campaign || `${month}-site`);
  return url.toString();
}

async function copyText(value) {
  if (navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(value);
    return;
  }
  const field = document.createElement("textarea");
  field.value = value;
  field.style.position = "fixed";
  field.style.opacity = "0";
  document.body.appendChild(field);
  field.select();
  document.execCommand("copy");
  field.remove();
}

function QuickActions({ ownerExcluded, onExcludeOwner }) {
  const [copied, setCopied] = useState("");
  const [destination, setDestination] = useState("/");
  const [campaign, setCampaign] = useState(DEFAULT_CAMPAIGN);
  const [variation, setVariation] = useState("");

  async function copy(item, path = destination) {
    const base = item.campaign || campaign;
    await copyText(buildDistributionLink(item, path, base, variation));
    setCopied(item.label);
    window.setTimeout(() => setCopied(""), 1800);
  }

  return (
    <section className="quick-actions" aria-label="Owner and distribution controls">
      <div className={`owner-action${ownerExcluded ? " is-excluded" : ""}`}>
        <div><h2>Owner browser</h2><p>{ownerExcluded ? "Exclusion confirmed for this browser." : "Keep your own visits out of the numbers."}</p></div>
        <button onClick={onExcludeOwner}>{ownerExcluded ? "Exclusion verified" : "Verify & exclude"}</button>
      </div>
      <div className="distribution-action">
        <div><h2>Tracked links</h2><p>Choose a destination, then copy the right channel link.</p></div>
        <div className="distribution-controls">
          <label>Campaign <input maxLength={80} value={campaign} onChange={event => setCampaign(event.target.value)} /></label>
          <label>Post variation (optional) <input maxLength={30} value={variation} onChange={event => setVariation(event.target.value)} /></label>
          <small>Channel suffix is added automatically (for example organic-dist-02--li). Use non-personal labels only.</small>
          <select aria-label="Tracked link destination" value={destination} onChange={(event) => setDestination(event.target.value)}>
            {DISTRIBUTION_DESTINATIONS.map((item) => <option value={item.path} key={item.path}>{item.label}</option>)}
          </select>
          <div className="channel-buttons">
            {DISTRIBUTION_LINKS.map((item) => (
              <button key={item.label} onClick={() => copy(item)} aria-label={`Copy ${item.label} tracked link`}>
                {copied === item.label ? "Copied" : item.label}
              </button>
            ))}
          </div>
        </div>
        <div className="experiment-links" aria-label="Thirty day distribution experiments">
          {DISTRIBUTION_EXPERIMENTS.map((item) => (
            <button key={item.label} onClick={() => copy(item, item.path)}>{copied === item.label ? "Copied" : item.label}</button>
          ))}
        </div>
      </div>
    </section>
  );
}

function ContactInbox({ rows }) {
  const [copied, setCopied] = useState("");
  const [showTests, setShowTests] = useState(false);
  const genuine = rows.filter(item => !item.is_test);
  const tests = rows.filter(item => item.is_test);
  const visible = showTests ? rows : genuine;

  async function copyForNexus(item) {
    const value = [
      `Route: ${item.intent || "Commercial conversation"}`,
      `Person: ${item.name} <${item.email}>`,
      `Company: ${item.company || "Not provided"}`,
      "Observed signal: Inbound website contact",
      `Broken motion: ${item.problem}`,
      `Attribution: ${[item.campaign_source, item.campaign_name].filter(Boolean).join(" / ") || item.page}`,
      "Next action: Reply and qualify",
      `Source ref: website-contact-${item.id}`
    ].join("\n");
    await copyText(value);
    setCopied(String(item.id));
    window.setTimeout(() => setCopied(""), 1800);
  }

  return (
    <section className="contact-inbox panel" aria-labelledby="contact-inbox-title">
      <div className="contact-inbox-heading"><div><span>Private intake</span><h2 id="contact-inbox-title">Website conversations</h2></div><strong>{genuine.length} recent inquiries · {tests.length} tests</strong></div>
      <p>Stored form receipts, not bookings. Email alert delivery is not verified by this dashboard.</p>
      {tests.length > 0 && <button onClick={() => setShowTests(!showTests)}>{showTests ? "Hide test records" : "Show preserved test records"}</button>}
      {visible.length === 0 ? <p className="contact-empty">No genuine inquiries in the latest 30 receipts. Test records do not count toward inbound notes.</p> : (
        <ol>
          {visible.slice(0, 10).map((item) => (
            <li key={item.id}>
              <div className="contact-person"><strong>{item.name}</strong><span>{item.company || item.intent || "Direct inquiry"}</span></div>
              <p>{item.problem}</p>
              {Boolean(item.is_test) && <strong>TEST RECORD · Excluded from inbound totals and alerts</strong>}
              <div className="contact-meta"><span>{new Date(`${item.received_at.replace(" ", "T")}Z`).toLocaleString()}</span><span>{item.campaign_source || item.page}</span></div>
              {!item.is_test && <div className="contact-actions"><a href={`mailto:${item.email}?subject=${encodeURIComponent(`Re: ${item.company || "your note to Leon"}`)}`}>Reply</a><button onClick={() => copyForNexus(item)}>{copied === String(item.id) ? "Copied" : "Copy for Nexus"}</button></div>}
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

function RevenueFunnel({ values }) {
  const steps = [
    { key: "site_visits", label: "Site visits" },
    { key: "engaged_visits", label: "Engaged 15+ seconds" },
    { key: "offer_visits", label: "Visited working-session page" },
    { key: "commercial_action_visits", label: "Sessions with a commercial action" },
    { key: "leads", label: "Sent an inbound note" }
  ];
  const baseline = Number(values.site_visits || 0);
  return (
    <section className="growth-panel revenue-path" aria-labelledby="revenue-path-title">
      <div className="growth-heading"><span>Monetization</span><h2 id="revenue-path-title">Revenue activity</h2></div>
      <p>Same selected UTC window as Overview. Site visits are sessions with a pageview; working-session visits are sessions with a pageview on /working-session/. Commercial actions count distinct sessions with at least one commercial Conversion event. These are independent counts, not an ordered funnel.</p>
      <ol>
        {steps.map((step, index) => {
          const value = Number(values[step.key] || 0);
          const percent = baseline ? Math.round((value / baseline) * 100) : 0;
          return <li key={step.key}>
            <span className="rank">{index + 1}</span><span className="row-name">{step.label}</span>
            <strong>{number(value)}</strong><em>{percent}%</em>
          </li>;
        })}
      </ol>
    </section>
  );
}

function AiDiscovery({ rows }) {
  const display = rows.length ? rows : [{ source: "No attributable AI referrals yet", visits: 0 }];
  return (
    <section className="growth-panel ai-discovery" aria-labelledby="ai-discovery-title">
      <div className="growth-heading"><span>Answer engines</span><h2 id="ai-discovery-title">AI discovery</h2></div>
      <p>Human visits referred by ChatGPT, Claude, Perplexity, Gemini, Grok, Muse.ai, Copilot, Poe, or You.com. Crawler requests stay out of visitor totals.</p>
      <ol>
        {display.slice(0, 12).map((row, index) => <li key={`${row.source}-${index}`}>
          <span className="rank">{index + 1}</span><span className="row-name">{row.source}</span><strong>{number(row.visits)}</strong>
        </li>)}
      </ol>
      <AiLinkBuilder />
    </section>
  );
}

const AI_ENGINES = OCT16_AI_ENGINES;

const AI_DESTINATIONS = [
  { value: '/blog/fiction/sam-and-ink/', label: 'Sam & Ink (Book Two)' },
  { value: '/blog/fiction/', label: 'Fiction Room' },
  { value: '/blog/', label: 'Writing Library' },
  { value: '/case-studies/', label: 'Case Studies' },
  { value: '/plays/untitled/', label: 'Untitled' },
  { value: '/work-with-me/', label: 'Work with Leon' }
];

function AiLinkBuilder() {
  const [engine, setEngine] = useState('chatgpt');
  const [path, setPath] = useState('/blog/fiction/sam-and-ink/');
  const [message, setMessage] = useState('');
  const url = new URL(buildAiDiscoveryLink(engine, path));

  async function copySourceLink() {
    try {
      await navigator.clipboard.writeText(url.href);
      setMessage('Link copied');
    } catch {
      setMessage('Select the link above and copy it manually.');
    }
  }

  return (
    <div className="ai-link-builder">
      <h3>Share a source link</h3>
      <p>Links help attribute reader visits when an app omits its referrer. This does not connect AI accounts or prove that an engine indexed your work.</p>
      <label>
        Engine
        <select
          value={engine}
          onChange={(e) => {
            setEngine(e.target.value);
            setMessage('');
          }}
        >
          {AI_ENGINES.map((item) => (
            <option key={item.value} value={item.value}>{item.label}</option>
          ))}
        </select>
      </label>
      <label>
        Reading destination
        <select
          value={path}
          onChange={(e) => {
            setPath(e.target.value);
            setMessage('');
          }}
        >
          {AI_DESTINATIONS.map((item) => (
            <option key={item.value} value={item.value}>{item.label}</option>
          ))}
        </select>
      </label>
      <label>
        Tracked link
        <textarea
          className="ai-link-output"
          readOnly
          rows={2}
          value={url.href}
          onFocus={(e) => e.target.select()}
          onClick={(e) => e.target.select()}
        />
      </label>
      <button type="button" className="studio-primary ai-link-copy" onClick={copySourceLink}>
        Copy source link
      </button>
      <p className="ai-link-status" role="status" aria-live="polite">{message}</p>
    </div>
  );
}

function formatDate(value) {
  if (!value) return "Not recorded";
  return new Date(`${value}T12:00:00`).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric"
  });
}

function DataIntegrity({ integrity, retentionDays, ownerExcluded }) {
  const items = [
    { label: "Collection started", value: formatDate(integrity.collection_started) },
    { label: "Clean measurement", value: `${formatDate(integrity.clean_measurement_started)} onward` },
    { label: "Owner exclusion", value: ownerExcluded ? "Verified in this browser" : "Needs verification", tone: ownerExcluded ? "good" : "warn" },
    { label: "Production only", value: integrity.production_only ? "Active" : "Check required", tone: integrity.production_only ? "good" : "warn" },
    { label: "Automated traffic", value: integrity.automated_traffic_rejected ? "Rejected" : "Check required", tone: integrity.automated_traffic_rejected ? "good" : "warn" },
    { label: "Retention", value: `${retentionDays || 400} days` },
    { label: "Latest verified database backup", value: formatDate(integrity.latest_private_backup) },
    { label: "Earlier records", value: integrity.historical_status || "Review required", tone: "warn" }
  ];

  return (
    <section className="integrity-panel" aria-labelledby="integrity-title">
      <div className="integrity-heading">
        <div><span>Measurement controls</span><h2 id="integrity-title">Data integrity</h2></div>
        <p>The backup remains private and is never served by this dashboard.</p>
      </div>
      <div className="integrity-grid">
        {items.map((item) => <div className={`integrity-item ${item.tone || ""}`} key={item.label}>
          <span>{item.label}</span><strong>{item.value}</strong>
        </div>)}
      </div>
    </section>
  );
}

function Sparkline({ data, releases=[] }) {
  const values = data.map((item) => Number(item.visits || 0));
  const max = Math.max(1, ...values);
  const points = values.length
    ? values.map((value, index) => `${(index / Math.max(1, values.length - 1)) * 100},${76 - (value / max) * 64}`).join(" ")
    : "0,76 100,76";
  const labels = data.length ? [...new Set([0, Math.floor(data.length / 2), data.length - 1])].map(i=>data[i]) : [];
  return (
    <div className="chart-wrap" aria-label="Visits over time">
      <svg className="chart" viewBox="0 0 100 84" preserveAspectRatio="none" role="img">
        {[12, 28, 44, 60, 76].map((y) => <line key={y} x1="0" x2="100" y1={y} y2={y} />)}
        <polyline points={points} />
        {values.length === 1 && <circle cx="50" cy={76-(values[0]/max)*64} r="1.2" fill="var(--gold)"><title>{data[0].day}: {values[0]} pageview sessions in the selected window</title></circle>}
        {releases.filter(r=>data.length&&r.at.slice(0,10)>=data[0].day&&r.at.slice(0,10)<=data[data.length-1].day).map(r=>{const start=Date.parse(data[0].day+'T00:00:00Z'),end=Date.parse(data[data.length-1].day+'T23:59:59Z');const x=(Date.parse(r.at)-start)/Math.max(1,end-start)*100;return <line className="release-marker" key={r.commit} x1={x} x2={x} y1="4" y2="80"><title>{r.commit.slice(0,8)} · {r.at}</title></line>})}
      </svg>
      {values.length===1 && <small>Single UTC-day window: {values[0]} pageview sessions.</small>}
      {values.every((value) => value === 0) && <div className="chart-empty">Collecting first-party events</div>}
      <div className="chart-labels">
        {labels.map((item) => <span key={item.day}>{new Date(`${item.day}T12:00:00`).toLocaleDateString("en-US", { month: "short", day: "numeric" })}</span>)}
      </div>
    </div>
  );
}

function RankedList({ title, rows, nameKey, emptyLabel }) {
  const display = rows.length ? rows : [{ [nameKey]: emptyLabel, visits: 0 }];
  return (
    <section className="ranked panel">
      <h2>{title}</h2>
      <div className="table-head"><span>{nameKey === "page" ? "Page" : "Source / campaign"}</span><span>Visits</span></div>
      <ol>
        {display.slice(0, 6).map((row, index) => (
          <li key={`${row[nameKey]}-${index}`}>
            <span className="rank">{index + 1}</span>
            <span className="row-name">{row[nameKey]}</span>
            <strong>{number(row.visits)}</strong>
          </li>
        ))}
      </ol>
    </section>
  );
}

function IntentPanel({ conversions }) {
  const counts = new Map(conversions.map((item) => [item.category, Number(item.actions || 0)]));
  const total = [...counts.values()].reduce((sum, item) => sum + item, 0);
  return (
    <section className="panel intent-panel">
      <h2>Conversion intent</h2>
      <p>Conversion events in the selected UTC window. Multiple events can come from one session. Percentages are shares of all conversion events.</p>
      <div className="table-head"><span>Intent group</span><span>Events</span></div>
      <div className="bars">
        {INTENTS.map((label) => {
          const value = counts.get(label) || 0;
          const percent = total ? Math.round((value / total) * 100) : 0;
          return <div className="bar-row" key={label}>
            <span>{label}</span><strong>{number(value)}</strong>
            <i><b style={{ width: `${percent}%` }} /></i><em>{percent}%</em>
          </div>;
        })}
      </div>
    </section>
  );
}

function ReaderPages({ rows }) {
  return <section className="panel reader-pages">
    <h2>Writing &amp; fiction: page activity</h2>
    <p>Anonymous sessions by page, not identified people. Deep scroll means 75% of the page, not confirmed story completion. Subscription clicks leave for Substack; they are not confirmed subscribers. Shares and copied links do not prove delivery.</p>
    <div style={{overflowX: 'auto'}}><table style={{width: '100%', textAlign: 'left', borderCollapse: 'collapse'}}>
      <thead><tr>{['Page', 'Visits', '15s engaged', '75% scroll', 'Share actions', 'Subscribe clicks'].map(label => <th style={{padding: '12px'}} key={label}>{label}</th>)}</tr></thead>
      <tbody>{rows.map(row => <tr key={row.page}><td style={{padding: '12px', overflowWrap: 'anywhere'}}>{row.page}</td>{['visits', 'engaged', 'deep_scrolls', 'shares', 'subscription_clicks'].map(key => <td style={{padding: '12px'}} key={key}>{number(row[key])}</td>)}</tr>)}</tbody>
    </table></div>
    {!rows.length && <p>No reading-page events in this period.</p>}
  </section>;
}

function ReadingPanel({ rows, visits }) {
  const counts = new Map(rows.map((item) => [Number(item.depth), Number(item.visits || 0)]));
  return (
    <section className="panel reading-panel">
      <h2>Reading completion</h2>
      <div className="table-head"><span>Reading depth</span><span>Visits</span></div>
      <ol>
        {DEPTHS.map((item, index) => {
          const value = counts.get(item.depth) || 0;
          const percent = visits ? Math.round((value / visits) * 100) : 0;
          return <li key={item.depth}>
            <span className="rank">{index + 1}</span><span className="row-name">{item.label} (≥ {item.depth}%)</span>
            <strong>{number(value)}</strong><em>{percent}%</em>
          </li>;
        })}
      </ol>
    </section>
  );
}

function HiringFunnel({ rows }) {
  const counts = new Map(rows.map((item) => [item.step, Number(item.actions || 0)]));
  const homepage = counts.get("homepage") || 0;
  return (
    <section className="panel hiring-panel">
      <h2>Hiring-manager path</h2><p>Independent session counts across pages and actions, not a sequential funnel. Percentages use homepage sessions as a reference.</p>
      <div className="table-head"><span>Step</span><span>Sessions</span></div>
      <ol>
        {HIRING_STEPS.map((item, index) => {
          const value = counts.get(item.step) || 0;
          const percent = homepage ? Math.round((value / homepage) * 100) : 0;
          return <li key={item.step}>
            <span className="rank">{index + 1}</span><span className="row-name">{item.label}</span>
            <strong>{number(value)}</strong><em>{percent}%</em>
          </li>;
        })}
      </ol>
    </section>
  );
}

function Login({ onUnlock, error, busy }) {
  const [token, setToken] = useState("");
  return (
    <main className="login-shell">
      <form onSubmit={(event) => { event.preventDefault(); onUnlock(token); }}>
        <h1>GTM Command Center</h1>
        <p>Private measurement for basinleon.github.io.</p>
        <label htmlFor="owner-token">Owner token</label>
        <input id="owner-token" type="password" autoComplete="current-password" value={token} onChange={(event) => setToken(event.target.value)} autoFocus />
        {error && <div className="form-error" role="alert">{error}</div>}
        <button disabled={!token || busy}>{busy ? "Verifying…" : "Unlock dashboard"}</button>
        <small>No raw IPs · 10-year retention · DNT respected</small>
      </form>
    </main>
  );
}

const ALLOWED_DAYS = ["release", "clean", 7, 30, 90, 365, 1095, 1825, 2555, 3650];
const DISCLOSURE_KEYS = ["traffic", "book-two", "read-next", "library", "activity"];

function readSavedDays() {
  try {
    const raw = localStorage.getItem("lb:range-days");
    if (!raw) return 7;
    if (raw === "release" || raw === "clean") return raw;
    const parsed = Number(raw);
    return ALLOWED_DAYS.includes(parsed) ? parsed : 7;
  } catch {
    return 7;
  }
}

function readSavedTrafficMode() {
  try {
    const raw = localStorage.getItem("lb:traffic-mode");
    return raw === "all" || raw === "human" ? raw : "human";
  } catch {
    return "human";
  }
}

function savePreference(key, value) {
  try { localStorage.setItem(key, String(value)); } catch {}
}

function Dashboard() {
  const [section,setSection]=useState("Overview");
  const [token, setToken] = useState(() => sessionStorage.getItem("lb:owner-token") || "");
  const [days, setDays] = useState(readSavedDays);
  const [trafficMode, setTrafficMode] = useState(readSavedTrafficMode);
  const [openDisclosures, setOpenDisclosures] = useState(() => new Set());
  const [releaseCommit,setReleaseCommit] = useState("");
  const [data, setData] = useState(EMPTY);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(Boolean(token));
  const [ownerExcluded, setOwnerExcluded] = useState(readOwnerConfirmation);
  const ownerPopup = useRef(null);

  function selectDays(nextDays, nextRelease = "") {
    setReleaseCommit(nextRelease);
    setDays(nextDays);
    savePreference("lb:range-days", nextDays);
    load(token, nextDays, nextRelease, trafficMode);
  }

  function selectTrafficMode(nextMode) {
    const valid = nextMode === "all" ? "all" : "human";
    setTrafficMode(valid);
    savePreference("lb:traffic-mode", valid);
    load(token, days, releaseCommit, valid);
  }

  function toggleDisclosure(key, isOpen) {
    setOpenDisclosures((prev) => {
      const next = new Set(prev);
      if (isOpen) next.add(key);
      else next.delete(key);
      return next;
    });
  }

  const allDisclosuresOpen = DISCLOSURE_KEYS.every((key) => openDisclosures.has(key));

  useEffect(() => {
    function receiveOwnerStatus(event) {
      if (event.origin !== "https://basinleon.github.io" || event.source !== ownerPopup.current || event.data?.type !== "lb-owner-status") return;
      const excluded = event.data.excluded === true;
      saveOwnerConfirmation(excluded);
      setOwnerExcluded(excluded);
    }
    window.addEventListener("message", receiveOwnerStatus);
    return () => window.removeEventListener("message", receiveOwnerStatus);
  }, []);

  function excludeOwner() {
    const popup = window.open("https://basinleon.github.io/?lb_owner=1", "lb-owner-exclusion", "popup,width=720,height=640");
    ownerPopup.current = popup;
    if (!popup) window.location.assign("https://basinleon.github.io/?lb_owner=1");
  }

  async function load(nextToken = token, nextDays = days, nextRelease = releaseCommit, nextTraffic = trafficMode) {
    setBusy(true);
    setError("");
    try {
      const response = await fetch(`/v1/dashboard?days=${nextDays}${nextRelease?`&release=${encodeURIComponent(nextRelease)}`:""}${nextTraffic==='human'?"&traffic=human":""}`, { headers: { authorization: `Bearer ${nextToken}` } });
      if (response.status === 401) { sessionStorage.removeItem("lb:owner-token"); setToken(""); throw new Error("That owner token was not accepted."); }
      if (!response.ok) { const failure=await response.json().catch(()=>({})); throw new Error(failure.error || "The dashboard could not load. Try again in a moment."); }
      const payload = await response.json();
      sessionStorage.setItem("lb:owner-token", nextToken);
      setToken(nextToken);
      setData({ ...EMPTY, ...payload, summary: { ...EMPTY.summary, ...(payload.summary || {}) } });
    } catch (caught) {
      setError(caught.message);
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => { if (token) load(token, days, releaseCommit, trafficMode); }, []);
  const summary = data.summary;
  const returningPercent = useMemo(() => summary.unique_visitors
    ? Math.round((data.returning_visitors / Number(summary.unique_visitors)) * 100)
    : 0, [data.returning_visitors, summary.unique_visitors]);
  const followTotals = useMemo(() => (data.fragment_follow_through?.rows || []).reduce(
    (acc, row) => ({
      clicks: acc.clicks + Number(row?.clicks || 0),
      opens: acc.opens + Number(row?.opens || 0)
    }),
    { clicks: 0, opens: 0 }
  ), [data.fragment_follow_through]);

  if (!token) return <Login onUnlock={(value) => load(value, days, "", trafficMode)} error={error} busy={busy} />;

  return (
    <div className="app-shell owner-workspace">
      <header className="topbar">
        <a href="https://basinleon.github.io">LEON <span>BASIN.</span></a>
        <div><span className="secure">Private owner view</span><button onClick={() => { sessionStorage.removeItem("lb:owner-token"); setToken(""); }}>Lock dashboard</button></div>
      </header>
      <aside className="studio-sidebar"><p className="eyebrow">Creator studio</p><nav aria-label="Owner workspace">{['Overview','Library','Newsletter','Café','Distribution','Conversations','Settings'].map(label=><button key={label} aria-current={section===label?'page':undefined} className={section===label?'selected':''} onClick={()=>setSection(label)}>{label}</button>)}</nav><a href="https://basinleon.github.io" target="_blank" rel="noreferrer">View your website ↗</a><p>Write something.<br/>Give it a home.<br/>Invite people in.</p></aside>
      <main>
        {error && <p role="alert" className="load-error">{error} <button onClick={()=>load(token, days, releaseCommit, trafficMode)}>Retry loading</button></p>}
        <div hidden={section!=='Overview'}>
        <section className="intro">
          <div><h1>GTM Command Center</h1><p>Human-first operating telemetry for basinleon.github.io</p></div>
          <div className="intro-controls">
            <nav aria-label="Date range">
              {[
                ["release", "Since release"],
                ["clean", "All clean"],
                [7, "7d"],
                [30, "30d"],
                [90, "90d"],
                [365, "1y"],
                [1095, "3y"],
                [1825, "5y"],
                [2555, "7y"],
                [3650, "10y"]
              ].map(([value, label]) => <button className={days === value ? "active" : ""} key={value} disabled={busy} onClick={() => selectDays(value, "")}>{label}</button>)}
            </nav>
            <div className="book-two-filters" role="group" aria-label="Traffic quality filter">
              <button type="button" className={trafficMode === "human" ? "active" : ""} aria-pressed={trafficMode === "human"} disabled={busy} onClick={() => selectTrafficMode("human")}>Human only</button>
              <button type="button" className={trafficMode === "all" ? "active" : ""} aria-pressed={trafficMode === "all"} disabled={busy} onClick={() => selectTrafficMode("all")}>All traffic</button>
            </div>
          </div>
        </section>

        <p className="coverage-note">Selected window: {data.selected_release ? `Since ${data.selected_release.name || data.selected_release.commit.slice(0, 8)}` : data.range_mode === 'clean' ? 'All clean measurement' : 'Recorded coverage'} · {data.coverage_since||'…'} → {data.range_until||'…'} UTC. Collection began August 9, 2026; clean measurement began August 14 at 21:22 UTC.</p>

        {/* Tier 1: Executive GTM Command Board + Primary Trend */}
        <GtmCommandBoard
          data={data}
          trafficMode={trafficMode}
          onSwitchTraffic={selectTrafficMode}
          onOpenConversations={() => setSection("Conversations")}
        />

        <section className="primary-grid" aria-busy={busy}>
          <section className="trend panel">
            <h2>Traffic over time</h2>
            <Sparkline data={data.trend} releases={data.system_health?.releases||[]} />
            <details className="release-legend">
              <summary>Release markers (UTC)</summary>
              {(() => {
                const visible = (data.system_health?.releases||[]).filter(r=>!data.trend.length||r.at.slice(0,10)>=data.trend[0].day);
                const latest = visible.slice(0, 10);
                return (
                  <>
                    {latest.map(r=><p key={r.commit}><a href={r.url} target="_blank" rel="noreferrer">{r.commit.slice(0,8)}</a> · {r.at}</p>)}
                    {visible.length > latest.length ? <small>Showing latest {latest.length} of {visible.length} recorded deployments. </small> : null}
                  </>
                );
              })()}
              <small>Markers use the latest successful Pages workflow completion per commit; parallel deployment workflows can finish out of commit order.</small>
            </details>
          </section>
          <RankedList title="Top landing pages" rows={data.landing_pages} nameKey="page" emptyLabel="No landing pages yet" />
        </section>

        {/* Tier 1.5: Machine & Agent Intelligence */}
        <MachineIntelligencePanel data={data} />

        {/* Tier 2: Commercial & GTM Strip */}
        <section className="gtm-commercial-grid" aria-label="Commercial and GTM performance">
          <HiringFunnel rows={data.hiring_funnel || []} />
          <RevenueFunnel values={data.revenue_funnel || EMPTY.revenue_funnel} />
          <EmailCounts rows={data.email_ctas||[]} />
          <AiDiscovery rows={data.ai_referrals || []} />
          <RankedList title="Sources & campaigns" rows={data.sources} nameKey="source" emptyLabel="No sources yet" />
          <IntentPanel conversions={data.conversions} />
        </section>

        {/* Tier 3: Deep-Dive Accordions */}
        <section className="disclosure-stack" aria-label="Deep-dive reports">
          <div className="disclosure-toolbar">
            <span>Deep-dive reports ({DISCLOSURE_KEYS.length})</span>
            <button
              type="button"
              className="disclosure-toggle-all"
              onClick={() => setOpenDisclosures(allDisclosuresOpen ? new Set() : new Set(DISCLOSURE_KEYS))}
            >
              {allDisclosuresOpen ? "Collapse all" : "Expand all"}
            </button>
          </div>
          <details className="report-disclosure" open={openDisclosures.has("traffic")} onToggle={(e) => toggleDisclosure("traffic", e.currentTarget.open)}>
            <summary>Traffic quality breakdown ({number(data.traffic_quality?.human_sessions || 0)} human · {number(data.traffic_quality?.suspected_automated_sessions || 0)} crawler/proxy filtered)</summary>
            <div className="disclosure-body">
              {data.traffic_quality && <section className="panel" aria-label="Traffic quality separation">
                <p className="coverage-note">Separates zero-scroll, zero-click kagi.com and single-page Singapore sessions without deleting history. Showing <strong>{trafficMode === 'human' ? 'human only' : 'all traffic'}</strong>.</p>
                <div className="book-two-summary">
                  <div className="book-two-card"><span>Human visits</span><strong>{number(data.traffic_quality.human_sessions || 0)}</strong><small>{number(data.traffic_quality.human_visitors || 0)} unique visitors</small></div>
                  <div className="book-two-card"><span>Human engaged (15s+)</span><strong>{number(data.traffic_quality.human_engaged || 0)}</strong><small>of {number(data.traffic_quality.human_sessions || 0)} human sessions</small></div>
                  <div className="book-two-card"><span>Separated crawler/proxy</span><strong>{number(data.traffic_quality.suspected_automated_sessions || 0)}</strong><small>{number(data.traffic_quality.suspected_automated_engaged || 0)} had idle 15s timer</small></div>
                  <div className="book-two-card"><span>kagi.com zero-scroll</span><strong>{number(data.traffic_quality.kagi_zero_scroll_sessions || 0)}</strong><small>0 scroll, 0 clicks</small></div>
                  <div className="book-two-card"><span>SG 1-page zero-scroll</span><strong>{number(data.traffic_quality.sg_zero_scroll_sessions || 0)}</strong><small>1 pageview, 0 scroll, 0 clicks</small></div>
                </div>
              </section>}
              <section className="metrics metrics-compact" aria-busy={busy}>
                <Metric label="Unique visitors" value={summary.unique_visitors} note="Anonymous visitors with a pageview" />
                <Metric label="Visits" value={summary.visits} note="Sessions with a pageview" />
                <Metric label="Engaged visits" value={summary.engaged_visits} note="15 active seconds with reader interaction" />
                <Metric label="Conversion actions" value={summary.conversion_actions} note="Commercial, operating or reader actions" />
                <Metric label="Returning visitors" value={data.returning_visitors} share={`${returningPercent}% of unique visitors`} note="Visitors with pageviews in 2+ distinct sessions" />
              </section>
              <p className="coverage-note">All five cards use the selected UTC window above. Unique visitors use existing anonymous visitor hashes; visits use distinct pageview sessions. Engaged visits require at least 15 active seconds and real reader interaction (scroll, wheel, pointer, key, or touch) going forward. Conversion actions count accepted Conversion events, not people or verified inquiries. Returning visitors have pageviews in at least two distinct sessions within this window. Existing owner, test, DNT and GPC exclusions apply.</p>
            </div>
          </details>

          <details className="report-disclosure" open={openDisclosures.has("book-two")} onToggle={(e) => toggleDisclosure("book-two", e.currentTarget.open)}>
            <summary>Book Two · Fiction Funnel ({number(data.book_two?.summary?.book_two_sessions || 0)} sessions · {number(data.book_two?.summary?.substack_clicks || 0)} Substack {Number(data.book_two?.summary?.substack_clicks || 0) === 1 ? "click" : "clicks"})</summary>
            <div className="disclosure-body">
              <BookTwoFunnel report={data.book_two} />
            </div>
          </details>

          <details className="report-disclosure" open={openDisclosures.has("read-next")} onToggle={(e) => toggleDisclosure("read-next", e.currentTarget.open)}>
            <summary>Read next follow-through ({number(followTotals.clicks)} {followTotals.clicks === 1 ? "click" : "clicks"} · {number(followTotals.opens)} {followTotals.opens === 1 ? "open" : "opens"})</summary>
            <div className="disclosure-body">
              <FragmentFollowThrough report={data.fragment_follow_through} />
            </div>
          </details>

          <details className="report-disclosure" open={openDisclosures.has("library")} onToggle={(e) => toggleDisclosure("library", e.currentTarget.open)}>
            <summary>Writing Library &amp; Reader Loyalty ({number(data.returning_visitors || 0)} returning · {number(data.writing_library?.hub_visits || 0)} library visits)</summary>
            <div className="disclosure-body">
              <WritingLibraryReport report={data.writing_library} />
              <ReaderCohorts rows={data.reader_cohorts||[]} />
              <div className="loyalty-grid">
                <ReadingPanel rows={data.reading_completion} visits={Number(summary.visits || 0)} />
                <section className="panel returning">
                  <h2>Returning visitors</h2>
                  <div><span>Anonymous repeat visitors</span><strong>{number(data.returning_visitors)}</strong><small>{returningPercent}% of unique visitors</small></div>
                </section>
              </div>
              <ReaderPages rows={data.reader_pages || []} />
            </div>
          </details>

          <details className="report-disclosure" open={openDisclosures.has("activity")} onToggle={(e) => toggleDisclosure("activity", e.currentTarget.open)}>
            <summary>Recent activity, Geography &amp; Release comparisons</summary>
            <div className="disclosure-body">
              <ActivityReport recent={data.recent_activity} geography={data.geography} generatedAt={data.generated_at} busy={busy} onRefresh={() => load(token, days, releaseCommit, trafficMode)} />
              <WritingRelease release={data.writing_release} until={data.range_until} onSelect={() => selectDays('release', data.writing_release.commit)} />
              <label className="panel release-baseline-panel">Release baseline <select value={releaseCommit} onChange={e=>selectDays('release', e.target.value)}><option value="">Latest successful release</option>{(data.system_health?.releases||[]).slice(1).map(r=><option key={r.commit} value={r.commit}>{r.name || r.commit.slice(0,8)} · {r.at}</option>)}</select></label>
              <PeriodComparison comparison={data.range_comparison} />
              <ReleaseComparison comparison={data.release_comparison} />
            </div>
          </details>
        </section>
        </div>
        <div hidden={section!=='Library'}><Library /></div>
        <div hidden={section!=='Newsletter'}><DraftStudio token={token} kind="newsletter" /></div>
        <div hidden={section!=='Café'}><DraftStudio token={token} kind="offer" /></div>
        <div hidden={section!=='Distribution'}><h1>Distribution desk</h1><p>Prepare a channel link, then follow the reading journey. Published posts remain in their original services.</p><DistributionCoach data={data} /><QuickActions ownerExcluded={ownerExcluded} onExcludeOwner={excludeOwner} /><DistributionReport key={days} rows={data.distribution} /></div>
        <div hidden={section!=='Conversations'}><h1>Conversations</h1><p className="coverage-note">{data.coverage_since || "…"} → {data.range_until || "…"} UTC · <button type="button" onClick={() => setSection("Overview")}>Change date range</button></p><RevenueOperations data={data} token={token} onSaved={() => load(token, days, releaseCommit, trafficMode)} ownerExcluded={ownerExcluded} /><ContactInbox rows={data.contact_submissions || []} /></div>
        <div hidden={section!=='Settings'}><h1>Measurement &amp; privacy</h1><SystemAttention health={data.system_health} ownerExcluded={ownerExcluded} /><button onClick={excludeOwner}>Verify & exclude my browser</button><DataIntegrity integrity={data.integrity || EMPTY.integrity} retentionDays={data.retention_days} ownerExcluded={ownerExcluded} /></div>
        <footer>No raw IPs · {number(data.retention_days || 3650)}-day retention · DNT respected</footer>
      </main>
    </div>
  );
}

createRoot(document.getElementById("root")).render(<Dashboard />);
