// Run from the repo root: node apply_fill.js   (adds the stances in additions.json next to it; safe to re-run)
const fs=require('fs'),path=require('path');
const add=JSON.parse(fs.readFileSync(path.join(__dirname,'additions.json'),'utf8'));
let d=fs.readFileSync('data.js','utf8');
const stamp=Date.now();fs.copyFileSync('data.js','data.js.backup-fill-'+stamp);
let j=null;try{j=JSON.parse(fs.readFileSync('ideology_scores.json','utf8'));fs.copyFileSync('ideology_scores.json','ideology_scores.json.backup-fill-'+stamp);}catch(e){}
const esc=s=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
const ids=new Set((d.match(/resultsMapping\s*=\s*\{[\s\S]*?\n\};?/)||[''])[0].match(/"([A-Za-z0-9_]+)"\s*:/g)||[]);
let labels=0,stances=0,skipped=0;
for(const [label,text] of Object.entries(add)){
  if(!text) continue;
  const re=new RegExp('(\\n\\s*"'+esc(label)+'": ")((?:[A-Za-z0-9_]+:-?[0-9.]+\\|?)+)(")');
  const m=d.match(re); if(!m){skipped++;continue;}
  const have=new Set(m[2].split('|').map(p=>p.slice(0,p.lastIndexOf(':'))));
  const parts=m[2].replace(/\|$/,'').split('|');let n=0;
  for(const p of text.split('|')){const v=p.slice(0,p.lastIndexOf(':'));if(!have.has(v)){parts.push(p);have.add(v);n++;}}
  if(!n) continue;
  const joined=parts.join('|');
  d=d.replace(re,(a,b,c,e)=>b+joined+e);
  if(j&&j[label]) j[label].s=joined;
  labels++;stances+=n;
}
fs.writeFileSync('data.js',d);
if(j) fs.writeFileSync('ideology_scores.json',JSON.stringify(j,null,2)+'\n');
console.log('updated',labels,'ideologies,',stances,'stances added; skipped (not found):',skipped);
