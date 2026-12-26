// Publish only an explicitly approved fragment JSON. No draft-directory scanning.
import fs from 'node:fs';
import {execFileSync} from 'node:child_process';
const filename=process.argv[2];
if(!filename)throw Error('Usage: node scripts/publish-fragment.mjs approved-fragment.json');
const f=JSON.parse(fs.readFileSync(filename,'utf8'));
if(f.status!=='approved'||!/^\d{4}-\d{2}-\d{2}$/.test(f.date)||!/^fragment-\d{2,}$/.test(f.slug)||typeof f.title!=='string'||!Array.isArray(f.paragraphs)||!f.paragraphs.length||!f.paragraphs.every(p=>typeof p==='string'))throw Error('Approved status, ISO date, fragment-NN slug, title and paragraph strings required.');
const esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const url='/blog/posts/'+f.slug+'.html',file='blog/posts/'+f.slug+'.html';
if(fs.existsSync(file))throw Error('Existing fragment preserved. Edit it explicitly instead.');
if(typeof f.video!=='string'||!/^\/assets\/video\/fragments\/[a-z0-9-]+\.mp4$/.test(f.video)||!fs.existsSync('.'+f.video))throw Error('An existing local reel at /assets/video/fragments/*.mp4 is required.');
if(f.poster && (!/^\/assets\/[a-zA-Z0-9/_.-]+\.(jpg|png|webp)$/.test(f.poster)||!fs.existsSync('.'+f.poster)))throw Error('Poster must be an existing local image.');
const existingFragments=fs.readdirSync('blog/posts').filter(name=>/^fragment-\d+\.html$/.test(name)&&name!==`${f.slug}.html`).sort((a,b)=>Number(a.match(/\d+/)[0])-Number(b.match(/\d+/)[0]));
let prevReadNext='';
if(existingFragments.length){
  const prevFile=existingFragments[existingFragments.length-1];
  const prevSlug=prevFile.replace(/\.html$/,'');
  const prevHtml=fs.readFileSync('blog/posts/'+prevFile,'utf8');
  const prevTitleMatch=prevHtml.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i);
  const prevTitle=prevTitleMatch?prevTitleMatch[1].replace(/<[^>]+>/g,'').replace(/\s+/g,' ').trim():prevSlug;
  prevReadNext=`<p><a href="/blog/posts/${prevSlug}.html" data-track="Writing: read next">Previous fragment: ${esc(prevTitle)}</a></p>`;
}
const page=`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><title>${esc(f.title)} | Sam &amp; Ink | Leon Basin</title><link rel="canonical" href="https://basinleon.github.io${url}"><meta property="og:title" content="${esc(f.title)}"><meta property="og:url" content="https://basinleon.github.io${url}"><meta property="og:type" content="article"><meta name="description" content="${esc(f.paragraphs[0].slice(0,160))}"><link rel="stylesheet" href="/blog/css/hub.css"><style>body{margin:0;background:#070706;color:#f4eedf;font:1.15rem/1.8 Georgia,serif}main{max-width:700px;margin:auto;padding:2rem 1.25rem}a{color:#d9ab45}h1{font-size:clamp(2.5rem,8vw,4rem);line-height:1.1}time{color:#d9ab45;font:1rem system-ui}nav{margin-bottom:2rem}</style></head><body data-lb-section="fiction"><main><nav><a href="/blog/#fragments">← The writing hub</a></nav><article><span>Sam &amp; Ink</span><h1>${esc(f.title)}</h1><time datetime="${f.date}">${f.date}</time><figure><video controls playsinline preload="none" ${f.poster?`poster="${esc(f.poster)}"`:""} style="width:100%;max-width:400px;height:auto" aria-label="${esc(f.title)} reel"><source src="${esc(f.video)}" type="video/mp4"></video><figcaption>Watch the fragment, or read it below.</figcaption></figure>${f.paragraphs.map(p=>'<p>'+esc(p)+'</p>').join('')}</article><aside class="read-next" aria-labelledby="read-next-title"><h2 id="read-next-title">Read next</h2>${prevReadNext}<a href="/blog/fiction/sam-and-ink/#fragments">Browse all Sam &amp; Ink fragments</a></aside><aside class="hub-follow"><h2>Receive the next fragment.</h2><p>Follow the Dispatch for new writing, including Sam &amp; Ink. Or follow the archive by RSS.</p><a href="https://basinandassociates.substack.com/subscribe?utm_source=basinleon.github.io&amp;utm_medium=owned&amp;utm_campaign=fragments" target="_blank" rel="noopener noreferrer">Receive new writing on Substack ↗</a><a href="/blog/rss.xml">Follow by RSS</a></aside></main><script src="/blog/js/hub-share.js" defer></script><script src="/assets/js/insights.js?v=20261215" defer></script></body></html>`;
fs.writeFileSync(file,page);
execFileSync('python3',['scripts/sync-fragments.py'],{stdio:'inherit'});
console.log('Created '+file+' and synchronized all fragment surfaces. Review before publishing.');
