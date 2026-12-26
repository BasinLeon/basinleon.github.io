import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const source=readFileSync(new URL('../../assets/js/insights.js',import.meta.url),'utf8');
function clickFixture(path,method,{owner=false,automated=false,dnt=false,gpc=false,savedCampaign=null,room=null}={}){
 const sent=[],listeners={};const storage=new Map(owner?[['lb:insights:owner-optout:v1','1']]:[]);
 if(savedCampaign)storage.set('lb:insights:campaign:v1',JSON.stringify({...savedCampaign,at:Date.now()}));
 const location=new URL('https://basinleon.github.io'+path);
 const href=room?'/blog/posts/fragment-14.html':method==='gmail'?'https://mail.google.com/mail/?view=cm&to=lbasin23%40gmail.com':'mailto:lbasin23@gmail.com?subject=Senior%20GTM%20mandate';
 const link={href,dataset:room?{}:{track:'Hiring path: live email CTA',hiringStep:'email'},hasAttribute:()=>false,getAttribute:key=>key==='href'?href:null,textContent:'Email Leon about a role',closest:selector=>selector==='[data-reading-room]'?(room?{dataset:{readingRoom:room}}:null):{tagName:'SECTION'}};
 const store={getItem:k=>storage.get(k)||null,setItem:(k,v)=>storage.set(k,v)};
 const context={document:{title:'Fixture résumé',body:{dataset:{lbSection:path==='/gtm-systems/'?'gtm-systems':'resume',...(path==='/gtm-systems/'?{lbFunnelStep:'gtm-systems'}:{})}},cookie:'',referrer:'',hidden:false,querySelector:()=>null,addEventListener:(name,fn)=>listeners[name]=fn,documentElement:{scrollHeight:1000}},location,URL,URLSearchParams,crypto:{randomUUID:()=> 'fixture-anonymous-id'},navigator:{webdriver:automated,userAgent:'Fixture browser',doNotTrack:dnt?'1':'0',globalPrivacyControl:gpc,sendBeacon:(url,body)=>{sent.push(body);return true;}},localStorage:store,sessionStorage:store,fetch:async(url,options)=>{sent.push(options.body);return {ok:true}},Date,Blob,window:{innerWidth:390,innerHeight:900,addEventListener(){},setInterval(){}}};
 vm.runInNewContext(source,context);
 if(listeners.click)listeners.click({target:{closest:selector=>selector==='a[href]'?link:null}});
 return sent;
}
test('non-owner CTA fixtures emit one email click per method; owner, automation and privacy opt-outs emit none',async()=>{
 for(const page of ['/','/gtm-systems/','/resume.html','/case-studies/'])for(const method of ['email','gmail']){
  const payloads=await Promise.all(clickFixture(page,method).map(async x=>JSON.parse(typeof x==='string'?x:await x.text())));
  const clicks=payloads.filter(x=>x.type==='Email Click');assert.equal(clicks.length,1);assert.equal(clicks[0].page,page);assert.equal(clicks[0].detail.destination,method);assert.equal(clicks[0].detail.action,method==='gmail'?'hiring-email-gmail':'hiring-email-mailto');
 }
 for(const page of ['/','/gtm-systems/','/resume.html','/case-studies/'])for(const options of [{owner:true},{automated:true},{dnt:true},{gpc:true}])assert.equal(clickFixture(page,'email',options).length,0);
});

test('fragment content attribution persists across an internal reading step without changing privacy exclusions',async()=>{
 const savedCampaign={source:'instagram',medium:'social',campaign:'sam-ink',content:'fragment-13'};
 const payloads=await Promise.all(clickFixture('/blog/posts/fragment-13.html','email',{savedCampaign}).map(async x=>JSON.parse(typeof x==='string'?x:await x.text())));
 assert(payloads.length>0);for(const p of payloads)assert.deepEqual(p.campaign,savedCampaign);
 for(const excluded of [{owner:true},{dnt:true},{gpc:true}])assert.equal(clickFixture('/blog/posts/fragment-13.html','email',{savedCampaign,...excluded}).length,0);
});

test('GTM Systems emits a pageview and its hiring view without inventing an email submission',async()=>{
 const events=await Promise.all(clickFixture('/gtm-systems/','email').map(async x=>JSON.parse(typeof x==='string'?x:await x.text())));
 assert.equal(events.filter(x=>x.type==='Pageview').length,1);
 assert.equal(events.filter(x=>x.type==='Hiring Funnel View'&&x.detail.step==='gtm-systems').length,1);
 assert.equal(events.filter(x=>/Submit|Inquiry/.test(x.type)).length,0);
});

test('writing-room links tag existing internal click events and respect owner and privacy exclusions',async()=>{
 const payloads=await Promise.all(clickFixture('/blog/',null,{room:'garden'}).map(async x=>JSON.parse(typeof x==='string'?x:await x.text())));
 const clicks=payloads.filter(x=>x.type==='Internal Click');
 assert.equal(clicks.length,1);
 assert.equal(clicks[0].detail.region,'garden');
 assert.equal(clicks[0].detail.destination,'/blog/posts/fragment-14.html');
 for(const excluded of [{owner:true},{dnt:true},{gpc:true},{automated:true}])assert.equal(clickFixture('/blog/',null,{room:'garden',...excluded}).length,0);
});

test('fbclid links without explicit utm_source attribute to facebook social campaign',async()=>{
 const payloads=await Promise.all(clickFixture('/blog/posts/fragment-16.html?fbclid=IwZXh0bgNhZW0CMTAA','email').map(async x=>JSON.parse(typeof x==='string'?x:await x.text())));
 assert(payloads.length>0);
 assert.equal(payloads[0].campaign.source,'facebook');
 assert.equal(payloads[0].campaign.medium,'social');
 assert.equal(payloads[0].campaign.campaign,'facebook-share');
});

test('Grok referrer attributes organic AI referral cleanly',async()=>{
 const sent=[],storage=new Map();
 const store={getItem:k=>storage.get(k)||null,setItem:(k,v)=>storage.set(k,v)};
 const context={document:{title:'Fixture',body:{dataset:{lbSection:'writing'}},cookie:'',referrer:'https://grok.com/chat',hidden:false,querySelector:()=>null,addEventListener(){},documentElement:{scrollHeight:1000}},location:new URL('https://basinleon.github.io/blog/'),URL,URLSearchParams,crypto:{randomUUID:()=>'fixture-grok-id'},navigator:{webdriver:false,userAgent:'Fixture browser',doNotTrack:'0',globalPrivacyControl:false,sendBeacon:(u,b)=>{sent.push(b);return true;}},localStorage:store,sessionStorage:store,fetch:async(u,o)=>{sent.push(o.body);return {ok:true}},Date,Blob,window:{innerWidth:1280,innerHeight:900,addEventListener(){},setInterval(){}}};
 vm.runInNewContext(source,context);
 const payloads=await Promise.all(sent.map(async x=>JSON.parse(typeof x==='string'?x:await x.text())));
 assert(payloads.length>0);
 assert.equal(payloads[0].campaign.source,'grok');
 assert.equal(payloads[0].campaign.medium,'ai-referral');
 assert.equal(payloads[0].campaign.campaign,'organic-ai-discovery');
});

test('click beacons use CORS-safelisted text/plain blobs and normalize www/muse.ai referrers',async()=>{
 const beaconTypes=[];const fetchBodies=[];const storage=new Map();
 const store={getItem:k=>storage.get(k)||null,setItem:(k,v)=>storage.set(k,v)};
 const listeners={};
 const href='https://basinandassociates.substack.com/';
 const link={href,dataset:{track:'Writing: subscribe'},hasAttribute:()=>false,getAttribute:k=>k==='href'?href:null,textContent:'Subscribe on Substack',closest:()=>({tagName:'ASIDE'})};
 let beaconReturn=true;
 const context={document:{title:'Fixture',body:{dataset:{lbSection:'fiction'}},cookie:'',referrer:'https://www.muse.ai/reading',hidden:false,querySelector:()=>null,addEventListener:(name,fn)=>listeners[name]=fn,documentElement:{scrollHeight:1000}},location:new URL('https://basinleon.github.io/blog/posts/fragment-19.html'),URL,URLSearchParams,crypto:{randomUUID:()=>'fixture-muse-id'},navigator:{webdriver:false,userAgent:'Fixture browser',doNotTrack:'0',globalPrivacyControl:false,sendBeacon:(u,b)=>{beaconTypes.push(b.type);return beaconReturn;}},localStorage:store,sessionStorage:store,fetch:async(u,o)=>{fetchBodies.push(o.body);return {ok:true}},Date,Blob,window:{innerWidth:1280,innerHeight:900,addEventListener(){},setInterval(){}}};
 vm.runInNewContext(source,context);
 const initial=JSON.parse(fetchBodies[0]);
 assert.equal(initial.referrer,'muse.ai');
 assert.equal(initial.campaign.source,'muse-ai');
 listeners.click({target:{closest:s=>s==='a[href]'?link:null}});
 assert(beaconTypes.length>=2);
 for(const t of beaconTypes)assert(t.startsWith('text/plain'),'expected text/plain beacon blob, got '+t);
 beaconReturn=false;
 const beforeFallback=fetchBodies.length;
 listeners.click({target:{closest:s=>s==='a[href]'?link:null}});
 assert(fetchBodies.length>beforeFallback,'expected fetch fallback when sendBeacon returns false');
});

test('studio narration audio player records audio-play once per session and tolerates missing analytics hook',()=>{
 const audioSrc=readFileSync(new URL('../../assets/js/essay-audio-reader.js',import.meta.url),'utf8');
 function runAudioFixture(withRecorder){
  const recorded=[],audioListeners={},docListeners={};
  const makeEl=()=>({className:'',hidden:false,innerHTML:'',style:{},textContent:'',attributes:{},setAttribute(k,v){this.attributes[k]=v;},querySelector:()=>makeEl(),addEventListener(n,fn){if(n==='click')docListeners.click=fn;}});
  const article={querySelector:()=>null,prepend(){}};
  const fakeAudio={preload:'',src:'',playbackRate:1,paused:true,ended:false,currentTime:0,duration:120,currentSrc:'https://basinleon.github.io/assets/audio/fiction/the-typewriter.mp3',addEventListener(n,fn){(audioListeners[n]??=[]).push(fn);},play:async()=>{}};
  const doc={body:{dataset:{audioSrc:'/assets/audio/fiction/the-typewriter.mp3'},appendChild(){}},documentElement:{dataset:{}},getElementById:()=>article,querySelector:()=>null,createElement:()=>makeEl(),addEventListener(){}};
  const win={__lbAudioReaderLoaded:false,lbInsightsRecord:withRecorder?(t,d)=>recorded.push({t,d}):undefined};
  vm.runInNewContext(audioSrc,{document:doc,window:win,localStorage:{getItem:()=>null,setItem(){}},location:new URL('https://basinleon.github.io/blog/posts/sam-ink-the-typewriter.html'),URL,Audio:function(){return fakeAudio;},HTMLElement:function(){}});
  for(const fn of audioListeners.play||[])fn();
  for(const fn of audioListeners.play||[])fn();
  return recorded;
 }
 const events=runAudioFixture(true);
 assert.equal(events.length,1);
 assert.equal(events[0].t,'Conversion');
 assert.equal(events[0].d.action,'audio-play');
 assert.equal(events[0].d.category,'Reader interest');
 assert.equal(events[0].d.destination,'/assets/audio/fiction/the-typewriter.mp3');
 assert.deepEqual(runAudioFixture(false),[]);
});

test('Engaged Visit requires real user interaction in addition to 15 active seconds',async()=>{
 function runEngagementFixture(trigger){
  let now=1_000_000,tick=null;
  const sent=[],docListeners={},winListeners={},storage=new Map();
  const store={getItem:k=>storage.get(k)||null,setItem:(k,v)=>storage.set(k,v)};
  const FakeDate=class extends Date{static now(){return now;}};
  const context={
   document:{
    title:'Engagement fixture',
    body:{dataset:{lbSection:'fiction'}},
    cookie:'',referrer:'',hidden:false,
    querySelector:()=>null,
    addEventListener(n,fn){(docListeners[n]??=[]).push(fn);},
    removeEventListener(n,fn){docListeners[n]=(docListeners[n]||[]).filter(f=>f!==fn);},
    documentElement:{scrollHeight:1200}
   },
   location:new URL('https://basinleon.github.io/blog/posts/fragment-17.html'),
   URL,URLSearchParams,
   crypto:{randomUUID:()=>'fixture-engage-id'},
   navigator:{webdriver:false,userAgent:'Fixture browser',doNotTrack:'0',globalPrivacyControl:false,sendBeacon:(u,b)=>{sent.push(b);return true;}},
   localStorage:store,sessionStorage:store,
   fetch:async(u,o)=>{sent.push(o.body);return {ok:true};},
   Date:FakeDate,Blob,
   requestAnimationFrame(){},
   window:{
    innerWidth:1280,innerHeight:900,
    addEventListener(n,fn){(winListeners[n]??=[]).push(fn);},
    removeEventListener(n,fn){winListeners[n]=(winListeners[n]||[]).filter(f=>f!==fn);},
    setInterval(fn){tick=fn;}
   }
  };
  vm.runInNewContext(source,context);
  for(let i=0;i<18;i++){now+=1000;tick();}
  if(trigger==='scroll')for(const fn of [...(winListeners.scroll||[])])fn();
  if(trigger==='pointerdown')for(const fn of [...(docListeners.pointerdown||[])])fn();
  now+=1000;tick();
  return sent.map(x=>JSON.parse(x)).filter(x=>x.type==='Engaged Visit');
 }
 assert.equal(runEngagementFixture('idle').length,0);
 assert.equal(runEngagementFixture('scroll').length,1);
 assert.equal(runEngagementFixture('pointerdown').length,1);
});
