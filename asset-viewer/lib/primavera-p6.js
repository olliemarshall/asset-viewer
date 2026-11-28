const MONTHS=['jan','feb','mar','apr','may','jun','jul','aug','sep','oct','nov','dec'];
const DATE=/\b(?:\d{1,2}[- ](?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[- ]\d{2,4}|\d{4}-\d{2}-\d{2}|\d{1,2}[/.]\d{1,2}[/.]\d{4})(?:\s+A\b|\*)?/gi;
const DUR=/\b\d+(?:\.\d+)?\s*[dhwm](?:\s+\d+(?:\.\d+)?\s*[dhwm])*\b/i;
const normalize=s=>String(s||'').trim().replace(/\s+/g,' ');
function date(s){const a=normalize(s).replace(/\s+A$/i,'').replace(/\*$/,'');let y,m,d;let v=a.match(/^(\d{1,2})[- ]([a-z]{3})[- ](\d{2}|\d{4})$/i);if(v){d=+v[1];m=MONTHS.indexOf(v[2].toLowerCase())+1;y=+v[3]+(v[3].length===2?2000:0);}else if((v=a.match(/^(\d{4})-(\d\d)-(\d\d)$/))){y=+v[1];m=+v[2];d=+v[3];}else if((v=a.match(/^(\d{1,2})[/.](\d{1,2})[/.](\d{4})$/))){d=+v[1];m=+v[2];y=+v[3];}else return '';if(y<1900||y>2200||m<1||m>12||d<1||d>31)return '';const t=new Date(Date.UTC(y,m-1,d));return t.getUTCFullYear()===y&&t.getUTCMonth()===m-1&&t.getUTCDate()===d?t.toISOString().slice(0,10):'';}
// Approximate within-run positions only; actual PDF item origins take precedence.
const weight=c=>/[ilI.,:;!|' ]/.test(c)?.28:/[MW@]/.test(c)?.86:/[A-Z]/.test(c)?.67:/[-]/.test(c)?.33:.54;
const units=s=>[...s].reduce((n,c)=>n+weight(c),0);
const at=(item,index)=>item.x+(item.width||0)*units(item.text.slice(0,index))/Math.max(.01,units(item.text));
const HEAD=/\b(?:Activity ID|Activity Name|MILE\s*-|Milestone|Remaining Duration|Remaining|Duration|BL\s*1\s+Start|BL\s*1\s+Finish|Start|Finish)\b|MILE\s*-/gi;
const keys={'activity id':'id','activity name':'name','mile -':'milestone','milestone':'milestone','remaining duration':'duration','remaining':'duration','duration':'duration','bl1 start':'baselineStart','bl1 finish':'baselineFinish','start':'start','finish':'finish'};
export function p6Header(items){
 const candidates=[],minY=items.reduce((n,i)=>Math.min(n,i.y),Infinity);
 for(const i of items){if(i.y>minY+100)continue;for(const m of i.text.matchAll(HEAD)){const label=normalize(m[0]).toLowerCase().replace(/bl\s+1/,'bl1');if(keys[label])candidates.push({key:keys[label],x:at(i,m.index),y:i.y,height:i.height||4,width:(i.width||0)*units(m[0])/Math.max(.01,units(i.text))});}}
 for(const id of candidates.filter(c=>c.key==='id')){const near=candidates.filter(c=>Math.abs(c.y-id.y)<=Math.max(2,id.height*1.7));const col={};for(const c of near.sort((a,b)=>a.y-b.y||a.x-b.x)){if(!col[c.key])col[c.key]=c;}
 if(!['id','name','duration','start','finish','baselineStart','baselineFinish'].every(k=>col[k]))continue;
 if(!['id','name','duration','start','finish','baselineStart','baselineFinish'].every((k,i,a)=>!i||col[k].x>col[a[i-1]].x))continue;
 return {col,top:Math.max(...near.map(c=>c.y)),height:id.height,edge:col.baselineFinish.x+Math.max(col.baselineFinish.width+1.5*id.height,(col.baselineFinish.x-col.baselineStart.x)*.75)};
 }return null;
}
function dedup(cells){const out=[];for(const c of cells.slice().sort((a,b)=>a.x-b.x||b.text.length-a.text.length)){const t=normalize(c.text);if(!t)continue;const same=out.find(x=>Math.abs(c.x-x.x)<.6&&(normalize(x.text).startsWith(t)||t.startsWith(normalize(x.text))));if(same){if(t.length>normalize(same.text).length)Object.assign(same,c);continue;}out.push({...c});}return out;}
const ID=/^[A-Za-z0-9][A-Za-z0-9._/-]{0,79}$/;
export function parseP6Page(page){
 const items=(page.items||[]).filter(i=>i.text?.trim()&&Number.isFinite(i.x)&&Number.isFinite(i.y));if(!items.length)return null;const h=p6Header(items);if(!h)return null;
 const {col,top,height,edge}=h;const dates=['start','finish','baselineStart','baselineFinish'];const tolerance=Math.max(.7,height*.55);const rows=[];const warnings=[];
 const filtered=items.filter(i=>i.y>top+height*.55&&i.x>=col.id.x-height*2&&i.x<edge).sort((a,b)=>a.y-b.y||a.x-b.x);
 for(const i of filtered){const last=rows.at(-1);if(last&&Math.abs(i.y-last.y)<=tolerance)last.cells.push(i);else rows.push({y:i.y,cells:[i]});}
 const activities=[];
 for(const row of rows){const cells=dedup(row.cells);const raw=cells.map(c=>normalize(c.text)).join(' | ');const flags=[];const fields={};let duration='',milestone='';let conflict=false;
 const nameCells=[],idCells=[];
 for(const c of cells){const text=normalize(c.text);if(c.x<col.duration.x-height*.7){
   if(col.milestone&&c.x>=col.milestone.x-height*.7){milestone=[milestone,text].filter(Boolean).join(' ');continue;}
   if(c.x<col.name.x-height*.7){idCells.push(c);}else nameCells.push(c);continue;
  }
  const matches=[...c.text.matchAll(DATE)];
  const prefix=matches.length?c.text.slice(0,matches[0].index):c.text;
  const dm=prefix.match(DUR);if(dm&&c.x<col.start.x+height*.4){if(duration&&duration!==normalize(dm[0]))conflict=true;duration=normalize(dm[0]);}
  for(const m of matches){const x=at(c,m.index);if(x>=edge)continue;const sorted=dates.map(k=>({k,dist:Math.abs(x-col[k].x)})).sort((a,b)=>a.dist-b.dist);const first=sorted[0];if(first.dist>Math.max(height*2.4,Math.min(...dates.slice(1).map((k,i)=>col[k].x-col[dates[i]].x))*.36)){conflict=true;continue;}const v=normalize(m[0]);if(fields[first.k]&&fields[first.k]!==v){conflict=true;continue;}fields[first.k]=v;}
 }
 const idText=idCells.map(c=>normalize(c.text)).join(' '),nameText=nameCells.map(c=>normalize(c.text)).join(' ');let id='',name=nameText,kind='Activity';
 if(idText&&ID.test(idText)&&nameText){id=idText;}else if(idText&&!nameText){const split=idText.match(/^(\S+)\s+(.+)$/);if(split&&ID.test(split[1])&&/\d/.test(split[1])&&split[2][0]!=='-'&&idCells.some(c=>c.x+(c.width||0)>col.name.x+height)){id=split[1];name=split[2];flags.push('Combined ID/name; verify');}else{name=idText;kind='Summary / WBS';}}else if(idText){name=[idText,nameText].filter(Boolean).join(' ');kind='Summary / WBS';flags.push('Summary heading; verify');}
 if(!fields.start&&!fields.finish){if(duration||fields.baselineStart||fields.baselineFinish)warnings.push({page:page.page,line:raw,reason:'Current date columns not reliably assigned'});continue;}
 if(!name||DUR.test(name)&&normalize(name.match(DUR)?.[0])===name||!/[A-Za-z]/.test(name)){warnings.push({page:page.page,line:raw,reason:'No reliable activity name'});continue;}
 if(conflict){warnings.push({page:page.page,line:raw,reason:'Conflicting or ambiguous date positions; inspect original'});continue;}
 const start=date(fields.start),finish=date(fields.finish),baselineStart=date(fields.baselineStart),baselineFinish=date(fields.baselineFinish);
 if(!start&&!finish){warnings.push({page:page.page,line:raw,reason:'No valid current dates'});continue;}
 if(!id&&kind!=='Summary / WBS')flags.push('No activity ID');
 if(id&&/^0(?:\.0+)?\s*d$/i.test(duration)&&(!start||!finish))kind=start?'Start milestone':'Finish milestone';
 if(kind==='Activity'&&(!start||!finish))flags.push('Missing current date; verify');
 if(start&&finish&&finish<start)flags.push('Finish before start');if(!duration)flags.push('Duration missing');
 if([fields.start,fields.finish,fields.baselineStart,fields.baselineFinish].some(v=>/[- ][a-z]{3}[- ]\d{2}(?:\s+A|\*)?$/i.test(v||'')))flags.push('Short year interpreted as 20xx');
 if(/\.\.\.$|…$/.test(name))flags.push('Name truncated in printed table');
 activities.push({page:page.page,sourceY:Math.round(row.y*100)/100,id,name,kind,milestone,duration,start,finish,baselineStart,baselineFinish,startRaw:fields.start||'',finishRaw:fields.finish||'',baselineStartRaw:fields.baselineStart||'',baselineFinishRaw:fields.baselineFinish||'',review:flags.join('; ')||'Verify against source',raw,layout:'Primavera P6',indent:idCells[0]?.x??nameCells[0]?.x??0,indentUnits:((idCells[0]?.x??nameCells[0]?.x??col.id.x)-col.id.x)/Math.max(1,height)});
 }
 return {activities,warnings,layout:'Primavera P6'};
}
