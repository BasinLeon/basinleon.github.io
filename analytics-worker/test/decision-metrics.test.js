import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {METRICS_SQL,EMAIL_SQL,compareMetrics,releasePeriods} from '../worker/decision-metrics.js';
import {releaseMarkers,healthAttention} from '../worker/system-state.js';
function database(){const d=new DatabaseSync(':memory:');d.exec(`CREATE TABLE events(received_at TEXT,event_type TEXT,visitor_hash TEXT,session_hash TEXT,page TEXT,conversion_action TEXT,destination TEXT);`);return d;}
test('canonical visits exclude event-only sessions and distinguish the two offer paths',()=>{
 const db=database(); const add=db.prepare('INSERT INTO events VALUES (?,?,?,?,?,?,?)');
 add.run('2026-10-16 12:00:00','Pageview','v','s','/working-session/','','');
 add.run('2026-10-16 12:01:00','Pageview','v','s','/working-session/','','');
 add.run('2026-10-16 12:00:00','Pageview','v2','s2','/work-with-me/','','');
 add.run('2026-10-16 12:00:00','Engaged Visit','v3','s3','/','','');
 const m=db.prepare(METRICS_SQL).get('2026-10-16','2026-10-17');
 assert.equal(m.visits,2);assert.equal(m.offer_visits,1);assert.equal(m.unique_visitors,2);db.close();
});
test('email route counts retain page and method while hiring sessions deduplicate',()=>{
 const db=database();const add=db.prepare('INSERT INTO events VALUES (?,?,?,?,?,?,?)');
 for(const [page,route,session] of [['/resume.html','email','one'],['/resume.html','gmail','one'],['/case-studies/','gmail','two'],['/blog/','email','three']])add.run('2026-10-16 12:00:00','Email Click','v',session,page,'',route);
 assert.equal(db.prepare(EMAIL_SQL).all('2026-10-16','2026-10-17').length,3);
 assert.equal(db.prepare(METRICS_SQL).get('2026-10-16','2026-10-17').email_actions,2);db.close();
});
test('attention never calls unavailable states clean and names current file findings',()=>{
 const health={error:'API unavailable',validators:[{name:'Public safety',status:'failure',workflow_status:'failure',files:['llms.txt','services/index.html']}],sitemap:{missing:[]}};
 const items=healthAttention(health,false);
 assert.equal(items.filter(i=>i.kind==='validator').length,1);
 assert.equal(items.find(i=>i.kind==='validator').count,2);
 assert.match(items.find(i=>i.kind==='validator').label,/Workflow: failure/);
 assert.match(items.find(i=>i.kind==='validator').label,/services\/index.html/);
 assert.ok(items.some(i=>i.kind==='unknown'));assert.ok(items.some(i=>i.kind==='owner'));
 assert.ok(!items.some(i=>i.kind==='sitemap'));
});
test('release comparison uses successful deduplicated markers and half-open periods',()=>{
 const markers=releaseMarkers([{head_sha:'a',head_branch:'main',conclusion:'success',updated_at:'2026-10-16T10:00:00Z'},{head_sha:'a',head_branch:'main',conclusion:'success',updated_at:'2026-10-16T11:00:00Z'},{head_sha:'b',head_branch:'main',conclusion:'failure',updated_at:'2026-10-15T10:00:00Z'},{head_sha:'c',head_branch:'main',conclusion:'success',updated_at:'2026-10-14T10:00:00Z'}]);
 assert.equal(markers.length,2);assert.equal(markers[0].at,'2026-10-16T11:00:00Z');
 const periods=releasePeriods(markers,new Date('2026-10-17T00:00:00Z'));
 assert.equal(periods.previous.until,periods.current.since);
 assert.equal(compareMetrics({visits:3},{visits:2}).visits.delta,1);
 const db=database();db.prepare('INSERT INTO events VALUES (?,?,?,?,?,?,?)').run('2026-10-16 10:00:00','Pageview','v','s','/','','');
 assert.equal(db.prepare(METRICS_SQL).get('2026-10-14 10:00:00','2026-10-16 10:00:00').visits,0);db.close();
});

test('live API failures retain timestamped recorded release evidence instead of inventing a clean state',async()=>{
 const {systemState}=await import('../worker/system-state.js');
 const state=await systemState(async url=>url.includes('/data/system-health.json')?new Response(JSON.stringify({checked_at:'2100-01-01T00:00:00Z',checked_commit:'fixture',releases:[{commit:'ff3270dd',at:'2026-10-17T00:03:40Z'}],validators:[{name:'Site links',workflow_status:'success',status:'success',files:[]},{name:'Public safety',workflow_status:'failure',status:'failure',files:['llms.txt','services/index.html']}],sitemap:{missing:[]}})):new Response('',{status:403}));
 assert.equal(state.releases[0].commit,'ff3270dd');assert.equal(state.validators[1].workflow_status,'failure');assert.match(state.error,/403/);
});


test('an older published snapshot can supply recorded releases without replacing newer file checks',async()=>{
 const {systemState}=await import('../worker/system-state.js');
 const state=await systemState(async url=>url.includes('/data/system-health.json')?new Response(JSON.stringify({checked_at:'1970-01-01T00:00:00Z',checked_commit:'old-source',metadata_checked_at:'2026-10-17T00:00:00Z',releases:[{commit:'older-recorded-release',at:'2026-10-16T00:00:00Z'}],validators:[],sitemap:{missing:['do-not-use-old-check']}})):new Response('',{status:403}));
 assert.notEqual(state.checked_commit,'old-source');assert.ok(!state.sitemap.missing.includes('do-not-use-old-check'));
 assert.ok(state.releases.length>0);
});

test('equal periods have identical durations and reject incomplete collection baselines',async()=>{
 const {equalWindow}=await import('../worker/decision-metrics.js');
 const w=equalWindow('2026-10-12 00:00:00','2026-10-19 05:00:00');
 assert.equal(new Date(w.current.until+'Z')-new Date(w.current.since+'Z'),new Date(w.previous.until+'Z')-new Date(w.previous.since+'Z'));
 assert.equal(w.previous.until,w.current.since);assert.equal(w.available,true);
 assert.equal(equalWindow('2026-08-09 00:00:00','2026-10-19 05:00:00').available,false);
});
test('reader cohorts deduplicate sessions and preserve engagement and reading-depth rates',async()=>{
 const {READER_COHORT_SQL}=await import('../worker/decision-metrics.js');
 const db=database();db.exec('ALTER TABLE events ADD COLUMN depth INTEGER');
 const add=db.prepare('INSERT INTO events VALUES (?,?,?,?,?,?,?,?)');
 for(const [visitor,session,type,depth] of [['a','1','Pageview',null],['a','1','Pageview',null],['a','2','Pageview',null],['a','2','Engaged Visit',null],['a','2','Scroll Depth',100],['b','3','Pageview',null],['b','3','Scroll Depth',75],['c','4','Engaged Visit',null]])add.run('2026-10-16 12:00:00',type,visitor,session,'/','','',depth);
 const rows=db.prepare(READER_COHORT_SQL).all('2026-10-16','2026-10-17');
 const r=rows.find(r=>r.cohort==='returning'),s=rows.find(r=>r.cohort==='single');
 assert.equal(r.visitors,1);assert.equal(r.visits,2);assert.equal(r.engaged,1);assert.equal(r.completed,1);assert.equal(s.deep_reads,1);assert.equal(s.completed,0);db.close();
});
test('fresh scheduled public status avoids failing direct GitHub requests without edge credentials',async()=>{
 const {systemState}=await import('../worker/system-state.js');let calls=0;
 const state=await systemState(async url=>{calls++;assert.match(url,/raw.githubusercontent.com/);return new Response(JSON.stringify({checked_at:new Date().toISOString(),metadata_checked_at:new Date().toISOString(),checked_commit:'scheduled',validators:[{workflow_status:'success',status:'success',files:[]},{workflow_status:'failure',status:'failure',files:['llms.txt','services/index.html']}],releases:[{commit:'release',at:new Date().toISOString()}],sitemap:{missing:[]}}))});
 assert.equal(calls,1);assert.equal(state.error,null);assert.match(state.status_source,/Scheduled/);assert.equal(state.sitemap.missing.length,0);
});

test('homepage hiring emails count once per session and retain route breakdown without counting unrelated pages',()=>{
 const db=database();const add=db.prepare('INSERT INTO events VALUES (?,?,?,?,?,?,?)');
 for(const [type,page,route,session] of [['Email Click','/','email','home'],['Email Click','/','email','home'],['Email Click','/','gmail','home'],['Email Click','/resume.html','email','resume'],['Email Click','/blog/','email','reader'],['Email Click','/','phone','other'],['Hiring Funnel Step','/','email','step-only']])add.run('2026-10-29 12:00:00',type,'fixture',session,page,'',route);
 assert.equal(db.prepare(METRICS_SQL).get('2026-10-29','2026-10-30').email_actions,2);
 const routes=db.prepare(EMAIL_SQL).all('2026-10-29','2026-10-30');assert.equal(routes.length,3);assert.equal(routes.find(r=>r.page==='/'&&r.destination==='email').clicks,2);db.close();
});

test('GTM Systems email routes enter the hiring total once per session and remain page-specific',()=>{
 const db=database();const add=db.prepare('INSERT INTO events VALUES (?,?,?,?,?,?,?)');
 for(const route of ['email','gmail'])add.run('2026-10-16 12:00:00','Email Click','v','gtm','/gtm-systems/','',route);
 add.run('2026-10-16 12:01:00','Email Click','v','blog','/blog/','','email');
 const rows=db.prepare(EMAIL_SQL).all('2026-10-16','2026-10-17');assert.equal(rows.length,2);assert(rows.every(r=>r.page==='/gtm-systems/'));assert.equal(db.prepare(METRICS_SQL).get('2026-10-16','2026-10-17').email_actions,1);db.close();
});

test('EMAIL_SQL includes per-page copy-email rows alongside gmail and mailto without mixing unrelated pages',()=>{
 const db=database();const add=db.prepare('INSERT INTO events VALUES (?,?,?,?,?,?,?)');
 add.run('2026-12-28 08:00:00','Email Click','v1','s1','/','','gmail');
 add.run('2026-12-28 08:01:00','Email Click','v1','s1','/','','email');
 add.run('2026-12-28 08:02:00','Conversion','v1','s1','/','copy-email','email');
 add.run('2026-12-28 08:03:00','Conversion','v2','s2','/case-studies/','copy-email','email');
 add.run('2026-12-28 08:04:00','Conversion','v3','s3','/blog/','copy-email','email');
 const rows=db.prepare(EMAIL_SQL).all('2026-12-28','2026-12-29');
 assert.equal(rows.length,4);
 assert.deepEqual({...rows.find(r=>r.page==='/'&&r.destination==='copy-email')},{page:'/',destination:'copy-email',clicks:1,sessions:1});
 assert.deepEqual({...rows.find(r=>r.page==='/case-studies/'&&r.destination==='copy-email')},{page:'/case-studies/',destination:'copy-email',clicks:1,sessions:1});
 assert.ok(!rows.some(r=>r.page==='/blog/'));
 db.close();
});

test('release refresh uses the deployment workflow rather than the noisy all-workflow feed',async()=>{
 const {systemState}=await import('../worker/system-state.js');const urls=[];
 await systemState(async url=>{urls.push(url);if(url.includes('raw.githubusercontent'))return new Response('{}');return new Response(JSON.stringify(url.includes('/actions/')?{workflow_runs:[]}:{}));});
 assert(urls.some(url=>url.includes('/actions/workflows/deploy-hybrid-site.yml/runs?status=success')));
 assert(!urls.some(url=>url.includes('/actions/runs?')));
});

test('TRAFFIC_QUALITY_SQL separates zero-scroll kagi and single-page SG sessions while keeping real readers',async()=>{
 const {TRAFFIC_QUALITY_SQL,SUSPECTED_AUTOMATED_SESSIONS_SQL}=await import('../worker/decision-metrics.js');
 const db=database();
 db.exec('ALTER TABLE events ADD COLUMN referrer TEXT DEFAULT ""');
 db.exec('ALTER TABLE events ADD COLUMN geo_country TEXT DEFAULT ""');
 const add=db.prepare('INSERT INTO events VALUES (?,?,?,?,?,?,?,?,?)');
 // 1. Suspected automated: kagi.com zero-scroll, zero-click, idle 15s
 add.run('2026-12-20 10:00:00','Pageview','v-kagi-bot','s-kagi-bot','/blog/posts/fragment-17.html','','','kagi.com','SG');
 add.run('2026-12-20 10:00:16','Engaged Visit','v-kagi-bot','s-kagi-bot','/blog/posts/fragment-17.html','','','','');
 // 2. Suspected automated: SG single-page zero-scroll zero-click (non-kagi)
 add.run('2026-12-20 11:00:00','Pageview','v-sg-bot','s-sg-bot','/blog/posts/sam-ink-the-outage.html','','','direct','SG');
 add.run('2026-12-20 11:00:16','Engaged Visit','v-sg-bot','s-sg-bot','/blog/posts/sam-ink-the-outage.html','','','','');
 // 3. Real human from kagi.com who scrolls 25%+ (has Scroll Depth row)
 add.run('2026-12-20 12:00:00','Pageview','v-kagi-human','s-kagi-human','/blog/posts/fragment-17.html','','','kagi.com','US');
 add.run('2026-12-20 12:00:16','Engaged Visit','v-kagi-human','s-kagi-human','/blog/posts/fragment-17.html','','','','');
 db.exec('ALTER TABLE events ADD COLUMN depth INTEGER');
 db.prepare('INSERT INTO events VALUES (?,?,?,?,?,?,?,?,?,?)').run('2026-12-20 12:00:10','Scroll Depth','v-kagi-human','s-kagi-human','/blog/posts/fragment-17.html','','','','',50);
 // 4. Real human from SG who clicks onward (2 pages)
 db.prepare('INSERT INTO events VALUES (?,?,?,?,?,?,?,?,?,?)').run('2026-12-20 13:00:00','Pageview','v-sg-human','s-sg-human','/blog/posts/fragment-17.html','','','','SG',null);
 db.prepare('INSERT INTO events VALUES (?,?,?,?,?,?,?,?,?,?)').run('2026-12-20 13:00:05','Pageview','v-sg-human','s-sg-human','/blog/posts/fragment-16.html','','','','SG',null);
 // 5. Direct US reader (no scroll, not kagi/SG) stays human
 db.prepare('INSERT INTO events VALUES (?,?,?,?,?,?,?,?,?,?)').run('2026-12-20 14:00:00','Pageview','v-us','s-us','/','','','','US',null);

 const q=db.prepare(TRAFFIC_QUALITY_SQL).get('2026-12-20 00:00:00','2026-12-21 00:00:00');
 assert.equal(q.total_sessions,5);
 assert.equal(q.human_sessions,3);
 assert.equal(q.human_visitors,3);
 assert.equal(q.human_engaged,1);
 assert.equal(q.suspected_automated_sessions,2);
 assert.equal(q.suspected_automated_engaged,2);
 assert.equal(q.kagi_zero_scroll_sessions,1);
 assert.equal(q.sg_zero_scroll_sessions,2);

 const excluded=db.prepare(SUSPECTED_AUTOMATED_SESSIONS_SQL).all('2026-12-20 00:00:00','2026-12-21 00:00:00').map(r=>r.session_hash).sort();
 assert.deepEqual(excluded,['s-kagi-bot','s-sg-bot']);
 db.close();
});
