#!/usr/bin/env python3
"""Index tracked read-next cards for the private analytics report. --check is read-only."""
import argparse,json,re,sys,subprocess
from html.parser import HTMLParser
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
TARGET=ROOT/'analytics-worker/worker/reading-paths.json'
NAV_TRACKS={'Sam & Ink: next','Sam & Ink: previous'}
def normalize_since(value):
 s=str(value or '').strip()
 if re.fullmatch(r'\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z',s):
  return s.replace('T',' ')[:-1]
 if re.fullmatch(r'\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}',s):
  return s
 raise SystemExit('Invalid --since UTC timestamp (expected YYYY-MM-DD HH:MM:SS): '+s)
class Card(HTMLParser):
 def __init__(self):
  super().__init__();self.aside_depth=0;self.nav_depth=0;self.capture=None;self.title=False;self.title_text='';self.links=[]
 def handle_starttag(self,tag,attrs):
  a=dict(attrs)
  classes=a.get('class','').split()
  if tag=='h1':self.title=True
  if tag=='aside':
   if self.aside_depth:self.aside_depth+=1
   elif 'read-next' in classes or 'lb-reading-next' in classes:self.aside_depth=1
  if tag=='nav':
   if self.nav_depth:self.nav_depth+=1
   elif 'hub-reading-next' in classes:self.nav_depth=1
  track=a.get('data-track','')
  if tag=='a' and ((self.aside_depth and track=='Writing: read next') or (self.nav_depth and track in NAV_TRACKS) or ('story-cta-primary' in classes and track=='Writing: read next')):
   kind='aside' if self.aside_depth else 'nav'
   self.capture=[a.get('href',''),'',kind]
 def handle_data(self,text):
  if self.title:self.title_text+=text
  if self.capture is not None:self.capture[1]+=text
 def handle_endtag(self,tag):
  if tag=='h1':self.title=False
  if tag=='a' and self.capture is not None:self.links.append(self.capture);self.capture=None
  if tag=='aside' and self.aside_depth:self.aside_depth-=1
  if tag=='nav' and self.nav_depth:self.nav_depth-=1
parser=argparse.ArgumentParser();parser.add_argument('--check',action='store_true');parser.add_argument('--since');args=parser.parse_args()
old=json.loads(TARGET.read_text()) if TARGET.exists() else []
previous={(x['fragment'],x['destination']):x for x in old}
default_since=normalize_since(args.since) if args.since else None
paths=[]
tracked=subprocess.check_output(['git','ls-files','blog/posts/*.html'],cwd=ROOT,text=True).splitlines()
for p in (ROOT/name for name in sorted(tracked)):
 card=Card();card.feed(p.read_text());source='/blog/posts/'+p.name
 chosen={}
 for destination,label,kind in card.links:
  if not destination.startswith('/blog/posts/') or not (ROOT/destination.lstrip('/')).is_file():raise SystemExit('Invalid reading destination: '+destination)
  key=(source,destination)
  if key not in chosen or (kind=='aside' and chosen[key][1]!='aside'):
   chosen[key]=(label.strip(),kind)
 for (src,destination),(label,kind) in chosen.items():
  prior=previous.get((src,destination))
  if prior:
   since=normalize_since(prior['since'])
   dest_title=prior.get('destination_title',label)
  else:
   since=default_since
   dest_title=label
  if not since:raise SystemExit('New reading path requires --since UTC: '+src+' -> '+destination)
  paths.append(dict(fragment=src,destination=destination,title=card.title_text.strip(),destination_title=dest_title,since=since))
text=json.dumps(paths,indent=2,ensure_ascii=False)+'\n'
if args.check:
 if not TARGET.exists() or TARGET.read_text()!=text:raise SystemExit('Reading paths differ from published cards; run scripts/sync-reading-paths.py --since "YYYY-MM-DD HH:MM:SS"')
 print(f'Reading paths match {len(paths)} published recommendations.')
else:TARGET.write_text(text);print(f'Indexed {len(paths)} reading recommendations.')
